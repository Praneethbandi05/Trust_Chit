"""Platform Admin audit logs, analytics dashboard, broadcast notices, and dispute tickets."""

from collections import Counter
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database import get_db
from dependencies import require_admin
from models import Announcement, AuditLog, ChitGroup, SupportTicket, User
from schemas import (
    AnnouncementCreate,
    AnnouncementResponse,
    AuditLogResponse,
    SupportTicketResponse,
    SupportTicketUpdate,
)
from services.activity_service import notify_users, push_notification, record_audit_log

router = APIRouter()


@router.get("/audit-logs", response_model=List[AuditLogResponse])
def list_audit_logs(
    q: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """ADMIN ONLY — Return recent governance and security audit entries."""
    query = db.query(AuditLog)
    if action and action.strip():
        query = query.filter(AuditLog.action == action.strip())
    rows = query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).all()

    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            r
            for r in rows
            if needle in (r.actor_name or "").lower()
            or needle in (r.action or "").lower()
            or needle in (r.target_label or "").lower()
            or needle in (r.details or "").lower()
        ]
    return rows[:limit]


@router.get("/analytics")
def get_admin_analytics(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """ADMIN ONLY — Structural platform KPIs and distribution metrics (no private member financial logs)."""
    users = db.query(User).filter(User.is_admin == False).all()
    groups = db.query(ChitGroup).all()
    open_tickets = db.query(SupportTicket).filter(SupportTicket.status != "resolved").count()

    area_counts = Counter((g.area or "Unspecified").strip() for g in groups)
    kyc_counts = Counter(u.admin_verification_status or "not_submitted" for u in users)
    group_status_counts = Counter(g.status or "active" for g in groups)

    return {
        "totals": {
            "total_users": len(users),
            "verified_users": sum(1 for u in users if u.is_verified),
            "pending_kyc": sum(1 for u in users if u.admin_verification_status == "pending"),
            "held_users": sum(1 for u in users if (u.account_status or "active") != "active"),
            "total_groups": len(groups),
            "active_groups": sum(1 for g in groups if g.status == "active"),
            "paused_groups": sum(1 for g in groups if g.status == "paused"),
            "archived_groups": sum(1 for g in groups if g.status == "archived"),
            "open_tickets": open_tickets,
        },
        "groups_by_area": [
            {"area": area, "count": count}
            for area, count in area_counts.most_common(10)
        ],
        "kyc_breakdown": [
            {"status": status, "count": count}
            for status, count in kyc_counts.items()
        ],
        "groups_by_status": [
            {"status": status, "count": count}
            for status, count in group_status_counts.items()
        ],
    }


@router.post("/announcements", response_model=AnnouncementResponse)
def create_announcement(
    payload: AnnouncementCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Publish a broadcast notice visible on user dashboards."""
    if not payload.title.strip() or not payload.message.strip():
        raise HTTPException(status_code=400, detail="Title and message are required")

    priority = payload.priority if payload.priority in ("normal", "important") else "normal"
    notice = Announcement(
        title=payload.title.strip(),
        message=payload.message.strip(),
        priority=priority,
        created_by=admin.id,
        is_active=True,
        created_at=datetime.now(),
    )
    db.add(notice)
    db.flush()

    member_ids = [u.id for u in db.query(User).filter(User.is_admin == False).all()]
    notify_users(db, member_ids, notice.title, notice.message[:140], category="notice", link="/dashboard")
    record_audit_log(db, admin, "ANNOUNCEMENT_POSTED", "announcement", notice.id, notice.title)
    db.commit()
    db.refresh(notice)
    return notice


@router.delete("/announcements/{announcement_id}")
def delete_announcement(
    announcement_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Remove a broadcast announcement."""
    notice = db.query(Announcement).filter(Announcement.id == announcement_id).first()
    if not notice:
        raise HTTPException(status_code=404, detail="Announcement not found")

    record_audit_log(db, admin, "ANNOUNCEMENT_DELETED", "announcement", notice.id, notice.title)
    db.delete(notice)
    db.commit()
    return {"message": "Announcement removed"}


@router.get("/tickets", response_model=List[SupportTicketResponse])
def admin_list_tickets(
    status_filter: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """ADMIN ONLY — List user disputes and support tickets."""
    query = db.query(SupportTicket)
    if status_filter in ("open", "in_review", "resolved"):
        query = query.filter(SupportTicket.status == status_filter)
    tickets = query.order_by(SupportTicket.created_at.desc(), SupportTicket.id.desc()).all()

    return [
        SupportTicketResponse(
            id=t.id,
            user_id=t.user_id,
            user_name=t.user.name if t.user else f"User #{t.user_id}",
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


@router.put("/tickets/{ticket_id}", response_model=SupportTicketResponse)
def admin_update_ticket(
    ticket_id: int,
    payload: SupportTicketUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Update status or post resolution response on a user ticket."""
    if payload.status not in ("open", "in_review", "resolved"):
        raise HTTPException(status_code=400, detail="Status must be open, in_review, or resolved")

    ticket = db.query(SupportTicket).filter(SupportTicket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    ticket.status = payload.status
    ticket.admin_response = (payload.admin_response or "").strip() or ticket.admin_response
    ticket.reviewed_by = admin.id
    ticket.updated_at = datetime.now()

    record_audit_log(
        db,
        admin,
        "TICKET_UPDATED",
        "ticket",
        ticket.id,
        ticket.subject,
        f"Status={ticket.status}",
    )
    push_notification(
        db,
        ticket.user_id,
        f"Ticket {ticket.status.replace('_', ' ').title()}",
        ticket.subject,
        category="ticket",
        link="/support",
    )
    db.commit()
    db.refresh(ticket)

    return SupportTicketResponse(
        id=ticket.id,
        user_id=ticket.user_id,
        user_name=ticket.user.name if ticket.user else f"User #{ticket.user_id}",
        group_id=ticket.group_id,
        group_name=ticket.group.name if ticket.group else None,
        subject=ticket.subject,
        description=ticket.description,
        category=ticket.category,
        status=ticket.status,
        admin_response=ticket.admin_response,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
    )
