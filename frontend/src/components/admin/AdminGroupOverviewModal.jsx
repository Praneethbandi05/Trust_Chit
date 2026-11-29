import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Archive, Calendar, Clock, PauseCircle, PlayCircle, RefreshCw, Trash2, Users, X } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import MonthlyScheduleTable from '../ui/MonthlyScheduleTable';
import { adminDeleteGroup, adminSetGroupStatus, adminTransferLeader } from '../../utils/api';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../../utils/formatters';

export default function AdminGroupOverviewModal({ group, onClose, onUpdated }) {
  const [newLeaderId, setNewLeaderId] = useState('');
  const [busy, setBusy] = useState(false);

  if (!group) return null;

  const schedule = group.monthly_schedule || [];
  const auctionDates = group.auction_dates || [];
  const memberNames = group.member_names || [];
  const eligibleMembers = memberNames.filter((m) => m.role !== 'leader');

  const handleStatusChange = async (nextStatus) => {
    setBusy(true);
    try {
      await adminSetGroupStatus(group.id, nextStatus);
      toast.success(`Group set to ${nextStatus}`);
      onUpdated?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update status');
    } finally {
      setBusy(false);
    }
  };

  const handleTransferLeader = async (e) => {
    e.preventDefault();
    if (!newLeaderId) return;
    setBusy(true);
    try {
      const res = await adminTransferLeader(group.id, Number(newLeaderId));
      toast.success(res.data?.message || 'Leadership transferred');
      setNewLeaderId('');
      onUpdated?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Transfer failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm(`Permanently delete "${group.name}" (${group.group_code}) and all its auctions, bids, payments, and members?`)) {
      return;
    }
    setBusy(true);
    try {
      await adminDeleteGroup(group.id);
      toast.success(`Group ${group.name} permanently deleted`);
      onUpdated?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to delete group');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth={760} padding={0} zIndex={130} hideDefaultClose>
      <div
        style={{
          background: '#133B5C',
          color: '#FFFFFF',
          padding: '1.45rem 1.7rem',
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close group overview"
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            background: 'rgba(255,255,255,0.12)',
            border: 'none',
            borderRadius: 8,
            padding: 6,
            cursor: 'pointer',
            color: '#FFFFFF',
          }}
        >
          <X size={18} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <span className="badge badge-gold">Group ID: {group.group_code}</span>
          <span className={`badge ${getStatusBadgeClass(group.status)}`}>
            {group.status === 'paused' && <span className="status-dot-red" />}
            {group.status === 'paused' ? 'Paused' : group.status}
          </span>
        </div>
        <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: '1.4rem', fontWeight: 700, color: '#FFFFFF' }}>
          {group.name}
        </h2>
        {group.description && <p style={{ color: '#CBD5E1', fontSize: '0.84rem', marginTop: 4 }}>{group.description}</p>}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12,
            marginTop: 14,
            background: 'rgba(255,255,255,0.08)',
            borderRadius: 12,
            padding: '12px 14px',
          }}
        >
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Area / Location</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: 2 }}>{group.area || 'N/A'}</p>
          </div>
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Group Leader</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: 2 }}>{group.leader_name || 'Leader'}</p>
          </div>
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Leader Mobile</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: 2 }}>{group.leader_mobile || 'N/A'}</p>
          </div>
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Total Members</p>
            <p style={{ fontWeight: 700, fontSize: '0.92rem', color: '#48D1B5', marginTop: 2 }}>
              {group.member_count} / {group.duration} members
            </p>
          </div>
        </div>
      </div>

      <div style={{ padding: '1.5rem 1.75rem' }}>
        {/* Admin Lifecycle & Leader Transfer Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 18, background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 10, padding: '11px 14px' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {group.status !== 'active' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStatusChange('active')}
                className="btn-primary"
                style={{ width: 'auto', padding: '7px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <PlayCircle size={14} /> Resume
              </button>
            )}
            {group.status !== 'paused' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStatusChange('paused')}
                className="btn-gold"
                style={{ padding: '7px 14px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <PauseCircle size={14} /> Temp Hold
              </button>
            )}
            {group.status !== 'archived' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStatusChange('archived')}
                className="btn-secondary"
                style={{ padding: '7px 13px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <Archive size={14} /> Archive
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={handleDeleteGroup}
              className="btn-danger"
              style={{ padding: '7px 13px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Trash2 size={14} /> Delete Permanently
            </button>
          </div>

          {eligibleMembers.length > 0 && (
            <form onSubmit={handleTransferLeader} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                className="input-field"
                style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }}
                value={newLeaderId}
                onChange={(e) => setNewLeaderId(e.target.value)}
              >
                <option value="">Transfer Leader...</option>
                {eligibleMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.name}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!newLeaderId || busy}
                className="btn-navy"
                style={{ padding: '7px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <RefreshCw size={13} /> Transfer
              </button>
            </form>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 20 }}>
          <div className="stat-tile">
            <p style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Monthly Installment</p>
            <p className="tabular" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.22rem', color: 'var(--accent)', marginTop: 4 }}>
              {formatCurrency(group.monthly_contribution)}
            </p>
          </div>
          <div className="stat-tile">
            <p style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Total Chit Value</p>
            <p className="tabular" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.22rem', color: 'var(--ink)', marginTop: 4 }}>
              {formatCurrency(group.total_chit_value)}
            </p>
          </div>
          <div className="stat-tile">
            <p style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>Duration & Fee</p>
            <p className="tabular" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.22rem', color: '#B45309', marginTop: 4 }}>
              {group.duration} mos · {group.commission_percent}%
            </p>
          </div>
        </div>

        <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
          <Users size={16} color="var(--accent)" /> Group Members ({memberNames.length})
        </h3>
        {memberNames.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '0.84rem', background: '#F8FAFC', borderRadius: 10, padding: '12px 14px', marginBottom: 20 }}>
            No approved members yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
            {memberNames.map((member) => (
              <div
                key={`${member.user_id}-${member.name}`}
                style={{
                  background: member.role === 'leader' ? '#FFFBEB' : '#F8FAFC',
                  border: `1px solid ${member.role === 'leader' ? '#FFFFFF' : '#E2E8F0'}`,
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: '#0F172A',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>{member.name}</span>
                {member.role === 'leader' && (
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#B45309', textTransform: 'uppercase' }}>
                    Leader
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
          <Clock size={16} color="#D97706" /> Auction Dates & Status ({auctionDates.length})
        </h3>
        {auctionDates.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '0.84rem', background: '#F8FAFC', borderRadius: 10, padding: '12px 14px', marginBottom: 20 }}>
            No auctions scheduled or opened yet for this group.
          </p>
        ) : (
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 14, overflow: 'hidden', marginBottom: 20 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Status</th>
                  <th>Winner</th>
                  <th>Amount</th>
                  <th>Scheduled</th>
                  <th>Closed</th>
                </tr>
              </thead>
              <tbody>
                {auctionDates.map((auction) => (
                  <tr key={auction.month}>
                    <td style={{ fontWeight: 700 }}>Month {auction.month}</td>
                    <td>
                      <span className={`badge ${getStatusBadgeClass(auction.status)}`}>{auction.status}</span>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {auction.winner_name || '—'}
                    </td>
                    <td className="tabular" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                      {auction.payout_to_winner != null
                        ? formatCurrency(auction.payout_to_winner)
                        : auction.winning_bid != null
                        ? formatCurrency(auction.winning_bid)
                        : '—'}
                    </td>
                    <td style={{ color: '#475569' }}>{formatDateTime(auction.scheduled_date)}</td>
                    <td style={{ color: '#475569' }}>{formatDateTime(auction.closed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
          <Calendar size={16} color="var(--accent)" /> Monthly Chit Schedule
        </h3>
        <MonthlyScheduleTable schedule={schedule} maxHeight={230} />
      </div>
    </ModalShell>
  );
}
