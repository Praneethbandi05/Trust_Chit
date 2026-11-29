import React from 'react';
import { Eye, MapPin, Phone, User } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export default function GroupDiscoveryCard({ group, onMoreDetails }) {
  const totalValue = (group.monthly_contribution || 0) * (group.duration || 0);

  return (
    <div
      className="card card-interactive"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 14,
      }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          <span className="badge badge-navy">ID: {group.group_code}</span>
          {group.matches_user_area && <span className="badge badge-gold">Near {group.area}</span>}
          {group.my_membership_status === 'approved' && <span className="badge badge-verified">Joined</span>}
          {group.my_membership_status === 'pending' && <span className="badge badge-pending">Pending Verification</span>}
          {group.my_membership_status === 'invited' && <span className="badge badge-gold">Invited</span>}
        </div>

        <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.05rem', marginBottom: 8 }}>{group.name}</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.8rem', color: 'var(--ink-soft)', marginBottom: 14 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={13} color="var(--accent)" /> {group.area || 'Not specified'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <User size={13} color="var(--accent)" /> {group.leader_name || 'Leader'}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Phone size={13} color="#B45309" /> {group.leader_mobile || 'N/A'}
          </span>
          <span style={{ color: 'var(--muted)', fontWeight: 600 }}>
            Fee: {group.commission_percent}%
          </span>
        </div>

        <div className="metric-strip-4">
          <div className="metric-cell">
            <p style={{ color: 'var(--muted)', fontSize: '0.68rem', fontWeight: 600 }}>Total Chit</p>
            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.86rem', marginTop: 2 }}>
              {formatCurrency(totalValue)}
            </p>
          </div>
          <div className="metric-cell">
            <p style={{ color: 'var(--muted)', fontSize: '0.68rem', fontWeight: 600 }}>Monthly</p>
            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--accent)', marginTop: 2 }}>
              {formatCurrency(group.monthly_contribution)}
            </p>
          </div>
          <div className="metric-cell">
            <p style={{ color: 'var(--muted)', fontSize: '0.68rem', fontWeight: 600 }}>Duration</p>
            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.86rem', marginTop: 2 }}>
              {group.duration} mos
            </p>
          </div>
          <div className="metric-cell">
            <p style={{ color: 'var(--muted)', fontSize: '0.68rem', fontWeight: 600 }}>Members</p>
            <p className="tabular" style={{ fontWeight: 700, fontSize: '0.86rem', marginTop: 2 }}>
              {group.member_count}/{group.duration}
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onMoreDetails(group)}
        className="btn-navy"
        style={{ width: '100%', padding: '10px 14px', fontSize: '0.84rem' }}
      >
        <Eye size={15} /> More Details & Join
      </button>
    </div>
  );
}
