"""Pydantic request and response schemas for ChitFund Digital."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


# ── Auth ──────────────────────────────────────────────────────────────────────


class LoginRequest(BaseModel):
    """Username and password credentials for sign-in."""

    username: str
    password: str


class ChangePasswordRequest(BaseModel):
    """Authenticated user self-service password change payload."""

    current_password: str
    new_password: str


class TokenResponse(BaseModel):
    """JWT access token and basic user identity returned on login/registration."""

    access_token: str
    token_type: str = "bearer"
    user_id: int
    name: str
    username: str
    is_admin: bool = False
    is_verified: bool = False
    admin_verification_status: str = "not_submitted"


# ── User & Documents ──────────────────────────────────────────────────────────


class UserUpdate(BaseModel):
    """Profile update payload (UPI ID for members; full details for Admin)."""

    name: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    upi_id: Optional[str] = None


class UserResponse(BaseModel):
    """Public/authenticated representation of a registered user."""

    id: int
    name: str
    username: Optional[str] = None
    phone: str
    address: Optional[str] = None
    has_profile_pic: bool = False
    upi_id: Optional[str] = None
    is_admin: bool = False
    is_verified: bool = False
    admin_verification_status: str = "not_submitted"
    admin_remarks: Optional[str] = None
    account_status: str = "active"
    hold_until: Optional[datetime] = None
    hold_reason: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AdminHoldUserRequest(BaseModel):
    """Admin action payload to hold or release a user account."""

    hold_type: str = Field(..., description="active | temporary | permanent")
    hold_until: Optional[datetime] = None
    reason: Optional[str] = None


class AdminResetPasswordRequest(BaseModel):
    """Admin password reset payload for a user account."""

    new_password: str


class DocumentResponse(BaseModel):
    """Metadata for a single KYC file in a user's Profile Vault."""

    id: int
    user_id: int
    doc_type: str
    file_name: str
    status: str
    review_remarks: Optional[str] = None
    verified_at: Optional[datetime] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class AdminVerifyUserRequest(BaseModel):
    """Admin decision payload when approving or rejecting KYC documents."""

    approved: bool
    remarks: Optional[str] = None


# ── Groups, Rules & Monthly Schedule ──────────────────────────────────────────


class MonthlyPayDetail(BaseModel):
    """Single month installment and auction schedule entry."""

    month: int
    amount: float
    due_day: int = 5
    auction_day: int = 15
    expected_pool: Optional[float] = None
    notes: Optional[str] = None


class GroupCreate(BaseModel):
    """Payload to create a new chit group with full monthly payment schedule."""

    name: str
    area: str
    leader_mobile: Optional[str] = None
    monthly_contribution: float
    duration: int
    organizer_upi: str
    commission_percent: float = 5.0
    min_bid_amount: Optional[float] = None
    bid_step: float = 1.0
    late_fee_amount: float = 0.0
    grace_days: int = 0
    description: Optional[str] = None
    monthly_schedule: Optional[List[MonthlyPayDetail]] = None


class GroupRulesUpdate(BaseModel):
    """Leader configuration for auction reserve limits and late-fee policy."""

    min_bid_amount: Optional[float] = None
    bid_step: float = 1.0
    late_fee_amount: float = 0.0
    grace_days: int = 0


class AdminAuctionDateSummary(BaseModel):
    """Auction date, status, winner, and payout summary visible across group overviews."""

    month: int
    status: str
    winner_name: Optional[str] = None
    winning_bid: Optional[float] = None
    payout_to_winner: Optional[float] = None
    scheduled_date: Optional[datetime] = None
    opened_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None


class GroupResponse(BaseModel):
    """Serialized chit group view tailored to the viewer's role and membership."""

    id: int
    name: str
    organizer_id: int
    leader_name: Optional[str] = None
    leader_mobile: Optional[str] = None
    organizer_upi: Optional[str] = None
    group_code: Optional[str] = None
    area: Optional[str] = None
    description: Optional[str] = None
    monthly_schedule: List[MonthlyPayDetail] = []
    auction_summary: List[AdminAuctionDateSummary] = []

    monthly_contribution: float
    duration: int
    commission_percent: float
    min_bid_amount: Optional[float] = None
    bid_step: float = 1.0
    late_fee_amount: float = 0.0
    grace_days: int = 0

    pool_balance: float
    total_collected: float
    total_paid_out: float
    total_commission_earned: float

    status: str
    created_at: Optional[datetime] = None
    member_count: int = 0
    my_membership_status: Optional[str] = None
    matches_user_area: bool = False

    class Config:
        from_attributes = True


class GroupScheduleAuction(BaseModel):
    """Auction schedule timestamp set by a Group Leader."""

    scheduled_date: datetime


class CloseAuctionRequest(BaseModel):
    """Optional leader fallback behavior when closing an auction with no bids."""

    use_random_draw: bool = False


class AddMemberRequest(BaseModel):
    """Leader invitation lookup payload (accepts username, mobile, or generic identifier)."""

    identifier: Optional[str] = None
    name: Optional[str] = None
    phone: Optional[str] = None
    username: Optional[str] = None


class RejectMemberRequest(BaseModel):
    """Optional remarks when rejecting a member join request."""

    remarks: Optional[str] = None


class LeaveRequestPayload(BaseModel):
    """Optional reason when an unpaid member requests to leave a group."""

    reason: Optional[str] = None


class HandleLeavePayload(BaseModel):
    """Leader decision payload for a member exit request."""

    approve: bool


class MembershipResponse(BaseModel):
    """Membership summary returned inside group details."""

    id: int
    user_id: int
    group_id: int
    role: str
    status: str = "approved"
    docs_shared: bool = False
    verification_status: str = "pending"
    verification_remarks: Optional[str] = None
    has_received_payout: bool
    payout_received: Optional[float] = None
    payout_month: Optional[int] = None
    total_contributed: float = 0.0
    leave_requested: bool = False
    leave_reason: Optional[str] = None
    joined_at: Optional[datetime] = None
    user: Optional[UserResponse] = None

    class Config:
        from_attributes = True


# ── Contributions & Reminders ─────────────────────────────────────────────────


class ContributionResponse(BaseModel):
    """Monthly contribution payment proof and verification state."""

    id: int
    user_id: int
    group_id: int
    month: int
    amount: float
    late_fee: float = 0.0
    status: str
    upi_ref: Optional[str] = None
    leader_remarks: Optional[str] = None
    paid_at: Optional[datetime] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ContributionReviewRequest(BaseModel):
    """Optional leader remarks when verifying or rejecting a payment proof."""

    remarks: Optional[str] = None


class PaymentReminderResponse(BaseModel):
    """Upcoming monthly chit payment reminder within 3 days before due day."""

    group_id: int
    group_name: str
    group_code: Optional[str] = None
    month: int
    amount: float
    due_date: datetime
    days_remaining: int


# ── Auctions & Bids ───────────────────────────────────────────────────────────


class AuctionResponse(BaseModel):
    """Auction cycle state and payout summary."""

    id: int
    group_id: int
    month: int
    status: str

    pool_snapshot: Optional[float] = None
    highest_possible: Optional[float] = None

    winner_id: Optional[int] = None
    winner_name: Optional[str] = None
    winning_bid: Optional[float] = None
    commission_amount: Optional[float] = None
    payout_to_winner: Optional[float] = None
    pool_after: Optional[float] = None
    payout_ref: Optional[str] = None
    has_payout_proof: bool = False
    has_payout_screenshot: bool = False
    payout_paid_at: Optional[datetime] = None

    scheduled_date: Optional[datetime] = None
    opened_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class BidCreate(BaseModel):
    """Lowest-bid payout proposal during an open auction."""

    amount: float


class BidResponse(BaseModel):
    """Bid entry returned for the auction room."""

    id: int
    auction_id: int
    user_id: int
    amount: float
    submitted_at: Optional[datetime] = None
    user: Optional[UserResponse] = None

    class Config:
        from_attributes = True


# ── Leader Dashboard ──────────────────────────────────────────────────────────


class SharedDocumentMeta(BaseModel):
    """Protected document reference shared by an applicant with a Group Leader."""

    id: int
    doc_type: str
    file_name: str
    status: str


class MemberMoneyDetail(BaseModel):
    """Per-member financial and verification overview visible to the Group Leader."""

    user_id: int
    name: str
    username: Optional[str] = None
    phone: str
    address: Optional[str] = None
    role: str
    status: str
    docs_shared: bool = False
    verification_status: str = "pending"
    shared_documents: List[SharedDocumentMeta] = []

    total_contributed: float = 0.0
    months_paid: int = 0
    months_missed: int = 0
    contribution_history: List[ContributionResponse]

    has_received_payout: bool
    payout_received: Optional[float] = None
    payout_month: Optional[int] = None
    leave_requested: bool = False
    leave_reason: Optional[str] = None
    net_position: float = 0.0


class PendingContributionDetail(BaseModel):
    """Contribution screenshot queued for Group Leader approval."""

    id: int
    user_id: int
    member_name: str
    member_phone: str
    month: int
    amount: float
    late_fee: float = 0.0
    upi_ref: Optional[str] = None
    status: str
    created_at: Optional[datetime] = None


class GroupMoneyOverview(BaseModel):
    """Complete Group Leader management and pool accounting response."""

    group_id: int
    group_name: str
    group_code: Optional[str] = None
    area: Optional[str] = None
    leader_mobile: Optional[str] = None
    status: str = "active"
    current_month: int

    monthly_contribution: float
    total_members: int
    duration: int
    min_bid_amount: Optional[float] = None
    bid_step: float = 1.0
    late_fee_amount: float = 0.0
    grace_days: int = 0

    expected_this_month: float
    total_collected: float
    total_paid_out: float
    total_commission_earned: float
    pool_balance: float
    accounting_check: str

    members_paid_this_month: int
    members_pending_this_month: int
    collected_this_month: float
    pending_this_month: float

    commission_percent: float
    commission_per_auction: str

    members: List[MemberMoneyDetail]
    pending_contributions: List[PendingContributionDetail] = []
    auctions: List[AuctionResponse]


# ── Admin Management, Notices, Disputes, Passbook & Notifications ─────────────


class AdminMemberSummary(BaseModel):
    """Member identity and role shown on Admin group overview cards."""

    user_id: int
    name: str
    role: str


class AdminGroupOverviewResponse(BaseModel):
    """Platform Admin group overview (member names, schedule, and auction winners; no member payment logs)."""

    id: int
    name: str
    group_code: Optional[str] = None
    area: Optional[str] = None
    leader_name: Optional[str] = None
    leader_mobile: Optional[str] = None
    description: Optional[str] = None
    monthly_contribution: float
    duration: int
    commission_percent: float
    total_chit_value: float
    status: str
    created_at: Optional[datetime] = None
    member_count: int = 0
    member_names: List[AdminMemberSummary] = []
    monthly_schedule: List[MonthlyPayDetail] = []
    auction_dates: List[AdminAuctionDateSummary] = []


class AdminGroupStatusUpdate(BaseModel):
    """Admin group lifecycle update payload."""

    status: str = Field(..., description="active | paused | archived")


class AdminTransferLeaderRequest(BaseModel):
    """Admin request to transfer group leadership to another active approved member."""

    new_leader_id: int


class AuditLogResponse(BaseModel):
    """Serialized audit log record."""

    id: int
    actor_name: str
    action: str
    target_type: str
    target_id: Optional[int] = None
    target_label: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AnnouncementCreate(BaseModel):
    """Broadcast notice created by Admin."""

    title: str
    message: str
    priority: str = "normal"


class AnnouncementResponse(BaseModel):
    """Platform-wide announcement entry."""

    id: int
    title: str
    message: str
    priority: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class SupportTicketCreate(BaseModel):
    """Member dispute or support ticket submission."""

    group_id: Optional[int] = None
    subject: str
    description: str
    category: str = "payment_dispute"


class SupportTicketUpdate(BaseModel):
    """Admin update for a support/dispute ticket."""

    status: str = Field(..., description="open | in_review | resolved")
    admin_response: Optional[str] = None


class SupportTicketResponse(BaseModel):
    """Serialized support ticket with optional reporter/group labels."""

    id: int
    user_id: int
    user_name: Optional[str] = None
    group_id: Optional[int] = None
    group_name: Optional[str] = None
    subject: str
    description: str
    category: str
    status: str
    admin_response: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None


class GroupNoticeCreate(BaseModel):
    """Group notice posted by the Group Leader."""

    message: str


class GroupNoticeResponse(BaseModel):
    """Group notice board entry."""

    id: int
    group_id: int
    author_name: str
    message: str
    created_at: datetime


class NotificationResponse(BaseModel):
    """In-app notification item."""

    id: int
    title: str
    message: str
    category: str
    link: Optional[str] = None
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True


class PassbookContributionItem(BaseModel):
    """Contribution ledger row inside a member's personal passbook."""

    id: int
    group_id: int
    group_name: str
    group_code: Optional[str] = None
    month: int
    amount: float
    late_fee: float = 0.0
    status: str
    upi_ref: Optional[str] = None
    leader_remarks: Optional[str] = None
    has_screenshot: bool = False
    paid_at: Optional[datetime] = None
    created_at: Optional[datetime] = None


class PassbookPayoutItem(BaseModel):
    """Auction payout receipt row inside a member's personal passbook."""

    auction_id: int
    group_id: int
    group_name: str
    group_code: Optional[str] = None
    month: int
    winning_bid: float
    commission_amount: float
    payout_to_winner: float
    payout_ref: Optional[str] = None
    has_payout_proof: bool = False
    has_payout_screenshot: bool = False
    payout_paid_at: Optional[datetime] = None
    closed_at: Optional[datetime] = None


class MemberPassbookResponse(BaseModel):
    """Unified personal passbook across all joined chit groups."""

    total_contributed: float
    total_late_fees: float
    total_winnings: float
    net_balance: float
    contributions: List[PassbookContributionItem]
    payouts: List[PassbookPayoutItem]
