"""SQLAlchemy ORM models for ChitFund Digital."""

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


class User(Base):
    """Registered platform user (regular member/leader or Platform Admin)."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    username = Column(String(60), unique=True, nullable=True, index=True)
    password_hash = Column(String(255), nullable=True)
    phone = Column(String(20), unique=True, nullable=False, index=True)
    address = Column(String(300), nullable=True)
    profile_pic_path = Column(String(500), nullable=True)
    upi_id = Column(String(100), nullable=True)

    is_admin = Column(Boolean, default=False)
    is_verified = Column(Boolean, default=False)
    admin_verification_status = Column(String(30), default="not_submitted")  # not_submitted | pending | verified | rejected
    admin_remarks = Column(Text, nullable=True)
    admin_reviewed_at = Column(DateTime, nullable=True)
    admin_reviewed_by = Column(Integer, nullable=True)
    account_status = Column(String(20), default="active")  # active | temporary | permanent
    hold_until = Column(DateTime, nullable=True)
    hold_reason = Column(Text, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=True)

    memberships = relationship("Membership", back_populates="user", foreign_keys="[Membership.user_id]")
    contributions = relationship("Contribution", back_populates="user")
    bids = relationship("Bid", back_populates="user")
    won_auctions = relationship("Auction", back_populates="winner")
    documents = relationship("UserDocument", back_populates="user", foreign_keys="[UserDocument.user_id]")


class UserDocument(Base):
    """KYC document stored in a user's protected Profile Document Vault."""

    __tablename__ = "user_documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    doc_type = Column(String(50), nullable=False)  # aadhaar | pan | profile_pic
    file_path = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=False)
    status = Column(String(30), default="pending")  # pending | verified | rejected
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    review_remarks = Column(Text, nullable=True)
    verified_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="documents", foreign_keys=[user_id])


class ChitGroup(Base):
    """Community chit fund group organized by a verified Group Leader."""

    __tablename__ = "chit_groups"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    organizer_id = Column(Integer, ForeignKey("users.id"))
    organizer_upi = Column(String(100), nullable=True)
    group_code = Column(String(20), unique=True, index=True)
    area = Column(String(200), nullable=True)
    leader_mobile = Column(String(20), nullable=True)
    description = Column(Text, nullable=True)
    monthly_schedule = Column(Text, nullable=True)

    monthly_contribution = Column(Float, nullable=False)
    duration = Column(Integer, nullable=False)
    commission_percent = Column(Float, default=5.0)
    min_bid_amount = Column(Float, nullable=True)
    bid_step = Column(Float, default=1.0)
    late_fee_amount = Column(Float, default=0.0)
    grace_days = Column(Integer, default=0)

    pool_balance = Column(Float, default=0.0)
    total_collected = Column(Float, default=0.0)
    total_paid_out = Column(Float, default=0.0)
    total_commission_earned = Column(Float, default=0.0)

    status = Column(String(30), default="active")  # active | paused | archived
    created_at = Column(DateTime, nullable=True)

    organizer = relationship("User", foreign_keys=[organizer_id])
    memberships = relationship("Membership", back_populates="group")
    contributions = relationship("Contribution", back_populates="group")
    auctions = relationship("Auction", back_populates="group")


class Membership(Base):
    """Links users to chit groups across invite, verification, leave, and active membership states."""

    __tablename__ = "memberships"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    group_id = Column(Integer, ForeignKey("chit_groups.id"))
    role = Column(String(20), default="member")  # leader | member
    status = Column(String(30), default="approved")  # invited | pending | approved | rejected | declined | left

    docs_shared = Column(Boolean, default=False)
    docs_shared_at = Column(DateTime, nullable=True)
    verification_status = Column(String(30), default="pending")
    verification_remarks = Column(Text, nullable=True)
    verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime, nullable=True)

    has_received_payout = Column(Boolean, default=False)
    payout_received = Column(Float, nullable=True)
    payout_month = Column(Integer, nullable=True)
    total_contributed = Column(Float, default=0.0)
    leave_requested = Column(Boolean, default=False)
    leave_reason = Column(Text, nullable=True)
    joined_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="memberships", foreign_keys=[user_id])
    group = relationship("ChitGroup", back_populates="memberships")


class Contribution(Base):
    """Monthly payment proof submitted by a group member for Group Leader approval."""

    __tablename__ = "contributions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    group_id = Column(Integer, ForeignKey("chit_groups.id"))
    month = Column(Integer, nullable=False)
    amount = Column(Float, nullable=False)
    late_fee = Column(Float, default=0.0)
    status = Column(String(30), default="pending")  # pending | verified | rejected
    screenshot_path = Column(String(500), nullable=True)
    upi_ref = Column(String(100), nullable=True)
    verified_by = Column(Integer, nullable=True)
    leader_remarks = Column(Text, nullable=True)
    paid_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="contributions")
    group = relationship("ChitGroup", back_populates="contributions")


class Auction(Base):
    """Monthly chit auction where the lowest bidder wins the pool payout."""

    __tablename__ = "auctions"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("chit_groups.id"))
    month = Column(Integer, nullable=False)
    status = Column(String(30), default="upcoming")  # upcoming | open | closed

    pool_snapshot = Column(Float, nullable=True)
    highest_possible = Column(Float, nullable=True)

    winner_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    winning_bid = Column(Float, nullable=True)
    commission_amount = Column(Float, nullable=True)
    payout_to_winner = Column(Float, nullable=True)
    pool_after = Column(Float, nullable=True)

    payout_ref = Column(String(120), nullable=True)
    payout_screenshot_path = Column(String(500), nullable=True)
    payout_paid_at = Column(DateTime, nullable=True)

    scheduled_date = Column(DateTime, nullable=True)
    opened_at = Column(DateTime, nullable=True)
    closed_at = Column(DateTime, nullable=True)

    group = relationship("ChitGroup", back_populates="auctions")
    winner = relationship("User", back_populates="won_auctions")
    bids = relationship("Bid", back_populates="auction")


class Bid(Base):
    """Individual payout bid submitted by an eligible group member during an open auction."""

    __tablename__ = "bids"

    id = Column(Integer, primary_key=True, index=True)
    auction_id = Column(Integer, ForeignKey("auctions.id"))
    user_id = Column(Integer, ForeignKey("users.id"))
    amount = Column(Float, nullable=False)
    submitted_at = Column(DateTime, nullable=True)

    auction = relationship("Auction", back_populates="bids")
    user = relationship("User", back_populates="bids")


class AuditLog(Base):
    """Immutable timestamped audit trail of administrative and governance actions."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_name = Column(String(100), nullable=False)
    action = Column(String(60), nullable=False)
    target_type = Column(String(40), nullable=False)
    target_id = Column(Integer, nullable=True)
    target_label = Column(String(200), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False)


class Announcement(Base):
    """Platform-wide broadcast notice published by Admin."""

    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    priority = Column(String(20), default="normal")  # normal | important
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, nullable=False)


class SupportTicket(Base):
    """User dispute or support ticket queued for Platform Admin resolution."""

    __tablename__ = "support_tickets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    group_id = Column(Integer, ForeignKey("chit_groups.id"), nullable=True)
    subject = Column(String(160), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(40), default="payment_dispute")
    status = Column(String(30), default="open")  # open | in_review | resolved
    admin_response = Column(Text, nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, nullable=False)
    updated_at = Column(DateTime, nullable=True)

    user = relationship("User", foreign_keys=[user_id])
    group = relationship("ChitGroup", foreign_keys=[group_id])


class GroupNotice(Base):
    """Leader notice board announcement scoped to approved members of a chit group."""

    __tablename__ = "group_notices"

    id = Column(Integer, primary_key=True, index=True)
    group_id = Column(Integer, ForeignKey("chit_groups.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False)

    author = relationship("User", foreign_keys=[author_id])


class Notification(Base):
    """In-app notification entry displayed in the top navigation bell."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    category = Column(String(40), default="general")
    link = Column(String(255), nullable=True)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, nullable=False)
