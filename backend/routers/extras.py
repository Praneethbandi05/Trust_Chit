"""Member announcements, support disputes, and unified in-app notification endpoints."""

from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_current_user, require_member_user
from models import Announcement, ChitGroup, Notification, SupportTicket, User
from schemas import (
    AnnouncementResponse,
    NotificationResponse,
    SupportTicketCreate,
    SupportTicketResponse,
)
from services.activity_service import push_notification

router = APIRouter()


@router.get("/announcements", response_model=List[AnnouncementResponse])
def list_active_announcements(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Return active platform announcements."""
    return (
        db.query(Announcement)
        .filter(Announcement.is_active == True)
        .order_by(Announcement.created_at.desc(), Announcement.id.desc())
        .all()
    )


@router.post("/tickets", response_model=SupportTicketResponse)
def create_support_ticket(
    payload: SupportTicketCreate,
    db: Session = Depends(get_db),
    member: User = Depends(require_member_user),
):
    """Allow a member to raise a support or dispute ticket to Platform Admin."""
    if not payload.subject.strip() or not payload.description.strip():
        raise HTTPException(status_code=400, detail="Subject and description are required")

    group = None
    if payload.group_id:
        group = db.query(ChitGroup).filter(ChitGroup.id == payload.group_id).first()
        if not group:
            raise HTTPException(status_code=404, detail="Selected group not found")

    now = datetime.now()
    ticket = SupportTicket(
        user_id=member.id,
        group_id=group.id if group else None,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        category=payload.category or "payment_dispute",
        status="open",
        created_at=now,
        updated_at=now,
    )
    db.add(ticket)
    db.flush()

    admins = db.query(User).filter(User.is_admin == True).all()
    for admin_user in admins:
        push_notification(
            db,
            admin_user.id,
            "New Support Ticket",
            f"{member.name}: {ticket.subject}",
            category="ticket",
            link="/admin",
        )

    db.commit()
    db.refresh(ticket)
    return SupportTicketResponse(
        id=ticket.id,
        user_id=ticket.user_id,
        user_name=member.name,
        group_id=ticket.group_id,
        group_name=group.name if group else None,
        subject=ticket.subject,
        description=ticket.description,
        category=ticket.category,
        status=ticket.status,
        admin_response=ticket.admin_response,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
    )


@router.get("/tickets/my", response_model=List[SupportTicketResponse])
def my_tickets(
    db: Session = Depends(get_db),
    member: User = Depends(require_member_user),
):
    """Return support tickets created by the authenticated user."""
    tickets = (
        db.query(SupportTicket)
        .filter(SupportTicket.user_id == member.id)
        .order_by(SupportTicket.created_at.desc(), SupportTicket.id.desc())
        .all()
    )
    return [
        SupportTicketResponse(
            id=t.id,
            user_id=t.user_id,
            user_name=member.name,
            group_id=t.group_id,
            group_name=t.group.name if t.group else None,
            subject=t.subject,
            description=t.description,
            category=t.category,
            status=t.status,
            admin_response=t.admin_response,
            created_at=t.created_at,
            updated_at=t.updated_at,
        )
        for t in tickets
    ]


@router.get("/notifications")
def list_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return recent in-app notifications and unread count for the bell center."""
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(40)
        .all()
    )
    unread = sum(1 for item in rows if not item.is_read)
    return {
        "unread_count": unread,
        "notifications": [NotificationResponse.model_validate(item) for item in rows],
    }


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark a single notification as read."""
    item = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Notification not found")
    item.is_read = True
    db.commit()
    return {"message": "Marked read"}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark all unread notifications as read."""
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False,
    ).update({"is_read": True})
    db.commit()
    return {"message": "All notifications marked read"}
