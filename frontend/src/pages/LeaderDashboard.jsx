import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle,
  CreditCard,
  Crown,
  Download,
  Eye,
  Megaphone,
  Save,
  ShieldCheck,
  Trash2,
  Trophy,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { PaymentProofModal, PayoutUploadModal, SharedDocsInspectModal } from '../components/leader/LeaderModals';
import MemberRow from '../components/leader/MemberRow';
import { SecureAvatar } from '../components/SecureMedia';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import {
  acceptMember,
  addMember,
  approveContribution,
  closeAuction,
  deleteGroup,
  deleteGroupNotice,
  downloadGroupLedgerCsv,
  getGroupNotices,
  getLeaderBids,
  getLeaderDashboard,
  handleLeaveDecision,
  openAuction as openAuctionApi,
  postGroupNotice,
  rejectContribution,
  rejectMember,
  removeMember,
  scheduleAuction,
  updateGroupRules,
} from '../utils/api';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/formatters';

function MoneyCard({ label, value, sub, color = 'var(--ink)' }) {
  return (
    <div className="stat-tile">
      <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--muted)', marginBottom: 4 }}>{label}</p>
      <p className="tabular" style={{ fontWeight: 800, fontSize: '1.32rem', color }}>{value}</p>
      {sub && <p style={{ fontSize: '0.72rem', color: 'var(--muted)', marginTop: 2 }}>{sub}</p>}
    </div>
  );
}

export default function LeaderDashboard() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [bids, setBids] = useState([]);
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [tab, setTab] = useState('members');
  const [inviteIdentifier, setInviteIdentifier] = useState('');
  const [noticeText, setNoticeText] = useState('');
  const [useRandomDraw, setUseRandomDraw] = useState(false);
  const [rulesForm, setRulesForm] = useState({ min_bid_amount: '', bid_step: '1', late_fee_amount: '0', grace_days: '0' });
  const [inspectMember, setInspectMember] = useState(null);
  const [inspectPayment, setInspectPayment] = useState(null);
  const [payoutTarget, setPayoutTarget] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [dashRes, noticeRes] = await Promise.all([getLeaderDashboard(id), getGroupNotices(id)]);
      setData(dashRes.data);
      setNotices(noticeRes.data || []);
      setRulesForm({
        min_bid_amount: dashRes.data.min_bid_amount ?? '',
        bid_step: String(dashRes.data.bid_step ?? 1),
        late_fee_amount: String(dashRes.data.late_fee_amount ?? 0),
        grace_days: String(dashRes.data.grace_days ?? 0),
      });
    } catch (err) {
      if (err.response?.status === 403) {
        toast.error('You are not the leader of this group');
        navigate(`/group/${id}`);
      } else {
        toast.error('Failed to load leader dashboard');
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  const fetchBids = useCallback(async () => {
    try {
      const res = await getLeaderBids(id);
      setBids(res.data.bids || []);
    } catch {
      setBids([]);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
    fetchBids();
  }, [fetchData, fetchBids]);

  const handleOpenAuction = async () => {
    setActionLoading('open');
    try {
      const res = await openAuctionApi(id);
      toast.success(`Auction opened! Pool: ${formatCurrency(res.data.pool_snapshot)}`);
      fetchData();
      fetchBids();
    } catch (err) {
      toast.error(err.response?.data?.detail || err.message || 'Failed to open auction');
    } finally {
      setActionLoading('');
    }
  };

  const handleCloseAuction = async () => {
    if (!window.confirm('Close auction and award payout?')) return;
    setActionLoading('close');
    try {
      const res = await closeAuction(id, useRandomDraw);
      if (res.data.winner) {
        toast.success(`Winner: ${res.data.winner?.name} · Payout: ${formatCurrency(res.data.money?.payout_to_winner)}`);
      } else {
        toast('Auction closed with no bids.');
      }
      fetchData();
      fetchBids();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    } finally {
      setActionLoading('');
    }
  };

  const handleSchedule = async () => {
    if (!scheduleDate) return toast.error('Pick a date');
    setActionLoading('schedule');
    try {
      await scheduleAuction(id, new Date(scheduleDate).toISOString());
      toast.success('Auction scheduled!');
      setScheduleDate('');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    } finally {
      setActionLoading('');
    }
  };

  const handleSaveRules = async (e) => {
    e.preventDefault();
    setActionLoading('rules');
    try {
      await updateGroupRules(id, {
        min_bid_amount: rulesForm.min_bid_amount ? parseFloat(rulesForm.min_bid_amount) : null,
        bid_step: parseFloat(rulesForm.bid_step || '1'),
        late_fee_amount: parseFloat(rulesForm.late_fee_amount || '0'),
        grace_days: parseInt(rulesForm.grace_days || '0', 10),
      });
      toast.success('Rules updated');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update rules');
    } finally {
      setActionLoading('');
    }
  };

  const handleRemoveMember = async (memberId, name) => {
    if (!window.confirm(`Remove ${name} from this group?`)) return;
    try {
      await removeMember(id, memberId);
      toast.success(`${name} removed`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    }
  };

  const handleLeave = async (memberId, approve) => {
    try {
      await handleLeaveDecision(id, memberId, approve);
      toast.success(approve ? 'Exit approved' : 'Exit declined');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    }
  };

  const handleAccept = async (memberId, name) => {
    try {
      await acceptMember(id, memberId);
      toast.success(`${name} added to group!`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    }
  };

  const handleReject = async (memberId, name, remarks = '') => {
    try {
      await rejectMember(id, memberId, remarks);
      toast.success(`${name} rejected`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    }
  };

  const handleApproveContribution = async (contribId, remarks = '') => {
    try {
      await approveContribution(contribId, remarks);
      toast.success('Payment verified!');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to approve payment');
    }
  };

  const handleRejectContribution = async (contribId, remarks = '') => {
    try {
      await rejectContribution(contribId, remarks);
      toast.success('Payment rejected');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to reject payment');
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!inviteIdentifier.trim()) return toast.error('Enter username or registered mobile');
    try {
      const res = await addMember(id, inviteIdentifier.trim());
      toast.success(res.data?.message || 'Request sent!');
      setInviteIdentifier('');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to send request');
    }
  };

  const handlePostNotice = async (e) => {
    e.preventDefault();
    if (!noticeText.trim()) return;
    try {
      await postGroupNotice(id, noticeText.trim());
      toast.success('Notice posted');
      setNoticeText('');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed');
    }
  };

  const handleDeleteNotice = async (noticeId) => {
    try {
      await deleteGroupNotice(id, noticeId);
      toast.success('Deleted');
      fetchData();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadGroupLedgerCsv(id, `chit_${data?.group_code || id}_ledger.csv`);
      toast.success('Ledger exported');
    } catch {
      toast.error('Export failed');
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm(`Delete "${data?.group_name}" permanently?`)) return;
    try {
      await deleteGroup(id);
      toast.success('Group deleted');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to delete group');
    }
  };

  if (loading) return <LoadingSpinner withNavbar />;
  if (!data) return null;

  const invitedMembers = data.members.filter((m) => m.status === 'invited');
  const pendingMembers = data.members.filter((m) => m.status === 'pending');
  const approvedMembers = data.members.filter((m) => m.status === 'approved');
  const leaveRequests = approvedMembers.filter((m) => m.leave_requested);
  const pendingContribs = data.pending_contributions || [];
  const currentOpenAuction = (data.auctions || []).find((a) => a.status === 'open');
  const currentMonthAuction = (data.auctions || []).find((a) => a.month === data.current_month);
  const isBidCompleted = currentMonthAuction?.status === 'closed';
  const canOpenAuction = !currentOpenAuction && !isBidCompleted && data.status === 'active' && (data.pool_balance || 0) > 0;
  const tabs = ['members', 'payments', 'overview', 'auctions', ...(currentOpenAuction ? ['bids'] : []), 'notices'];
  const activeTab = tab === 'bids' && !currentOpenAuction ? 'auctions' : tab;

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <SharedDocsInspectModal member={inspectMember} onClose={() => setInspectMember(null)} onAccept={handleAccept} onReject={handleReject} />
      <PaymentProofModal contrib={inspectPayment} onClose={() => setInspectPayment(null)} onApprove={handleApproveContribution} onReject={handleRejectContribution} />
      <PayoutUploadModal groupId={id} auction={payoutTarget} onClose={() => setPayoutTarget(null)} onSaved={fetchData} />

      <div className="page-shell">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => navigate(`/group/${id}`)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-soft)', fontSize: '0.88rem', fontWeight: 600 }}
          >
            <ArrowLeft size={16} /> Back to Group
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-secondary"
            style={{ padding: '7px 14px', fontSize: '0.82rem' }}
          >
            <Download size={14} /> Export Ledger CSV
          </button>
        </div>

        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Crown size={20} color="var(--accent)" />
            </div>
            <div>
              <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--ink)' }}>
                Leader Control Panel
              </h1>
              <p style={{ color: 'var(--muted)', fontSize: '0.84rem', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{data.group_name} · ID: {data.group_code} · {data.area}</span>
                <span className={`badge ${data.status === 'active' ? 'badge-active' : 'badge-rejected'}`}>
                  {data.status === 'paused' && <span className="status-dot-red" />}
                  {data.status === 'paused' ? 'Paused' : data.status}
                </span>
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {pendingMembers.length > 0 && <span className="badge badge-gold">{pendingMembers.length} Join Requests</span>}
            {pendingContribs.length > 0 && <span className="badge badge-pending">{pendingContribs.length} Pending Payments</span>}
            {leaveRequests.length > 0 && <span className="badge badge-rejected">{leaveRequests.length} Leave Requests</span>}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 210px))', justifyContent: 'start', gap: 12, marginBottom: 18 }}>
          <MoneyCard label="Pool Balance" value={formatCurrency(data.pool_balance)} sub="Verified cash" color="var(--accent)" />
          <MoneyCard label="Total Collected" value={formatCurrency(data.total_collected)} sub="Verified payments" color="var(--ink)" />
          <MoneyCard label="Total Paid Out" value={formatCurrency(data.total_paid_out)} sub="Winner payouts" color="var(--accent)" />
          <MoneyCard label="Commission" value={formatCurrency(data.total_commission_earned)} sub={`${data.commission_percent}% / auction`} color="#B45309" />
          <MoneyCard label="This Month" value={formatCurrency(data.collected_this_month)} sub={`${data.members_paid_this_month}/${data.total_members} paid`} color="var(--accent)" />
        </div>

        <div className="tab-rail hide-scrollbar" style={{ marginBottom: 20 }}>
          {tabs.map((tabId) => (
            <button
              type="button"
              key={tabId}
              onClick={() => setTab(tabId)}
              className={`tab-pill ${activeTab === tabId ? 'active' : ''}`}
            >
              {tabId === 'members'
                ? `Members (${pendingMembers.length})`
                : tabId === 'payments'
                ? `Payments (${pendingContribs.length})`
                : tabId === 'overview'
                ? 'Pool & Rules'
                : tabId === 'auctions'
                ? 'Auctions'
                : tabId === 'bids'
                ? 'Live Bids'
                : `Notices (${notices.length})`}
            </button>
          ))}
        </div>

        {activeTab === 'members' && (
          <div style={{ maxWidth: 820 }}>
            {leaveRequests.length > 0 && (
              <div className="card" style={{ marginBottom: 22, border: '1.5px solid #FECDD3', background: '#FFF1F2' }}>
                <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, color: '#9F1239', marginBottom: 10 }}>
                  Leave Requests ({leaveRequests.length})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {leaveRequests.map((m) => (
                    <div key={m.user_id} style={{ background: '#FFFFFF', borderRadius: 10, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <p style={{ fontWeight: 700 }}>{m.name} (@{m.username})</p>
                        {m.leave_reason && <p style={{ fontSize: '0.8rem', color: '#64748B' }}>{m.leave_reason}</p>}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" onClick={() => handleLeave(m.user_id, true)} className="btn-primary" style={{ width: 'auto', padding: '7px 14px', fontSize: '0.78rem' }}>
                          Approve Exit
                        </button>
                        <button type="button" onClick={() => handleLeave(m.user_id, false)} style={{ background: '#E11D48', color: '#FFFFFF', border: 'none', borderRadius: 8, padding: '7px 14px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pendingMembers.length > 0 && (
              <div className="card" style={{ marginBottom: 22, border: '1.5px solid var(--gold-border)', background: 'var(--gold-soft)' }}>
                <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, color: '#8A5B12', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldCheck size={18} color="var(--gold)" /> Pending Join Requests ({pendingMembers.length})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {pendingMembers.map((member) => (
                    <div key={member.user_id} style={{ border: '1px solid var(--border)', background: 'var(--surface)', borderRadius: 10, padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <SecureAvatar userId={member.user_id} name={member.name} size={42} />
                        <div>
                          <p style={{ fontWeight: 700 }}>{member.name}</p>
                          <p style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>@{member.username} · {member.phone} · {member.address || 'N/A'}</p>
                          <p style={{ fontSize: '0.74rem', color: 'var(--gold)', fontWeight: 600, marginTop: 2 }}>{member.shared_documents?.length || 0}/3 Documents Shared</p>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" onClick={() => setInspectMember(member)} className="btn-navy" style={{ padding: '8px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Eye size={14} /> Inspect
                        </button>
                        <button type="button" onClick={() => handleAccept(member.user_id, member.name)} className="btn-primary" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.8rem' }}>
                          Verify & Add
                        </button>
                        <button type="button" onClick={() => handleReject(member.user_id, member.name)} className="btn-danger" style={{ padding: '8px 14px', fontSize: '0.8rem' }}>
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {invitedMembers.length > 0 && (
              <div className="card" style={{ marginBottom: 22, border: '1px solid var(--border)', background: 'var(--surface-soft)' }}>
                <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, color: 'var(--ink)', marginBottom: 10 }}>
                  Invited ({invitedMembers.length})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {invitedMembers.map((member) => (
                    <div key={member.user_id} style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <p style={{ fontWeight: 700, fontSize: '0.92rem' }}>{member.name}</p>
                        <p style={{ fontSize: '0.78rem', color: '#64748B' }}>@{member.username} · {member.phone}</p>
                      </div>
                      <button type="button" onClick={() => handleRemoveMember(member.user_id, member.name)} style={{ background: '#FFE4E6', color: '#9F1239', border: '1px solid #FECDD3', borderRadius: 8, padding: '6px 12px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                        Cancel Invite
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card" style={{ marginBottom: 22 }}>
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 10 }}>Invite Member</h3>
              <form onSubmit={handleInviteMember} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div style={{ flex: 1, minWidth: 240 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: 4 }}>Username or Registered Mobile</label>
                  <input className="input-field" placeholder="e.g. rahul99 or 9876543210" value={inviteIdentifier} onChange={(e) => setInviteIdentifier(e.target.value)} required />
                </div>
                <button type="submit" className="btn-primary" style={{ width: 'auto', padding: '11px 22px' }}>Send Request</button>
              </form>
            </div>

            <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 12 }}>
              Active Members ({approvedMembers.length}/{data.duration})
            </h3>
            {approvedMembers.map((member) => (
              <MemberRow key={member.user_id} member={member} onRemove={handleRemoveMember} onInspect={(target) => setInspectMember(target)} />
            ))}
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="card" style={{ maxWidth: 820 }}>
            <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CreditCard size={18} color="var(--accent)" /> Pending Contribution Proofs ({pendingContribs.length})
            </h3>
            {pendingContribs.length === 0 ? (
              <p style={{ color: '#64748B', textAlign: 'center', padding: '2rem 0' }}>No pending payments.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {pendingContribs.map((contrib) => (
                  <div key={contrib.id} style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, background: '#F8FAFC' }}>
                    <div>
                      <p style={{ fontWeight: 700 }}>{contrib.member_name} ({contrib.member_phone})</p>
                      <p style={{ fontSize: '0.82rem', color: '#475569' }}>
                        Month {contrib.month} · <strong>{formatCurrency(contrib.amount)}</strong>
                        {contrib.late_fee > 0 ? ` + ${formatCurrency(contrib.late_fee)} late fee` : ''} · UTR: {contrib.upi_ref || 'N/A'}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" onClick={() => setInspectPayment(contrib)} className="btn-navy" style={{ padding: '8px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Eye size={14} /> Proof
                      </button>
                      <button type="button" onClick={() => handleApproveContribution(contrib.id)} className="btn-primary" style={{ width: 'auto', padding: '8px 14px', fontSize: '0.8rem' }}>
                        Approve
                      </button>
                      <button type="button" onClick={() => handleRejectContribution(contrib.id)} style={{ background: '#E11D48', color: '#FFFFFF', border: 'none', borderRadius: 10, padding: '8px 14px', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'start', maxWidth: 1020 }}>
            <div className="card">
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 14 }}>Bid & Penalty Rules</h3>
              <form onSubmit={handleSaveRules}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 }}>
                  <div>
                    <label className="input-label">Min Bid Reserve (₹)</label>
                    <input type="number" min="0" className="input-field" value={rulesForm.min_bid_amount} onChange={(e) => setRulesForm({ ...rulesForm, min_bid_amount: e.target.value })} />
                  </div>
                  <div>
                    <label className="input-label">Bid Step (₹)</label>
                    <input type="number" min="1" className="input-field" value={rulesForm.bid_step} onChange={(e) => setRulesForm({ ...rulesForm, bid_step: e.target.value })} required />
                  </div>
                  <div>
                    <label className="input-label">Late Fee (₹)</label>
                    <input type="number" min="0" className="input-field" value={rulesForm.late_fee_amount} onChange={(e) => setRulesForm({ ...rulesForm, late_fee_amount: e.target.value })} required />
                  </div>
                  <div>
                    <label className="input-label">Grace Days</label>
                    <input type="number" min="0" max="15" className="input-field" value={rulesForm.grace_days} onChange={(e) => setRulesForm({ ...rulesForm, grace_days: e.target.value })} required />
                  </div>
                </div>
                <button type="submit" disabled={actionLoading === 'rules'} className="btn-navy" style={{ padding: '10px 20px', fontSize: '0.84rem' }}>
                  <Save size={14} /> {actionLoading === 'rules' ? 'Saving...' : 'Save Rules'}
                </button>
              </form>
            </div>

            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <h3 style={{ fontWeight: 700, fontSize: '1.05rem' }}>Money Breakdown</h3>
                {data.accounting_check?.startsWith('✅') || data.accounting_check === 'OK' ? (
                  <span className="badge badge-verified" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle size={11} /> OK
                  </span>
                ) : (
                  <span className="badge badge-rejected" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <AlertTriangle size={11} /> Check
                  </span>
                )}
              </div>

              <table className="data-table">
                <tbody>
                  {[
                    ['Total Collected', formatCurrency(data.total_collected), 'var(--ink)'],
                    ['− Paid to Winners', `−${formatCurrency(data.total_paid_out)}`, 'var(--accent)'],
                    ['− Commission Earned', `−${formatCurrency(data.total_commission_earned)}`, '#B45309'],
                    ['= Pool Balance', formatCurrency(data.pool_balance), 'var(--accent)'],
                  ].map(([label, value, color], index) => (
                    <tr key={label} style={{ background: index === 3 ? 'var(--accent-soft)' : 'transparent' }}>
                      <td style={{ color: 'var(--ink-soft)', fontWeight: index === 3 ? 700 : 500 }}>{label}</td>
                      <td className="tabular" style={{ textAlign: 'right', fontWeight: 700, color }}>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ marginTop: 20, borderTop: '1px dashed #F6CBD3', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <span style={{ fontWeight: 700, color: '#BE123C', fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={15} /> Danger Zone
                </span>
                <button type="button" onClick={handleDeleteGroup} style={{ background: '#FDF2F4', border: '1px solid #F6CBD3', color: '#BE123C', borderRadius: 9, padding: '7px 14px', fontSize: '0.79rem', fontWeight: 700, cursor: 'pointer' }}>
                  Delete Group
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'auctions' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'start', maxWidth: 1020 }}>
            <div className="card">
              <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={18} color="#B45309" /> Auction Controls
              </h2>

              {isBidCompleted && (
                <div style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', color: 'var(--accent)', borderRadius: 9, padding: '8px 12px', fontSize: '0.81rem', fontWeight: 600, marginBottom: 12 }}>
                  Month {data.current_month} auction completed. Live actions remain disabled until the next auction begins.
                </div>
              )}

              {!currentOpenAuction && !isBidCompleted && !canOpenAuction && (
                <div style={{ background: 'var(--gold-soft)', border: '1px solid var(--gold-border)', color: '#925802', borderRadius: 9, padding: '8px 12px', fontSize: '0.81rem', fontWeight: 600, marginBottom: 12 }}>
                  {data.status !== 'active'
                    ? `Group is currently ${data.status}. Resume the group before opening an auction.`
                    : 'Pool balance is ₹0. Verify at least one member payment in the Payments tab before opening an auction.'}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={handleOpenAuction}
                  disabled={!canOpenAuction || actionLoading === 'open'}
                  className="btn-primary"
                >
                  {actionLoading === 'open'
                    ? 'Opening...'
                    : currentOpenAuction
                    ? 'Auction Live'
                    : isBidCompleted
                    ? 'Bid Completed'
                    : 'Open Auction'}
                </button>
                <button
                  type="button"
                  onClick={handleCloseAuction}
                  disabled={!currentOpenAuction || actionLoading === 'close'}
                  className="btn-danger"
                >
                  {actionLoading === 'close' ? 'Closing...' : 'Close & Pay'}
                </button>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.83rem', fontWeight: 600, color: 'var(--ink-soft)', marginBottom: 16, cursor: 'pointer' }}>
                <input type="checkbox" checked={useRandomDraw} onChange={(e) => setUseRandomDraw(e.target.checked)} disabled={!currentOpenAuction} />
                Random draw fallback if 0 bids
              </label>

              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 190 }}>
                  <label className="input-label">Schedule Auction Date</label>
                  <input className="input-field" type="datetime-local" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} />
                </div>
                <button type="button" onClick={handleSchedule} disabled={actionLoading === 'schedule'} className="btn-secondary">
                  {actionLoading === 'schedule' ? 'Saving...' : 'Set Schedule'}
                </button>
              </div>
            </div>

            <div className="card">
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 14 }}>Auction History</h3>
              {data.auctions.length === 0 ? (
                <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '1.5rem 0' }}>No auctions yet</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {data.auctions.map((auction) => (
                    <div key={auction.id} style={{ background: 'var(--surface-soft)', borderRadius: 10, padding: '12px 14px', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontWeight: 700 }}>Month {auction.month}</span>
                          <span className={`badge ${getStatusBadgeClass(auction.status)}`}>{auction.status}</span>
                          {auction.winner_name && (
                            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent)' }}>Winner: {auction.winner_name}</span>
                          )}
                        </div>
                        {auction.status === 'closed' && auction.winner_id && (
                          <button
                            type="button"
                            onClick={() => setPayoutTarget(auction)}
                            className={auction.has_payout_proof ? 'btn-secondary' : 'btn-navy'}
                            style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                          >
                            {auction.has_payout_proof ? `UTR: ${auction.payout_ref}` : 'Upload Payout Proof'}
                          </button>
                        )}
                      </div>
                      {auction.status === 'closed' && auction.winning_bid != null && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8, marginTop: 10 }}>
                          {[
                            ['Pool Snapshot', formatCurrency(auction.pool_snapshot)],
                            ['Winning Bid', formatCurrency(auction.winning_bid)],
                            ['Commission', formatCurrency(auction.commission_amount)],
                            ['Paid to Winner', formatCurrency(auction.payout_to_winner)],
                            ['Pool After', formatCurrency(auction.pool_after)],
                          ].map(([label, val]) => (
                            <div key={label} style={{ background: 'var(--surface)', borderRadius: 8, padding: '7px 10px', border: '1px solid var(--border)' }}>
                              <p style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{label}</p>
                              <p className="tabular" style={{ fontSize: '0.85rem', fontWeight: 700 }}>{val}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'bids' && currentOpenAuction && (
          <div className="card" style={{ maxWidth: 760 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700 }}>Live Bids</h3>
              <button type="button" onClick={fetchBids} className="btn-secondary" style={{ padding: '6px 14px', fontSize: '0.78rem' }}>↻ Refresh</button>
            </div>
            {bids.length === 0 ? (
              <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '2rem 0' }}>No bids yet</p>
            ) : (
              bids.map((bid) => (
                <div key={bid.bid_id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ width: 28, height: 28, borderRadius: '50%', background: bid.rank === 1 ? '#B45309' : 'var(--rail-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.78rem', fontWeight: 700, color: bid.rank === 1 ? '#FFFFFF' : 'var(--ink-soft)' }}>
                    {bid.rank}
                  </span>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontWeight: 600, fontSize: '0.88rem' }}>{bid.name}</p>
                  </div>
                  <p className="tabular" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, color: bid.rank === 1 ? 'var(--accent)' : 'var(--ink)' }}>
                    {formatCurrency(bid.bid_amount)}
                  </p>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'notices' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'start', maxWidth: 1020 }}>
            <div className="card">
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Megaphone size={18} color="var(--accent)" /> Post Group Notice
              </h3>
              <form onSubmit={handlePostNotice} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <textarea className="input-field" rows={3} placeholder="Notice message" value={noticeText} onChange={(e) => setNoticeText(e.target.value)} required />
                <button type="submit" className="btn-primary">Post Notice</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 12 }}>Notices ({notices.length})</h3>
              {notices.length === 0 ? (
                <p style={{ color: '#64748B', textAlign: 'center', padding: '2rem 0' }}>No notices posted</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {notices.map((n) => (
                    <div key={n.id} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <div>
                        <p style={{ fontWeight: 600, fontSize: '0.9rem' }}>{n.message}</p>
                        <p style={{ fontSize: '0.74rem', color: '#94A3B8', marginTop: 2 }}>{formatDateTime(n.created_at)}</p>
                      </div>
                      <button type="button" onClick={() => handleDeleteNotice(n.id)} style={{ background: '#FFFFFF', border: '1px solid #FECDD3', borderRadius: 8, padding: 6, cursor: 'pointer', color: '#E11D48' }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
