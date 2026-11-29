import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Ban, PauseCircle } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import { adminHoldUser } from '../../utils/api';

export default function HoldUserModal({ target, onClose, onSaved }) {
  const [holdType, setHoldType] = useState('temporary');
  const [holdUntil, setHoldUntil] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const untilIso = holdType === 'temporary' && holdUntil ? new Date(holdUntil).toISOString() : null;
      await adminHoldUser(target.user_id, holdType, untilIso, reason.trim());
      toast.success(
        holdType === 'permanent'
          ? `${target.name} permanently held`
          : `${target.name} temporarily held`
      );
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update hold status');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth={440} zIndex={130}>
      <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.15rem', marginBottom: 4 }}>
        Hold Account — {target.name}
      </h2>
      <p style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: 16 }}>
        @{target.username}
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          {[
            { id: 'temporary', label: 'Temporary Hold', icon: PauseCircle },
            { id: 'permanent', label: 'Permanent Hold', icon: Ban },
          ].map((option) => {
            const active = holdType === option.id;
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setHoldType(option.id)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: active ? '2px solid #D97706' : '1.5px solid #E2E8F0',
                  background: active ? (option.id === 'permanent' ? '#FFF1F2' : '#FFFBEB') : '#FFFFFF',
                  color: active ? (option.id === 'permanent' ? '#9F1239' : '#92400E') : '#475569',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Icon size={15} /> {option.label}
              </button>
            );
          })}
        </div>

        {holdType === 'temporary' && (
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>
              Hold Until (Optional)
            </label>
            <input
              type="datetime-local"
              className="input-field"
              value={holdUntil}
              onChange={(e) => setHoldUntil(e.target.value)}
            />
          </div>
        )}

        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>
            Reason (Optional)
          </label>
          <input
            className="input-field"
            placeholder="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{
            width: '100%',
            padding: '11px 16px',
            borderRadius: 12,
            border: 'none',
            cursor: 'pointer',
            fontWeight: 700,
            background: holdType === 'permanent' ? '#E11D48' : '#D97706',
            color: '#FFFFFF',
          }}
        >
          {saving ? 'Updating...' : holdType === 'permanent' ? 'Confirm Permanent Hold' : 'Confirm Temporary Hold'}
        </button>
      </form>
    </ModalShell>
  );
}
