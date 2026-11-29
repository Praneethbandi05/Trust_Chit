import React from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const PIE_COLORS = ['#18222F', '#A8731E', '#116B52', '#B4233C'];

export default function AdminAnalyticsTab({ analytics }) {
  if (!analytics) return null;
  const totals = analytics.totals || {};
  const areaData = analytics.groups_by_area || [];
  const kycData = analytics.kyc_breakdown || [];

  const kpis = [
    { label: 'Total Users', value: totals.total_users || 0, accent: 'var(--ink)' },
    { label: 'Verified KYC', value: totals.verified_users || 0, accent: 'var(--verified)' },
    { label: 'Held Users', value: totals.held_users || 0, accent: '#B4233C' },
    { label: 'Active Groups', value: totals.active_groups || 0, accent: 'var(--gold)' },
    { label: 'Paused / Archived', value: (totals.paused_groups || 0) + (totals.archived_groups || 0), accent: 'var(--gold)' },
    { label: 'Open Disputes', value: totals.open_tickets || 0, accent: 'var(--ink)' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1080 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 175px))', justifyContent: 'start', gap: 12 }}>
        {kpis.map((item) => (
          <div key={item.label} className="stat-tile">
            <p style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--muted)' }}>
              {item.label}
            </p>
            <p className="tabular" style={{ fontWeight: 800, fontSize: '1.55rem', color: item.accent, marginTop: 4 }}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
        <div className="card">
          <h3 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 16 }}>Groups by Location</h3>
          {areaData.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>No groups available</p>
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={areaData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD7" vertical={false} />
                  <XAxis dataKey="area" tick={{ fontSize: 12, fill: '#6B726C' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B726C' }} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2DFD7' }} />
                  <Bar dataKey="count" fill="#A8731E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 16 }}>KYC Status Distribution</h3>
          {kycData.length === 0 ? (
            <p style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>No users available</p>
          ) : (
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={kycData} dataKey="count" nameKey="status" cx="50%" cy="50%" innerRadius={52} outerRadius={86} paddingAngle={3} label>
                    {kycData.map((entry, idx) => (
                      <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2DFD7' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
