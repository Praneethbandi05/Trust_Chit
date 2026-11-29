import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Calculator, Calendar, CheckCircle, CreditCard, Crown, Eye, LogOut, MapPin, Megaphone, PauseCircle, Phone, Send, Trash2, Trophy, Users } from 'lucide-react';
import Navbar from '../components/Navbar';
import { SecureAvatar, SecureDocPreview } from '../components/SecureMedia';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ModalShell from '../components/ui/ModalShell';
import MonthlyScheduleTable from '../components/ui/MonthlyScheduleTable';
import { useAuth } from '../context/AuthContext';
import {
  deleteGroupNotice,
  getAuctionHistory,
  getContributions,
  getGroup,
  getGroupMembers,
  getGroupNotices,
  postGroupNotice,
  requestLeaveGroup,
} from '../utils/api';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/formatters';

export default function GroupPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [auctions, setAuctions] = useState([]);
  const [notices, setNotices] = useState([]);
  const [newNotice, setNewNotice] = useState('');
  const [postingNotice, setPostingNotice] = useState(false);
  const [proofAuction, setProofAuction] = useState(null);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const currentMonth = new Date().getMonth() + 1;

  const loadGroup = useCallback(async () => {
    try {
      const [grp, mem, contrib, auct, nts] = await Promise.all([
        getGroup(id),
        getGroupMembers(id),
        getContributions(id, currentMonth),
        getAuctionHistory(id),
        getGroupNotices(id).catch(() => ({ data: [] })),
      ]);
      setGroup(grp.data);
      setMembers(mem.data);
      setContributions(contrib.data);
      setAuctions(auct.data);
      setNotices(nts.data || []);
    } catch (err) {
      toast.error(`Error loading group: ${err.response?.data?.detail || err.message || 'Unknown'}`);
      if (err.response?.status === 403 || err.response?.status === 404) {
        navigate('/dashboard');
      }
    } finally {
      setLoading(false);
    }
  }, [id, currentMonth, navigate]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  const handleRequestLeave = async (e) => {
    e.preventDefault();
    setLeaving(true);
    try {
      await requestLeaveGroup(id, leaveReason.trim());
      toast.success('Leave request sent');
      setShowLeaveModal(false);
      setLeaveReason('');
      loadGroup();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to request leave');
    } finally {
      setLeaving(false);
    }
  };

  const handlePostNotice = async (e) => {
    e.preventDefault();
    if (!newNotice.trim()) return;
    setPostingNotice(true);
    try {
      await postGroupNotice(id, newNotice.trim());
      setNewNotice('');
      toast.success('Notice posted');
      loadGroup();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to post notice');
    } finally {
      setPostingNotice(false);
    }
  };

  const handleDeleteNotice = async (noticeId) => {
    try {
      await deleteGroupNotice(id, noticeId);
      loadGroup();
    } catch {
      toast.error('Failed to remove notice');
    }
  };

  if (loading) return <LoadingSpinner withNavbar />;

  const myContrib = contributions.find((c) => c.user_id === user?.id);
  const openAuction = auctions.find((a) => a.status === 'open');
  const isLeader = group?.organizer_id === user?.id;
  const myMembership = members.find((m) => m.user_id === user?.id);
  const schedule = group?.monthly_schedule || [];

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <div className="page-shell">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#475569', marginBottom: 16, fontSize: '0.88rem', fontWeight: 600 }}
        >
          <ArrowLeft size={16} /> Back to Dashboard
        </button>

        <div className="page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
              <span className="badge badge-navy">ID: {group?.group_code}</span>
              {group?.status && group.status !== 'active' && (
                <span className={`badge ${getStatusBadgeClass(group.status)}`}>
                  {group.status === 'paused' && <span className="status-dot-red" />}
                  {group.status === 'paused' ? 'Paused' : group.status}
                </span>
              )}
              {isLeader && <span className="badge badge-verified">Leader</span>}
              {myMembership?.leave_requested && <span className="badge badge-pending">Leave Requested</span>}
            </div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--ink)' }}>{group?.name}</h1>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 4, fontSize: '0.82rem', color: 'var(--muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={13} color="var(--gold)" /> {group?.area || 'N/A'}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Phone size={13} color="var(--gold)" /> Leader: {group?.leader_mobile || 'N/A'}
              </span>
              <span>{group?.member_count}/{group?.duration} members · {group?.commission_percent}% fee</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center' }}>
            {group?.status !== 'active' ? (
              <button
                type="button"
                disabled
                className="btn-secondary"
                title="Payments are disabled while this group is paused"
                style={{ width: 'auto', padding: '9px 17px', color: '#B41D35', borderColor: '#F3BFC7', background: '#FDF0F2', opacity: 0.9, cursor: 'not-allowed' }}
              >
                <PauseCircle size={15} /> {group?.status === 'paused' ? 'Paused · Payments Disabled' : 'Payments Disabled'}
              </button>
            ) : (
              <Link to={`/payment/${id}`} className="btn-primary" style={{ width: 'auto', textDecoration: 'none', padding: '9px 17px' }}>
                <CreditCard size={15} />
                {myContrib?.status === 'verified'
                  ? 'Paid This Month'
                  : myContrib?.status === 'pending'
                  ? 'Pending Verification'
                  : 'Pay Monthly Chit'}
              </Link>
            )}
            {openAuction && group?.status === 'active' && (
              <Link to={`/auction/${id}`} className="btn-gold" style={{ textDecoration: 'none', padding: '9px 17px' }}>
                <Trophy size={15} /> Live Auction & Calculator
              </Link>
            )}
            {!openAuction && (
              <Link to={`/auction/${id}`} className="btn-secondary" style={{ textDecoration: 'none', padding: '9px 15px' }}>
                <Calculator size={15} /> Yield Calculator
              </Link>
            )}
            {isLeader && (
              <Link to={`/group/${id}/leader`} className="btn-navy" style={{ textDecoration: 'none', padding: '9px 17px' }}>
                <Crown size={15} /> Leader Panel
              </Link>
            )}
            {!isLeader && myMembership && !myMembership.has_received_payout && !myMembership.leave_requested && (
              <button
                type="button"
                onClick={() => setShowLeaveModal(true)}
                className="btn-danger"
                style={{ padding: '9px 15px', fontSize: '0.83rem' }}
              >
                <LogOut size={14} /> Request Leave
              </button>
            )}
          </div>
        </div>

        {group?.status === 'paused' && (
          <div
            style={{
              background: '#FDF0F2',
              border: '1px solid #F3BFC7',
              borderLeft: '4px solid #C81E3A',
              borderRadius: 10,
              padding: '10px 14px',
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              color: '#961B30',
              fontSize: '0.84rem',
              fontWeight: 600,
            }}
          >
            <span className="status-dot-red" />
            <span>
              This chit group is temporarily paused by Admin. Payments, UPI QR access, and new auctions are disabled until resumed.
            </span>
          </div>
        )}

        {/* 4-Column Financial & Membership Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 235px))', justifyContent: 'start', gap: 12, marginBottom: 20 }}>
          <div className="stat-tile">
            <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Pool Balance</p>
            <p className="tabular" style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--accent)', marginTop: 4 }}>{formatCurrency(group?.pool_balance)}</p>
          </div>
          <div className="stat-tile">
            <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Monthly Installment</p>
            <p className="tabular" style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--ink)', marginTop: 4 }}>{formatCurrency(group?.monthly_contribution)}</p>
          </div>
          {myMembership && (
            <div className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>You Contributed</p>
              <p className="tabular" style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--accent)', marginTop: 4 }}>{formatCurrency(myMembership.total_contributed)}</p>
            </div>
          )}
          {myMembership && (
            <div className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>
                {myMembership.has_received_payout ? `Payout Won (M${myMembership.payout_month})` : 'Role'}
              </p>
              <p className="tabular" style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--ink)', marginTop: 5 }}>
                {myMembership.has_received_payout ? formatCurrency(myMembership.payout_received) : myMembership.role === 'leader' ? 'Group Leader' : 'Verified Member'}
              </p>
            </div>
          )}
        </div>

        {/* Asymmetric 2-Column Workspace: Left Schedule & Auctions · Right Notices & Members */}
        <div className="workspace-main-split">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="card">
              <h2 style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Calendar size={18} color="var(--accent)" /> Every Month Chit Pay Schedule
              </h2>
              <MonthlyScheduleTable schedule={schedule} maxHeight={280} />
            </div>

            <div className="card">
              <h2 style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={18} color="#D97706" /> Auction History
              </h2>
              {auctions.length === 0 ? (
                <p style={{ color: '#64748B', fontSize: '0.875rem', textAlign: 'center', padding: '1.5rem 0' }}>No auctions yet</p>
              ) : (
                auctions.map((auction) => {
                  const winnerName =
                    auction.winner_name ||
                    members.find((m) => m.user_id === auction.winner_id)?.user?.name;
                  return (
                    <div key={auction.id} style={{ padding: '10px 0', borderBottom: '1px solid #F1F5F9' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>Month {auction.month}</span>
                        <span className={`badge ${getStatusBadgeClass(auction.status)}`}>{auction.status}</span>
                      </div>
                      {auction.payout_to_winner != null && (
                        <div style={{ marginTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <p style={{ fontSize: '0.8rem', color: '#475569' }}>
                            Winner: <strong>{winnerName || `#${auction.winner_id}`}</strong> · Payout:{' '}
                            <strong style={{ color: 'var(--accent)' }}>{formatCurrency(auction.payout_to_winner)}</strong>
                            {auction.winning_bid != null ? ` (Bid: ${formatCurrency(auction.winning_bid)})` : ''}
                            {auction.payout_ref ? ` · UTR: ${auction.payout_ref}` : ''}
                          </p>
                          {auction.has_payout_proof && (
                            <button
                              type="button"
                              onClick={() => setProofAuction(auction)}
                              className="btn-secondary"
                              style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                            >
                              <Eye size={12} /> Receipt
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="card">
              <h2 style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Megaphone size={18} color="var(--accent)" /> Group Notices ({notices.length})
              </h2>

              {isLeader && (
                <form onSubmit={handlePostNotice} style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                  <input
                    className="input-field"
                    style={{ flex: 1 }}
                    placeholder="Post notice"
                    value={newNotice}
                    onChange={(e) => setNewNotice(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={postingNotice}
                    className="btn-primary"
                    style={{ width: 'auto', padding: '9px 14px' }}
                  >
                    <Send size={14} /> Post
                  </button>
                </form>
              )}

              {notices.length === 0 ? (
                <p style={{ color: '#64748B', fontSize: '0.86rem' }}>No notices posted</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {notices.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                        borderRadius: 12,
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                      }}
                    >
                      <div>
                        <p style={{ fontSize: '0.88rem', color: '#0F172A' }}>{n.message}</p>
                        <p style={{ fontSize: '0.74rem', color: '#64748B', marginTop: 4 }}>
                          {n.author_name} · {formatDateTime(n.created_at)}
                        </p>
                      </div>
                      {isLeader && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNotice(n.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#E11D48', padding: 4 }}
                          title="Delete notice"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <h2 style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={18} color="var(--accent)" /> Verified Members ({members.length})
              </h2>
              {members.map((member) => {
                const contrib = contributions.find((c) => c.user_id === member.user_id);
                return (
                  <div key={member.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #F1F5F9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <SecureAvatar userId={member.user_id} name={member.user?.name} size={34} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <p style={{ fontWeight: 600, fontSize: '0.88rem' }}>{member.user?.name || `Member #${member.user_id}`}</p>
                          {member.role === 'leader' && <Crown size={12} color="#D97706" />}
                        </div>
                        <p style={{ fontSize: '0.73rem', color: '#64748B' }}>Contributed: {formatCurrency(member.total_contributed)}</p>
                        {member.has_received_payout && (
                          <p style={{ fontSize: '0.72rem', color: '#0D9488' }}>Won {formatCurrency(member.payout_received)} (Month {member.payout_month})</p>
                        )}
                      </div>
                    </div>
                    <span className={`badge ${contrib?.status === 'verified' ? 'badge-verified' : contrib?.status === 'pending' ? 'badge-pending' : 'badge-rejected'}`}>
                      {contrib?.status === 'verified' ? 'Paid' : contrib?.status === 'pending' ? 'Verifying' : 'Unpaid'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {proofAuction && (
        <ModalShell onClose={() => setProofAuction(null)} maxWidth={540}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <CheckCircle size={18} color="#0D9488" />
            <h3 style={{ fontWeight: 700 }}>
              Month {proofAuction.month} Payout Proof
            </h3>
          </div>
          <div style={{ background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 14px', marginBottom: 14, fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
            {proofAuction.winner_name && <p>Winner: <strong>{proofAuction.winner_name}</strong> · <strong>{formatCurrency(proofAuction.payout_to_winner)}</strong></p>}
            {proofAuction.payout_ref && <p style={{ marginTop: 3 }}>UTR / Ref: <strong>{proofAuction.payout_ref}</strong></p>}
            {proofAuction.payout_paid_at && <p style={{ marginTop: 3 }}>Paid At: {formatDateTime(proofAuction.payout_paid_at)}</p>}
          </div>
          {proofAuction.has_payout_screenshot ? (
            <SecureDocPreview path={`/api/auctions/${proofAuction.id}/payout-proof`} label="Payout Proof" height={320} />
          ) : (
            <div style={{ padding: '1.25rem', textAlign: 'center', borderRadius: 12, background: '#ECFDF5', color: '#065F46', fontSize: '0.84rem', fontWeight: 600 }}>
              Payout confirmed via UTR reference.
            </div>
          )}
        </ModalShell>
      )}

      {showLeaveModal && (
        <ModalShell onClose={() => setShowLeaveModal(false)} maxWidth={440}>
          <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 12 }}>
            Request Leave from {group?.name}
          </h3>
          <form onSubmit={handleRequestLeave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="input-label">Reason (Optional)</label>
              <input
                className="input-field"
                placeholder="Reason"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowLeaveModal(false)}>
                Cancel
              </button>
              <button type="submit" disabled={leaving} className="btn-danger" style={{ padding: '10px 18px' }}>
                {leaving ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
