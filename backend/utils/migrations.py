"""Idempotent SQLite schema migration and default admin bootstrap helpers."""

from datetime import datetime
import json
import re
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from config import ADMIN_DEFAULT_PASSWORD
from models import ChitGroup, Membership, User, UserDocument
from utils.security import hash_password

DEFAULT_AREAS = ["Hyderabad", "Vijayawada", "Guntur", "Visakhapatnam", "Bengaluru"]


def build_default_schedule(monthly_contribution: float, duration: int) -> list[dict]:
    """Generate a default month-by-month chit payment and auction schedule."""
    pool_value = round(monthly_contribution * duration, 2)
    return [
        {
            "month": month,
            "amount": monthly_contribution,
            "due_day": 5,
            "auction_day": 15,
            "expected_pool": pool_value,
            "notes": f"Month {month} regular installment",
        }
        for month in range(1, max(1, duration) + 1)
    ]


def _add_missing_columns(engine: Engine, table_name: str, columns: dict[str, str]) -> None:
    inspector = inspect(engine)
    if not inspector.has_table(table_name):
        return
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    with engine.begin() as conn:
        for col_name, col_ddl in columns.items():
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))


def _backfill_legacy_users(db: Session) -> list[User]:
    users = db.query(User).order_by(User.id.asc()).all()
    used_usernames = {u.username.lower() for u in users if u.username}
    default_user_hash = None
    admin_hash = None

    for idx, user in enumerate(users):
        changed = False
        is_admin_account = (user.phone == "9876543210") or (user.name.strip().lower() == "admin")

        if not user.username:
            slug = re.sub(r"[^a-z0-9]+", "", user.name.lower()) or "user"
            candidate = "admin" if (is_admin_account and "admin" not in used_usernames) else slug
            if candidate in used_usernames:
                candidate = f"{slug}{user.id}"
            used_usernames.add(candidate.lower())
            user.username = candidate
            changed = True

        if not user.password_hash:
            if is_admin_account:
                admin_hash = admin_hash or hash_password(ADMIN_DEFAULT_PASSWORD)
                user.password_hash = admin_hash
            else:
                default_user_hash = default_user_hash or hash_password("ChitFund@123")
                user.password_hash = default_user_hash
            changed = True

        if is_admin_account and not user.is_admin:
            user.is_admin = True
            user.is_verified = True
            user.admin_verification_status = "verified"
            changed = True

        if not user.address:
            user.address = DEFAULT_AREAS[idx % len(DEFAULT_AREAS)]
            changed = True

        if (not user.admin_verification_status or user.admin_verification_status == "not_submitted") and user.is_verified:
            user.admin_verification_status = "verified"
            changed = True

        if changed:
            db.add(user)

    db.flush()
    return users


def _ensure_default_admin(db: Session) -> None:
    if db.query(User).filter(User.is_admin == True).first():
        return

    existing_admin = db.query(User).filter(User.username == "admin").first()
    if existing_admin:
        existing_admin.is_admin = True
        existing_admin.is_verified = True
        existing_admin.admin_verification_status = "verified"
        if not existing_admin.password_hash:
            existing_admin.password_hash = hash_password(ADMIN_DEFAULT_PASSWORD)
        return

    db.add(
        User(
            name="Platform Admin",
            username="admin",
            password_hash=hash_password(ADMIN_DEFAULT_PASSWORD),
            phone="+919876543210",
            address="Head Office",
            is_admin=True,
            is_verified=True,
            admin_verification_status="verified",
            last_login_at=datetime.now(),
            created_at=datetime.now(),
        )
    )


def ensure_schema_and_backfill(engine: Engine) -> None:
    """Safely add missing columns on existing SQLite databases and backfill defaults."""
    inspector = inspect(engine)
    had_last_login_col = (
        inspector.has_table("users")
        and any(col["name"] == "last_login_at" for col in inspector.get_columns("users"))
    )

    _add_missing_columns(
        engine,
        "users",
        {
            "username": "VARCHAR(60)",
            "password_hash": "VARCHAR(255)",
            "address": "VARCHAR(300)",
            "profile_pic_path": "VARCHAR(500)",
            "is_admin": "BOOLEAN DEFAULT 0",
            "admin_verification_status": "VARCHAR(30) DEFAULT 'not_submitted'",
            "admin_remarks": "TEXT",
            "admin_reviewed_at": "DATETIME",
            "admin_reviewed_by": "INTEGER",
            "account_status": "VARCHAR(20) DEFAULT 'active'",
            "hold_until": "DATETIME",
            "hold_reason": "TEXT",
            "last_login_at": "DATETIME",
        },
    )

    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET account_status = 'active' WHERE account_status IS NULL"))
        if not had_last_login_col:
            conn.execute(
                text(
                    "UPDATE users SET last_login_at = COALESCE(created_at, CURRENT_TIMESTAMP) "
                    "WHERE last_login_at IS NULL"
                )
            )

    _add_missing_columns(engine, "user_documents", {"reviewed_by": "INTEGER", "review_remarks": "TEXT"})
    _add_missing_columns(
        engine,
        "chit_groups",
        {
            "area": "VARCHAR(200)",
            "leader_mobile": "VARCHAR(20)",
            "description": "TEXT",
            "monthly_schedule": "TEXT",
            "min_bid_amount": "FLOAT",
            "bid_step": "FLOAT DEFAULT 1.0",
            "late_fee_amount": "FLOAT DEFAULT 0.0",
            "grace_days": "INTEGER DEFAULT 0",
        },
    )
    _add_missing_columns(
        engine,
        "memberships",
        {
            "docs_shared": "BOOLEAN DEFAULT 0",
            "docs_shared_at": "DATETIME",
            "verification_status": "VARCHAR(30) DEFAULT 'pending'",
            "verification_remarks": "TEXT",
            "verified_by": "INTEGER",
            "verified_at": "DATETIME",
            "leave_requested": "BOOLEAN DEFAULT 0",
            "leave_reason": "TEXT",
        },
    )
    _add_missing_columns(
        engine,
        "contributions",
        {
            "verified_by": "INTEGER",
            "leader_remarks": "TEXT",
            "late_fee": "FLOAT DEFAULT 0.0",
        },
    )
    _add_missing_columns(
        engine,
        "auctions",
        {
            "payout_ref": "VARCHAR(120)",
            "payout_screenshot_path": "VARCHAR(500)",
            "payout_paid_at": "DATETIME",
        },
    )

    with engine.begin() as conn:
        conn.execute(text("UPDATE chit_groups SET bid_step = 1.0 WHERE bid_step IS NULL"))
        conn.execute(text("UPDATE chit_groups SET late_fee_amount = 0.0 WHERE late_fee_amount IS NULL"))
        conn.execute(text("UPDATE chit_groups SET grace_days = 0 WHERE grace_days IS NULL"))
        conn.execute(text("UPDATE contributions SET late_fee = 0.0 WHERE late_fee IS NULL"))
        conn.execute(text("UPDATE memberships SET leave_requested = 0 WHERE leave_requested IS NULL"))

    with engine.begin() as conn:
        try:
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
        except Exception:
            pass

    with Session(engine) as db:
        users = _backfill_legacy_users(db)

        for doc in db.query(UserDocument).filter(UserDocument.doc_type == "profile_pic").all():
            owner = db.query(User).filter(User.id == doc.user_id).first()
            if owner and not owner.profile_pic_path:
                owner.profile_pic_path = doc.file_path

        user_by_id = {u.id: u for u in users}
        for group in db.query(ChitGroup).all():
            changed = False
            organizer = user_by_id.get(group.organizer_id)
            if not group.leader_mobile and organizer:
                group.leader_mobile = organizer.phone
                changed = True
            if not group.area:
                group.area = organizer.address if organizer and organizer.address else DEFAULT_AREAS[group.id % len(DEFAULT_AREAS)]
                changed = True
            if not group.monthly_schedule:
                group.monthly_schedule = json.dumps(build_default_schedule(group.monthly_contribution, group.duration))
                changed = True
            if changed:
                db.add(group)

        for membership in db.query(Membership).all():
            changed = False
            if membership.status == "approved" and membership.verification_status != "verified":
                membership.verification_status = "verified"
                membership.docs_shared = True
                changed = True
            elif membership.status == "pending" and not membership.docs_shared:
                membership.docs_shared = True
                changed = True
            elif membership.status == "rejected" and membership.verification_status != "rejected":
                membership.verification_status = "rejected"
                membership.docs_shared = False
                changed = True
            if changed:
                db.add(membership)

        _ensure_default_admin(db)
        db.commit()
