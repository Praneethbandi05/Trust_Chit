"""Group Leader management routes: invites, KYC, rules, notices, ledger export, payouts, and auctions."""

import csv
from datetime import date, datetime
import io
import random
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_current_user, require_group_leader
from models import Auction, Bid, ChitGroup, Contribution, GroupNotice, Membership, User
from schemas import (
    AddMemberRequest,
    AuctionResponse,
    CloseAuctionRequest,
    ContributionResponse,
    GroupMoneyOverview,
    GroupNoticeCreate,
    GroupNoticeResponse,
    GroupRulesUpdate,
    GroupScheduleAuction,
    HandleLeavePayload,
    MemberMoneyDetail,
    PendingContributionDetail,
    RejectMemberRequest,
    SharedDocumentMeta,
)
from services.activity_service import notify_group_members, push_notification, record_audit_log
from services.chit_service import find_user_by_identifier, get_user_kyc_documents, permanently_delete_group
from utils.notifications import send_auction_winner_notification
from utils.security import IMAGE_MIME_TYPES, read_and_validate_upload
from utils.storage import get_upload_subdir

router = APIRouter()


def _serialize_auction(db: Session, auction: Auction) -> AuctionResponse:
    item = AuctionResponse.model_validate(auction)
    if auction.winner_id:
        winner = auction.winner or db.query(User).filter(User.id == auction.winner_id).first()
        item.winner_name = winner.name if winner else f"Member #{auction.winner_id}"
    item.has_payout_proof = bool(auction.payout_screenshot_path or auction.payout_ref)
    item.has_payout_screenshot = bool(auction.payout_screenshot_path)
    return item


@router.get("/{group_id}/admin/pending-requests")
def get_pending_join_requests(
    group_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — List pending applicants who shared Profile Vault documents."""
    require_group_leader(db, leader.id, group_id)

    pending = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status == "pending")
        .all()
    )

    result = []
    for membership in pending:
        if not membership.user:
            continue
        docs = get_user_kyc_documents(db, membership.user_id) if membership.docs_shared else []
        result.append(
            {
                "membership_id": membership.id,
                "user_id": membership.user_id,
                "user_name": membership.user.name,
                "username": membership.user.username,
                "user_phone": membership.user.phone,
                "user_address": membership.user.address,
                "docs_shared": bool(membership.docs_shared),
                "shared_documents": [
                    {"id": d.id, "doc_type": d.doc_type, "file_name": d.file_name, "status": d.status}
                    for d in docs
                ],
                "requested_at": membership.joined_at.isoformat() if membership.joined_at else None,
            }
        )

    return {"pending_requests": result}


@router.post("/{group_id}/admin/add-member")
def send_member_invite(
    group_id: int,
    req: AddMemberRequest,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Send an invitation request to a registered, logged-in user."""
    group = require_group_leader(db, leader.id, group_id)
    if group.status != "active":
        raise HTTPException(status_code=400, detail=f"Group is currently {group.status}")

    raw_lookup = (req.identifier or req.username or req.phone or "").strip()
    if not raw_lookup:
        raise HTTPException(status_code=400, detail="Enter the user's username or registered mobile number")

    target_user = find_user_by_identifier(db, raw_lookup)
    if not target_user:
        raise HTTPException(
            status_code=404,
            detail="User not found. Requests can only be sent to users who have signed up and logged into this application.",
        )
    if target_user.is_admin:
        raise HTTPException(status_code=403, detail="Platform Admin cannot be added to chit groups.")
    if target_user.id == leader.id:
        raise HTTPException(status_code=400, detail="You are already the leader of this group.")
    if target_user.last_login_at is None:
        raise HTTPException(
            status_code=400,
            detail="Request can only be sent once the user has logged into this application.",
        )

    existing = (
        db.query(Membership)
        .filter(Membership.user_id == target_user.id, Membership.group_id == group_id)
        .first()
    )
    if existing:
        if existing.status == "approved":
            raise HTTPException(status_code=400, detail="User is already a member")
        if existing.status == "pending":
            raise HTTPException(
                status_code=400,
                detail="User has already shared documents and is awaiting your verification in Pending Join Requests.",
            )
        if existing.status == "invited":
            raise HTTPException(status_code=400, detail="Invitation request has already been sent to this user.")

    approved_count = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status == "approved")
        .count()
    )
    if approved_count >= group.duration:
        raise HTTPException(status_code=400, detail=f"Group is full ({group.duration} members max)")

    now = datetime.now()
    if existing:
        existing.status = "invited"
        existing.docs_shared = False
        existing.verification_status = "invited"
        existing.verification_remarks = None
        existing.verified_by = None
        existing.verified_at = None
        existing.leave_requested = False
        existing.leave_reason = None
        existing.joined_at = now
    else:
        db.add(
            Membership(
                user_id=target_user.id,
                group_id=group_id,
                role="member",
                status="invited",
                docs_shared=False,
                verification_status="invited",
                joined_at=now,
            )
        )

    push_notification(
        db,
        target_user.id,
        f"Group Invitation — {group.name}",
        f"{leader.name} invited you to join {group.name}.",
        category="invite",
        link="/dashboard",
    )
    db.commit()
    return {
        "message": (
            f"Join request sent to {target_user.name} (@{target_user.username}). "
            "They must add & share their documents for your verification."
        )
    }


@router.post("/{group_id}/admin/accept-member/{member_id}")
def accept_member(
    group_id: int,
    member_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Verify shared documents and approve a member into the group."""
    group = require_group_leader(db, leader.id, group_id)

    membership = (
        db.query(Membership)
        .filter(Membership.user_id == member_id, Membership.group_id == group_id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Join request not found")
    if membership.status == "approved":
        raise HTTPException(status_code=400, detail="Member is already approved")
    if not membership.docs_shared:
        raise HTTPException(status_code=400, detail="Applicant has not shared their profile documents")

    approved_count = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status == "approved")
        .count()
    )
    if approved_count >= group.duration:
        raise HTTPException(status_code=400, detail=f"Group is full ({group.duration} members max)")

    now = datetime.now()
    membership.status = "approved"
    membership.verification_status = "verified"
    membership.verification_remarks = "Documents verified by Group Leader"
    membership.verified_by = leader.id
    membership.verified_at = now
    membership.joined_at = now

    push_notification(
        db,
        member_id,
        f"Joined {group.name}",
        "Your shared documents were verified by the Group Leader.",
        category="invite",
        link=f"/group/{group.id}",
    )
    db.commit()
    return {"message": "Documents verified and member added to group!"}


@router.post("/{group_id}/admin/reject-member/{member_id}")
def reject_member(
    group_id: int,
    member_id: int,
    payload: RejectMemberRequest = RejectMemberRequest(),
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Reject a pending join request and revoke document access."""
    group = require_group_leader(db, leader.id, group_id)

    membership = (
        db.query(Membership)
        .filter(Membership.user_id == member_id, Membership.group_id == group_id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Join request not found")
    if membership.role == "leader":
        raise HTTPException(status_code=400, detail="Cannot reject the leader")

    membership.status = "rejected"
    membership.verification_status = "rejected"
    membership.verification_remarks = payload.remarks or "Rejected by Group Leader"
    membership.docs_shared = False

    push_notification(
        db,
        member_id,
        f"Join Request Rejected — {group.name}",
        membership.verification_remarks,
        category="invite",
        link="/dashboard",
    )
    db.commit()
    return {"message": "Join request rejected"}


@router.post("/{group_id}/admin/handle-leave/{member_id}")
def handle_leave_request(
    group_id: int,
    member_id: int,
    payload: HandleLeavePayload,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Approve or decline a member's request to leave the group."""
    group = require_group_leader(db, leader.id, group_id)
    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == member_id,
            Membership.group_id == group_id,
            Membership.leave_requested == True,
        )
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Leave request not found")

    membership.leave_requested = False
    if payload.approve:
        membership.status = "left"
        push_notification(
            db,
            member_id,
            f"Left {group.name}",
            "Your group exit request was approved.",
            category="notice",
            link="/dashboard",
        )
        msg = "Member exit approved"
    else:
        push_notification(
            db,
            member_id,
            f"Leave Request Declined — {group.name}",
            "Your leave request was declined by the Group Leader.",
            category="notice",
            link=f"/group/{group.id}",
        )
        msg = "Leave request declined"

    db.commit()
    return {"message": msg}


@router.post("/{group_id}/admin/remove-member/{member_id}")
def remove_member(
    group_id: int,
    member_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Remove a member or cancel a pending invitation."""
    require_group_leader(db, leader.id, group_id)
    if member_id == leader.id:
        raise HTTPException(status_code=400, detail="Leader cannot remove themselves")

    membership = (
        db.query(Membership)
        .filter(Membership.user_id == member_id, Membership.group_id == group_id)
        .first()
    )
    if not membership:
        raise HTTPException(status_code=404, detail="Member not found in this group")
    if membership.role == "leader":
        raise HTTPException(status_code=400, detail="Cannot remove the leader")

    db.delete(membership)
    db.commit()
    return {"message": f"Member {member_id} removed from group {group_id}"}


@router.put("/{group_id}/admin/rules")
def update_group_rules(
    group_id: int,
    payload: GroupRulesUpdate,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Configure auction reserve limits, bid increment steps, and late penalties."""
    group = require_group_leader(db, leader.id, group_id)
    if payload.bid_step < 1:
        raise HTTPException(status_code=400, detail="Bid step must be at least 1")
    if payload.late_fee_amount < 0 or payload.grace_days < 0:
        raise HTTPException(status_code=400, detail="Late fee and grace days cannot be negative")

    group.min_bid_amount = payload.min_bid_amount if payload.min_bid_amount and payload.min_bid_amount > 0 else None
    group.bid_step = payload.bid_step
    group.late_fee_amount = payload.late_fee_amount
    group.grace_days = payload.grace_days
    db.commit()
    return {"message": "Group rules updated"}


@router.post("/{group_id}/admin/notices", response_model=GroupNoticeResponse)
def post_group_notice(
    group_id: int,
    payload: GroupNoticeCreate,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Post a notice visible to all approved group members."""
    group = require_group_leader(db, leader.id, group_id)
    text_msg = payload.message.strip()
    if not text_msg:
        raise HTTPException(status_code=400, detail="Notice message is required")

    notice = GroupNotice(
        group_id=group_id,
        author_id=leader.id,
        message=text_msg,
        created_at=datetime.now(),
    )
    db.add(notice)
    notify_group_members(
        db,
        group_id,
        f"Notice — {group.name}",
        text_msg[:140],
        category="notice",
        link=f"/group/{group.id}",
        exclude_user_id=leader.id,
    )
    db.commit()
    db.refresh(notice)
    return GroupNoticeResponse(
        id=notice.id,
        group_id=notice.group_id,
        author_name=leader.name,
        message=notice.message,
        created_at=notice.created_at,
    )


@router.delete("/{group_id}/admin/notices/{notice_id}")
def delete_group_notice(
    group_id: int,
    notice_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Delete a group notice."""
    require_group_leader(db, leader.id, group_id)
    notice = (
        db.query(GroupNotice)
        .filter(GroupNotice.id == notice_id, GroupNotice.group_id == group_id)
        .first()
    )
    if not notice:
        raise HTTPException(status_code=404, detail="Notice not found")
    db.delete(notice)
    db.commit()
    return {"message": "Notice deleted"}


@router.delete("/{group_id}/admin/delete")
def delete_group(
    group_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Permanently delete a chit group and all associated records."""
    group = require_group_leader(db, leader.id, group_id)
    group_name = permanently_delete_group(db, group, leader)
    return {"message": f"Group {group_name} and all data deleted"}


def _build_member_money_detail(
    db: Session,
    membership: Membership,
    current_month: int,
) -> tuple[MemberMoneyDetail, bool]:
    contribs = (
        db.query(Contribution)
        .filter(Contribution.user_id == membership.user_id, Contribution.group_id == membership.group_id)
        .order_by(Contribution.month.desc())
        .all()
    )
    verified = [c for c in contribs if c.status == "verified"]
    months_paid = len(verified)
    total_contributed = sum(c.amount + (c.late_fee or 0.0) for c in verified)
    paid_this_month = any(c.month == current_month for c in verified)

    shared_docs = []
    if membership.docs_shared:
        shared_docs = [
            SharedDocumentMeta(id=d.id, doc_type=d.doc_type, file_name=d.file_name, status=d.status)
            for d in get_user_kyc_documents(db, membership.user_id)
        ]

    net_position = round((membership.payout_received or 0.0) - total_contributed, 2)
    detail = MemberMoneyDetail(
        user_id=membership.user_id,
        name=membership.user.name,
        username=membership.user.username,
        phone=membership.user.phone,
        address=membership.user.address,
        role=membership.role,
        status=membership.status,
        docs_shared=bool(membership.docs_shared),
        verification_status=membership.verification_status or ("verified" if membership.status == "approved" else "pending"),
        shared_documents=shared_docs,
        total_contributed=total_contributed,
        months_paid=months_paid,
        months_missed=max(0, current_month - months_paid),
        contribution_history=[ContributionResponse.model_validate(c) for c in contribs],
        has_received_payout=membership.has_received_payout,
        payout_received=membership.payout_received,
        payout_month=membership.payout_month,
        leave_requested=bool(membership.leave_requested),
        leave_reason=membership.leave_reason,
        net_position=net_position,
    )
    return detail, paid_this_month


@router.get("/{group_id}/admin/dashboard", response_model=GroupMoneyOverview)
def leader_dashboard(
    group_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Full pool accounting, KYC queue, payment approvals, rules, and auction status."""
    group = require_group_leader(db, leader.id, group_id)
    current_month = date.today().month

    memberships = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status.in_(["approved", "pending", "invited"]))
        .all()
    )

    approved_count = 0
    members_paid_this_month = 0
    members_pending_this_month = 0
    collected_this_month = 0.0
    members_detail = []

    for membership in memberships:
        if not membership.user:
            continue
        detail, paid_now = _build_member_money_detail(db, membership, current_month)
        members_detail.append(detail)
        if membership.status == "approved":
            approved_count += 1
            if paid_now:
                members_paid_this_month += 1
                collected_this_month += group.monthly_contribution
            else:
                members_pending_this_month += 1

    pending_contribs_rows = (
        db.query(Contribution)
        .filter(Contribution.group_id == group_id, Contribution.status == "pending")
        .order_by(Contribution.created_at.desc())
        .all()
    )
    pending_contributions = []
    for contrib in pending_contribs_rows:
        payer = contrib.user or db.query(User).filter(User.id == contrib.user_id).first()
        pending_contributions.append(
            PendingContributionDetail(
                id=contrib.id,
                user_id=contrib.user_id,
                member_name=payer.name if payer else f"Member #{contrib.user_id}",
                member_phone=payer.phone if payer else "",
                month=contrib.month,
                amount=contrib.amount,
                late_fee=contrib.late_fee or 0.0,
                upi_ref=contrib.upi_ref,
                status=contrib.status,
                created_at=contrib.created_at,
            )
        )

    calculated = round(group.total_paid_out + group.total_commission_earned + group.pool_balance, 2)
    actual = round(group.total_collected, 2)
    accounting_check = (
        "✅ OK"
        if abs(calculated - actual) < 0.01
        else f"⚠️ MISMATCH: collected={actual} but paid_out+commission+balance={calculated}"
    )

    auctions = (
        db.query(Auction)
        .filter(Auction.group_id == group_id)
        .order_by(Auction.month.desc())
        .all()
    )

    return GroupMoneyOverview(
        group_id=group.id,
        group_name=group.name,
        group_code=group.group_code,
        area=group.area,
        leader_mobile=group.leader_mobile,
        status=group.status,
        current_month=current_month,
        monthly_contribution=group.monthly_contribution,
        total_members=approved_count,
        duration=group.duration,
        min_bid_amount=group.min_bid_amount,
        bid_step=group.bid_step or 1.0,
        late_fee_amount=group.late_fee_amount or 0.0,
        grace_days=group.grace_days or 0,
        expected_this_month=approved_count * group.monthly_contribution,
        total_collected=group.total_collected,
        total_paid_out=group.total_paid_out,
        total_commission_earned=group.total_commission_earned,
        pool_balance=group.pool_balance,
        accounting_check=accounting_check,
        members_paid_this_month=members_paid_this_month,
        members_pending_this_month=members_pending_this_month,
        collected_this_month=collected_this_month,
        pending_this_month=members_pending_this_month * group.monthly_contribution,
        commission_percent=group.commission_percent,
        commission_per_auction=f"{group.commission_percent}% of the winning bid per auction",
        members=members_detail,
        pending_contributions=pending_contributions,
        auctions=[_serialize_auction(db, a) for a in auctions],
    )


@router.get("/{group_id}/admin/export-ledger")
def export_group_ledger(
    group_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Download a monthly member & auction ledger CSV."""
    group = require_group_leader(db, leader.id, group_id)
    memberships = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status == "approved")
        .all()
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Group Name", group.name, "Group ID", group.group_code, "Pool Balance", group.pool_balance])
    writer.writerow([])
    writer.writerow(["Member Name", "Phone", "Role", "Total Contributed", "Payout Received", "Payout Month", "Net Position"])

    for m in memberships:
        if not m.user:
            continue
        net = round((m.payout_received or 0.0) - (m.total_contributed or 0.0), 2)
        writer.writerow([m.user.name, m.user.phone, m.role, m.total_contributed, m.payout_received or 0, m.payout_month or "", net])

    writer.writerow([])
    writer.writerow(["Month", "Auction Status", "Winner", "Winning Bid", "Commission", "Payout To Winner", "Payout UTR"])
    for auction in db.query(Auction).filter(Auction.group_id == group_id).order_by(Auction.month.asc()).all():
        winner = auction.winner or (db.query(User).filter(User.id == auction.winner_id).first() if auction.winner_id else None)
        writer.writerow([
            auction.month,
            auction.status,
            winner.name if winner else "",
            auction.winning_bid or "",
            auction.commission_amount or "",
            auction.payout_to_winner or "",
            auction.payout_ref or "",
        ])

    buffer.seek(0)
    filename = f"chit_{group.group_code or group.id}_ledger.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/{group_id}/admin/open-auction")
def open_auction(
    group_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Open this month's reverse auction when pool funds exist."""
    group = require_group_leader(db, leader.id, group_id)
    if group.status != "active":
        raise HTTPException(status_code=400, detail=f"Group is currently {group.status}")

    current_month = date.today().month
    existing = (
        db.query(Auction)
        .filter(Auction.group_id == group_id, Auction.month == current_month)
        .first()
    )
    if existing and existing.status in ("open", "closed"):
        raise HTTPException(status_code=400, detail=f"Auction for month {current_month} already {existing.status}")
    if group.pool_balance <= 0:
        raise HTTPException(status_code=400, detail="Pool balance is 0 — verify contributions before opening auction")

    now = datetime.now()
    if existing:
        existing.status = "open"
        existing.pool_snapshot = group.pool_balance
        existing.highest_possible = group.pool_balance
        existing.opened_at = now
        auction = existing
    else:
        auction = Auction(
            group_id=group_id,
            month=current_month,
            status="open",
            pool_snapshot=group.pool_balance,
            highest_possible=group.pool_balance,
            opened_at=now,
        )
        db.add(auction)

    notify_group_members(
        db,
        group_id,
        f"Auction Open — {group.name}",
        f"Month {current_month} auction is live.",
        category="auction",
        link=f"/auction/{group.id}",
    )
    db.commit()
    db.refresh(auction)
    return {
        "message": "Auction opened",
        "auction_id": auction.id,
        "month": current_month,
        "pool_snapshot": group.pool_balance,
        "max_bid": group.pool_balance,
        "note": "Lowest bid wins. Members bid the minimum they accept as payout.",
    }


@router.post("/{group_id}/admin/schedule-auction")
def schedule_auction(
    group_id: int,
    data: GroupScheduleAuction,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Schedule an upcoming auction timestamp for the current month."""
    require_group_leader(db, leader.id, group_id)
    current_month = date.today().month

    auction = (
        db.query(Auction)
        .filter(Auction.group_id == group_id, Auction.month == current_month)
        .first()
    )
    if auction:
        auction.scheduled_date = data.scheduled_date
    else:
        db.add(
            Auction(
                group_id=group_id,
                month=current_month,
                status="upcoming",
                scheduled_date=data.scheduled_date,
            )
        )

    db.commit()
    return {
        "message": "Auction scheduled",
        "scheduled_date": data.scheduled_date,
        "month": current_month,
    }


@router.post("/{group_id}/admin/close-auction")
def close_auction(
    group_id: int,
    payload: CloseAuctionRequest = CloseAuctionRequest(),
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Close open auction with earliest-bid tie-breaker or optional random draw fallback."""
    group = require_group_leader(db, leader.id, group_id)
    if group.status != "active":
        raise HTTPException(status_code=400, detail=f"Group is currently {group.status}")

    auction = (
        db.query(Auction)
        .filter(Auction.group_id == group_id, Auction.status == "open")
        .first()
    )
    if not auction:
        raise HTTPException(status_code=404, detail="No open auction for this group")

    bids = (
        db.query(Bid)
        .filter(Bid.auction_id == auction.id)
        .order_by(Bid.amount.asc(), Bid.submitted_at.asc(), Bid.id.asc())
        .all()
    )

    winner_user_id: Optional[int] = None
    winning_bid_amount: Optional[float] = None
    fallback_draw_used = False

    if bids:
        winner_user_id = bids[0].user_id
        winning_bid_amount = bids[0].amount
    elif payload.use_random_draw:
        eligible = (
            db.query(Membership)
            .filter(
                Membership.group_id == group_id,
                Membership.status == "approved",
                Membership.has_received_payout == False,
            )
            .all()
        )
        if eligible and group.pool_balance > 0:
            chosen = random.choice(eligible)
            winner_user_id = chosen.user_id
            winning_bid_amount = group.pool_balance
            fallback_draw_used = True

    auction.status = "closed"
    auction.closed_at = datetime.now()

    if winner_user_id is None or winning_bid_amount is None:
        db.commit()
        return {"message": "Auction closed with no bids", "auction_id": auction.id, "winner": None}

    commission = round(winning_bid_amount * group.commission_percent / 100, 2)
    payout = round(winning_bid_amount - commission, 2)
    pool_after = round(group.pool_balance - winning_bid_amount, 2)

    auction.winner_id = winner_user_id
    auction.winning_bid = winning_bid_amount
    auction.commission_amount = commission
    auction.payout_to_winner = payout
    auction.pool_after = pool_after

    group.pool_balance = pool_after
    group.total_paid_out += payout
    group.total_commission_earned += commission

    winner_membership = (
        db.query(Membership)
        .filter(Membership.user_id == winner_user_id, Membership.group_id == group_id)
        .first()
    )
    if winner_membership:
        winner_membership.has_received_payout = True
        winner_membership.payout_received = payout
        winner_membership.payout_month = auction.month

    winner = db.query(User).filter(User.id == winner_user_id).first()
    winner_name = winner.name if winner else "Unknown"

    push_notification(
        db,
        winner_user_id,
        f"Auction Won — {group.name}",
        f"You won Month {auction.month} payout of Rs.{payout:,.0f}.",
        category="auction",
        link=f"/group/{group.id}",
    )
    db.commit()

    if winner:
        send_auction_winner_notification(winner.phone, winner.name, group.name, payout)

    return {
        "auction_id": auction.id,
        "month": auction.month,
        "total_bids": len(bids),
        "random_draw": fallback_draw_used,
        "winner": {"user_id": winner_user_id, "name": winner_name},
        "money": {
            "winning_bid": winning_bid_amount,
            "commission_percent": group.commission_percent,
            "commission_amount": commission,
            "payout_to_winner": payout,
            "pool_before": auction.pool_snapshot,
            "pool_after": pool_after,
        },
    }


@router.post("/{group_id}/admin/auctions/{auction_id}/payout-proof")
async def upload_winner_payout_proof(
    group_id: int,
    auction_id: int,
    payout_ref: str = Form(...),
    screenshot: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Upload UTR / screenshot proof of payout sent to the auction winner."""
    group = require_group_leader(db, leader.id, group_id)
    auction = (
        db.query(Auction)
        .filter(Auction.id == auction_id, Auction.group_id == group_id)
        .first()
    )
    if not auction or auction.status != "closed" or not auction.winner_id:
        raise HTTPException(status_code=400, detail="No closed auction winner found")

    if not payout_ref.strip():
        raise HTTPException(status_code=400, detail="Payout transaction reference is required")

    if screenshot is not None and screenshot.filename:
        raw_bytes, _, ext = await read_and_validate_upload(screenshot, IMAGE_MIME_TYPES)
        upload_dir = get_upload_subdir("payouts")
        fname = f"payout_{group_id}_{auction_id}_{uuid.uuid4().hex[:8]}.{ext}"
        file_path = str(upload_dir / fname)
        with open(file_path, "wb") as handle:
            handle.write(raw_bytes)
        auction.payout_screenshot_path = file_path

    auction.payout_ref = payout_ref.strip()
    auction.payout_paid_at = datetime.now()

    winner = auction.winner or db.query(User).filter(User.id == auction.winner_id).first()
    winner_label = winner.name if winner else "Winner"
    notify_group_members(
        db,
        group.id,
        f"Payout Proof Uploaded — {group.name}",
        f"Month {auction.month} payout to {winner_label} confirmed (UTR: {auction.payout_ref}).",
        category="payout",
        link=f"/group/{group.id}",
        exclude_user_id=leader.id,
    )
    db.commit()
    return {"message": "Payout proof saved and shared with group!", "payout_ref": auction.payout_ref}


@router.get("/{group_id}/admin/bids")
def view_all_bids(
    group_id: int,
    db: Session = Depends(get_db),
    leader: User = Depends(get_current_user),
):
    """LEADER ONLY — Inspect ranked live bids for the current auction."""
    group = require_group_leader(db, leader.id, group_id)
    current_month = date.today().month

    auction = (
        db.query(Auction)
        .filter(Auction.group_id == group_id, Auction.status == "open")
        .first()
        or db.query(Auction)
        .filter(Auction.group_id == group_id, Auction.month == current_month)
        .first()
    )
    if not auction:
        raise HTTPException(status_code=404, detail="No auction found for current month")

    bids = (
        db.query(Bid)
        .filter(Bid.auction_id == auction.id)
        .order_by(Bid.amount.asc(), Bid.submitted_at.asc(), Bid.id.asc())
        .all()
    )
    ranked = []
    for rank, bid in enumerate(bids, start=1):
        commission = round(bid.amount * group.commission_percent / 100, 2)
        payout = round(bid.amount - commission, 2)
        ranked.append(
            {
                "rank": rank,
                "bid_id": bid.id,
                "user_id": bid.user_id,
                "name": bid.user.name,
                "phone": bid.user.phone,
                "bid_amount": bid.amount,
                "if_wins": {"commission": commission, "payout_to_them": payout},
                "is_current_winner": rank == 1,
                "submitted_at": bid.submitted_at,
            }
        )

    return {
        "auction_id": auction.id,
        "month": auction.month,
        "status": auction.status,
        "pool_snapshot": auction.pool_snapshot,
        "total_bids": len(bids),
        "bids": ranked,
    }
