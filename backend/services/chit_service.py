"""Shared domain services for user lookup, group formatting, schedules, and KYC vaults."""

from datetime import datetime
import json
import random
from typing import List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from models import Auction, Bid, ChitGroup, Contribution, GroupNotice, Membership, SupportTicket, User, UserDocument
from schemas import AdminAuctionDateSummary, GroupResponse, MonthlyPayDetail, UserResponse
from services.activity_service import push_notification, record_audit_log
from utils.migrations import build_default_schedule
from utils.phone import phone_lookup_candidates

KYC_DOC_TYPES = ("aadhaar", "pan", "profile_pic")

_AREA_STOPWORDS = {
    "road", "street", "colony", "nagar", "india", "near", "opp", "opposite",
    "plot", "flat", "phase", "sector", "block", "lane", "cross", "main",
    "the", "and", "for", "area", "city", "dist", "district", "state", "town",
}


def enforce_account_active(db: Session, user: User) -> None:
    """Reject temporary/permanent held accounts and auto-release expired temporary holds."""
    status = user.account_status or "active"
    if status == "active":
        return

    if status == "temporary":
        if user.hold_until and datetime.now() >= user.hold_until:
            user.account_status = "active"
            user.hold_until = None
            user.hold_reason = None
            db.commit()
            return
        until_text = f" until {user.hold_until.strftime('%d %b %Y %I:%M %p')}" if user.hold_until else ""
        reason_text = f" ({user.hold_reason})" if user.hold_reason else ""
        raise HTTPException(status_code=403, detail=f"Account temporarily on hold{until_text}{reason_text}")

    if status == "permanent":
        reason_text = f" ({user.hold_reason})" if user.hold_reason else ""
        raise HTTPException(status_code=403, detail=f"Account permanently held{reason_text}")


def serialize_user(user: User) -> UserResponse:
    """Convert a User ORM instance into a safe public/authenticated UserResponse."""
    return UserResponse(
        id=user.id,
        name=user.name,
        username=user.username,
        phone=user.phone,
        address=user.address,
        has_profile_pic=bool(user.profile_pic_path),
        upi_id=user.upi_id,
        is_admin=bool(user.is_admin),
        is_verified=bool(user.is_verified),
        admin_verification_status=user.admin_verification_status or "not_submitted",
        admin_remarks=user.admin_remarks,
        account_status=user.account_status or "active",
        hold_until=user.hold_until,
        hold_reason=user.hold_reason,
        created_at=user.created_at,
    )


def find_user_by_phone(db: Session, raw_phone: str) -> Optional[User]:
    """Find an existing user by normalized or legacy phone formats."""
    for candidate in phone_lookup_candidates(raw_phone):
        user = db.query(User).filter(User.phone == candidate).first()
        if user:
            return user
    return None


def find_user_by_identifier(db: Session, raw_identifier: str) -> Optional[User]:
    """Find an existing user by username (with or without @) or mobile number."""
    cleaned = (raw_identifier or "").strip()
    if not cleaned:
        return None

    username_candidate = cleaned.lstrip("@").lower()
    user = db.query(User).filter(User.username == username_candidate).first()
    if user:
        return user

    digits_only = "".join(ch for ch in cleaned if ch.isdigit())
    if len(digits_only) >= 10:
        return find_user_by_phone(db, digits_only)
    return None


def parse_schedule(group: ChitGroup) -> List[MonthlyPayDetail]:
    """Deserialize monthly schedule JSON or synthesize a default schedule."""
    if group.monthly_schedule:
        try:
            raw = json.loads(group.monthly_schedule)
            return [MonthlyPayDetail(**item) for item in raw]
        except Exception:
            pass
    return [MonthlyPayDetail(**item) for item in build_default_schedule(group.monthly_contribution, group.duration)]


def _area_tokens(text_val: Optional[str]) -> set[str]:
    if not text_val:
        return set()
    normalized = "".join(ch.lower() if ch.isalnum() else " " for ch in text_val)
    return {tok for tok in normalized.split() if len(tok) >= 3 and tok not in _AREA_STOPWORDS}


def matches_area(user_address: Optional[str], group_area: Optional[str]) -> bool:
    """Return True when a user's registration location shares meaningful tokens with group area."""
    u_tokens = _area_tokens(user_address)
    g_tokens = _area_tokens(group_area)
    return bool(u_tokens and g_tokens and (u_tokens & g_tokens))


def build_auction_overview_list(db: Session, group_id: int) -> List[AdminAuctionDateSummary]:
    """Return auction schedule, winner name, winning bid, and payout summary for a group."""
    auctions = (
        db.query(Auction)
        .filter(Auction.group_id == group_id)
        .order_by(Auction.month.asc())
        .all()
    )
    summaries: List[AdminAuctionDateSummary] = []
    for auction in auctions:
        winner_name = None
        if auction.winner_id:
            winner = auction.winner or db.query(User).filter(User.id == auction.winner_id).first()
            winner_name = winner.name if winner else f"Member #{auction.winner_id}"
        summaries.append(
            AdminAuctionDateSummary(
                month=auction.month,
                status=auction.status,
                winner_name=winner_name,
                winning_bid=auction.winning_bid,
                payout_to_winner=auction.payout_to_winner,
                scheduled_date=auction.scheduled_date,
                opened_at=auction.opened_at,
                closed_at=auction.closed_at,
            )
        )
    return summaries


def build_group_response(db: Session, group: ChitGroup, viewer: Optional[User] = None) -> GroupResponse:
    """Serialize a ChitGroup while masking private payment/pool fields from Admin viewers."""
    member_count = (
        db.query(Membership)
        .filter(Membership.group_id == group.id, Membership.status == "approved")
        .count()
    )

    my_status = None
    if viewer:
        membership = (
            db.query(Membership)
            .filter(Membership.user_id == viewer.id, Membership.group_id == group.id)
            .first()
        )
        if membership:
            my_status = membership.status

    organizer = group.organizer or db.query(User).filter(User.id == group.organizer_id).first()
    is_admin_viewer = bool(viewer and viewer.is_admin)

    return GroupResponse(
        id=group.id,
        name=group.name,
        organizer_id=group.organizer_id,
        leader_name=organizer.name if organizer else None,
        leader_mobile=group.leader_mobile or (organizer.phone if organizer else None),
        organizer_upi=None if is_admin_viewer else group.organizer_upi,
        group_code=group.group_code,
        area=group.area,
        description=group.description,
        monthly_schedule=parse_schedule(group),
        auction_summary=build_auction_overview_list(db, group.id),
        monthly_contribution=group.monthly_contribution,
        duration=group.duration,
        commission_percent=group.commission_percent,
        min_bid_amount=group.min_bid_amount,
        bid_step=group.bid_step or 1.0,
        late_fee_amount=group.late_fee_amount or 0.0,
        grace_days=group.grace_days or 0,
        pool_balance=0.0 if is_admin_viewer else group.pool_balance,
        total_collected=0.0 if is_admin_viewer else group.total_collected,
        total_paid_out=0.0 if is_admin_viewer else group.total_paid_out,
        total_commission_earned=0.0 if is_admin_viewer else group.total_commission_earned,
        status=group.status,
        created_at=group.created_at,
        member_count=member_count,
        my_membership_status=my_status,
        matches_user_area=matches_area(viewer.address if viewer else None, group.area),
    )


def get_user_kyc_documents(db: Session, user_id: int) -> List[UserDocument]:
    """Return all KYC documents stored in a user's Profile Vault."""
    return (
        db.query(UserDocument)
        .filter(UserDocument.user_id == user_id, UserDocument.doc_type.in_(KYC_DOC_TYPES))
        .all()
    )


def require_complete_vault(db: Session, user_id: int) -> List[UserDocument]:
    """Ensure aadhaar, pan, and profile_pic are all uploaded before joining/verifying."""
    docs = get_user_kyc_documents(db, user_id)
    present = {doc.doc_type for doc in docs}
    missing = [doc_type for doc_type in KYC_DOC_TYPES if doc_type not in present]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Please complete your Profile Document Vault first (missing: {', '.join(missing)})",
        )
    return docs


def generate_unique_group_code(db: Session, leader_name: str) -> str:
    """Create a unique 2-letter + 5-digit Group ID code."""
    initials = leader_name.strip()[:2].upper().ljust(2, "X")
    while True:
        code = f"{initials}{''.join(str(random.randint(0, 9)) for _ in range(5))}"
        if not db.query(ChitGroup).filter(ChitGroup.group_code == code).first():
            return code


def create_or_submit_join_request(db: Session, group: ChitGroup, requester: User) -> dict:
    """Share Profile Vault documents to join a group or accept an outstanding leader invite."""
    if group.status != "active":
        raise HTTPException(status_code=400, detail="Group is not active")

    require_complete_vault(db, requester.id)

    approved_count = (
        db.query(Membership)
        .filter(Membership.group_id == group.id, Membership.status == "approved")
        .count()
    )
    if approved_count >= group.duration:
        raise HTTPException(status_code=400, detail=f"Group is full ({group.duration} members max)")

    existing = (
        db.query(Membership)
        .filter(Membership.user_id == requester.id, Membership.group_id == group.id)
        .first()
    )
    if existing:
        if existing.status == "pending":
            raise HTTPException(status_code=400, detail="Join request already pending leader verification")
        if existing.status == "approved":
            raise HTTPException(status_code=400, detail="Already an active member of this group")

        was_invited = existing.status == "invited"
        existing.status = "pending"
        existing.docs_shared = True
        existing.docs_shared_at = datetime.now()
        existing.verification_status = "pending"
        existing.verification_remarks = None
        existing.joined_at = datetime.now()
        push_notification(
            db,
            group.organizer_id,
            f"Join Request — {group.name}",
            f"{requester.name} shared documents for verification.",
            category="invite",
            link=f"/group/{group.id}/leader",
        )
        db.commit()
        return {
            "message": (
                "Invitation accepted & profile documents shared! Waiting for Group Leader verification."
                if was_invited
                else "Profile documents shared! Join request sent to Group Leader for verification."
            ),
            "group_id": group.id,
            "group_name": group.name,
            "leader_id": group.organizer_id,
        }

    db.add(
        Membership(
            user_id=requester.id,
            group_id=group.id,
            role="member",
            status="pending",
            docs_shared=True,
            docs_shared_at=datetime.now(),
            verification_status="pending",
            total_contributed=0.0,
            joined_at=datetime.now(),
        )
    )
    push_notification(
        db,
        group.organizer_id,
        f"Join Request — {group.name}",
        f"{requester.name} shared documents for verification.",
        category="invite",
        link=f"/group/{group.id}/leader",
    )
    db.commit()
    return {
        "message": "Profile documents shared! Join request sent to Group Leader for verification.",
        "group_id": group.id,
        "group_name": group.name,
        "leader_id": group.organizer_id,
    }


def permanently_delete_group(db: Session, group: ChitGroup, actor: User) -> str:
    """Delete a chit group and all associated auctions, bids, contributions, memberships, and notices."""
    group_id = group.id
    group_name = group.name
    group_code = group.group_code

    auction_ids = [a.id for a in db.query(Auction).filter(Auction.group_id == group_id).all()]
    if auction_ids:
        db.query(Bid).filter(Bid.auction_id.in_(auction_ids)).delete(synchronize_session=False)
        db.query(Auction).filter(Auction.group_id == group_id).delete(synchronize_session=False)

    db.query(SupportTicket).filter(SupportTicket.group_id == group_id).update(
        {SupportTicket.group_id: None}, synchronize_session=False
    )
    db.query(GroupNotice).filter(GroupNotice.group_id == group_id).delete(synchronize_session=False)
    db.query(Contribution).filter(Contribution.group_id == group_id).delete(synchronize_session=False)
    db.query(Membership).filter(Membership.group_id == group_id).delete(synchronize_session=False)
    record_audit_log(db, actor, "GROUP_DELETED", "group", group_id, f"{group_name} ({group_code})")
    db.delete(group)
    db.commit()
    return group_name
