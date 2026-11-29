import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle } from 'lucide-react';
import { updateAdminTicket } from '../../utils/api';
import { formatDateTime, getStatusBadgeClass } from '../../utils/formatters';

export default function AdminDisputesTab({ tickets = [], onReload }) {
  const [replyMap, setReplyMap] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [view, setView] = useState('open');

  const openTickets = tickets.filter((t) => t.status !== 'resolved');
  const resolvedTickets = tickets.filter((t) => t.status === 'resolved');
  const visible = view === 'resolved' ? resolvedTickets : openTickets;

  const handleUpdate = async (ticketId, status) => {
    setBusyId(ticketId);
    try {
      await updateAdminTicket(ticketId, status, replyMap[ticketId] || '');
      toast.success(status === 'resolved' ? 'Issue resolved' : 'Marked in review');
      onReload();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="tab-rail" style={{ alignSelf: 'flex-start' }}>
        <button
          type="button"
          onClick={() => setView('open')}
          className={`tab-pill ${view === 'open' ? 'active' : ''}`}
        >
          Pending ({openTickets.length})
        </button>
        <button
          type="button"
          onClick={() => setView('resolved')}
          className={`tab-pill ${view === 'resolved' ? 'active' : ''}`}
        >
          Resolved ({resolvedTickets.length})
        </button>
      </div>

      {visible.length === 0 ? (
        <p style={{ padding: '1rem 0', color: 'var(--muted)', fontSize: '0.9rem' }}>
          {view === 'open' ? 'No pending issues' : 'No resolved issues'}
        </p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 500px))', justifyContent: 'start', gap: 16 }}>
          {visible.map((t) => {
            const isResolved = t.status === 'resolved';
            return (
              <div key={t.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h3 style={{ fontWeight: 700, fontSize: '1.04rem' }}>{t.subject}</h3>
                      <span className={`badge ${getStatusBadgeClass(t.status)}`}>{t.status.replace('_', ' ')}</span>
                    </div>
                    <p style={{ fontSize: '0.79rem', color: '#64748B', marginTop: 4 }}>
                      {t.user_name}{t.group_name ? ` · ${t.group_name}` : ''} · {formatDateTime(t.created_at)}
                    </p>
                  </div>
                </div>

                <p style={{ fontSize: '0.88rem', color: '#334155', marginBottom: t.admin_response || !isResolved ? 12 : 0 }}>
                  {t.description}
                </p>

                {t.admin_response && (
                  <div
                    style={{
                      background: '#ECFDF5',
                      border: '1px solid #A7F3D0',
                      borderRadius: 10,
                      padding: '8px 12px',
                      fontSize: '0.82rem',
                      color: '#065F46',
                      marginBottom: isResolved ? 0 : 12,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                    }}
                  >
                    {isResolved && <CheckCircle size={14} style={{ flexShrink: 0 }} />}
                    <span><strong>Response:</strong> {t.admin_response}</span>
                  </div>
                )}

                {!isResolved && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      className="input-field"
                      style={{ flex: 1, minWidth: 190 }}
                      placeholder="Admin response"
                      value={replyMap[t.id] ?? (t.admin_response || '')}
                      onChange={(e) => setReplyMap({ ...replyMap, [t.id]: e.target.value })}
                    />
                    {t.status !== 'in_review' && (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => handleUpdate(t.id, 'in_review')}
                        className="btn-secondary"
                        style={{ padding: '8px 13px', fontSize: '0.79rem' }}
                      >
                        In Review
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => handleUpdate(t.id, 'resolved')}
                      className="btn-primary"
                      style={{ width: 'auto', padding: '8px 15px', fontSize: '0.79rem' }}
                    >
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
