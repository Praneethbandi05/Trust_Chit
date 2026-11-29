"""Helpers for recording Platform Admin audit trails and dispatching in-app notifications."""

from datetime import datetime
from typing import Iterable, Optional

from sqlalchemy.orm import Session

from models import AuditLog, Membership, Notification, User


def record_audit_log(
    db: Session,
    actor: Optional[User],
    action: str,
    target_type: str,
    target_id: Optional[int] = None,
    target_label: Optional[str] = None,
    details: Optional[str] = None,
) -> None:
    """Append an audit trail entry within the current transaction."""
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            actor_name=actor.name if actor else "System",
            action=action,
            target_type=target_type,
            target_id=target_id,
            target_label=target_label,
            details=details,
            created_at=datetime.now(),
        )
    )


def push_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    category: str = "general",
    link: Optional[str] = None,
) -> None:
    """Queue an in-app notification for a single user."""
    db.add(
        Notification(
            user_id=user_id,
            title=title,
            message=message,
            category=category,
            link=link,
            is_read=False,
            created_at=datetime.now(),
        )
    )


def notify_users(
    db: Session,
    user_ids: Iterable[int],
    title: str,
    message: str,
    category: str = "general",
    link: Optional[str] = None,
) -> None:
    """Broadcast an in-app notification to multiple user IDs."""
    for uid in dict.fromkeys(user_ids):
        push_notification(db, uid, title, message, category=category, link=link)


def notify_group_members(
    db: Session,
    group_id: int,
    title: str,
    message: str,
    category: str = "notice",
    link: Optional[str] = None,
    exclude_user_id: Optional[int] = None,
) -> None:
    """Notify all approved members in a chit group."""
    memberships = (
        db.query(Membership)
        .filter(Membership.group_id == group_id, Membership.status == "approved")
        .all()
    )
    recipient_ids = [
        m.user_id
        for m in memberships
        if exclude_user_id is None or m.user_id != exclude_user_id
    ]
    notify_users(db, recipient_ids, title, message, category=category, link=link)
