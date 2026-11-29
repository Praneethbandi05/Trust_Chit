import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Calculator, Clock, RefreshCw, TrendingDown, Trophy } from 'lucide-react';
import Navbar from '../components/Navbar';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { useAuth } from '../context/AuthContext';
import { getAuctionBids, getCurrentAuction, getGroup, placeBid } from '../utils/api';
import { formatCurrency } from '../utils/formatters';

function formatElapsed(isoStr) {
  if (!isoStr) return '00:00';
  const start = new Date(isoStr).getTime();
  if (Number.isNaN(start)) return '00:00';
  const secs = Math.max(0, Math.floor((Date.now() - start) / 1000));
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const rem = secs % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(rem).padStart(2, '0')}s`;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function AuctionRoom() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [auction, setAuction] = useState(null);
  const [bids, setBids] = useState([]);
  const [group, setGroup] = useState(null);
  const [bidAmount, setBidAmount] = useState('');
  const [previewPool, setPreviewPool] = useState('');
  const [elapsed, setElapsed] = useState('00:00');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const grpRes = await getGroup(groupId);
      setGroup(grpRes.data);
      try {
        const auctionRes = await getCurrentAuction(groupId);
        setAuction(auctionRes.data);
        const bidsRes = await getAuctionBids(auctionRes.data.id);
        setBids(bidsRes.data);
      } catch {
        setAuction(null);
      }
    } catch {
      toast.error('Failed to load auction room');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    fetchData();
    const pollId = setInterval(fetchData, 5000);
    return () => clearInterval(pollId);
  }, [fetchData]);

  useEffect(() => {
    if (!auction?.opened_at) return undefined;
    setElapsed(formatElapsed(auction.opened_at));
    const tick = setInterval(() => setElapsed(formatElapsed(auction.opened_at)), 1000);
    return () => clearInterval(tick);
  }, [auction?.opened_at]);

  const handleBid = async (e) => {
    e.preventDefault();
    if (!bidAmount) return toast.error('Enter bid amount');
    setSubmitting(true);
    try {
      await placeBid(auction.id, parseFloat(bidAmount));
      toast.success('Bid placed!');
      const updatedBids = await getAuctionBids(auction.id);
      setBids(updatedBids.data);
      setBidAmount('');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to place bid');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner withNavbar />;

  const myBid = bids.find((b) => b.user_id === user?.id);
  const lowestBid = bids.length > 0 ? Math.min(...bids.map((b) => b.amount)) : null;

  const defaultPool = (group?.pool_balance || 0) > 0
    ? group.pool_balance
    : (group?.monthly_contribution || 0) * (group?.duration || 1);
  const effectivePool = auction
    ? (auction.pool_snapshot ?? group?.pool_balance ?? 0)
    : (parseFloat(previewPool) > 0 ? parseFloat(previewPool) : defaultPool);

  const parsedBid = parseFloat(bidAmount);
  const calcBid = Number.isFinite(parsedBid) && parsedBid > 0 ? parsedBid : (lowestBid || effectivePool);
  const commRate = group?.commission_percent || 0;
  const estCommission = Math.round(calcBid * commRate) / 100;
  const estPayout = Math.max(0, Math.round((calcBid - estCommission) * 100) / 100);
  const estPoolLeft = Math.max(0, Math.round((effectivePool - calcBid) * 100) / 100);
  const discountPct = effectivePool > 0 ? Math.max(0, Math.round(((effectivePool - calcBid) / effectivePool) * 1000) / 10) : 0;

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <div className="page-shell">
        <button
          type="button"
          onClick={() => navigate(`/group/${groupId}`)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', marginBottom: 14, fontSize: '0.88rem', fontWeight: 600 }}
        >
          <ArrowLeft size={16} /> Back to Group
        </button>

        <div className="page-header">
          <div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 800 }}>Auction Room & Yield Calculator</h1>
            <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginTop: 2 }}>{group?.name}</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-navy">Commission: {commRate}%</span>
            {group?.min_bid_amount > 0 && <span className="badge badge-gold">Min Bid: {formatCurrency(group.min_bid_amount)}</span>}
            {group?.bid_step > 1 && <span className="badge badge-open">Step: {formatCurrency(group.bid_step)}</span>}
          </div>
        </div>

        {/* Always-Visible Yield Calculator Card */}
        <div className="card" style={{ marginBottom: 18, maxWidth: 940 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <h2 style={{ fontWeight: 700, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Calculator size={18} color="var(--accent)" /> Chit Yield Estimator
            </h2>
            {!auction && (
              <span className="badge badge-pending">No Live Auction — Preview Mode</span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 260px))', justifyContent: 'start', gap: 12, marginBottom: 14 }}>
            {!auction && (
              <div>
                <label className="input-label">Pool Amount (₹)</label>
                <input
                  className="input-field"
                  type="number"
                  min={1}
                  placeholder={String(defaultPool)}
                  value={previewPool}
                  onChange={(e) => setPreviewPool(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="input-label">Proposed Bid Amount (₹)</label>
              <input
                className="input-field"
                type="number"
                min={group?.min_bid_amount > 0 ? group.min_bid_amount : 1}
                step={group?.bid_step > 1 ? group.bid_step : 1}
                placeholder={String(lowestBid || effectivePool)}
                value={bidAmount}
                onChange={(e) => setBidAmount(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <div className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Bid Amount</p>
              <p className="tabular" style={{ fontWeight: 800, fontSize: '1.15rem', marginTop: 3 }}>{formatCurrency(calcBid)}</p>
            </div>
            <div className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Commission ({commRate}%)</p>
              <p className="tabular" style={{ fontWeight: 800, fontSize: '1.15rem', color: '#B45309', marginTop: 3 }}>{formatCurrency(estCommission)}</p>
            </div>
            <div className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Net In-Hand Payout</p>
              <p className="tabular" style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--accent)', marginTop: 3 }}>{formatCurrency(estPayout)}</p>
            </div>
            <div className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Discount · Pool Left</p>
              <p className="tabular" style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--accent)', marginTop: 3 }}>
                {discountPct}% · {formatCurrency(estPoolLeft)}
              </p>
            </div>
          </div>
        </div>

        {!auction ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', color: 'var(--muted)' }}>
            <Clock size={18} />
            <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              No active auction right now. Live bidding opens when the Group Leader begins the auction.
            </span>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 18, maxWidth: 940 }}>
            <div className="card-hero">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                <div>
                  <p style={{ color: 'var(--muted)', fontSize: '0.73rem', fontWeight: 700, letterSpacing: '0.05em', marginBottom: 6 }}>LIVE AUCTION</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge badge-gold">{auction.status.toUpperCase()}</span>
                    <span className="badge badge-open tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Clock size={11} /> {elapsed}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', color: 'var(--muted)' }}>
                      <RefreshCw size={11} /> Live (5s)
                    </span>
                  </div>
                  <p className="tabular" style={{ marginTop: 8, color: 'var(--ink-soft)', fontSize: '0.88rem', fontWeight: 600 }}>
                    Month {auction.month} · Pool: {formatCurrency(effectivePool)}
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ color: 'var(--muted)', fontSize: '0.78rem', fontWeight: 600 }}>Lowest Bid</p>
                  <p className="tabular" style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--accent)' }}>
                    {lowestBid ? formatCurrency(lowestBid) : '—'}
                  </p>
                  <p className="tabular" style={{ color: 'var(--muted)', fontSize: '0.78rem' }}>{bids.length} bid{bids.length !== 1 ? 's' : ''}</p>
                </div>
              </div>
            </div>

            <div className="workspace-main-split">
              <div className="card">
                <h2 style={{ fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <TrendingDown size={18} color="var(--accent)" /> Submit Live Bid
                </h2>
                {myBid && (
                  <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '8px 12px', marginBottom: 12, fontSize: '0.84rem', color: '#92400E' }}>
                    Your active bid: <strong className="tabular">{formatCurrency(myBid.amount)}</strong>
                  </div>
                )}
                <form onSubmit={handleBid} style={{ display: 'flex', gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <input
                      className="input-field"
                      type="number"
                      placeholder="Enter bid (₹)"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      max={effectivePool}
                      min={group?.min_bid_amount > 0 ? group.min_bid_amount : 1}
                      step={group?.bid_step > 1 ? group.bid_step : 1}
                    />
                  </div>
                  <button type="submit" disabled={submitting} className="btn-primary" style={{ width: 'auto', padding: '0 22px' }}>
                    {submitting ? 'Placing...' : 'Place Bid'}
                  </button>
                </form>
              </div>

              <div className="card">
                <h2 style={{ fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Trophy size={18} color="var(--gold)" /> All Bids (Lowest First)
                </h2>
                {bids.length === 0 ? (
                  <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '1.5rem 0', fontSize: '0.875rem' }}>No bids yet</p>
                ) : (
                  bids.map((bid, index) => (
                    <div key={bid.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: index === 0 ? 'var(--gold)' : 'var(--rail-bg)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: index === 0 ? '#FFFFFF' : 'var(--ink-soft)',
                        }}
                      >
                        {index + 1}
                      </span>
                      <span style={{ flex: 1, fontSize: '0.88rem' }}>
                        {bid.user_id === user?.id ? <strong>You</strong> : (bid.user?.name || `Member #${bid.user_id}`)}
                        {index === 0 && <span style={{ marginLeft: 8, color: 'var(--gold)', fontSize: '0.74rem', fontWeight: 700 }}>Leading</span>}
                      </span>
                      <span className="tabular" style={{ fontWeight: 700, color: index === 0 ? 'var(--accent)' : 'var(--ink)' }}>
                        {formatCurrency(bid.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
