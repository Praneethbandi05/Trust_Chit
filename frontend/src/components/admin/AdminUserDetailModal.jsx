import React, { useEffect, useState } from 'react';
import {
  CheckCircle,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  MapPin,
  PauseCircle,
  Phone,
  PlayCircle,
  ShieldCheck,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { SecureAvatar } from '../SecureMedia';
import KycDocGrid from '../ui/KycDocGrid';
import ModalShell from '../ui/ModalShell';
import { formatDateTime, getStatusBadgeClass } from '../../utils/formatters';

export default function AdminUserDetailModal({
  user,
  onClose,
  onEdit,
  onHold,
  onReleaseHold,
  onDecision,
  busy = false,
}) {
  const [showDocs, setShowDocs] = useState(false);
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    setShowDocs(false);
    setRemarks(user?.admin_remarks || '');
  }, [user]);

  if (!user) return null;

  const accountStatus = user.account_status || 'active';
  const isHeld = accountStatus === 'temporary' || accountStatus === 'permanent';
  const docCount = (user.documents || []).length;

  return (
    <ModalShell onClose={onClose} maxWidth={720} padding={0} zIndex={125} hideDefaultClose>
      <div
        style={{
          background: '#17211E',
          color: '#FFFFFF',
          padding: '1.35rem 1.6rem',
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close user details"
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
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

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingRight: 36 }}>
          <SecureAvatar userId={user.user_id} name={user.name} size={52} />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.28rem', fontWeight: 800, color: '#FFFFFF' }}>{user.name}</h2>
              <span className={`badge ${getStatusBadgeClass(user.admin_verification_status)}`}>
                {user.admin_verification_status?.replace('_', ' ')}
              </span>
              {isHeld && (
                <span className={`badge ${getStatusBadgeClass(accountStatus)}`}>
                  {accountStatus === 'permanent' ? 'Perm Hold' : 'Temp Hold'}
                </span>
              )}
            </div>
            <p style={{ color: '#CBD5E1', fontSize: '0.83rem', marginTop: 3 }}>
              @{user.username} · User #{user.user_id}
            </p>
          </div>
        </div>
      </div>

      <div style={{ padding: '1.35rem 1.6rem', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Full User Profile Details */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 10,
          }}
        >
          {[
            { icon: Phone, label: 'Mobile', value: user.phone || 'N/A' },
            { icon: MapPin, label: 'Location', value: user.address || 'Not set' },
            { icon: Wallet, label: 'UPI ID', value: user.upi_id || 'Not set' },
            { icon: ShieldCheck, label: 'KYC Status', value: (user.admin_verification_status || 'not_submitted').replace('_', ' ').toUpperCase() },
            { icon: User, label: 'Account State', value: isHeld ? (accountStatus === 'permanent' ? 'Permanent Hold' : 'Temporary Hold') : 'Active' },
            { icon: FileText, label: 'Documents Uploaded', value: `${docCount} / 3` },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                borderRadius: 11,
                padding: '9px 12px',
              }}
            >
              <p style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <item.icon size={11} color="var(--accent)" /> {item.label}
              </p>
              <p style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink)', marginTop: 3, wordBreak: 'break-word' }}>
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {/* Dates & Admin Review / Hold Metadata */}
        <div
          style={{
            background: 'var(--surface-soft)',
            border: '1px solid var(--border)',
            borderRadius: 11,
            padding: '10px 13px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 8,
            fontSize: '0.79rem',
            color: 'var(--ink-soft)',
          }}
        >
          <div><strong>Joined:</strong> {user.created_at ? formatDateTime(user.created_at) : 'N/A'}</div>
          <div><strong>Last Login:</strong> {user.last_login_at ? formatDateTime(user.last_login_at) : 'Never'}</div>
          {user.admin_reviewed_at && (
            <div><strong>Reviewed:</strong> {formatDateTime(user.admin_reviewed_at)} ({user.admin_reviewed_by_name || 'Admin'})</div>
          )}
          {user.admin_remarks && (
            <div><strong>Admin Remarks:</strong> {user.admin_remarks}</div>
          )}
          {isHeld && user.hold_until && (
            <div><strong>Hold Until:</strong> {formatDateTime(user.hold_until)}</div>
          )}
          {isHeld && user.hold_reason && (
            <div><strong>Hold Reason:</strong> {user.hold_reason}</div>
          )}
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onEdit?.(user)}
            className="btn-secondary"
            style={{ padding: '8px 14px', fontSize: '0.82rem' }}
          >
            <Edit3 size={14} /> Edit Profile & Password
          </button>
          {isHeld ? (
            <button
              type="button"
              onClick={() => onReleaseHold?.(user)}
              disabled={busy}
              className="btn-primary"
              style={{ width: 'auto', padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <PlayCircle size={14} /> Release Hold
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onHold?.(user)}
              className="btn-gold"
              style={{ padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <PauseCircle size={14} /> Hold Account
            </button>
          )}
        </div>

        {/* Click-to-Reveal KYC Documents */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showDocs ? 12 : 0 }}>
            <span style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 7, color: 'var(--ink)' }}>
              <FileText size={16} color="#2563EB" /> KYC Documents ({docCount}/3)
            </span>
            <button
              type="button"
              onClick={() => setShowDocs((prev) => !prev)}
              className="btn-secondary"
              style={{ padding: '6px 13px', fontSize: '0.79rem' }}
            >
              {showDocs ? <EyeOff size={14} /> : <Eye size={14} />}
              {showDocs ? 'Hide Documents' : 'View Documents'}
            </button>
          </div>

          {showDocs && <KycDocGrid documents={user.documents} emptyText="Missing" height={130} />}
        </div>

        {/* Pending Review Decision Controls */}
        {user.admin_verification_status === 'pending' && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="input-field"
              style={{ flex: 1, minWidth: 180, padding: '8px 12px', fontSize: '0.83rem' }}
              placeholder="Remarks (optional)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
            <button
              type="button"
              onClick={() => onDecision?.(user.user_id, true, remarks)}
              disabled={busy}
              className="btn-primary"
              style={{ width: 'auto', padding: '8px 16px', fontSize: '0.82rem' }}
            >
              <CheckCircle size={14} /> Verify User
            </button>
            <button
              type="button"
              onClick={() => onDecision?.(user.user_id, false, remarks)}
              disabled={busy}
              className="btn-danger"
              style={{ padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <XCircle size={14} /> Reject
            </button>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
