import React from 'react';
import { formatDateTime } from '../../utils/formatters';

export default function AdminAuditTab({ logs = [] }) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      {logs.length === 0 ? (
        <p style={{ color: '#64748B', fontSize: '0.86rem', padding: '3rem', textAlign: 'center' }}>
          No audit entries logged yet.
        </p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td className="tabular" style={{ color: '#64748B', whiteSpace: 'nowrap', fontSize: '0.79rem' }}>
                    {formatDateTime(entry.created_at)}
                  </td>
                  <td style={{ fontWeight: 600 }}>{entry.actor_name}</td>
                  <td><span className="badge badge-navy">{entry.action}</span></td>
                  <td style={{ fontWeight: 600 }}>{entry.target_label || `${entry.target_type} #${entry.target_id}`}</td>
                  <td style={{ color: '#475569' }}>{entry.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
