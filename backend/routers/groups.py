"""Group discovery, creation, join requests, invitations, notices, leave requests, and Admin overview routes."""

from datetime import datetime
import json
import random
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database import get_db
from dependencies import (
    get_current_user,
    get_group_or_404,
    require_admin,
    require_approved_member,
    require_member_user,
)
from models import ChitGroup, GroupNotice, Membership, User
from schemas import (
    AdminGroupOverviewResponse,
    AdminGroupStatusUpdate,
    AdminMemberSummary,
    AdminTransferLeaderRequest,
    GroupCreate,
    GroupNoticeResponse,
    GroupResponse,
    LeaveRequestPayload,
    MembershipResponse,
)
from services.activity_service import notify_group_members, push_notification, record_audit_log
from services.chit_service import (
    build_auction_overview_list,
    build_group_response,
    create_or_submit_join_request,
    generate_unique_group_code,
    matches_area,
    parse_schedule,
    permanently_delete_group,
    serialize_user,
)
from utils.migrations import build_default_schedule
from utils.phone import clean_phone_number

router = APIRouter()


@router.post("/create", response_model=GroupResponse)
def create_group(
    group: GroupCreate,
    db: Session = Depends(get_db),
    creator: User = Depends(require_member_user),
):
    """Create a new chit group (requires Platform Admin KYC verification)."""
    if not (creator.is_verified and creator.admin_verification_status == "verified"):
        raise HTTPException(
            status_code=403,
            detail="Your Aadhaar, PAN & Profile Pic must be verified by Admin before creating a group",
        )
    if not group.name.strip():
        raise HTTPException(status_code=400, detail="Group name is required")
    if not group.area.strip():
        raise HTTPException(status_code=400, detail="Area / location is required")
    if not group.organizer_upi.strip():
        raise HTTPException(status_code=400, detail="Your UPI ID is required so members can pay you")
    if group.monthly_contribution <= 0:
        raise HTTPException(status_code=400, detail="Monthly contribution must be greater than INR 0")
    if group.duration < 2:
        raise HTTPException(status_code=400, detail="Group must have at least 2 months/members")
    if not (0 <= group.commission_percent <= 20):
        raise HTTPException(status_code=400, detail="Commission must be between 0% and 20%")
    if group.bid_step < 1:
        raise HTTPException(status_code=400, detail="Bid step must be at least 1")
    if group.late_fee_amount < 0 or group.grace_days < 0:
        raise HTTPException(status_code=400, detail="Late fee and grace days cannot be negative")

    schedule_data = (
        [item.model_dump() for item in group.monthly_schedule]
        if group.monthly_schedule
        else build_default_schedule(group.monthly_contribution, group.duration)
    )
    leader_mobile = clean_phone_number(group.leader_mobile) if group.leader_mobile else creator.phone
    now = datetime.now()

    db_group = ChitGroup(
        name=group.name.strip(),
        organizer_id=creator.id,
        organizer_upi=group.organizer_upi.strip(),
        group_code=generate_unique_group_code(db, creator.name),
        area=group.area.strip(),
        leader_mobile=leader_mobile,
        description=(group.description or "").strip() or None,
        monthly_schedule=json.dumps(schedule_data),
        monthly_contribution=group.monthly_contribution,
        duration=group.duration,
        commission_percent=group.commission_percent,
        min_bid_amount=group.min_bid_amount if group.min_bid_amount and group.min_bid_amount > 0 else None,
        bid_step=group.bid_step or 1.0,
        late_fee_amount=group.late_fee_amount or 0.0,
        grace_days=group.grace_days or 0,
        status="active",
        created_at=now,
    )
    db.add(db_group)
    db.flush()

    db.add(
        Membership(
            user_id=creator.id,
            group_id=db_group.id,
            role="leader",
            status="approved",
            docs_shared=True,
            verification_status="verified",
            verified_by=creator.id,
            verified_at=now,
            total_contributed=0.0,
            joined_at=now,
        )
    )
    db.commit()
    db.refresh(db_group)
    return build_group_response(db, db_group, creator)


@router.get("/discover", response_model=List[GroupResponse])
def discover_groups(
    q: Optional[str] = Query(default=None, description="Search by Group ID, Name, or Area"),
    area: Optional[str] = Query(default=None, description="Filter specifically by area/location"),
    random_local: bool = Query(default=False, description="Return random groups matching user location"),
    limit: int = Query(default=6, ge=1, le=50),
    db: Session = Depends(get_db),
    viewer: User = Depends(get_current_user),
):
    """Search active groups by ID/name/area, or recommend local groups matching address or custom location."""
    active_groups = db.query(ChitGroup).filter(ChitGroup.status == "active").all()

    if q and q.strip():
        needle = q.strip().lower()
        matched = [
            group
            for group in active_groups
            if (group.group_code and needle in group.group_code.lower())
            or (group.name and needle in group.name.lower())
            or (group.area and needle in group.area.lower())
        ]
        matched.sort(key=lambda g: (0 if (g.group_code or "").lower() == needle else 1, g.id))
        return [build_group_response(db, group, viewer) for group in matched[:limit]]

    if area and area.strip():
        target_area = area.strip()
        area_matches = [
            group
            for group in active_groups
            if matches_area(target_area, group.area)
        ]
        return [build_group_response(db, group, viewer) for group in area_matches[:limit]]

    if random_local:
        joined_ids = {
            m.group_id
            for m in db.query(Membership)
            .filter(Membership.user_id == viewer.id, Membership.status == "approved")
            .all()
        }
        local_matches = [
            group
            for group in active_groups
            if group.id not in joined_ids and matches_area(viewer.address, group.area)
        ]
        random.shuffle(local_matches)
        return [build_group_response(db, group, viewer) for group in local_matches[:limit]]

    return [build_group_response(db, group, viewer) for group in active_groups[:limit]]


@router.get("/admin/all-overview", response_model=List[AdminGroupOverviewResponse])
def admin_all_groups_overview(
    q: Optional[str] = Query(default=None, description="Filter by Group ID, Name, or Area"),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """ADMIN ONLY — Return all chit groups across locations without member payment records."""
    groups = db.query(ChitGroup).order_by(ChitGroup.id.desc()).all()
    if q and q.strip():
        needle = q.strip().lower()
        groups = [
            group
            for group in groups
            if (group.group_code and needle in group.group_code.lower())
            or (group.name and needle in group.name.lower())
            or (group.area and needle in group.area.lower())
        ]

    overviews = []
    for group in groups:
        approved_memberships = (
            db.query(Membership)
            .filter(Membership.group_id == group.id, Membership.status == "approved")
            .order_by(Membership.id.asc())
            .all()
        )
        organizer = group.organizer or db.query(User).filter(User.id == group.organizer_id).first()

        overviews.append(
            AdminGroupOverviewResponse(
                id=group.id,
                name=group.name,
                group_code=group.group_code,
                area=group.area,
                leader_name=organizer.name if organizer else None,
                leader_mobile=group.leader_mobile or (organizer.phone if organizer else None),
                description=group.description,
                monthly_contribution=group.monthly_contribution,
                duration=group.duration,
                commission_percent=group.commission_percent,
                total_chit_value=round(group.monthly_contribution * group.duration, 2),
                status=group.status,
                created_at=group.created_at,
                member_count=len(approved_memberships),
                member_names=[
                    AdminMemberSummary(user_id=m.user_id, name=m.user.name, role=m.role)
                    for m in approved_memberships
                    if m.user
                ],
                monthly_schedule=parse_schedule(group),
                auction_dates=build_auction_overview_list(db, group.id),
            )
        )

    return overviews


@router.post("/admin/{group_id}/status")
def admin_update_group_status(
    group_id: int,
    payload: AdminGroupStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Pause, resume, or archive a chit group."""
    next_status = (payload.status or "").strip().lower()
    if next_status not in ("active", "paused", "archived"):
        raise HTTPException(status_code=400, detail="Status must be active, paused, or archived")

    group = get_group_or_404(db, group_id)
    group.status = next_status
    record_audit_log(
        db,
        admin,
        "GROUP_STATUS_UPDATE",
        "group",
        group.id,
        f"{group.name} ({group.group_code})",
        f"Status changed to {next_status}",
    )
    notify_group_members(
        db,
        group.id,
        f"Group Status Updated — {group.name}",
        f"Group status is now {next_status}.",
        category="notice",
        link=f"/group/{group.id}",
    )
    db.commit()
    return {"message": f"Group status updated to {next_status}", "status": next_status}


@router.delete("/admin/{group_id}")
def admin_delete_group(
    group_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Permanently delete a chit group and all associated records."""
    group = get_group_or_404(db, group_id)
    group_name = permanently_delete_group(db, group, admin)
    return {"message": f"Group {group_name} permanently deleted"}


@router.post("/admin/{group_id}/transfer-leader")
def admin_transfer_group_leader(
    group_id: int,
    payload: AdminTransferLeaderRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Transfer group leadership to another approved active member."""
    group = get_group_or_404(db, group_id)
    new_leader_membership = (
        db.query(Membership)
        .filter(
            Membership.group_id == group_id,
            Membership.user_id == payload.new_leader_id,
            Membership.status == "approved",
        )
        .first()
    )
    if not new_leader_membership:
        raise HTTPException(status_code=404, detail="Target member is not an approved member of this group")

    new_leader = db.query(User).filter(User.id == payload.new_leader_id).first()
    if not new_leader or new_leader.is_admin:
        raise HTTPException(status_code=400, detail="Target user cannot be assigned as leader")
    if (new_leader.account_status or "active") != "active":
        raise HTTPException(status_code=400, detail="Held user accounts cannot become group leader")
    if group.organizer_id == new_leader.id:
        raise HTTPException(status_code=400, detail="User is already the group leader")

    old_leader_memberships = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.role == "leader")
        .all()
    )
    for m in old_leader_memberships:
        m.role = "member"

    new_leader_membership.role = "leader"
    group.organizer_id = new_leader.id
    group.leader_mobile = new_leader.phone
    if new_leader.upi_id:
        group.organizer_upi = new_leader.upi_id

    record_audit_log(
        db,
        admin,
        "LEADER_TRANSFER",
        "group",
        group.id,
        f"{group.name} ({group.group_code})",
        f"New leader: {new_leader.name} (@{new_leader.username})",
    )
    push_notification(
        db,
        new_leader.id,
        f"Leadership Assigned — {group.name}",
        "You have been assigned as Group Leader.",
        category="notice",
        link=f"/group/{group.id}/leader",
    )
    db.commit()
    return {"message": f"Leadership transferred to {new_leader.name}", "leader_id": new_leader.id}


@router.get("/", response_model=List[GroupResponse])
def list_groups(
    db: Session = Depends(get_db),
    viewer: User = Depends(get_current_user),
):
    """List active chit groups."""
    groups = db.query(ChitGroup).filter(ChitGroup.status == "active").all()
    return [build_group_response(db, group, viewer) for group in groups]


@router.get("/my/groups", response_model=List[GroupResponse])
def my_groups(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return groups where the user is an approved member/leader or has a pending request."""
    memberships = (
        db.query(Membership)
        .filter(Membership.user_id == current_user.id, Membership.status.in_(["approved", "pending"]))
        .all()
    )
    return [
        build_group_response(db, membership.group, current_user)
        for membership in memberships
        if membership.group
    ]


@router.get("/my/invitations", response_model=List[GroupResponse])
def my_invitations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return active groups that have invited the current user."""
    if current_user.is_admin:
        return []

    invitations = (
        db.query(Membership)
        .filter(Membership.user_id == current_user.id, Membership.status == "invited")
        .order_by(Membership.id.desc())
        .all()
    )
    return [
        build_group_response(db, membership.group, current_user)
        for membership in invitations
        if membership.group and membership.group.status == "active"
    ]


@router.get("/{group_id}", response_model=GroupResponse)
def get_group(
    group_id: int,
    db: Session = Depends(get_db),
    viewer: User = Depends(get_current_user),
):
    """Fetch a single chit group summary."""
    group = get_group_or_404(db, group_id)
    return build_group_response(db, group, viewer)


@router.get("/{group_id}/members", response_model=List[MembershipResponse])
def get_members(
    group_id: int,
    db: Session = Depends(get_db),
    viewer: User = Depends(require_member_user),
):
    """Approved members view other approved members and payout states for a group."""
    require_approved_member(db, viewer.id, group_id)
    rows = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status == "approved")
        .all()
    )
    return [
        MembershipResponse(
            id=m.id,
            user_id=m.user_id,
            group_id=m.group_id,
            role=m.role,
            status=m.status,
            docs_shared=bool(m.docs_shared),
            verification_status=m.verification_status or "verified",
            verification_remarks=m.verification_remarks,
            has_received_payout=m.has_received_payout,
            payout_received=m.payout_received,
            payout_month=m.payout_month,
            total_contributed=m.total_contributed,
            leave_requested=bool(m.leave_requested),
            leave_reason=m.leave_reason,
            joined_at=m.joined_at,
            user=serialize_user(m.user) if m.user else None,
        )
        for m in rows
    ]


@router.get("/{group_id}/notices", response_model=List[GroupNoticeResponse])
def list_group_notices(
    group_id: int,
    db: Session = Depends(get_db),
    viewer: User = Depends(require_member_user),
):
    """Approved members view Group Leader notices on the group notice board."""
    require_approved_member(db, viewer.id, group_id)
    rows = (
        db.query(GroupNotice)
        .filter(GroupNotice.group_id == group_id)
        .order_by(GroupNotice.created_at.desc())
        .all()
    )
    return [
        GroupNoticeResponse(
            id=notice.id,
            group_id=notice.group_id,
            author_name=notice.author.name if notice.author else "Leader",
            message=notice.message,
            created_at=notice.created_at,
        )
        for notice in rows
    ]


@router.post("/join-by-code")
def join_group_by_code(
    group_code: str,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Join a chit group using its Group ID code and share Profile Vault documents."""
    group = db.query(ChitGroup).filter(ChitGroup.group_code == group_code.strip().upper()).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found with this Group ID")
    return create_or_submit_join_request(db, group, requester)


@router.post("/{group_id}/join")
def join_group(
    group_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Request to join a group (or accept a leader invite) and share Profile Vault documents."""
    group = get_group_or_404(db, group_id)
    return create_or_submit_join_request(db, group, requester)


@router.post("/{group_id}/decline-invite")
def decline_invitation(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_member_user),
):
    """Decline a Group Leader's join invitation."""
    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == current_user.id,
            Membership.group_id == group_id,
            Membership.status == "invited",
        )
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Pending invitation not found")

    membership.status = "declined"
    membership.docs_shared = False
    membership.verification_status = "declined"
    db.commit()
    return {"message": "Invitation declined"}


@router.post("/{group_id}/request-leave")
def request_leave_group(
    group_id: int,
    payload: LeaveRequestPayload = LeaveRequestPayload(),
    db: Session = Depends(get_db),
    member: User = Depends(require_member_user),
):
    """Allow an unpaid approved member to request leaving the group."""
    group = get_group_or_404(db, group_id)
    membership = require_approved_member(db, member.id, group_id)
    if membership.role == "leader" or group.organizer_id == member.id:
        raise HTTPException(status_code=400, detail="Group Leader cannot leave without transferring leadership")
    if membership.has_received_payout:
        raise HTTPException(status_code=400, detail="Members who already received a payout cannot leave early")
    if membership.leave_requested:
        raise HTTPException(status_code=400, detail="Leave request already submitted")

    membership.leave_requested = True
    membership.leave_reason = (payload.reason or "").strip() or None
    push_notification(
        db,
        group.organizer_id,
        f"Leave Request — {group.name}",
        f"{member.name} requested to exit the group.",
        category="notice",
        link=f"/group/{group.id}/leader",
    )
    db.commit()
    return {"message": "Leave request sent to Group Leader"}
