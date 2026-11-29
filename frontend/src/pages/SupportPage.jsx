import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, CheckCircle, LifeBuoy, Send } from 'lucide-react';
import Navbar from '../components/Navbar';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { createTicket, getMyTickets, myGroups } from '../utils/api';
import { formatDateTime, getStatusBadgeClass } from '../utils/formatters';

const CATEGORIES = [
  { value: 'payment_dispute', label: 'Payment' },
  { value: 'group_issue', label: 'Group' },
  { value: 'account_issue', label: 'Account / KYC' },
  { value: 'general', label: 'Other' },
];

export default function SupportPage() {
  const [groups, setGroups] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    group_id: '',
    category: 'payment_dispute',
    subject: '',
    description: '',
  });

  const loadData = async () => {
    try {
      const [gRes, tRes] = await Promise.all([myGroups(), getMyTickets()]);
      setGroups(gRes.data || []);
      setTickets(tRes.data || []);
    } catch {
      toast.error('Failed to load support tickets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createTicket({
        group_id: form.group_id ? Number(form.group_id) : null,
        category: form.category,
        subject: form.subject.trim(),
        description: form.description.trim(),
      });
      toast.success('Ticket submitted');
      setForm({ group_id: '', category: 'payment_dispute', subject: '', description: '' });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to submit ticket');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner withNavbar />;

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />

      <div className="page-shell">
        <Link
          to="/dashboard"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: '#64748B',
            textDecoration: 'none',
            fontWeight: 600,
            fontSize: '0.88rem',
            marginBottom: 16,
          }}
        >
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>

        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent)',
              }}
            >
              <LifeBuoy size={19} />
            </div>
            <div>
              <h1 style={{ fontWeight: 800, fontSize: '1.4rem', color: 'var(--ink)' }}>
                Support & Disputes
              </h1>
              <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                {tickets.length} Ticket{tickets.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </div>

        {/* 2-Column Workspace */}
        <div className="workspace-main-split">
          <div className="card">
            <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.08rem', marginBottom: 14 }}>
              Submit Ticket
            </h2>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="input-label">Topic</label>
                <select
                  className="input-field"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Chit Group (Optional)</label>
                <select
                  className="input-field"
                  value={form.group_id}
                  onChange={(e) => setForm({ ...form, group_id: e.target.value })}
                >
                  <option value="">None / General</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.group_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Subject</label>
                <input
                  className="input-field"
                  required
                  placeholder="Subject"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                />
              </div>
              <div>
                <label className="input-label">Details</label>
                <textarea
                  className="input-field"
                  required
                  rows={3}
                  placeholder="Issue details"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <button type="submit" disabled={submitting} className="btn-primary" style={{ marginTop: 4 }}>
                <Send size={15} /> {submitting ? 'Submitting...' : 'Submit Ticket'}
              </button>
            </form>
          </div>

          <div className="card">
            <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.08rem', marginBottom: 14 }}>
              My Tickets ({tickets.length})
            </h2>
            {tickets.length === 0 ? (
              <p style={{ color: '#64748B', fontSize: '0.88rem', padding: '2rem 0', textAlign: 'center' }}>
                No tickets raised
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {tickets.map((t) => (
                  <div key={t.id} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 14, padding: '12px 14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '0.96rem' }}>{t.subject}</h3>
                        <span className={`badge ${getStatusBadgeClass(t.status)}`}>{t.status.replace('_', ' ')}</span>
                      </div>
                      <span className="tabular" style={{ fontSize: '0.75rem', color: '#64748B' }}>{formatDateTime(t.created_at)}</span>
                    </div>
                    {t.group_name && (
                      <p style={{ fontSize: '0.77rem', fontWeight: 600, color: 'var(--accent)', marginBottom: 5 }}>
                        {t.group_name}
                      </p>
                    )}
                    <p style={{ fontSize: '0.85rem', color: '#334155', marginBottom: t.admin_response ? 8 : 0 }}>
                      {t.description}
                    </p>
                    {t.admin_response && (
                      <div style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: 10, padding: '8px 12px', fontSize: '0.82rem', color: '#0F766E', display: 'flex', alignItems: 'center', gap: 6 }}>
                        {t.status === 'resolved' && <CheckCircle size={13} style={{ flexShrink: 0 }} />}
                        <span><strong>Admin Response:</strong> {t.admin_response}</span>
                      </div>
                    )}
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
