"""Live auction viewing, reverse bidding, auction history, and winner payout receipts."""

from datetime import datetime
import os
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from database import get_db
from dependencies import get_group_or_404, require_approved_member, require_member_user
from models import Auction, Bid, User
from schemas import AuctionResponse, BidCreate, BidResponse

router = APIRouter()


def _serialize_auction_for_member(db: Session, auction: Auction) -> AuctionResponse:
    item = AuctionResponse.model_validate(auction)
    if auction.winner_id:
        winner = auction.winner or db.query(User).filter(User.id == auction.winner_id).first()
        item.winner_name = winner.name if winner else f"Member #{auction.winner_id}"
    item.has_payout_proof = bool(auction.payout_screenshot_path or auction.payout_ref)
    item.has_payout_screenshot = bool(auction.payout_screenshot_path)
    return item


@router.get("/{group_id}/current", response_model=AuctionResponse)
def get_current_auction(
    group_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Return the currently open auction for a group."""
    require_approved_member(db, requester.id, group_id)
    auction = (
        db.query(Auction)
        .filter(Auction.group_id == group_id, Auction.status == "open")
        .first()
    )
    if not auction:
        raise HTTPException(status_code=404, detail="No active auction for this group")
    return _serialize_auction_for_member(db, auction)


@router.post("/{auction_id}/bid", response_model=BidResponse)
def place_bid(
    auction_id: int,
    bid_data: BidCreate,
    db: Session = Depends(get_db),
    bidder: User = Depends(require_member_user),
):
    """Submit or replace a member's lowest-payout bid respecting group bid rules."""
    auction = db.query(Auction).filter(Auction.id == auction_id).first()
    if not auction or auction.status != "open":
        raise HTTPException(status_code=400, detail="Auction is not open")

    group = get_group_or_404(db, auction.group_id)
    if group.status != "active":
        raise HTTPException(status_code=400, detail=f"Group is currently {group.status}")

    membership = require_approved_member(db, bidder.id, auction.group_id)
    if membership.has_received_payout:
        raise HTTPException(status_code=400, detail="You already received a payout — you cannot bid again")
    if bid_data.amount <= 0:
        raise HTTPException(status_code=400, detail="Bid must be greater than INR 0")

    pool_limit = auction.pool_snapshot or 0
    if bid_data.amount > pool_limit:
        raise HTTPException(
            status_code=400,
            detail=f"Bid {bid_data.amount} exceeds pool balance {pool_limit}. Max bid is {pool_limit}",
        )

    if group.min_bid_amount and bid_data.amount < group.min_bid_amount:
        raise HTTPException(
            status_code=400,
            detail=f"Bid must be at least minimum reserve ₹{group.min_bid_amount:,.0f}",
        )

    step = group.bid_step or 1.0
    if step > 1.0 and abs(bid_data.amount % step) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"Bid must be in multiples of ₹{step:,.0f}",
        )

    db.query(Bid).filter(Bid.auction_id == auction_id, Bid.user_id == bidder.id).delete()
    bid = Bid(auction_id=auction_id, user_id=bidder.id, amount=bid_data.amount, submitted_at=datetime.now())
    db.add(bid)
    db.commit()
    db.refresh(bid)
    return bid


@router.get("/{auction_id}/bids", response_model=List[BidResponse])
def get_bids(
    auction_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """List bids in an auction sorted lowest-first for approved group members."""
    auction = db.query(Auction).filter(Auction.id == auction_id).first()
    if not auction:
        raise HTTPException(status_code=404, detail="Auction not found")
    require_approved_member(db, requester.id, auction.group_id)
    return (
        db.query(Bid)
        .filter(Bid.auction_id == auction_id)
        .order_by(Bid.amount.asc(), Bid.submitted_at.asc())
        .all()
    )


@router.get("/history/{group_id}", response_model=List[AuctionResponse])
def get_history(
    group_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Return chronological auction history with winner names and payout proofs."""
    require_approved_member(db, requester.id, group_id)
    auctions = (
        db.query(Auction)
        .filter(Auction.group_id == group_id)
        .order_by(Auction.month.desc())
        .all()
    )
    return [_serialize_auction_for_member(db, auction) for auction in auctions]


@router.get("/{auction_id}/payout-proof")
def get_winner_payout_proof(
    auction_id: int,
    db: Session = Depends(get_db),
    requester: User = Depends(require_member_user),
):
    """Serve payout receipt image to approved members of the chit group."""
    auction = db.query(Auction).filter(Auction.id == auction_id).first()
    if not auction:
        raise HTTPException(status_code=404, detail="Auction not found")

    require_approved_member(db, requester.id, auction.group_id)

    if not auction.payout_screenshot_path or not os.path.exists(auction.payout_screenshot_path):
        raise HTTPException(status_code=404, detail="Payout screenshot not uploaded")

    return FileResponse(
        auction.payout_screenshot_path,
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
