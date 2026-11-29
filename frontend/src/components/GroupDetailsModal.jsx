import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowRight, Calendar, CheckCircle, Lock, MapPin, Phone, ShieldCheck, Trophy, Upload, UserCheck, X } from 'lucide-react';
import ModalShell from './ui/ModalShell';
import MonthlyScheduleTable from './ui/MonthlyScheduleTable';
import { declineInvite, getDocStatus, joinGroup, uploadDocument } from '../utils/api';
import { formatCurrency, getStatusBadgeClass } from '../utils/formatters';

const VAULT_PREVIEW_FIELDS = [
  { key: 'aadhaar', label: 'Aadhaar Card' },
  { key: 'pan', label: 'PAN Card' },
  { key: 'profile_pic', label: 'Profile Photo' },
];

export default function GroupDetailsModal({ group, onClose, onJoined }) {
  const [docStatus, setDocStatus] = useState(null);
  const [uploadingKey, setUploadingKey] = useState('');
  const [joining, setJoining] = useState(false);
  const [declining, setDeclining] = useState(false);

  const loadVault = useCallback(async () => {
    try {
      const res = await getDocStatus();
      setDocStatus(res.data);
    } catch {
      setDocStatus(null);
    }
  }, []);

  useEffect(() => {
    loadVault();
  }, [loadVault]);

  if (!group) return null;

  const handleQuickVaultUpload = async (docType, file) => {
    if (!file) return;
    setUploadingKey(docType);
    const formData = new FormData();
    formData.append('doc_type', docType);
    formData.append('file', file);
    try {
      await uploadDocument(formData);
      toast.success(`${docType.replace('_', ' ')} saved securely to your Profile Vault!`);
      await loadVault();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed');
    } finally {
      setUploadingKey('');
    }
  };

  const handleJoinAndShareDocs = async () => {
    setJoining(true);
    try {
      const res = await joinGroup(group.id);
      toast.success(res.data?.message || 'Profile documents shared! Waiting for Group Leader verification.');
      onJoined?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to submit join request');
    } finally {
      setJoining(false);
    }
  };

  const handleDeclineInvite = async () => {
    setDeclining(true);
    try {
      await declineInvite(group.id);
      toast.success('Invitation declined');
      onJoined?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to decline invitation');
    } finally {
      setDeclining(false);
    }
  };

  const schedule = group.monthly_schedule || [];
  const auctionSummary = group.auction_summary || [];
  const allDocsInProfile = docStatus?.all_uploaded;
  const myStatus = group.my_membership_status;

  return (
    <ModalShell onClose={onClose} maxWidth={740} padding={0} zIndex={120} hideDefaultClose>
      <div
        style={{
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 60%, #1E3A8A 100%)',
          color: '#FFFFFF',
          padding: '1.5rem 1.75rem',
          borderTopLeftRadius: 18,
          borderTopRightRadius: 18,
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close group details"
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

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
          <span className="badge badge-gold">Group ID: {group.group_code}</span>
          {group.matches_user_area && <span className="badge badge-verified">Near Your Address</span>}
          {myStatus && (
            <span className={`badge ${getStatusBadgeClass(myStatus)}`}>
              {myStatus === 'pending' ? 'Pending Leader Verification' : myStatus === 'invited' ? 'Invited by Leader' : myStatus}
            </span>
          )}
        </div>

        <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: '1.45rem', fontWeight: 700, color: '#FFFFFF' }}>
          {group.name}
        </h2>
        {group.description && (
          <p style={{ color: '#CBD5E1', fontSize: '0.85rem', marginTop: 6 }}>{group.description}</p>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12,
            marginTop: 16,
            background: 'rgba(255,255,255,0.08)',
            borderRadius: 12,
            padding: '12px 14px',
          }}
        >
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Area / Location</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <MapPin size={13} color="#60A5FA" /> {group.area || 'Not specified'}
            </p>
          </div>
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Group Leader</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <UserCheck size={13} color="#34D399" /> {group.leader_name || 'Leader'}
            </p>
          </div>
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Leader Mobile No</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <Phone size={13} color="#60A5FA" /> {group.leader_mobile || 'N/A'}
            </p>
          </div>
          <div>
            <p style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Slots & Commission</p>
            <p style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: 2 }}>
              {group.member_count}/{group.duration} members · {group.commission_percent}% fee
            </p>
          </div>
        </div>
      </div>

      <div style={{ padding: '1.5rem 1.75rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 22 }}>
          <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 12, padding: '12px 14px' }}>
            <p style={{ fontSize: '0.74rem', color: '#1D4ED8' }}>Monthly Contribution</p>
            <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.25rem', color: '#2563EB' }}>
              {formatCurrency(group.monthly_contribution)}
            </p>
          </div>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: '12px 14px' }}>
            <p style={{ fontSize: '0.74rem', color: '#475569' }}>Total Chit Value</p>
            <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.25rem', color: '#0F172A' }}>
              {formatCurrency(group.monthly_contribution * group.duration)}
            </p>
          </div>
          <div style={{ background: '#FFFBEB', border: '1px solid #FFFFFF', borderRadius: 12, padding: '12px 14px' }}>
            <p style={{ fontSize: '0.74rem', color: '#92400E' }}>Duration</p>
            <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.25rem', color: '#B45309' }}>
              {group.duration} Months
            </p>
          </div>
        </div>

        <div style={{ marginBottom: 22 }}>
          <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Calendar size={17} color="#2563EB" /> Every Month Chit Pay Details
          </h3>
          <MonthlyScheduleTable schedule={schedule} maxHeight={230} verboseDays />
        </div>

        {auctionSummary.length > 0 && (
          <div style={{ marginBottom: 22 }}>
            <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Trophy size={17} color="#D97706" /> Auction Results ({auctionSummary.length})
            </h3>
            <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead style={{ background: '#F8FAFC' }}>
                  <tr style={{ textAlign: 'left', color: '#475569', borderBottom: '1px solid #E2E8F0' }}>
                    <th style={{ padding: '9px 12px' }}>Month</th>
                    <th style={{ padding: '9px 12px' }}>Status</th>
                    <th style={{ padding: '9px 12px' }}>Winner</th>
                    <th style={{ padding: '9px 12px' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {auctionSummary.map((item) => (
                    <tr key={item.month} style={{ borderBottom: '1px solid #F8FAFC' }}>
                      <td style={{ padding: '9px 12px', fontWeight: 700 }}>Month {item.month}</td>
                      <td style={{ padding: '9px 12px' }}>
                        <span className={`badge ${getStatusBadgeClass(item.status)}`}>{item.status}</span>
                      </td>
                      <td style={{ padding: '9px 12px', fontWeight: 600 }}>{item.winner_name || '—'}</td>
                      <td style={{ padding: '9px 12px', fontWeight: 700, color: '#2563EB' }}>
                        {item.payout_to_winner != null
                          ? formatCurrency(item.payout_to_winner)
                          : item.winning_bid != null
                          ? formatCurrency(item.winning_bid)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {myStatus !== 'approved' && (
          <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: 14, padding: '1rem 1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={18} color="#2563EB" />
                <h4 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '0.95rem' }}>
                  Profile Document Vault (Shared Only on Request)
                </h4>
              </div>
              <span style={{ fontSize: '0.74rem', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Retrieved from your profile
              </span>
            </div>

            <p style={{ fontSize: '0.8rem', color: '#475569', marginBottom: 12 }}>
              Your Aadhaar Card, PAN Card, and Profile Photo are stored once in your profile and retrieved automatically. Only the Group Leader of <strong>{group.name}</strong> can inspect them when you request to join.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 14 }}>
              {VAULT_PREVIEW_FIELDS.map((item) => {
                const doc = docStatus?.uploaded?.[item.key];
                return (
                  <div
                    key={item.key}
                    style={{
                      background: '#FFFFFF',
                      border: `1.5px solid ${doc ? '#BFDBFE' : '#FFFFFF'}`,
                      borderRadius: 10,
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>{item.label}</span>
                      {doc ? (
                        <CheckCircle size={15} color="#2563EB" />
                      ) : (
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#D97706' }}>MISSING</span>
                      )}
                    </div>
                    {doc ? (
                      <p style={{ fontSize: '0.73rem', color: '#2563EB', wordBreak: 'break-all' }}>
                        Ready: {doc.file_name}
                      </p>
                    ) : (
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#2563EB',
                          cursor: 'pointer',
                          background: '#EFF6FF',
                          padding: '4px 10px',
                          borderRadius: 8,
                        }}
                      >
                        <Upload size={12} />
                        {uploadingKey === item.key ? 'Saving...' : 'Upload to Profile'}
                        <input
                          type="file"
                          accept={item.key === 'profile_pic' ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf'}
                          style={{ display: 'none' }}
                          disabled={uploadingKey === item.key}
                          onChange={(e) => handleQuickVaultUpload(item.key, e.target.files[0])}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>

            {myStatus === 'pending' ? (
              <div style={{ background: '#FFFBEB', color: '#92400E', padding: '10px 14px', borderRadius: 10, fontSize: '0.85rem', fontWeight: 600, textAlign: 'center' }}>
                Your profile documents have been shared. Waiting for Group Leader verification.
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleJoinAndShareDocs}
                  disabled={!allDocsInProfile || joining || declining}
                  className="btn-primary"
                  style={{ flex: 1, minWidth: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                >
                  {joining
                    ? 'Sharing Documents & Sending Request...'
                    : allDocsInProfile
                    ? (
                      <>
                        {myStatus === 'invited' ? 'Accept Invitation & Share Docs' : 'Share Profile Documents & Join Group'}
                        <ArrowRight size={16} />
                      </>
                    )
                    : 'Upload missing documents to Profile first'}
                </button>
                {myStatus === 'invited' && (
                  <button
                    type="button"
                    onClick={handleDeclineInvite}
                    disabled={joining || declining}
                    style={{
                      background: '#FFE4E6',
                      color: '#9F1239',
                      border: '1px solid #FECDD3',
                      borderRadius: 12,
                      padding: '0.75rem 1.2rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {declining ? 'Declining...' : 'Decline'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
