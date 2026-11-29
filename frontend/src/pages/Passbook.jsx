import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Award, BookOpen, Eye, Receipt } from 'lucide-react';
import Navbar from '../components/Navbar';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import ModalShell from '../components/ui/ModalShell';
import { SecureDocPreview } from '../components/SecureMedia';
import { getMyPassbook } from '../utils/api';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/formatters';

export default function Passbook() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('payments');
  const [proofModal, setProofModal] = useState(null);

  useEffect(() => {
    getMyPassbook()
      .then((res) => setData(res.data))
      .catch(() => toast.error('Failed to load passbook'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner withNavbar />;

  const passbook = data || {
    total_contributed: 0,
    total_late_fees: 0,
    total_winnings: 0,
    net_balance: 0,
    contributions: [],
    payouts: [],
  };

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
            color: '#475569',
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
              <BookOpen size={19} />
            </div>
            <div>
              <h1 style={{ fontWeight: 800, fontSize: '1.4rem', color: 'var(--ink)' }}>
                Passbook & Receipts
              </h1>
              <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                {passbook.contributions.length} Payments · {passbook.payouts.length} Payouts
              </span>
            </div>
          </div>

          <div className="tab-rail">
            <button
              type="button"
              onClick={() => setTab('payments')}
              className={`tab-pill ${tab === 'payments' ? 'active' : ''}`}
            >
              <Receipt size={14} /> Payments ({passbook.contributions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('payouts')}
              className={`tab-pill ${tab === 'payouts' ? 'active' : ''}`}
            >
              <Award size={14} /> Payouts ({passbook.payouts.length})
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 225px))',
            justifyContent: 'start',
            gap: 12,
            marginBottom: 20,
          }}
        >
          {[
            { label: 'Total Contributed', value: formatCurrency(passbook.total_contributed), color: 'var(--accent)' },
            { label: 'Late Fees Paid', value: formatCurrency(passbook.total_late_fees), color: '#BE123C' },
            { label: 'Total Winnings', value: formatCurrency(passbook.total_winnings), color: '#B45309' },
            {
              label: 'Net Balance',
              value: `${passbook.net_balance >= 0 ? '+' : '-'}${formatCurrency(Math.abs(passbook.net_balance))}`,
              color: passbook.net_balance >= 0 ? 'var(--accent)' : 'var(--ink)',
            },
          ].map((stat) => (
            <div key={stat.label} className="stat-tile">
              <p style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {stat.label}
              </p>
              <p className="tabular" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '1.35rem', color: stat.color, marginTop: 4 }}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Payments Ledger */}
        {tab === 'payments' && (
          <div className="card" style={{ padding: 0, overflow: 'hidden', maxWidth: 1120 }}>
            {passbook.contributions.length === 0 ? (
              <p style={{ color: '#64748B', fontSize: '0.9rem', padding: '3rem', textAlign: 'center' }}>
                No contributions recorded
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Group</th>
                      <th>Month</th>
                      <th>Amount</th>
                      <th>Late Fee</th>
                      <th>UPI Ref</th>
                      <th>Status</th>
                      <th>Date</th>
                      <th>Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {passbook.contributions.map((c) => (
                      <tr key={c.id}>
                        <td style={{ fontWeight: 600 }}>
                          <Link to={`/group/${c.group_id}`} style={{ color: '#0F172A', textDecoration: 'none' }}>
                            {c.group_name}
                          </Link>
                          {c.group_code && (
                            <span style={{ display: 'block', fontSize: '0.73rem', color: '#64748B' }}>{c.group_code}</span>
                          )}
                        </td>
                        <td>Month {c.month}</td>
                        <td className="tabular" style={{ fontWeight: 700 }}>{formatCurrency(c.amount)}</td>
                        <td className="tabular" style={{ color: c.late_fee > 0 ? '#E11D48' : '#64748B' }}>
                          {c.late_fee > 0 ? formatCurrency(c.late_fee) : '—'}
                        </td>
                        <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {c.upi_ref || '—'}
                        </td>
                        <td>
                          <span className={`badge ${getStatusBadgeClass(c.status)}`}>{c.status}</span>
                          {c.leader_remarks && (
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748B', marginTop: 2 }}>
                              {c.leader_remarks}
                            </span>
                          )}
                        </td>
                        <td className="tabular" style={{ color: '#64748B', fontSize: '0.8rem' }}>
                          {formatDateTime(c.paid_at || c.created_at)}
                        </td>
                        <td>
                          {c.has_screenshot ? (
                            <button
                              type="button"
                              onClick={() =>
                                setProofModal({
                                  title: `${c.group_name} · Month ${c.month} Payment`,
                                  path: `/api/contributions/${c.id}/screenshot`,
                                })
                              }
                              className="btn-secondary"
                              style={{ padding: '6px 12px', fontSize: '0.77rem' }}
                            >
                              <Eye size={13} /> View
                            </button>
                          ) : (
                            <span style={{ color: '#94A3B8' }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Payouts Ledger */}
        {tab === 'payouts' && (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {passbook.payouts.length === 0 ? (
              <p style={{ color: '#64748B', fontSize: '0.9rem', padding: '3rem', textAlign: 'center' }}>
                No auction payouts won yet
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Group</th>
                      <th>Month</th>
                      <th>Winning Bid</th>
                      <th>Commission</th>
                      <th>Net Payout</th>
                      <th>UTR / Ref</th>
                      <th>Date</th>
                      <th>Proof</th>
                    </tr>
                  </thead>
                  <tbody>
                    {passbook.payouts.map((p) => (
                      <tr key={p.auction_id}>
                        <td style={{ fontWeight: 600 }}>
                          <Link to={`/group/${p.group_id}`} style={{ color: 'var(--ink)', textDecoration: 'none' }}>
                            {p.group_name}
                          </Link>
                          {p.group_code && (
                            <span style={{ display: 'block', fontSize: '0.73rem', color: 'var(--muted)' }}>{p.group_code}</span>
                          )}
                        </td>
                        <td>Month {p.month}</td>
                        <td className="tabular">{formatCurrency(p.winning_bid)}</td>
                        <td className="tabular" style={{ color: 'var(--muted)' }}>{formatCurrency(p.commission_amount)}</td>
                        <td className="tabular" style={{ fontWeight: 700, color: 'var(--verified)' }}>
                          {formatCurrency(p.payout_to_winner)}
                        </td>
                        <td style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {p.payout_ref || '—'}
                        </td>
                        <td className="tabular" style={{ color: '#64748B', fontSize: '0.8rem' }}>
                          {formatDateTime(p.payout_paid_at || p.closed_at)}
                        </td>
                        <td>
                          {p.has_payout_proof ? (
                            <button
                              type="button"
                              onClick={() =>
                                setProofModal({
                                  title: `${p.group_name} · Month ${p.month} Payout Proof`,
                                  path: `/api/auctions/${p.auction_id}/payout-proof`,
                                  hasImage: p.has_payout_screenshot,
                                  payoutRef: p.payout_ref,
                                })
                              }
                              className="btn-secondary"
                              style={{ padding: '6px 12px', fontSize: '0.77rem' }}
                            >
                              <Eye size={13} /> Proof
                            </button>
                          ) : (
                            <span style={{ color: '#94A3B8' }}>Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {proofModal && (
        <ModalShell onClose={() => setProofModal(null)} maxWidth={560}>
          <h3 style={{ fontWeight: 700, fontSize: '1.08rem', marginBottom: 10 }}>
            {proofModal.title}
          </h3>
          {proofModal.payoutRef && (
            <p style={{ fontSize: '0.83rem', color: 'var(--muted)', marginBottom: 10 }}>
              UTR / Ref: <strong>{proofModal.payoutRef}</strong>
            </p>
          )}
          {proofModal.hasImage !== false ? (
            <SecureDocPreview path={proofModal.path} label={proofModal.title} height={360} />
          ) : (
            <div style={{ padding: '1.25rem', textAlign: 'center', borderRadius: 12, background: '#ECFDF5', color: '#065F46', fontSize: '0.84rem', fontWeight: 600 }}>
              Payout confirmed via UTR reference.
            </div>
          )}
        </ModalShell>
      )}
    </div>
  );
}
