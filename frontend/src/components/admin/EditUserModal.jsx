import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import { adminResetUserPassword, updateUser } from '../../utils/api';

export default function EditUserModal({ target, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: target?.name || '',
    phone: target?.phone || '',
    address: target?.address || '',
    upi_id: target?.upi_id || '',
    new_password: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (target) {
      setForm({
        name: target.name || '',
        phone: target.phone || '',
        address: target.address || '',
        upi_id: target.upi_id || '',
        new_password: '',
      });
    }
  }, [target]);

  if (!target) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.new_password && form.new_password.length < 6) {
      return toast.error('Password must be at least 6 characters');
    }

    setSaving(true);
    try {
      await updateUser(target.user_id, {
        name: form.name,
        phone: form.phone,
        address: form.address,
        upi_id: form.upi_id,
      });
      if (form.new_password) {
        await adminResetUserPassword(target.user_id, form.new_password);
      }
      toast.success(`Updated ${form.name}`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update user');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth={480} zIndex={130}>
      <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.2rem', marginBottom: 4 }}>
        Edit User
      </h2>
      <p style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: 16 }}>
        @{target.username}
      </p>

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Full Name</label>
          <input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Mobile Number</label>
          <input className="input-field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Location / Address</label>
          <input className="input-field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>UPI ID</label>
          <input className="input-field" placeholder="e.g. user@upi" value={form.upi_id} onChange={(e) => setForm({ ...form, upi_id: e.target.value })} />
        </div>
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>New Password</label>
          <input
            type="password"
            className="input-field"
            placeholder="Leave blank to keep current password"
            value={form.new_password}
            onChange={(e) => setForm({ ...form, new_password: e.target.value })}
            minLength={6}
          />
        </div>

        <button type="submit" className="btn-primary" disabled={saving} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </ModalShell>
  );
}
