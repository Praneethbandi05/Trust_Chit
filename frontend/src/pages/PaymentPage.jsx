import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, ArrowLeft, CheckCircle, Clock, Copy, PauseCircle, ShieldCheck, Upload } from 'lucide-react';
import Navbar from '../components/Navbar';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { useAuth } from '../context/AuthContext';
import { getContributions, getGroup, submitContribution } from '../utils/api';
import { formatCurrency } from '../utils/formatters';

function computeExpectedLateFee(group, month) {
  if (!group || !group.late_fee_amount || group.late_fee_amount <= 0) return 0;
  const now = new Date();
  const currentMonthNum = now.getMonth() + 1;
  if (month !== currentMonthNum) return 0;
  const scheduleRow = (group.monthly_schedule || []).find((r) => r.month === month);
  const dueDay = scheduleRow?.due_day || 5;
  const lastDay = new Date(now.getFullYear(), currentMonthNum, 0).getDate();
  const clampedDueDay = Math.min(Math.max(1, dueDay), lastDay);
  const graceCutoff = new Date(now.getFullYear(), now.getMonth(), clampedDueDay + (group.grace_days || 0));
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (todayMidnight > graceCutoff) {
    return Math.round(group.late_fee_amount * 100) / 100;
  }
  return 0;
}

export default function PaymentPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [existing, setExisting] = useState(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [upiRef, setUpiRef] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  const currentMonth = new Date().getMonth() + 1;

  useEffect(() => {
    Promise.all([getGroup(groupId), getContributions(groupId, currentMonth)])
      .then(([grp, contribRes]) => {
        setGroup(grp.data);
        setExisting(contribRes.data.find((item) => item.user_id === user?.id) || null);
      })
      .catch(() => toast.error('Failed to load payment details'))
      .finally(() => setFetching(false));
  }, [groupId, currentMonth, user?.id]);

  const isLeader = Boolean(group && user && group.organizer_id === user.id);
  const expectedLateFee = isLeader ? 0 : computeExpectedLateFee(group, currentMonth);
  const totalPayable = (group?.monthly_contribution || 0) + expectedLateFee;

  const handleFile = (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    if (selectedFile.size > 5 * 1024 * 1024) {
      toast.error('File size exceeds 5MB limit.');
      return;
    }
    setFile(selectedFile);
    const reader = new FileReader();
    reader.onloadend = () => setPreview(reader.result);
    reader.readAsDataURL(selectedFile);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isLeader && !file) return toast.error('Please upload the payment screenshot.');
    if (!upiRef.trim()) return toast.error('Please enter the UPI Transaction ID.');

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('group_id', groupId);
      formData.append('month', currentMonth);
      formData.append('upi_ref', upiRef.trim());
      if (file) formData.append('screenshot', file);

      const res = await submitContribution(formData);
      toast.success(
        res.data?.status === 'verified'
          ? 'Payment recorded and verified automatically!'
          : 'Payment screenshot submitted! Waiting for Group Leader verification.'
      );
      navigate(`/group/${groupId}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to submit contribution');
    } finally {
      setLoading(false);
    }
  };

  const copyUPI = () => {
    navigator.clipboard.writeText(group?.organizer_upi || '');
    toast.success('UPI ID copied!');
  };

  if (fetching) return <LoadingSpinner withNavbar />;

  if (group && group.status !== 'active') {
    const isPaused = group.status === 'paused';
    return (
      <div style={{ minHeight: '100vh', background: 'var(--canvas)' }}>
        <Navbar />
        <div style={{ maxWidth: 520, margin: '4rem auto', padding: '0 1.5rem', textAlign: 'center' }}>
          <div className="card" style={{ borderTop: '4px solid #C81E3A' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
              <span className="badge badge-rejected">
                <span className="status-dot-red" />
                {isPaused ? 'Paused' : group.status}
              </span>
            </div>
            <PauseCircle size={52} color="#C81E3A" style={{ margin: '0 auto 14px' }} />
            <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 8, color: 'var(--ink)' }}>
              {isPaused ? 'Payments Temporarily Disabled' : 'Group Closed for Payments'}
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '0.9rem', lineHeight: 1.55, marginBottom: 20 }}>
              <strong>{group.name}</strong> is currently <strong>{isPaused ? 'paused by Admin' : group.status}</strong>. UPI QR details and monthly contribution submissions are disabled until the group is resumed.
            </p>
            <button type="button" onClick={() => navigate(`/group/${groupId}`)} className="btn-navy" style={{ width: '100%' }}>
              <ArrowLeft size={16} /> Back to Group
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (existing && (existing.status === 'pending' || existing.status === 'verified')) {
    const isVerified = existing.status === 'verified';
    return (
      <div style={{ minHeight: '100vh', background: 'var(--canvas)' }}>
        <Navbar />
        <div style={{ maxWidth: 520, margin: '4rem auto', padding: '0 1.5rem', textAlign: 'center' }}>
          <div className="card">
            {isVerified ? (
              <CheckCircle size={56} color="var(--verified)" style={{ margin: '0 auto 16px' }} />
            ) : (
              <Clock size={56} color="var(--gold)" style={{ margin: '0 auto 16px' }} />
            )}
            <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, marginBottom: 8 }}>
              {isVerified ? 'Payment Verified' : 'Payment Submitted'}
            </h2>
            <p style={{ color: 'var(--muted)', marginBottom: 8 }}>
              {isVerified
                ? `Month ${currentMonth} contribution has been verified and added to the pool.`
                : 'Your payment proof is awaiting Group Leader verification.'}
            </p>
            <p style={{ color: 'var(--gold)', fontWeight: 800, fontSize: '1.3rem', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              {formatCurrency(existing.amount + (existing.late_fee || 0))}
            </p>
            {existing.late_fee > 0 && (
              <p style={{ fontSize: '0.8rem', color: '#B4233C', fontWeight: 600, marginTop: 4 }}>
                Includes Late Fee: {formatCurrency(existing.late_fee)}
              </p>
            )}
            {existing.leader_remarks && (
              <p style={{ fontSize: '0.82rem', color: '#64748B', marginTop: 8 }}>{existing.leader_remarks}</p>
            )}
            <button type="button" onClick={() => navigate(`/group/${groupId}`)} className="btn-primary" style={{ marginTop: 20 }}>
              Back to Group
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <div className="page-shell">
        <button
          type="button"
          onClick={() => navigate(-1)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#475569', marginBottom: 16, fontSize: '0.88rem', fontWeight: 600 }}
        >
          <ArrowLeft size={16} /> Back
        </button>

        <div className="page-header">
          <div>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--ink)' }}>
              Pay Monthly Contribution
            </h1>
            <p style={{ color: 'var(--muted)', fontSize: '0.86rem', marginTop: 3 }}>{group?.name} · Month {currentMonth}</p>
          </div>
          {group && (
            <div style={{ textAlign: 'right' }}>
              <p style={{ color: 'var(--muted)', fontSize: '0.74rem', fontWeight: 600 }}>Total Due</p>
              <p className="tabular" style={{ fontWeight: 800, fontSize: '1.55rem', color: 'var(--accent)' }}>
                {formatCurrency(totalPayable)}
              </p>
            </div>
          )}
        </div>

        {existing?.status === 'rejected' && (
          <div style={{ background: '#FDF2F4', border: '1px solid #F6CBD3', color: '#9F1239', borderRadius: 10, padding: '12px 16px', marginBottom: 18, fontSize: '0.84rem', display: 'flex', gap: 8, maxWidth: 920 }}>
            <AlertTriangle size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>Previous payment rejected:</strong> {existing.leader_remarks || 'Please re-submit payment screenshot.'}
            </div>
          </div>
        )}

        {/* 2-Column Split: UPI Pay Left · Proof Right */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'start', maxWidth: 920 }}>
          {group && (
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--navy)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.82rem' }}>1</div>
                <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700 }}>UPI Transfer to Leader</h3>
              </div>

              <div style={{ background: 'var(--surface-soft)', borderRadius: 12, padding: '18px', textAlign: 'center', border: '1px solid var(--border)' }}>
                <div style={{ margin: '0 auto 12px', background: '#FFFFFF', padding: '12px', border: '1px solid var(--border)', borderRadius: 12, display: 'inline-block' }}>
                  <QRCodeSVG
                    value={`upi://pay?pa=${group.organizer_upi}&pn=${encodeURIComponent(group.name)}&am=${totalPayable}&cu=INR`}
                    size={150}
                    level="H"
                    includeMargin
                  />
                  <p style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: 6, fontWeight: 700 }}>GPay / PhonePe / Paytm</p>
                </div>
                <p style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)', marginBottom: 5 }}>Leader UPI ID</p>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 9, padding: '10px 14px', marginBottom: 12 }}>
                  <span style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, color: 'var(--accent)', fontSize: '0.96rem', wordBreak: 'break-all' }}>{group.organizer_upi || 'UPI not set'}</span>
                  <button onClick={copyUPI} type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><Copy size={16} /></button>
                </div>
                <div style={{ background: 'var(--accent-soft)', borderRadius: 9, padding: '8px 18px', display: 'inline-block', border: '1px solid var(--accent-border)' }}>
                  <span className="tabular" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, color: 'var(--accent)', fontSize: '1.25rem' }}>
                    {formatCurrency(totalPayable)}
                  </span>
                </div>
                {expectedLateFee > 0 && (
                  <div style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6, background: '#FDF2F4', border: '1px solid #F6CBD3', borderRadius: 8, padding: '6px 12px', color: '#9F1239', fontSize: '0.8rem', fontWeight: 600 }}>
                    <AlertTriangle size={14} /> Monthly {formatCurrency(group.monthly_contribution)} + Late Fee {formatCurrency(expectedLateFee)}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--accent)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.82rem' }}>2</div>
              <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700 }}>
                {isLeader ? 'Record Contribution' : 'Upload Payment Proof'}
              </h3>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: 16 }}>
                <label className="input-label">UPI Transaction Reference / UTR</label>
                <input className="input-field" type="text" placeholder="e.g. 123456789012" value={upiRef} onChange={(e) => setUpiRef(e.target.value)} required />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label className="input-label">
                  Payment Screenshot {isLeader ? '(Optional)' : ''}
                </label>
                <label style={{ display: 'block', border: `2px dashed ${file ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 12, padding: '20px', textAlign: 'center', cursor: 'pointer', background: file ? 'var(--accent-soft)' : 'var(--surface-soft)' }}>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} style={{ display: 'none' }} />
                  {preview ? (
                    <img src={preview} alt="screenshot" style={{ maxHeight: 200, maxWidth: '100%', borderRadius: 8, margin: '0 auto' }} />
                  ) : (
                    <div>
                      <Upload size={26} style={{ margin: '0 auto 8px', color: 'var(--muted)' }} />
                      <p style={{ fontWeight: 600, fontSize: '0.875rem' }}>Upload screenshot</p>
                      <p style={{ color: 'var(--muted)', fontSize: '0.76rem', marginTop: 2 }}>JPG, PNG, WEBP · Max 5MB</p>
                    </div>
                  )}
                </label>
              </div>

              {isLeader && (
                <div style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', borderRadius: 9, padding: '9px 12px', marginBottom: 14, fontSize: '0.8rem', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldCheck size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
                  <span>Leader payments are auto-verified.</span>
                </div>
              )}

              <button type="submit" className="btn-primary" disabled={loading || (!isLeader && !file)}>
                {loading
                  ? 'Submitting...'
                  : isLeader
                  ? 'Record Payment'
                  : 'Submit Payment'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
