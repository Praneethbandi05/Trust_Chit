import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Upload } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import KycDocGrid from '../ui/KycDocGrid';
import { SecureAvatar, SecureDocPreview } from '../SecureMedia';
import { uploadPayoutProof } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';

export function SharedDocsInspectModal({ member, onClose, onAccept, onReject }) {
  const [remarks, setRemarks] = useState('');
  if (!member) return null;

  return (
    <ModalShell onClose={onClose} maxWidth={780} zIndex={130}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <SecureAvatar userId={member.user_id} name={member.name} size={46} />
        <div>
          <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.2rem' }}>
            {member.name}
          </h2>
          <p style={{ fontSize: '0.82rem', color: '#64748B' }}>
            @{member.username} · {member.phone} · {member.address || 'N/A'}
          </p>
        </div>
      </div>

      <KycDocGrid documents={member.shared_documents || []} emptyText="Document missing" height={160} />

      {member.status === 'pending' && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="input-field"
            style={{ flex: 1, minWidth: 200 }}
            placeholder="Remarks (optional)"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              onAccept(member.user_id, member.name);
              onClose();
            }}
            className="btn-primary"
            style={{ width: 'auto', padding: '10px 20px' }}
          >
            Verify & Add
          </button>
          <button
            type="button"
            onClick={() => {
              onReject(member.user_id, member.name, remarks);
              onClose();
            }}
            style={{ background: '#E11D48', color: '#FFFFFF', border: 'none', borderRadius: 12, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}
          >
            Reject
          </button>
        </div>
      )}
    </ModalShell>
  );
}

export function PaymentProofModal({ contrib, onClose, onApprove, onReject }) {
  const [remarks, setRemarks] = useState('');
  if (!contrib) return null;

  return (
    <ModalShell onClose={onClose} maxWidth={520} zIndex={130}>
      <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.15rem', marginBottom: 4 }}>
        Payment Proof — {contrib.member_name}
      </h2>
      <p style={{ fontSize: '0.84rem', color: '#64748B', marginBottom: 14 }}>
        Month {contrib.month} · {formatCurrency(contrib.amount)}
        {contrib.late_fee > 0 ? ` + ${formatCurrency(contrib.late_fee)} late fee` : ''} · UTR: <strong>{contrib.upi_ref || 'N/A'}</strong>
      </p>

      <div style={{ marginBottom: 16 }}>
        <SecureDocPreview path={`/api/contributions/${contrib.id}/screenshot`} label="Payment Screenshot" height={240} />
      </div>

      <input
        className="input-field"
        style={{ marginBottom: 12 }}
        placeholder="Remarks (optional)"
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />

      <div style={{ display: 'flex', gap: 10 }}>
        <button
          type="button"
          onClick={() => {
            onApprove(contrib.id, remarks);
            onClose();
          }}
          className="btn-primary"
          style={{ flex: 1 }}
        >
          Approve & Credit Pool
        </button>
        <button
          type="button"
          onClick={() => {
            onReject(contrib.id, remarks);
            onClose();
          }}
          style={{ background: '#E11D48', color: '#FFFFFF', border: 'none', borderRadius: 12, padding: '10px 18px', fontWeight: 600, cursor: 'pointer' }}
        >
          Reject
        </button>
      </div>
    </ModalShell>
  );
}

export function PayoutUploadModal({ groupId, auction, onClose, onSaved }) {
  const [payoutRef, setPayoutRef] = useState(auction?.payout_ref || '');
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPayoutRef(auction?.payout_ref || '');
    setFile(null);
  }, [auction]);

  if (!auction) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!payoutRef.trim()) return toast.error('Enter Payout UTR');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('payout_ref', payoutRef.trim());
      if (file) fd.append('screenshot', file);
      await uploadPayoutProof(groupId, auction.id, fd);
      toast.success('Payout proof shared with group!');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth={480} zIndex={130}>
      <h2 style={{ fontWeight: 700, fontSize: '1.15rem', marginBottom: 4 }}>
        Winner Payout Proof — Month {auction.month}
      </h2>
      <p style={{ fontSize: '0.84rem', color: 'var(--muted)', marginBottom: 14 }}>
        Winner: <strong>{auction.winner_name}</strong> · {formatCurrency(auction.payout_to_winner)}
      </p>

      {auction.has_payout_screenshot && (
        <div style={{ marginBottom: 14 }}>
          <SecureDocPreview path={`/api/auctions/${auction.id}/payout-proof`} label="Uploaded Payout Receipt" height={150} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 12 }}>
          <label className="input-label">Payout UTR / Ref</label>
          <input className="input-field" value={payoutRef} onChange={(e) => setPayoutRef(e.target.value)} required />
        </div>

        <label style={{ display: 'block', border: '2px dashed var(--border)', borderRadius: 12, padding: 14, textAlign: 'center', cursor: 'pointer', background: 'var(--surface-soft)', marginBottom: 14 }}>
          <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <Upload size={18} style={{ margin: '0 auto 4px', color: 'var(--muted)' }} />
          <span style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>
            {file ? file.name : auction.has_payout_screenshot ? 'Replace Receipt Screenshot (Optional)' : 'Receipt Screenshot (Optional)'}
          </span>
        </label>

        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? 'Uploading...' : 'Save & Share Proof'}
        </button>
      </form>
    </ModalShell>
  );
}
