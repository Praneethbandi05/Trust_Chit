"""User profile retrieval, settings update, and Admin account hold / password management routes."""

import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_current_user, require_admin
from models import User
from schemas import AdminHoldUserRequest, AdminResetPasswordRequest, UserResponse, UserUpdate
from services.activity_service import push_notification, record_audit_log
from services.chit_service import serialize_user
from utils.phone import clean_phone_number
from utils.security import hash_password

router = APIRouter()


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Fetch a registered user's profile summary."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return serialize_user(user)


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    update: UserUpdate,
    db: Session = Depends(get_db),
    requester: User = Depends(get_current_user),
):
    """
    Update profile settings.
    - Regular users may only update their own UPI ID.
    - Platform Admins may update name, mobile number, address, and UPI ID for any user.
    """
    if requester.id != user_id and not requester.is_admin:
        raise HTTPException(status_code=403, detail="Cannot update another user's profile")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if requester.is_admin:
        if update.name is not None and update.name.strip():
            user.name = update.name.strip()
        if update.address is not None and update.address.strip():
            user.address = update.address.strip()
        if update.phone is not None and update.phone.strip():
            digits = re.sub(r"\D", "", update.phone)
            if len(digits) < 10:
                raise HTTPException(status_code=400, detail="Enter a valid 10-digit mobile number")
            canonical_phone = clean_phone_number(update.phone)
            conflict = (
                db.query(User)
                .filter(User.phone == canonical_phone, User.id != user.id)
                .first()
            )
            if conflict:
                raise HTTPException(status_code=400, detail="Mobile number is already assigned to another user")
            user.phone = canonical_phone

    if update.upi_id is not None:
        user.upi_id = update.upi_id.strip() or None

    if requester.is_admin:
        record_audit_log(
            db,
            requester,
            "USER_PROFILE_EDIT",
            "user",
            user.id,
            f"{user.name} (@{user.username})",
            "Profile updated",
        )

    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.post("/{user_id}/hold", response_model=UserResponse)
def set_user_hold(
    user_id: int,
    payload: AdminHoldUserRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Place a user account on temporary/permanent hold or release it back to active."""
    hold_type = (payload.hold_type or "").strip().lower()
    if hold_type not in ("active", "temporary", "permanent"):
        raise HTTPException(status_code=400, detail="hold_type must be active, temporary, or permanent")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == admin.id or target.is_admin:
        raise HTTPException(status_code=400, detail="Cannot place hold on an Admin account")

    if hold_type == "active":
        target.account_status = "active"
        target.hold_until = None
        target.hold_reason = None
    elif hold_type == "temporary":
        target.account_status = "temporary"
        target.hold_until = payload.hold_until
        target.hold_reason = (payload.reason or "").strip() or None
    else:
        target.account_status = "permanent"
        target.hold_until = None
        target.hold_reason = (payload.reason or "").strip() or None

    record_audit_log(
        db,
        admin,
        "USER_HOLD_UPDATE",
        "user",
        target.id,
        f"{target.name} (@{target.username})",
        f"Status={target.account_status}" + (f" ({target.hold_reason})" if target.hold_reason else ""),
    )
    db.commit()
    db.refresh(target)
    return serialize_user(target)


@router.post("/{user_id}/password")
def admin_reset_password(
    user_id: int,
    payload: AdminResetPasswordRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """ADMIN ONLY — Update a user account's password."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    target.password_hash = hash_password(payload.new_password)
    record_audit_log(
        db,
        admin,
        "USER_PASSWORD_RESET",
        "user",
        target.id,
        f"{target.name} (@{target.username})",
        "Password reset by Admin",
    )
    push_notification(
        db,
        target.id,
        "Password Updated",
        "Your account password was updated by Platform Admin.",
        category="account",
        link="/profile",
    )
    db.commit()
    return {"message": f"Password updated for {target.name}"}
