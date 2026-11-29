import React, { useState } from 'react';
import { CheckCircle, ChevronDown, ChevronUp, Clock, X } from 'lucide-react';
import { SecureAvatar } from '../SecureMedia';
import { formatCurrency, getStatusBadgeClass } from '../../utils/formatters';

export default function MemberRow({ member, onRemove, onInspect }) {
  const [expanded, setExpanded] = useState(false);
  const netPositive = member.net_position >= 0;

  return (
    <div style={{ border: '1px solid #E2E8F0', borderRadius: 14, marginBottom: 10, overflow: 'hidden', background: '#FFFFFF' }}>
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', cursor: 'pointer' }}
        onClick={() => setExpanded(!expanded)}
      >
        <SecureAvatar userId={member.user_id} name={member.name} size={38} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <p style={{ fontWeight: 700, fontSize: '0.92rem' }}>{member.name}</p>
            {member.role === 'leader' && <span className="badge badge-gold">Leader</span>}
            {member.has_received_payout && <span className="badge badge-verified">Paid Out</span>}
          </div>
          <p style={{ fontSize: '0.75rem', color: '#64748B' }}>
            {member.phone}{member.address ? ` · ${member.address}` : ''}
          </p>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ fontSize: '0.74rem', color: '#64748B' }}>Contributed</p>
          <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700 }}>{formatCurrency(member.total_contributed)}</p>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <p style={{ fontSize: '0.74rem', color: '#64748B' }}>Net Position</p>
          <p style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, color: netPositive ? 'var(--accent)' : '#BE123C' }}>
            {netPositive ? '+' : ''}{formatCurrency(member.net_position)}
          </p>
        </div>

        {member.docs_shared && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect(member);
            }}
            style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 700 }}
          >
            Docs
          </button>
        )}

        {member.role !== 'leader' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(member.user_id, member.name);
            }}
            style={{ background: '#FFF1F2', border: 'none', borderRadius: 8, padding: '6px', cursor: 'pointer', color: '#E11D48' }}
          >
            <X size={14} />
          </button>
        )}

        <div style={{ color: '#94A3B8' }}>{expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</div>
      </div>

      {expanded && (
        <div style={{ background: '#F8FAFC', padding: '14px 16px', borderTop: '1px solid #E2E8F0' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 14 }}>
            <div style={{ background: '#FFFFFF', borderRadius: 10, padding: '10px 12px', border: '1px solid #E2E8F0' }}>
              <p style={{ fontSize: '0.72rem', color: '#64748B' }}>Months Paid</p>
              <p style={{ fontWeight: 700, color: 'var(--gold)' }}>{member.months_paid}</p>
            </div>
            <div style={{ background: 'var(--surface)', borderRadius: 10, padding: '10px 12px', border: '1px solid var(--border)' }}>
              <p style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>Months Missed</p>
              <p style={{ fontWeight: 700, color: member.months_missed > 0 ? '#B4233C' : 'var(--muted)' }}>{member.months_missed}</p>
            </div>
            {member.has_received_payout && (
              <>
                <div style={{ background: 'var(--surface)', borderRadius: 10, padding: '10px 12px', border: '1px solid var(--border)' }}>
                  <p style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>Payout Received</p>
                  <p style={{ fontWeight: 700, color: 'var(--verified)' }}>{formatCurrency(member.payout_received)}</p>
                </div>
                <div style={{ background: '#FFFFFF', borderRadius: 10, padding: '10px 12px', border: '1px solid #E2E8F0' }}>
                  <p style={{ fontSize: '0.72rem', color: '#64748B' }}>Won Month</p>
                  <p style={{ fontWeight: 700 }}>Month {member.payout_month}</p>
                </div>
              </>
            )}
          </div>

          <p style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8 }}>Contribution History</p>
          {member.contribution_history.length === 0 ? (
            <p style={{ fontSize: '0.78rem', color: '#94A3B8' }}>No contributions yet</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {member.contribution_history.map((contrib) => (
                <div key={contrib.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#FFFFFF', borderRadius: 8, padding: '8px 12px', border: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {contrib.status === 'verified' ? <CheckCircle size={14} color="var(--verified)" /> : <Clock size={14} color="var(--gold)" />}
                    <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Month {contrib.month}</span>
                    {contrib.upi_ref && <span style={{ fontSize: '0.72rem', color: '#64748B' }}>UTR: {contrib.upi_ref}</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{formatCurrency(contrib.amount)}</span>
                    <span className={`badge ${getStatusBadgeClass(contrib.status)}`}>{contrib.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
