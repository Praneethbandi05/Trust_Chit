import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowRight, Bell, BookOpen, Calendar, Coins, CreditCard, Crown, LifeBuoy, Lock, MapPin, Megaphone, PauseCircle, Plus, RefreshCw, Search, Trophy, Users } from 'lucide-react';
import Navbar from '../components/Navbar';
import GroupDetailsModal from '../components/GroupDetailsModal';
import CreateGroupModal from '../components/dashboard/CreateGroupModal';
import GroupDiscoveryCard from '../components/dashboard/GroupDiscoveryCard';
import { SecureAvatar } from '../components/SecureMedia';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ModalShell from '../components/ui/ModalShell';
import { useAuth } from '../context/AuthContext';
import { declineInvite, discoverGroups, getAnnouncements, getDocStatus, getMyPaymentReminders, myGroups, myInvitations } from '../utils/api';
import { formatCurrency, getStatusBadgeClass } from '../utils/formatters';

const DAILY_QUOTES = [
  'Small consistent savings build lasting financial freedom.',
  'Trusted circles turn monthly discipline into milestone achievements.',
  'Wealth grows quietly where patience and community meet.',
  'Every timely contribution strengthens the promise you made to your future.',
  'Financial peace begins with transparency, trust, and steady habits.',
  'Discipline today creates opportunity tomorrow.',
  'Shared goals make big dreams lighter to carry.',
  'True prosperity is measured by consistency, not speed.',
  'Plan with clarity, save with purpose, and grow together.',
  'A strong financial foundation starts one reliable month at a time.',
  'Stewardship and patience outperform impulse every single time.',
  'When communities save together, everyone rises together.',
  'Consistency is the quiet engine behind every resilient portfolio.',
  'Keep your commitments sharp and your goals clear.',
  'Today’s steady contribution is tomorrow’s safety net.',
  'Smart habits compound faster than big promises.',
  'Clarity in numbers builds confidence in every decision.',
  'Patience turns ordinary savings into extraordinary readiness.',
  'Progress favors those who stay reliable every month.',
  'Financial dignity grows when trust is backed by accountability.',
  'Measure wealth not only by what you earn, but what you preserve.',
  'Strong habits outlast uncertain seasons.',
  'Simple plans, honored faithfully, deliver remarkable results.',
  'Collective trust transforms modest savings into meaningful capital.',
];

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 21) return 'Good Evening';
  return 'Good Night';
}

function getDailyQuote() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);
  return DAILY_QUOTES[dayOfYear % DAILY_QUOTES.length];
}

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const [myGroupList, setMyGroupList] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [localGroups, setLocalGroups] = useState([]);
  const [docStatus, setDocStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [showJoinSearch, setShowJoinSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locationInput, setLocationInput] = useState(user?.address || '');
  const [activeLocation, setActiveLocation] = useState(user?.address || '');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);

  useEffect(() => {
    if (user?.address && !activeLocation) {
      setLocationInput(user.address);
      setActiveLocation(user.address);
    }
  }, [user?.address, activeLocation]);

  const handleLocationSearch = async (e) => {
    e?.preventDefault();
    const loc = locationInput.trim();
    setSearchingLocation(true);
    try {
      const res = await discoverGroups({
        area: loc || undefined,
        random_local: !loc,
        limit: 12,
      });
      setLocalGroups(res.data || []);
      setActiveLocation(loc || user?.address || '');
    } catch {
      toast.error('Location search failed');
    } finally {
      setSearchingLocation(false);
    }
  };

  const handleResetLocation = async () => {
    const defLoc = user?.address || '';
    setLocationInput(defLoc);
    setActiveLocation(defLoc);
    setSearchingLocation(true);
    try {
      const res = await discoverGroups({ random_local: true, limit: 6 });
      setLocalGroups(res.data || []);
    } catch {
      toast.error('Failed to reload nearby groups');
    } finally {
      setSearchingLocation(false);
    }
  };

  const fetchAll = useCallback(async () => {
    try {
      const [mine, invites, dues, docs, local, notices] = await Promise.all([
        myGroups(),
        myInvitations(),
        getMyPaymentReminders(),
        getDocStatus(),
        discoverGroups({ random_local: true, limit: 6 }),
        getAnnouncements().catch(() => ({ data: [] })),
      ]);
      setMyGroupList(mine.data);
      setInvitations(invites.data || []);
      setReminders(dues.data || []);
      setAnnouncements(notices.data || []);
      setDocStatus(docs.data);
      setLocalGroups(local.data);
      await refreshUser();
    } catch {
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleDeclineInvitation = async (groupId) => {
    try {
      await declineInvite(groupId);
      toast.success('Invitation declined');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to decline invitation');
    }
  };

  const handleSearchGroups = async (e) => {
    e?.preventDefault();
    setSearching(true);
    try {
      const res = await discoverGroups({ q: searchQuery.trim() || undefined, limit: 20 });
      setSearchResults(res.data);
    } catch {
      toast.error('Search failed');
    } finally {
      setSearching(false);
    }
  };

  const openJoinModal = async () => {
    setShowJoinSearch(true);
    setSearching(true);
    try {
      const res = await discoverGroups({ limit: 12 });
      setSearchResults(res.data);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  if (loading) return <LoadingSpinner withNavbar />;

  const isAdminVerified = Boolean(docStatus?.is_fully_verified || user?.is_verified);

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      {showCreate && <CreateGroupModal user={user} onClose={() => setShowCreate(false)} onCreated={fetchAll} />}
      {selectedGroup && <GroupDetailsModal group={selectedGroup} onClose={() => setSelectedGroup(null)} onJoined={fetchAll} />}

      {showJoinSearch && (
        <ModalShell onClose={() => setShowJoinSearch(false)} maxWidth={840} zIndex={105}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <Users size={20} color="var(--accent)" />
            <h2 style={{ fontWeight: 700, fontSize: '1.22rem' }}>Find & Join Chit Group</h2>
          </div>

          <form onSubmit={handleSearchGroups} style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                className="input-field"
                style={{ paddingLeft: 40 }}
                placeholder="Search by Group ID, Name, or Area..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
              />
            </div>
            <button type="submit" className="btn-primary" style={{ width: 'auto', padding: '0 22px' }}>
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {searchResults.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '2.5rem', color: '#64748B' }}>
              No matching chit groups found.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 400px))', justifyContent: 'start', gap: 14 }}>
              {searchResults.map((group) => (
                <GroupDiscoveryCard
                  key={group.id}
                  group={group}
                  onMoreDetails={(selected) => {
                    setShowJoinSearch(false);
                    setSelectedGroup(selected);
                  }}
                />
              ))}
            </div>
          )}
        </ModalShell>
      )}

      <div className="page-shell">
        {/* Stylish Time-Based Welcome + Daily Quote */}
        <div
          style={{
            background: 'linear-gradient(135deg, var(--navy) 0%, #194A70 58%, var(--accent) 100%)',
            color: '#FFFFFF',
            borderRadius: 14,
            padding: '1.15rem 1.4rem',
            marginBottom: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
            boxShadow: '0 6px 20px -10px rgba(19, 59, 92, 0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <SecureAvatar userId={user?.id} name={user?.name} size={54} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                <h1
                  className="welcome-greeting"
                  style={{ fontSize: 'clamp(1.32rem, 2.3vw, 1.72rem)', fontWeight: 700, color: '#FFFFFF' }}
                >
                  {getTimeGreeting()}, <span style={{ fontStyle: 'italic', color: '#7CE8D2' }}>{user?.name}</span>
                </h1>
                <span
                  className="badge"
                  style={{
                    background: isAdminVerified ? 'rgba(72, 209, 181, 0.2)' : 'rgba(240, 180, 73, 0.22)',
                    color: isAdminVerified ? '#A7F3D0' : '#FDE68A',
                    border: `1px solid ${isAdminVerified ? 'rgba(110, 231, 183, 0.4)' : 'rgba(252, 211, 77, 0.4)'}`,
                  }}
                >
                  {isAdminVerified ? 'KYC Verified' : 'KYC Needed'}
                </span>
              </div>
              <p
                style={{
                  color: '#E2EDF7',
                  fontSize: '0.86rem',
                  fontStyle: 'italic',
                  marginTop: 5,
                  lineHeight: 1.45,
                }}
              >
                &ldquo;{getDailyQuote()}&rdquo;
              </p>
              <p style={{ color: '#B4CAE0', fontSize: '0.76rem', marginTop: 4, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>@{user?.username}</span>
                {user?.address && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} color="#7CE8D2" /> {user.address}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={openJoinModal}
              className="btn-primary"
              style={{ width: 'auto', padding: '9px 17px' }}
            >
              <Users size={15} /> Join Group
            </button>

            <button
              type="button"
              onClick={() => setShowCreate(true)}
              disabled={!isAdminVerified}
              className="btn-secondary"
              style={{
                width: 'auto',
                padding: '9px 16px',
                background: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                borderColor: 'rgba(255,255,255,0.28)',
                opacity: isAdminVerified ? 1 : 0.6,
                cursor: isAdminVerified ? 'pointer' : 'not-allowed',
              }}
            >
              {isAdminVerified ? <Plus size={15} /> : <Lock size={14} />}
              Create Group
            </button>

            <Link
              to="/passbook"
              className="btn-secondary"
              style={{
                textDecoration: 'none',
                padding: '9px 15px',
                background: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                borderColor: 'rgba(255,255,255,0.28)',
              }}
            >
              <BookOpen size={15} /> Passbook
            </Link>

            <Link to="/support" className="btn-secondary" style={{
              textDecoration: 'none',
              padding: '9px 15px',
              background: 'rgba(255,255,255,0.12)',
              color: '#FFFFFF',
              borderColor: 'rgba(255,255,255,0.28)',
            }}>
              <LifeBuoy size={15} /> Support
            </Link>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {!isAdminVerified && (
            <Link to="/profile" style={{ textDecoration: 'none', display: 'block', maxWidth: 640 }}>
              <div style={{ background: '#FEF7E6', border: '1px solid #F2D89C', borderLeft: '4px solid #B45309', borderRadius: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 11 }}>
                <AlertTriangle size={17} color="#B45309" style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, fontWeight: 700, color: '#9A4407', fontSize: '0.86rem' }}>
                  {docStatus?.admin_verification_status === 'pending'
                    ? 'KYC Verification Pending'
                    : `Complete KYC Vault (${docStatus?.uploaded_count || 0}/3)`}
                </div>
                <ArrowRight size={15} color="#B45309" />
              </div>
            </Link>
          )}

          {reminders.length > 0 && (
            <div className="list-panel" style={{ maxWidth: 760, borderLeft: '4px solid #B45309' }}>
              {reminders.map((rem) => (
                <div
                  key={`${rem.group_id}-${rem.month}`}
                  className="list-row"
                  style={{ flexWrap: 'wrap', background: '#FEFBF2' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Bell size={16} color="#B45309" style={{ flexShrink: 0 }} />
                    <div>
                      <p style={{ fontWeight: 700, color: 'var(--ink)', fontSize: '0.88rem' }}>
                        {rem.group_name} · Month {rem.month} ({formatCurrency(rem.amount)})
                      </p>
                      <p style={{ color: '#9A4407', fontSize: '0.78rem', fontWeight: 600 }}>
                        {rem.days_remaining === 0 ? 'Due today' : `Due in ${rem.days_remaining} day${rem.days_remaining > 1 ? 's' : ''}`}
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/payment/${rem.group_id}`}
                    className="btn-primary"
                    style={{ width: 'auto', padding: '6px 14px', textDecoration: 'none', fontSize: '0.8rem' }}
                  >
                    Pay Now
                  </Link>
                </div>
              ))}
            </div>
          )}

          {announcements.length > 0 && (
            <div className="list-panel" style={{ maxWidth: 760 }}>
              {announcements.map((a) => {
                const isImportant = a.priority === 'important';
                return (
                  <div
                    key={a.id}
                    className="list-row"
                    style={{
                      justifyContent: 'flex-start',
                      borderLeft: `3px solid ${isImportant ? '#BE123C' : 'var(--accent)'}`,
                    }}
                  >
                    <Megaphone size={16} color={isImportant ? '#BE123C' : 'var(--accent)'} style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.87rem', color: 'var(--ink)' }}>{a.title}</strong>
                        <span className={`badge ${isImportant ? 'badge-rejected' : 'badge-open'}`}>{a.priority}</span>
                      </div>
                      <p style={{ fontSize: '0.81rem', color: 'var(--ink-soft)', marginTop: 2 }}>
                        {a.message}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {invitations.length > 0 && (
            <div>
              <h2 style={{ fontWeight: 700, fontSize: '1.12rem', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={17} color="#D97706" /> Group Invitations ({invitations.length})
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 420px))', justifyContent: 'start', gap: 14 }}>
                {invitations.map((invite) => (
                  <div key={invite.id} className="card" style={{ border: '1px solid #FDE68A', background: '#FFFBEB' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span className="badge badge-navy">ID: {invite.group_code}</span>
                      <span className="badge badge-gold">Invited</span>
                    </div>
                    <h3 style={{ fontWeight: 700, marginBottom: 4 }}>{invite.name}</h3>
                    <p style={{ fontSize: '0.81rem', color: '#475569', marginBottom: 10 }}>
                      Leader: <strong>{invite.leader_name || 'Leader'}</strong> · {invite.area}
                    </p>
                    <p style={{ fontSize: '0.81rem', color: '#1D4ED8', fontWeight: 600, marginBottom: 12 }}>
                      {formatCurrency(invite.monthly_contribution)}/month · {invite.duration} months
                    </p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setSelectedGroup({ ...invite, my_membership_status: 'invited' })}
                        className="btn-primary"
                        style={{ flex: 1, padding: '8px 12px', fontSize: '0.81rem' }}
                      >
                        Review & Share Docs
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineInvitation(invite.id)}
                        className="btn-danger"
                        style={{ padding: '8px 12px', fontSize: '0.81rem' }}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* My Chit Groups */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 12 }}>
              <h2 style={{ fontWeight: 700, fontSize: '1.12rem' }}>
                My Chit Groups ({myGroupList.length})
              </h2>

              <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Coins size={14} color="var(--accent)" />
                  <strong className="tabular" style={{ color: 'var(--ink)' }}>
                    {myGroupList.filter((g) => g.my_membership_status === 'approved').length}
                  </strong>
                  <span>Active</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Crown size={14} color="#B45309" />
                  <strong className="tabular" style={{ color: 'var(--ink)' }}>
                    {myGroupList.filter((g) => g.organizer_id === user?.id).length}
                  </strong>
                  <span>Leading</span>
                </span>
              </div>
            </div>

            {myGroupList.length === 0 ? (
              <p style={{ color: 'var(--muted)', fontSize: '0.88rem', padding: '0.5rem 0' }}>
                No chit groups joined yet. Use Join Group or search nearby groups below.
              </p>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 440px))',
                  justifyContent: 'start',
                  gap: 16,
                }}
              >
                {myGroupList.map((group) => {
                  const isLeader = group.organizer_id === user?.id;
                  const isPending = group.my_membership_status === 'pending';
                  const totalValue = (group.monthly_contribution || 0) * (group.duration || 0);
                  const memberPct = Math.min(100, Math.round(((group.member_count || 0) / Math.max(1, group.duration || 1)) * 100));
                  const auctions = group.auction_summary || [];
                  const openAuction = auctions.find((a) => a.status === 'open');
                  const closedAuctions = auctions.filter((a) => a.status === 'closed');
                  const latestClosed = closedAuctions[closedAuctions.length - 1];
                  const nextMonthSlot =
                    (group.monthly_schedule || []).find((s) => s.month === closedAuctions.length + 1) ||
                    (group.monthly_schedule || [])[0];

                  return (
                    <div
                      key={group.id}
                      className="card card-interactive"
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '0.95rem 1.05rem',
                      }}
                    >
                      <div>
                        {/* Title & Status Badges */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                            <div
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: 9,
                                background: isLeader ? '#FEF7E6' : 'var(--accent-soft)',
                                border: `1px solid ${isLeader ? '#F2D89C' : 'var(--accent-border)'}`,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {isLeader ? <Crown size={16} color="#B45309" /> : <Coins size={16} color="var(--accent)" />}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <h3 style={{ fontWeight: 700, fontSize: '1.01rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {group.name}
                              </h3>
                              <p style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: 1 }}>
                                {group.area || 'N/A'} · Leader: <strong style={{ color: 'var(--ink-soft)' }}>{group.leader_name || 'Leader'}</strong> ({group.leader_mobile || 'N/A'})
                              </p>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 0 }}>
                            <span className="badge badge-navy">ID: {group.group_code}</span>
                            {isLeader && <span className="badge badge-gold">Leader</span>}
                            {openAuction && group.status === 'active' && <span className="badge badge-gold">Auction Live</span>}
                            {isPending ? (
                              <span className="badge badge-pending">Pending</span>
                            ) : (
                              <span className={`badge ${getStatusBadgeClass(group.status)}`}>
                                {group.status === 'paused' && <span className="status-dot-red" />}
                                {group.status === 'paused' ? 'Paused' : group.status}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 4-Metric Financial Strip */}
                        <div className="metric-strip-4" style={{ marginBottom: 9 }}>
                          <div className="metric-cell" style={{ padding: '7px 9px' }}>
                            <p style={{ color: 'var(--muted)', fontSize: '0.66rem', fontWeight: 600 }}>Total Chit</p>
                            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.85rem', marginTop: 1 }}>
                              {formatCurrency(totalValue)}
                            </p>
                          </div>
                          <div className="metric-cell" style={{ padding: '7px 9px' }}>
                            <p style={{ color: 'var(--muted)', fontSize: '0.66rem', fontWeight: 600 }}>Pool Balance</p>
                            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--accent)', marginTop: 1 }}>
                              {formatCurrency(group.pool_balance)}
                            </p>
                          </div>
                          <div className="metric-cell" style={{ padding: '7px 9px' }}>
                            <p style={{ color: 'var(--muted)', fontSize: '0.66rem', fontWeight: 600 }}>Monthly Pay</p>
                            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.85rem', marginTop: 1 }}>
                              {formatCurrency(group.monthly_contribution)}
                            </p>
                          </div>
                          <div className="metric-cell" style={{ padding: '7px 9px' }}>
                            <p style={{ color: 'var(--muted)', fontSize: '0.66rem', fontWeight: 600 }}>Commission</p>
                            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.85rem', color: '#B45309', marginTop: 1 }}>
                              {group.commission_percent}%
                            </p>
                          </div>
                        </div>

                        {/* Members Fill Progress & Ledger Row */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', color: 'var(--ink-soft)', marginBottom: 4 }}>
                          <span>
                            Members: <strong className="tabular">{group.member_count}/{group.duration}</strong> · Auctions: <strong className="tabular">{closedAuctions.length}/{group.duration}</strong>
                          </span>
                          <span className="tabular" style={{ color: 'var(--muted)' }}>
                            Collected {formatCurrency(group.total_collected)} · Paid {formatCurrency(group.total_paid_out)}
                          </span>
                        </div>
                        <div style={{ height: 4, borderRadius: 999, background: 'var(--rail-bg)', overflow: 'hidden', marginBottom: 8 }}>
                          <div style={{ height: '100%', width: `${memberPct}%`, background: isLeader ? '#B45309' : 'var(--accent)', borderRadius: 999 }} />
                        </div>

                        {/* Schedule / Latest Auction Status Strip */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 8,
                            padding: '6px 10px',
                            borderRadius: 8,
                            background: openAuction ? '#FEF7E6' : 'var(--surface-soft)',
                            border: `1px solid ${openAuction ? '#F2D89C' : 'var(--border)'}`,
                            fontSize: '0.73rem',
                            color: openAuction ? '#9A4407' : 'var(--ink-soft)',
                          }}
                        >
                          {openAuction ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
                              <Trophy size={12} color="#B45309" /> Month {openAuction.month} Live Auction Open
                            </span>
                          ) : latestClosed ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                              <Trophy size={12} color="#B45309" /> M{latestClosed.month} Winner: <strong>{latestClosed.winner_name || 'Member'}</strong> · {formatCurrency(latestClosed.payout_to_winner ?? latestClosed.winning_bid)}
                            </span>
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Calendar size={12} color="var(--accent)" /> {group.duration}-Month Tenure
                            </span>
                          )}

                          {nextMonthSlot && (
                            <span className="tabular" style={{ color: 'var(--muted)', fontWeight: 600 }}>
                              Due Day {nextMonthSlot.due_day} · Auction Day {nextMonthSlot.auction_day}
                            </span>
                          )}
                        </div>
                      </div>

                      {isPending ? (
                        <div style={{ background: '#FEF7E6', border: '1px solid #F2D89C', color: '#9A4407', padding: '7px 12px', borderRadius: 8, fontSize: '0.78rem', fontWeight: 600, textAlign: 'center' }}>
                          Awaiting Group Leader verification
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Link
                            to={`/group/${group.id}`}
                            className="btn-secondary"
                            style={{ flex: 1, padding: '7px 12px', textDecoration: 'none', fontSize: '0.81rem' }}
                          >
                            Open Group
                          </Link>
                          {isLeader ? (
                            <Link
                              to={`/group/${group.id}/leader`}
                              className="btn-navy"
                              style={{ flex: 1, padding: '7px 12px', textDecoration: 'none', fontSize: '0.81rem' }}
                            >
                              <Crown size={14} /> Leader Panel
                            </Link>
                          ) : group.status !== 'active' ? (
                            <button
                              type="button"
                              disabled
                              className="btn-secondary"
                              style={{ flex: 1, width: 'auto', padding: '7px 12px', fontSize: '0.81rem', color: '#B41D35', borderColor: '#F3BFC7', background: '#FDF0F2', opacity: 0.9, cursor: 'not-allowed' }}
                            >
                              <PauseCircle size={14} /> {group.status === 'paused' ? 'Payments Paused' : 'Closed'}
                            </button>
                          ) : (
                            <Link
                              to={`/payment/${group.id}`}
                              className="btn-primary"
                              style={{ flex: 1, width: 'auto', padding: '7px 12px', textDecoration: 'none', fontSize: '0.81rem' }}
                            >
                              <CreditCard size={14} /> Pay Chit
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Nearby / Location Group Discovery (Search beside title + compact List below) */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 10 }}>
              <h2 style={{ fontWeight: 700, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 7 }}>
                <MapPin size={16} color="var(--accent)" /> Chit Groups Near {activeLocation || 'Your Location'}
              </h2>

              <form onSubmit={handleLocationSearch} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <input
                  className="input-field"
                  style={{ width: 175, padding: '6px 10px', fontSize: '0.81rem' }}
                  placeholder={user?.address || 'Search location...'}
                  value={locationInput}
                  onChange={(e) => setLocationInput(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={searchingLocation}
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                >
                  <Search size={13} /> Search
                </button>
                {activeLocation !== (user?.address || '') && (
                  <button
                    type="button"
                    onClick={handleResetLocation}
                    className="btn-secondary"
                    style={{ padding: '6px 11px', fontSize: '0.8rem' }}
                  >
                    Nearby
                  </button>
                )}
                {localGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={fetchAll}
                    className="btn-secondary"
                    style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                    title="Refresh"
                  >
                    <RefreshCw size={13} />
                  </button>
                )}
              </form>
            </div>

            {localGroups.length === 0 ? (
              <p style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: '0.85rem', color: 'var(--muted)', padding: '6px 0' }}>
                <MapPin size={15} color="var(--accent)" /> No chit groups in {activeLocation || 'this location'}
              </p>
            ) : (
              <div className="list-panel" style={{ maxWidth: 780 }}>
                {localGroups.map((group) => (
                  <div key={group.id} className="list-row" style={{ flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--ink)' }}>{group.name}</span>
                        <span className="badge badge-navy">ID: {group.group_code}</span>
                        {group.my_membership_status === 'approved' && <span className="badge badge-verified">Joined</span>}
                        {group.my_membership_status === 'pending' && <span className="badge badge-pending">Pending</span>}
                      </div>
                      <p style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 3 }}>
                        {group.area || 'N/A'} · Leader: {group.leader_name || 'Leader'} · {group.member_count}/{group.duration} members
                      </p>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
                      <div style={{ textAlign: 'right' }}>
                        <p className="tabular" style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--accent)' }}>
                          {formatCurrency(group.monthly_contribution)}/mo
                        </p>
                        <p className="tabular" style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                          {group.duration} mos · {group.commission_percent}% fee
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedGroup(group)}
                        className="btn-navy"
                        style={{ padding: '6px 13px', fontSize: '0.79rem' }}
                      >
                        Details & Join
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
