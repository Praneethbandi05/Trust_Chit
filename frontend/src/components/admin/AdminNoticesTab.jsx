import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Megaphone, Send, Trash2 } from 'lucide-react';
import { createAnnouncement, deleteAnnouncement } from '../../utils/api';
import { formatDateTime, getStatusBadgeClass } from '../../utils/formatters';

export default function AdminNoticesTab({ announcements = [], onReload }) {
  const [form, setForm] = useState({ title: '', message: '', priority: 'normal' });
  const [saving, setSaving] = useState(false);

  const handlePublish = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createAnnouncement(form);
      toast.success('Announcement published');
      setForm({ title: '', message: '', priority: 'normal' });
      onReload();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to publish notice');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAnnouncement(id);
      toast.success('Removed');
      onReload();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to delete');
    }
  };

  return (
    <div className="workspace-main-split">
      <div className="card">
        <h3 style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 14 }}>
          Active Notices ({announcements.length})
        </h3>
        {announcements.length === 0 ? (
          <p style={{ color: '#64748B', fontSize: '0.85rem', padding: '1.5rem 0', textAlign: 'center' }}>No notices posted</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {announcements.map((item) => (
              <div
                key={item.id}
                style={{
                  background: item.priority === 'important' ? '#FFF1F2' : '#F8FAFC',
                  border: `1px solid ${item.priority === 'important' ? '#FECDD3' : '#E2E8F0'}`,
                  borderRadius: 12,
                  padding: '12px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className={`badge ${getStatusBadgeClass(item.priority)}`}>{item.priority}</span>
                    <strong style={{ fontSize: '0.94rem' }}>{item.title}</strong>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: '#475569' }}>{item.message}</p>
                  <p style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: 4 }}>{formatDateTime(item.created_at)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  style={{ background: '#FFFFFF', border: '1px solid #FECDD3', borderRadius: 8, padding: 7, cursor: 'pointer', color: '#E11D48', flexShrink: 0 }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2 style={{ fontWeight: 700, fontSize: '1.05rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Megaphone size={16} color="var(--accent)" /> Broadcast Notice
        </h2>
        <form onSubmit={handlePublish} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="input-label">Title</label>
            <input
              className="input-field"
              placeholder="Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="input-label">Priority</label>
            <select
              className="input-field"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="normal">Normal</option>
              <option value="important">Important</option>
            </select>
          </div>
          <div>
            <label className="input-label">Message</label>
            <textarea
              className="input-field"
              rows={3}
              placeholder="Message"
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              required
            />
          </div>
          <button type="submit" disabled={saving} className="btn-primary">
            <Send size={15} /> {saving ? 'Publishing...' : 'Publish Notice'}
          </button>
        </form>
      </div>
    </div>
  );
}
