"""Monthly payment submission, late fees, 3-day reminders, personal passbook, and leader approval routes."""

import calendar
from datetime import date, datetime, timedelta
import os
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from database import get_db
from dependencies import (
    get_group_or_404,
    require_approved_member,
    require_group_leader,
    require_member_user,
)
from models import Auction, ChitGroup, Contribution, Membership, User
from schemas import (
    ContributionResponse,
    ContributionReviewRequest,
    MemberPassbookResponse,
    PassbookContributionItem,
    PassbookPayoutItem,
    PaymentReminderResponse,
)
from services.activity_service import push_notification
from services.chit_service import parse_schedule
from utils.security import IMAGE_MIME_TYPES, read_and_validate_upload
from utils.storage import get_upload_subdir

router = APIRouter()


def _clamped_due_date(year: int, month: int, due_day: int) -> date:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(max(1, due_day), last_day))


def _resolve_cycle_due(group: ChitGroup, ref_date: date) -> tuple[int, float, date] | None:
    """Return (cycle_month, amount, due_date) if an upcoming due date is 0..3 days from ref_date."""
    schedule_map = {item.month: item for item in parse_schedule(group)}

    next_year = ref_date.year + (1 if ref_date.month == 12 else 0)
    next_month = 1 if ref_date.month == 12 else ref_date.month + 1
    candidates = [
        (ref_date.year, ref_date.month),
        (next_year, next_month),
    ]

    for year, month in candidates:
        row = schedule_map.get(month)
        due_day = row.due_day if row else 5
        amount = row.amount if row else group.monthly_contribution
        due_dt = _clamped_due_date(year, month, due_day)
        days_left = (due_dt - ref_date).days
        if 0 <= days_left <= 3:
            return month, amount, due_dt
    return None


def _compute_late_fee(group: ChitGroup, month: int, ref_date: date) -> float:
    if not group.late_fee_amount or group.late_fee_amount <= 0:
        return 0.0
    schedule_map = {item.month: item for item in parse_schedule(group)}
    due_day = schedule_map[month].due_day if month in schedule_map else 5
    due_dt = _clamped_due_date(ref_date.year, ref_date.month, due_day)
    grace_cutoff = due_dt + timedelta(days=group.grace_days or 0)
    if ref_date > grace_cutoff and month == ref_date.month:
        return round(group.late_fee_amount, 2)
    return 0.0


@router.get("/my/reminders", response_model=List[PaymentReminderResponse])
def get_my_payment_reminders(
    reference_date: Optional[date] = Query(default=None, description="Optional override date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
    member: User = Depends(require_member_user),
):
    """Return unpaid monthly chit reminders when today is within 3 days before a group's due day."""
    today = reference_date or date.today()
    memberships = (
        db.query(Membership)
        .filter(Membership.user_id == member.id, Membership.status == "approved")
        .all()
    )

    reminders: List[PaymentReminderResponse] = []
    for membership in memberships:
        group = membership.group
        if not group or group.status != "active":
            continue

        cycle = _resolve_cycle_due(group, today)
        if not cycle:
            continue
        cycle_month, due_amount, due_dt = cycle

        already_submitted = (
            db.query(Contribution)
            .filter(
                Contribution.user_id == member.id,
                Contribution.group_id == group.id,
                Contribution.month == cycle_month,
                Contribution.status.in_(["verified", "pending"]),
            )
            .first()
        )
        if already_submitted:
            continue

        reminders.append(
            PaymentReminderResponse(
                group_id=group.id,
                group_name=group.name,
                group_code=group.group_code,
                month=cycle_month,
                amount=due_amount,
                due_date=datetime(due_dt.year, due_dt.month, due_dt.day),
                days_remaining=(due_dt - today).days,
            )
        )

    reminders.sort(key=lambda item: (item.days_remaining, item.group_id))
    return reminders


@router.get("/my/passbook", response_model=MemberPassbookResponse)
def get_my_passbook(
    db: Session = Depends(get_db),
    member: User = Depends(require_member_user),
):
    """Return unified contribution receipts and auction payout wins across all groups."""
    contribs = (
        db.query(Contribution)
        .filter(Contribution.user_id == member.id)
        .order_by(Contribution.created_at.desc(), Contribution.id.desc())
        .all()
    )
    payouts_rows = (
        db.query(Auction)
        .filter(Auction.winner_id == member.id, Auction.status == "closed")
        .order_by(Auction.closed_at.desc(), Auction.id.desc())
        .all()
    )

    total_contributed = 0.0
    total_late_fees = 0.0
    contrib_items: List[PassbookContributionItem] = []

    for c in contribs:
        group = c.group or db.query(ChitGroup).filter(ChitGroup.id == c.group_id).first()
        fee = c.late_fee or 0.0
        if c.status == "verified":
            total_contributed += c.amount
            total_late_fees += fee
        contrib_items.append(
            PassbookContributionItem(
                id=c.id,
                group_id=c.group_id,
                group_name=group.name if group else f"Group #{c.group_id}",
                group_code=group.group_code if group else None,
                month=c.month,
                amount=c.amount,
                late_fee=fee,
                status=c.status,
                upi_ref=c.upi_ref,
                leader_remarks=c.leader_remarks,
                has_screenshot=bool(c.screenshot_path),
                paid_at=c.paid_at,
                created_at=c.created_at,
            )
        )

    total_winnings = 0.0
    payout_items: List[PassbookPayoutItem] = []
    for auction in payouts_rows:
        group = auction.group or db.query(ChitGroup).filter(ChitGroup.id == auction.group_id).first()
        payout_val = auction.payout_to_winner or 0.0
        total_winnings += payout_val
        payout_items.append(
            PassbookPayoutItem(
                auction_id=auction.id,
                group_id=auction.group_id,
                group_name=group.name if group else f"Group #{auction.group_id}",
                group_code=group.group_code if group else None,
                month=auction.month,
                winning_bid=auction.winning_bid or 0.0,
                commission_amount=auction.commission_amount or 0.0,
                payout_to_winner=payout_val,
                payout_ref=auction.payout_ref,
                has_payout_proof=bool(auction.payout_screenshot_path or auction.payout_ref),
                has_payout_screenshot=bool(auction.payout_screenshot_path),
                payout_paid_at=auction.payout_paid_at,
                closed_at=auction.closed_at,
            )
        )

    net_balance = round(total_winnings - (total_contributed + total_late_fees), 2)
    return MemberPassbookResponse(
        total_contributed=round(total_contributed, 2),
        total_late_fees=round(total_late_fees, 2),
        total_winnings=round(total_winnings, 2),
        net_balance=net_balance,
        contributions=contrib_items,
        payouts=payout_items,
    )


@router.post("/submit", response_model=ContributionResponse)
async def submit_contribution(
    group_id: int = Form(...),
    month: int = Form(...),
    upi_ref: str = Form(...),
    screenshot: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    payer: User = Depends(require_member_user),
):
    """
    Submit monthly contribution payment proof.
    - Group Leaders paying their own group are auto-verified without screenshot approval.
    - Regular members attach a payment screenshot reviewed by the Group Leader.
    """
    group = get_group_or_404(db, group_id)
    if group.status != "active":
        raise HTTPException(status_code=400, detail=f"Group is currently {group.status}")

    membership = require_approved_member(db, payer.id, group_id)

    duplicate = (
        db.query(Contribution)
        .filter(
            Contribution.user_id == payer.id,
            Contribution.group_id == group_id,
            Contribution.month == month,
            Contribution.status.in_(["verified", "pending"]),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=400,
            detail=f"You already submitted a contribution for month {month} (status: {duplicate.status})",
        )

    is_leader = (group.organizer_id == payer.id) or (membership.role == "leader")
    has_file = screenshot is not None and bool(screenshot.filename)
    if not is_leader and not has_file:
        raise HTTPException(status_code=400, detail="Payment screenshot is required")

    screenshot_path = None
    if has_file:
        raw_bytes, _, ext = await read_and_validate_upload(screenshot, IMAGE_MIME_TYPES)
        upload_dir = get_upload_subdir("screenshots")
        fname = f"{payer.id}_{group_id}_{month}_{uuid.uuid4().hex[:8]}.{ext}"
        screenshot_path = str(upload_dir / fname)
        with open(screenshot_path, "wb") as handle:
            handle.write(raw_bytes)

    amount = group.monthly_contribution
    late_fee = 0.0 if is_leader else _compute_late_fee(group, month, date.today())
    total_credit = round(amount + late_fee, 2)
    now = datetime.now()

    contribution = Contribution(
        user_id=payer.id,
        group_id=group_id,
        month=month,
        amount=amount,
        late_fee=late_fee,
        upi_ref=upi_ref.strip(),
        screenshot_path=screenshot_path,
        status="verified" if is_leader else "pending",
        verified_by=payer.id if is_leader else None,
        leader_remarks="Auto-verified (Group Leader)" if is_leader else None,
        paid_at=now if is_leader else None,
        created_at=now,
    )
    db.add(contribution)

    if is_leader:
        group.pool_balance += total_credit
        group.total_collected += total_credit
        membership.total_contributed += total_credit
    else:
        push_notification(
            db,
            group.organizer_id,
            f"Payment Submitted — {group.name}",
            f"{payer.name} uploaded Month {month} proof.",
            category="payment",
            link=f"/group/{group.id}/leader",
        )

    db.commit()
    db.refresh(contribution)
    return contribution


@router.post("/{contribution_id}/approve", response_model=ContributionResponse)
def approve_contribution(
    contribution_id: int,
    payload: ContributionReviewRequest = ContributionReviewRequest(),
    db: Session = Depends(get_db),
    leader: User = Depends(require_member_user),
):
    """LEADER ONLY — Approve a member's payment screenshot and credit the group pool."""
    contribution = db.query(Contribution).filter(Contribution.id == contribution_id).first()
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    group = require_group_leader(db, leader.id, contribution.group_id)
    if group.status != "active":
        raise HTTPException(status_code=400, detail=f"Group is currently {group.status}")
    if contribution.status == "verified":
        raise HTTPException(status_code=400, detail="Contribution is already verified")

    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == contribution.user_id,
            Membership.group_id == contribution.group_id,
            Membership.status == "approved",
        )
        .first()
    )

    contribution.status = "verified"
    contribution.verified_by = leader.id
    contribution.leader_remarks = payload.remarks or "Verified and approved by Group Leader"
    contribution.paid_at = datetime.now()

    total_credit = round(contribution.amount + (contribution.late_fee or 0.0), 2)
    group.pool_balance += total_credit
    group.total_collected += total_credit
    if membership:
        membership.total_contributed += total_credit

    push_notification(
        db,
        contribution.user_id,
        f"Payment Approved — {group.name}",
        f"Month {contribution.month} payment approved.",
        category="payment",
        link="/passbook",
    )
    db.commit()
    db.refresh(contribution)
    return contribution


@router.post("/{contribution_id}/reject", response_model=ContributionResponse)
def reject_contribution(
    contribution_id: int,
    payload: ContributionReviewRequest = ContributionReviewRequest(),
    db: Session = Depends(get_db),
    leader: User = Depends(require_member_user),
):
    """LEADER ONLY — Reject a pending payment screenshot."""
    contribution = db.query(Contribution).filter(Contribution.id == contribution_id).first()
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    group = require_group_leader(db, leader.id, contribution.group_id)
    if contribution.status == "verified":
        raise HTTPException(status_code=400, detail="Cannot reject an already verified contribution")

    contribution.status = "rejected"
    contribution.verified_by = leader.id
    contribution.leader_remarks = payload.remarks or "Rejected by Group Leader. Please upload a valid payment proof."

    push_notification(
        db,
        contribution.user_id,
        f"Payment Rejected — {group.name}",
        contribution.leader_remarks,
        category="payment",
        link=f"/payment/{group.id}",
    )
    db.commit()
    db.refresh(contribution)
    return contribution


@router.get("/{contribution_id}/screenshot")
def get_contribution_screenshot(
    contribution_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Serve a payment screenshot strictly to its payer or the Group Leader."""
    contribution = db.query(Contribution).filter(Contribution.id == contribution_id).first()
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    group = get_group_or_404(db, contribution.group_id)
    if contribution.user_id != requester.id and group.organizer_id != requester.id:
        raise HTTPException(status_code=403, detail="Unauthorized to view this payment screenshot")

    if not contribution.screenshot_path or not os.path.exists(contribution.screenshot_path):
        raise HTTPException(status_code=404, detail="Screenshot file not found")

    return FileResponse(
        contribution.screenshot_path,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/history/{user_id}", response_model=List[ContributionResponse])
def get_history(
    user_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Return the authenticated member's own contribution history."""
    if requester.id != user_id:
        raise HTTPException(status_code=403, detail="You can only view your own contribution history")
    return (
        db.query(Contribution)
        .filter(Contribution.user_id == user_id)
        .order_by(Contribution.month.desc())
        .all()
    )


@router.get("/{group_id}/{month}", response_model=List[ContributionResponse])
def get_for_month(
    group_id: int,
    month: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Return monthly contribution statuses for approved members of a group."""
    require_approved_member(db, requester.id, group_id)
    return (
        db.query(Contribution)
        .filter(Contribution.group_id == group_id, Contribution.month == month)
        .all()
    )
