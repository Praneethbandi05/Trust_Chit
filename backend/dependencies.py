"""Reusable FastAPI authentication and authorization dependencies."""

from fastapi import Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import ChitGroup, Membership, User
from services.chit_service import enforce_account_active
from utils.jwt import verify_token


def get_current_user(
    user_id: int = Depends(verify_token),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the authenticated User row, enforce hold state, or raise HTTP 404/403."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    enforce_account_active(db, user)
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the authenticated caller has Platform Admin privileges."""
    if not current_user.is_admin:
        raise HTTPException(status_code=403, detail="Platform Admin access required")
    return current_user


def require_member_user(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the caller is a non-admin member/leader (Admin is restricted to oversight)."""
    if current_user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Platform Admin cannot participate in group transactions or memberships",
        )
    return current_user


def get_group_or_404(db: Session, group_id: int) -> ChitGroup:
    """Fetch a ChitGroup by ID or raise HTTP 404."""
    group = db.query(ChitGroup).filter(ChitGroup.id == group_id).first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    return group


def require_group_leader(db: Session, user_id: int, group_id: int) -> ChitGroup:
    """Verify the user is the leader of the target group and return the group."""
    group = get_group_or_404(db, group_id)
    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.group_id == group_id,
            Membership.role == "leader",
        )
        .first()
    )
    if not membership and group.organizer_id != user_id:
        raise HTTPException(status_code=403, detail="Only the group leader can do this")
    return group


def require_approved_member(db: Session, user_id: int, group_id: int) -> Membership:
    """Verify the user holds an approved membership (or leads the group)."""
    group = get_group_or_404(db, group_id)
    membership = (
        db.query(Membership)
        .filter(
            Membership.user_id == user_id,
            Membership.group_id == group_id,
            Membership.status == "approved",
        )
        .first()
    )
    if not membership and group.organizer_id != user_id:
        raise HTTPException(status_code=403, detail="Only approved group members can access this group")
    return membership
