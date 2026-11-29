import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CheckCircle,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Layers,
  MapPin,
  PauseCircle,
  Phone,
  PlayCircle,
  Search,
  Trash2,
  Trophy,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { SecureAvatar } from '../components/SecureMedia';
import AdminAnalyticsTab from '../components/admin/AdminAnalyticsTab';
import AdminAuditTab from '../components/admin/AdminAuditTab';
import AdminDisputesTab from '../components/admin/AdminDisputesTab';
import AdminGroupOverviewModal from '../components/admin/AdminGroupOverviewModal';
import AdminNoticesTab from '../components/admin/AdminNoticesTab';
import AdminUserDetailModal from '../components/admin/AdminUserDetailModal';
import EditUserModal from '../components/admin/EditUserModal';
import HoldUserModal from '../components/admin/HoldUserModal';
import KycDocGrid from '../components/ui/KycDocGrid';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import {
  adminDeleteGroup,
  adminHoldUser,
  adminSetGroupStatus,
  adminVerifyUser,
  getAdminAnalytics,
  getAdminAuditLogs,
  getAdminGroupsOverview,
  getAdminPendingUsers,
  getAdminTickets,
  getAnnouncements,
} from '../utils/api';
import { extractCustomRemarks, formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/formatters';

function VerificationMark({ status, reviewedAt, remarks }) {
  if (status !== 'verified' && status !== 'rejected') return null;
  const approved = status === 'verified';
  const customNote = extractCustomRemarks(remarks);

  return (
    <span
      title={`${approved ? 'Approved' : 'Rejected'}${reviewedAt ? ` · ${formatDateTime(reviewedAt)}` : ''}${customNote ? ` (${customNote})` : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: '0.7rem',
        fontWeight: 700,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        background: approved ? '#ECFDF5' : '#FFF1F2',
        color: approved ? '#047857' : '#BE123C',
        border: `1px solid ${approved ? '#A7F3D0' : '#FECDD3'}`,
      }}
    >
      {approved ? <CheckCircle size={12} /> : <XCircle size={12} />}
      {approved ? 'Verified' : 'Rejected'}
    </span>
  );
}

const USER_SUB_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'verified', label: 'Verified' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All Users' },
];

const INSIGHT_SUB_TABS = [
  { id: 'analytics', label: 'Analytics' },
  { id: 'audit', label: 'Audit Logs' },
];

export default function AdminPanel() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') || 'groups';

  const isUsersSection = ['users', 'pending', 'verified', 'rejected', 'all'].includes(rawTab);
  const isInsightsSection = ['insights', 'analytics', 'audit'].includes(rawTab);

  const filter =
    rawTab === 'users'
      ? 'pending'
      : rawTab === 'insights'
      ? 'analytics'
      : rawTab;

  const [requests, setRequests] = useState([]);
  const [groups, setGroups] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [groupSearch, setGroupSearch] = useState('');
  const [debouncedGroupSearch, setDebouncedGroupSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [remarksMap, setRemarksMap] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [holdingUser, setHoldingUser] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [expandedDocUsers, setExpandedDocUsers] = useState({});
  const [selectedGroup, setSelectedGroup] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedGroupSearch(groupSearch.trim()), 220);
    return () => clearTimeout(timer);
  }, [groupSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (filter === 'groups') {
        const grpRes = await getAdminGroupsOverview(debouncedGroupSearch || undefined);
        setGroups(grpRes.data || []);
      } else if (filter === 'analytics') {
        const res = await getAdminAnalytics();
        setAnalytics(res.data);
      } else if (filter === 'audit') {
        const res = await getAdminAuditLogs();
        setAuditLogs(res.data || []);
      } else if (filter === 'notices') {
        const res = await getAnnouncements();
        setAnnouncements(res.data || []);
      } else if (filter === 'disputes') {
        const res = await getAdminTickets();
        setTickets(res.data || []);
      } else {
        const res = await getAdminPendingUsers(filter);
        const list = res.data?.requests || [];
        setRequests(list);
        setSelectedUser((prev) => (prev ? list.find((u) => u.user_id === prev.user_id) || null : null));
      }
      window.dispatchEvent(new Event('admin-counts-refresh'));
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [filter, debouncedGroupSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDecision = async (userId, approved, explicitRemarks) => {
    setBusyId(userId);
    try {
      const remarks = explicitRemarks !== undefined ? explicitRemarks : remarksMap[userId] || '';
      const res = await adminVerifyUser(userId, approved, remarks);
      toast.success(res.data?.message || 'Verification updated');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update status');
    } finally {
      setBusyId(null);
    }
  };

  const handleReleaseHold = async (req) => {
    setBusyId(req.user_id);
    try {
      await adminHoldUser(req.user_id, 'active');
      toast.success(`${req.name} hold released`);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to release hold');
    } finally {
      setBusyId(null);
    }
  };

  const toggleUserDocs = (userId) => {
    setExpandedDocUsers((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  const handleGroupTempHold = async (group) => {
    const nextStatus = group.status === 'paused' ? 'active' : 'paused';
    setBusyId(`grp-${group.id}`);
    try {
      await adminSetGroupStatus(group.id, nextStatus);
      toast.success(nextStatus === 'paused' ? `${group.name} put on temporary hold` : `${group.name} resumed`);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update group status');
    } finally {
      setBusyId(null);
    }
  };

  const handleGroupDelete = async (group) => {
    if (!window.confirm(`Permanently delete "${group.name}" (${group.group_code}) and all its auctions, bids, payments, and members? This cannot be undone.`)) {
      return;
    }
    setBusyId(`grp-${group.id}`);
    try {
      await adminDeleteGroup(group.id);
      toast.success(`${group.name} permanently deleted`);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to delete group');
    } finally {
      setBusyId(null);
    }
  };

  const pageTitle = isUsersSection
    ? 'Users & KYC Verification'
    : isInsightsSection
    ? 'Platform Insights'
    : filter === 'notices'
    ? 'Platform Notices'
    : filter === 'disputes'
    ? 'Support & Disputes'
    : 'Chit Groups Overview';

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <EditUserModal target={editingUser} onClose={() => setEditingUser(null)} onSaved={loadData} />
      <HoldUserModal target={holdingUser} onClose={() => setHoldingUser(null)} onSaved={loadData} />
      <AdminUserDetailModal
        user={selectedUser}
        onClose={() => setSelectedUser(null)}
        onEdit={(u) => setEditingUser(u)}
        onHold={(u) => setHoldingUser(u)}
        onReleaseHold={handleReleaseHold}
        onDecision={handleDecision}
        busy={busyId === selectedUser?.user_id}
      />
      <AdminGroupOverviewModal group={selectedGroup} onClose={() => setSelectedGroup(null)} onUpdated={loadData} />

      <div className="page-shell">
        {/* Crisp Editorial Page Header + Grouped Sub-Tab Bar */}
        <div className="page-header">
          <div>
            <h1 style={{ fontWeight: 800, fontSize: '1.45rem' }}>{pageTitle}</h1>
          </div>

          {filter === 'groups' && (
            <div style={{ position: 'relative', minWidth: 260, flex: '0 1 340px' }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                className="input-field"
                style={{ paddingLeft: 36 }}
                placeholder="Search ID, group, or area..."
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
              />
            </div>
          )}

          {isUsersSection && (
            <div className="tab-rail">
              {USER_SUB_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSearchParams({ tab: t.id })}
                  className={`tab-pill ${filter === t.id ? 'active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {isInsightsSection && (
            <div className="tab-rail">
              {INSIGHT_SUB_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSearchParams({ tab: t.id })}
                  className={`tab-pill ${filter === t.id ? 'active' : ''}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {filter === 'groups' ? (
          loading ? (
            <LoadingSpinner />
          ) : groups.length === 0 ? (
            <p style={{ padding: '1.5rem 0', color: 'var(--muted)', fontSize: '0.9rem' }}>
              No chit groups found.
            </p>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 430px))',
                justifyContent: 'start',
                gap: 16,
              }}
            >
              {groups.map((group) => {
                const closedAuctions = (group.auction_dates || []).filter((a) => a.status === 'closed' && a.winner_name);
                const latestWin = closedAuctions[closedAuctions.length - 1];
                const members = group.member_names || [];
                const isPaused = group.status === 'paused';
                const groupBusy = busyId === `grp-${group.id}`;

                return (
                  <div
                    key={group.id}
                    className="card card-interactive"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '0.9rem 1.05rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 9,
                              background: 'var(--accent-soft)',
                              border: '1px solid var(--accent-border)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Layers size={15} color="var(--accent)" />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <h3 style={{ fontWeight: 700, fontSize: '0.98rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {group.name}
                            </h3>
                            <span className="badge badge-navy" style={{ marginTop: 2 }}>ID: {group.group_code}</span>
                          </div>
                        </div>
                        <span className={`badge ${getStatusBadgeClass(group.status)}`}>
                          {isPaused && <span className="status-dot-red" />}
                          {isPaused ? 'Paused' : group.status}
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px 8px', fontSize: '0.78rem', color: 'var(--ink-soft)', marginBottom: 8 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <MapPin size={12} color="var(--accent)" /> {group.area || 'N/A'}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <User size={12} color="var(--ink)" /> {group.leader_name || 'N/A'}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Phone size={12} color="#B45309" /> {group.leader_mobile || 'N/A'}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Users size={12} color="var(--accent)" /> {group.member_count}/{group.duration} Members
                        </span>
                      </div>

                      {members.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
                          {members.slice(0, 4).map((m, idx) => (
                            <span
                              key={`${m.name}-${idx}`}
                              style={{
                                fontSize: '0.69rem',
                                fontWeight: 600,
                                padding: '1.5px 8px',
                                borderRadius: 999,
                                background: m.role === 'leader' ? 'var(--accent-soft)' : 'var(--surface-soft)',
                                color: m.role === 'leader' ? 'var(--accent)' : 'var(--ink-soft)',
                                border: '1px solid var(--border)',
                              }}
                            >
                              {m.name}
                            </span>
                          ))}
                          {members.length > 4 && (
                            <span style={{ fontSize: '0.69rem', fontWeight: 700, padding: '1.5px 6px', borderRadius: 999, background: 'var(--rail-bg)', color: 'var(--muted)' }}>
                              +{members.length - 4}
                            </span>
                          )}
                        </div>
                      )}

                      {latestWin && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '5px 9px',
                            borderRadius: 8,
                            background: '#FEF7E6',
                            border: '1px solid #F2D89C',
                            color: '#9A4407',
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            marginBottom: 8,
                          }}
                        >
                          <Trophy size={12} color="#B45309" style={{ flexShrink: 0 }} />
                          <span>
                            Month {latestWin.month}: {latestWin.winner_name} ({formatCurrency(latestWin.payout_to_winner ?? latestWin.winning_bid)})
                          </span>
                        </div>
                      )}

                      <div className="metric-strip-4">
                        <div className="metric-cell" style={{ padding: '6px 8px' }}>
                          <p style={{ color: 'var(--muted)', fontSize: '0.65rem', fontWeight: 600 }}>Total Chit</p>
                          <p className="tabular" style={{ fontWeight: 700, fontSize: '0.83rem', marginTop: 1 }}>
                            {formatCurrency((group.monthly_contribution || 0) * (group.duration || 0))}
                          </p>
                        </div>
                        <div className="metric-cell" style={{ padding: '6px 8px' }}>
                          <p style={{ color: 'var(--muted)', fontSize: '0.65rem', fontWeight: 600 }}>Monthly</p>
                          <p className="tabular" style={{ fontWeight: 700, fontSize: '0.83rem', color: 'var(--accent)', marginTop: 1 }}>
                            {formatCurrency(group.monthly_contribution)}
                          </p>
                        </div>
                        <div className="metric-cell" style={{ padding: '6px 8px' }}>
                          <p style={{ color: 'var(--muted)', fontSize: '0.65rem', fontWeight: 600 }}>Duration</p>
                          <p className="tabular" style={{ fontWeight: 700, fontSize: '0.83rem', marginTop: 1 }}>
                            {group.duration} mos
                          </p>
                        </div>
                        <div className="metric-cell" style={{ padding: '6px 8px' }}>
                          <p style={{ color: 'var(--muted)', fontSize: '0.65rem', fontWeight: 600 }}>Auctions</p>
                          <p className="tabular" style={{ fontWeight: 700, fontSize: '0.83rem', marginTop: 1 }}>
                            {group.auction_dates?.length || 0}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedGroup(group)}
                        className="btn-secondary"
                        style={{ flex: 1, padding: '6px 10px', fontSize: '0.78rem' }}
                      >
                        <Eye size={13} /> Inspect
                      </button>
                      <button
                        type="button"
                        disabled={groupBusy}
                        onClick={() => handleGroupTempHold(group)}
                        className={isPaused ? 'btn-primary' : 'btn-gold'}
                        style={{ width: 'auto', padding: '6px 11px', fontSize: '0.78rem' }}
                      >
                        {isPaused ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
                        {isPaused ? 'Resume' : 'Temp Hold'}
                      </button>
                      <button
                        type="button"
                        disabled={groupBusy}
                        onClick={() => handleGroupDelete(group)}
                        className="btn-danger"
                        style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                        title="Delete Group Permanently"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : loading ? (
          <LoadingSpinner />
        ) : filter === 'analytics' ? (
          <AdminAnalyticsTab analytics={analytics} />
        ) : filter === 'audit' ? (
          <AdminAuditTab logs={auditLogs} />
        ) : filter === 'notices' ? (
          <AdminNoticesTab announcements={announcements} onReload={loadData} />
        ) : filter === 'disputes' ? (
          <AdminDisputesTab tickets={tickets} onReload={loadData} />
        ) : requests.length === 0 ? (
          <p style={{ padding: '1.5rem 0', color: 'var(--muted)', fontSize: '0.9rem' }}>
            No users in this view.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 410px))',
              justifyContent: 'start',
              gap: 16,
            }}
          >
            {requests.map((req) => {
              const accountStatus = req.account_status || 'active';
              const isHeld = accountStatus === 'temporary' || accountStatus === 'permanent';
              const docsVisible = Boolean(expandedDocUsers[req.user_id]);
              const docCount = (req.documents || []).length;

              return (
                <div
                  key={req.user_id}
                  onClick={() => setSelectedUser(req)}
                  className="card card-interactive"
                  style={{
                    padding: '1rem 1.1rem',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  {/* Top Header Row: Avatar + Name/@username | Single-Line Status Badges */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <SecureAvatar userId={req.user_id} name={req.name} size={40} />
                      <div style={{ minWidth: 0 }}>
                        <h2 style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {req.name}
                        </h2>
                        <p style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 1 }}>
                          @{req.username}
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0 }}>
                      {req.admin_verification_status === 'pending' && (
                        <span className="badge badge-pending">pending</span>
                      )}
                      {req.admin_verification_status === 'not_submitted' && (
                        <span className="badge badge-navy">No KYC</span>
                      )}
                      <VerificationMark
                        status={req.admin_verification_status}
                        reviewedAt={req.admin_reviewed_at}
                        remarks={req.admin_remarks}
                      />
                      {isHeld && (
                        <span className={`badge ${getStatusBadgeClass(accountStatus)}`}>
                          {accountStatus === 'permanent' ? 'Perm Hold' : 'Temp Hold'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Clean Metadata Row (no inner box wrapper) */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '6px 12px',
                      padding: '6px 0',
                      borderTop: '1px solid var(--border)',
                      borderBottom: '1px solid var(--border)',
                      fontSize: '0.78rem',
                      color: 'var(--ink-soft)',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Phone size={12} color="var(--accent)" style={{ flexShrink: 0 }} />
                      <span className="tabular">{req.phone || 'N/A'}</span>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <MapPin size={12} color="var(--accent)" style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{req.address || 'Not set'}</span>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <User size={12} color="#B45309" style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        UPI: <strong>{req.upi_id || 'Not set'}</strong>
                      </span>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)' }}>
                      <FileText size={12} color="var(--muted)" style={{ flexShrink: 0 }} />
                      <span className="tabular">
                        {req.admin_reviewed_at ? formatDateTime(req.admin_reviewed_at) : `${docCount}/3 Docs`}
                      </span>
                    </span>
                  </div>

                  {/* Clean Action Footer */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => toggleUserDocs(req.user_id)}
                      className="btn-secondary"
                      style={{ padding: '6px 12px', fontSize: '0.77rem' }}
                    >
                      {docsVisible ? <EyeOff size={13} /> : <FileText size={13} />}
                      {docsVisible ? 'Hide Documents' : `Documents (${docCount}/3)`}
                    </button>

                    <div style={{ display: 'flex', gap: 7 }}>
                      <button
                        type="button"
                        onClick={() => setEditingUser(req)}
                        className="btn-secondary"
                        style={{ padding: '6px 11px', fontSize: '0.77rem' }}
                      >
                        <Edit3 size={13} /> Edit
                      </button>

                      {isHeld ? (
                        <button
                          type="button"
                          onClick={() => handleReleaseHold(req)}
                          disabled={busyId === req.user_id}
                          className="btn-primary"
                          style={{ width: 'auto', padding: '6px 12px', fontSize: '0.77rem' }}
                        >
                          <PlayCircle size={13} /> Release
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setHoldingUser(req)}
                          className="btn-gold"
                          style={{ padding: '6px 12px', fontSize: '0.77rem' }}
                        >
                          <PauseCircle size={13} /> Hold
                        </button>
                      )}
                    </div>
                  </div>

                  {docsVisible && (
                    <div onClick={(e) => e.stopPropagation()}>
                      <KycDocGrid documents={req.documents} emptyText="Missing" height={84} compact />
                    </div>
                  )}

                  {req.admin_verification_status === 'pending' && (
                    <div
                      style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--border)' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        className="input-field"
                        style={{ flex: 1, minWidth: 150, padding: '6px 10px', fontSize: '0.8rem' }}
                        placeholder="Remarks (optional)"
                        value={remarksMap[req.user_id] ?? (req.admin_remarks || '')}
                        onChange={(e) => setRemarksMap({ ...remarksMap, [req.user_id]: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => handleDecision(req.user_id, true)}
                        disabled={busyId === req.user_id}
                        className="btn-primary"
                        style={{ width: 'auto', padding: '6px 12px', fontSize: '0.78rem' }}
                      >
                        <CheckCircle size={13} /> Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(req.user_id, false)}
                        disabled={busyId === req.user_id}
                        className="btn-danger"
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                      >
                        <XCircle size={13} /> Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
