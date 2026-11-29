import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowLeft, CheckCircle, Clock, KeyRound, Lock, Save, Send, Settings, Upload, XCircle } from 'lucide-react';
import Navbar from '../components/Navbar';
import { SecureAvatar, SecureDocPreview } from '../components/SecureMedia';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { KYC_DOCUMENT_FIELDS } from '../constants/chitConfig';
import { useAuth } from '../context/AuthContext';
import { changeMyPassword, getDocStatus, requestAdminVerification, updateUser, uploadDocument } from '../utils/api';
import { extractCustomRemarks, getStatusBadgeClass } from '../utils/formatters';

function VaultDocCard({ doc, uploaded, onUploaded }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleUpload = async () => {
    if (!file) return toast.error('Select a file first');
    setLoading(true);
    const formData = new FormData();
    formData.append('doc_type', doc.key);
    formData.append('file', file);
    try {
      await uploadDocument(formData);
      toast.success(`${doc.label} saved securely to your Profile Vault!`);
      setFile(null);
      onUploaded();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Upload failed');
    } finally {
      setLoading(false);
    }
  };

  const status = uploaded?.status;
  const isLocked = Boolean(uploaded && status !== 'rejected');
  const StatusIcon = status === 'verified' ? CheckCircle : status === 'rejected' ? XCircle : Clock;
  const customNote = extractCustomRemarks(uploaded?.remarks);

  return (
    <div
      className="list-row"
      style={{
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 14,
      }}
    >
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <h3 style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--ink)' }}>{doc.label}</h3>
          {status && (
            <span className={`badge ${getStatusBadgeClass(status)}`}>
              <StatusIcon size={11} /> {status}
            </span>
          )}
        </div>

        {uploaded?.id && (
          <div style={{ maxWidth: 260, marginTop: 6 }}>
            <SecureDocPreview path={`/api/documents/file/${uploaded.id}`} label={doc.label} height={110} />
            <p style={{ fontSize: '0.73rem', color: 'var(--muted)', marginTop: 4 }}>{uploaded.file_name}</p>
            {customNote && (
              <p style={{ fontSize: '0.76rem', color: status === 'rejected' ? '#BE123C' : 'var(--accent)', marginTop: 3, fontWeight: 600 }}>
                Note: {customNote}
              </p>
            )}
          </div>
        )}
      </div>

      {!isLocked && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              border: '1px dashed var(--border)',
              borderRadius: 8,
              padding: '7px 12px',
              cursor: 'pointer',
              background: 'var(--surface-soft)',
              fontSize: '0.79rem',
              color: 'var(--ink-soft)',
              fontWeight: 600,
            }}
          >
            <input type="file" accept={doc.accept} onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ display: 'none' }} />
            <Upload size={14} />
            <span>{file ? file.name : status === 'rejected' ? 'Choose New File' : 'Select File'}</span>
          </label>

          <button type="button" onClick={handleUpload} disabled={!file || loading} className="btn-primary" style={{ width: 'auto', fontSize: '0.8rem', padding: '7px 14px' }}>
            {loading ? 'Saving...' : 'Save'}
          </button>
        </div>
      )}
    </div>
  );
}

export default function VerifyDocuments() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submittingAdmin, setSubmittingAdmin] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });
  const [avatarTick, setAvatarTick] = useState(0);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: user?.address || '',
    upi_id: user?.upi_id || '',
  });

  const isAdmin = Boolean(user?.is_admin);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        phone: user.phone || '',
        address: user.address || '',
        upi_id: user.upi_id || '',
      });
    }
  }, [user]);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await getDocStatus();
      setStatus(res.data);
      await refreshUser();
      setAvatarTick((tick) => tick + 1);
    } catch {
      toast.error('Failed to load profile & document vault');
    } finally {
      setLoading(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = isAdmin
        ? { name: form.name, phone: form.phone, address: form.address, upi_id: form.upi_id }
        : { upi_id: form.upi_id };
      await updateUser(user.id, payload);
      await refreshUser();
      toast.success(isAdmin ? 'Admin profile details updated!' : 'UPI ID updated!');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update settings');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwdForm.new_password.length < 6) {
      return toast.error('New password must be at least 6 characters');
    }
    setChangingPwd(true);
    try {
      await changeMyPassword(pwdForm.current_password, pwdForm.new_password);
      toast.success('Password updated');
      setPwdForm({ current_password: '', new_password: '' });
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Password update failed');
    } finally {
      setChangingPwd(false);
    }
  };

  const handleSubmitForAdmin = async () => {
    setSubmittingAdmin(true);
    try {
      const res = await requestAdminVerification();
      toast.success(res.data?.message || 'Submitted for Admin verification!');
      await fetchStatus();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not submit verification request');
    } finally {
      setSubmittingAdmin(false);
    }
  };

  if (loading) return <LoadingSpinner withNavbar />;

  const uploadedCount = status?.uploaded_count || 0;
  const total = status?.total_required || 3;
  const adminStatus = status?.admin_verification_status || 'not_submitted';
  const fullyVerified = status?.is_fully_verified;
  const visibleAdminRemarks = extractCustomRemarks(status?.admin_remarks);

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <div className="page-shell">
        <button
          type="button"
          onClick={() => navigate(isAdmin ? '/admin' : '/dashboard')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer', color: '#475569', marginBottom: 16, fontSize: '0.88rem', fontWeight: 600 }}
        >
          <ArrowLeft size={16} /> Back
        </button>

        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <SecureAvatar userId={user?.id} name={user?.name} size={56} refreshKey={avatarTick} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--ink)' }}>
                  {user?.name}
                </h1>
                {!isAdmin && fullyVerified && (
                  <span className="badge badge-verified" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle size={11} /> Verified
                  </span>
                )}
              </div>
              <p style={{ color: 'var(--muted)', fontSize: '0.84rem', marginTop: 2 }}>
                @{user?.username} · {user?.phone} {user?.address ? `· ${user.address}` : ''}
              </p>
            </div>
          </div>
          <span className="badge badge-open" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Settings size={12} /> {isAdmin ? 'Admin Profile Settings' : 'Profile & Document Vault'}
          </span>
        </div>

        {/* Settings Vertical List Layout (never side-by-side boxes) */}
        <div style={{ maxWidth: 660, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div>
            <h2 style={{ fontWeight: 700, fontSize: '1.02rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7, color: 'var(--ink)' }}>
              <Settings size={16} color="var(--accent)" /> Account Settings
            </h2>

            <form onSubmit={handleSaveSettings}>
              <div className="list-panel">
                <div className="list-row" style={{ flexWrap: 'wrap' }}>
                  <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    {!isAdmin && <Lock size={12} />} Full Name
                  </label>
                  <input
                    className="input-field"
                    style={{ flex: 1, minWidth: 220, ...(!isAdmin ? { background: 'var(--surface-soft)', color: 'var(--muted)', cursor: 'not-allowed' } : {}) }}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    disabled={!isAdmin}
                    required={isAdmin}
                  />
                </div>

                <div className="list-row" style={{ flexWrap: 'wrap' }}>
                  <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Lock size={12} /> Username
                  </label>
                  <input
                    className="input-field"
                    style={{ flex: 1, minWidth: 220, background: 'var(--surface-soft)', color: 'var(--muted)', cursor: 'not-allowed' }}
                    value={user?.username || ''}
                    disabled
                  />
                </div>

                {isAdmin && (
                  <div className="list-row" style={{ flexWrap: 'wrap' }}>
                    <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                      Mobile Number
                    </label>
                    <input
                      className="input-field"
                      style={{ flex: 1, minWidth: 220 }}
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      required
                    />
                  </div>
                )}

                <div className="list-row" style={{ flexWrap: 'wrap' }}>
                  <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    {!isAdmin && <Lock size={12} />} Location
                  </label>
                  <input
                    className="input-field"
                    style={{ flex: 1, minWidth: 220, ...(!isAdmin ? { background: 'var(--surface-soft)', color: 'var(--muted)', cursor: 'not-allowed' } : {}) }}
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    disabled={!isAdmin}
                    required={isAdmin}
                  />
                </div>

                <div className="list-row" style={{ flexWrap: 'wrap' }}>
                  <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                    UPI ID
                  </label>
                  <input
                    className="input-field"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="e.g. yourname@upi"
                    value={form.upi_id}
                    onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                  />
                </div>

                <div className="list-row" style={{ justifyContent: 'flex-end', background: 'var(--surface-soft)' }}>
                  <button type="submit" className="btn-navy" disabled={savingProfile} style={{ padding: '8px 18px', fontSize: '0.84rem' }}>
                    <Save size={14} /> {savingProfile ? 'Saving...' : isAdmin ? 'Save Profile Details' : 'Update UPI ID'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <div>
            <h2 style={{ fontWeight: 700, fontSize: '1.02rem', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7, color: 'var(--ink)' }}>
              <KeyRound size={16} color="var(--accent)" /> Change Password
            </h2>
            <form onSubmit={handleChangePassword}>
              <div className="list-panel">
                <div className="list-row" style={{ flexWrap: 'wrap' }}>
                  <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                    Current Password
                  </label>
                  <input
                    type="password"
                    className="input-field"
                    style={{ flex: 1, minWidth: 220 }}
                    required
                    value={pwdForm.current_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                  />
                </div>
                <div className="list-row" style={{ flexWrap: 'wrap' }}>
                  <label style={{ width: 160, fontWeight: 600, fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                    New Password
                  </label>
                  <input
                    type="password"
                    className="input-field"
                    style={{ flex: 1, minWidth: 220 }}
                    required
                    minLength={6}
                    placeholder="Min 6 characters"
                    value={pwdForm.new_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                  />
                </div>
                <div className="list-row" style={{ justifyContent: 'flex-end', background: 'var(--surface-soft)' }}>
                  <button type="submit" className="btn-primary" disabled={changingPwd} style={{ width: 'auto', padding: '8px 18px', fontSize: '0.84rem' }}>
                    {changingPwd ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {!isAdmin && (
            <div>
              <h2 style={{ fontWeight: 700, fontSize: '1.02rem', marginBottom: 10, color: 'var(--ink)' }}>
                KYC Document Vault
              </h2>

              {!fullyVerified && (
                <div
                  style={{
                    marginBottom: 12,
                    borderRadius: 10,
                    padding: '12px 14px',
                    background: adminStatus === 'pending' ? '#FEF7E6' : 'var(--surface)',
                    border: `1px solid ${adminStatus === 'pending' ? '#F2D89C' : 'var(--border)'}`,
                    borderLeft: `4px solid ${adminStatus === 'pending' ? '#B45309' : 'var(--accent)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <AlertTriangle size={18} color={adminStatus === 'pending' ? '#B45309' : 'var(--accent)'} />
                    <div>
                      <p style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--ink)' }}>
                        {adminStatus === 'pending'
                          ? 'Pending Admin Verification'
                          : adminStatus === 'rejected'
                          ? 'Verification Rejected — Re-upload & Resubmit'
                          : `Profile Vault: ${uploadedCount} of ${total} Documents Uploaded`}
                      </p>
                      <p style={{ fontSize: '0.79rem', color: 'var(--muted)', marginTop: 2 }}>
                        {visibleAdminRemarks || 'Submit your Aadhaar, PAN, and Profile Photo for verification.'}
                      </p>
                    </div>
                  </div>

                  {adminStatus !== 'pending' && (
                    <button
                      type="button"
                      onClick={handleSubmitForAdmin}
                      disabled={!status?.all_uploaded || submittingAdmin}
                      className="btn-primary"
                      style={{ width: 'auto', padding: '7px 14px', fontSize: '0.81rem' }}
                    >
                      <Send size={14} /> {submittingAdmin ? 'Submitting...' : 'Submit for Verification'}
                    </button>
                  )}
                </div>
              )}

              <div className="list-panel">
                {KYC_DOCUMENT_FIELDS.map((doc) => (
                  <VaultDocCard key={doc.key} doc={doc} uploaded={status?.uploaded?.[doc.key]} onUploaded={fetchStatus} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
