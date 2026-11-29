import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Crown } from 'lucide-react';
import ModalShell from '../ui/ModalShell';
import { createGroup } from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';

export default function CreateGroupModal({ user, onClose, onCreated }) {
  const [form, setForm] = useState({
    name: '',
    area: user?.address || '',
    leader_mobile: user?.phone || '',
    monthly_contribution: '5000',
    duration: '10',
    organizer_upi: user?.upi_id || '',
    commission_percent: '5',
    min_bid_amount: '',
    bid_step: '100',
    late_fee_amount: '0',
    grace_days: '0',
    description: '',
  });
  const [schedule, setSchedule] = useState([]);
  const [loading, setLoading] = useState(false);

  const generateSchedule = useCallback((monthly, months) => {
    const monthlyAmt = parseFloat(monthly) || 0;
    const totalMonths = Math.min(60, Math.max(2, parseInt(months, 10) || 2));
    const rows = [];
    for (let idx = 1; idx <= totalMonths; idx += 1) {
      rows.push({
        month: idx,
        amount: monthlyAmt,
        due_day: 5,
        auction_day: 15,
        expected_pool: Math.round(monthlyAmt * totalMonths),
        notes: `Month ${idx} regular chit payment`,
      });
    }
    setSchedule(rows);
  }, []);

  useEffect(() => {
    generateSchedule(form.monthly_contribution, form.duration);
  }, [form.monthly_contribution, form.duration, generateSchedule]);

  const updateScheduleRow = (idx, field, value) => {
    setSchedule((prev) =>
      prev.map((row, index) => (index === idx ? { ...row, [field]: field === 'notes' ? value : Number(value) } : row))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await createGroup({
        name: form.name,
        area: form.area,
        leader_mobile: form.leader_mobile,
        monthly_contribution: parseFloat(form.monthly_contribution),
        duration: parseInt(form.duration, 10),
        organizer_upi: form.organizer_upi,
        commission_percent: parseFloat(form.commission_percent),
        min_bid_amount: form.min_bid_amount ? parseFloat(form.min_bid_amount) : null,
        bid_step: parseFloat(form.bid_step || '1'),
        late_fee_amount: parseFloat(form.late_fee_amount || '0'),
        grace_days: parseInt(form.grace_days || '0', 10),
        description: form.description,
        monthly_schedule: schedule,
      });
      toast.success('Chit Group created!');
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create group');
    } finally {
      setLoading(false);
    }
  };

  const monthlyPool = (parseFloat(form.monthly_contribution) || 0) * (parseInt(form.duration, 10) || 0);

  return (
    <ModalShell onClose={onClose} maxWidth={740} zIndex={110}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: '#FFFBEB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Crown size={18} color="#D97706" />
        </div>
        <h2 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '1.25rem' }}>Create Chit Group</h2>
      </div>

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Group Name</label>
            <input className="input-field" placeholder="Group Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Area / Locality</label>
            <input className="input-field" placeholder="Area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Leader Mobile No</label>
            <input className="input-field" placeholder="Mobile" value={form.leader_mobile} onChange={(e) => setForm({ ...form, leader_mobile: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Organizer UPI ID</label>
            <input className="input-field" placeholder="UPI ID" value={form.organizer_upi} onChange={(e) => setForm({ ...form, organizer_upi: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Monthly Pay (₹)</label>
            <input className="input-field" type="number" min="100" value={form.monthly_contribution} onChange={(e) => setForm({ ...form, monthly_contribution: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Duration (Months)</label>
            <input className="input-field" type="number" min="2" max="60" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Commission (%)</label>
            <input className="input-field" type="number" min="0" max="20" step="0.5" value={form.commission_percent} onChange={(e) => setForm({ ...form, commission_percent: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Min Bid Reserve (₹)</label>
            <input className="input-field" type="number" min="0" placeholder="Optional" value={form.min_bid_amount} onChange={(e) => setForm({ ...form, min_bid_amount: e.target.value })} />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Bid Step (₹)</label>
            <input className="input-field" type="number" min="1" value={form.bid_step} onChange={(e) => setForm({ ...form, bid_step: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Late Fee (₹)</label>
            <input className="input-field" type="number" min="0" value={form.late_fee_amount} onChange={(e) => setForm({ ...form, late_fee_amount: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Grace Days</label>
            <input className="input-field" type="number" min="0" max="15" value={form.grace_days} onChange={(e) => setForm({ ...form, grace_days: e.target.value })} required />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.82rem', marginBottom: 4 }}>Terms</label>
            <input className="input-field" placeholder="Optional" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>

        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: '0.82rem', color: '#1D4ED8' }}>
          Monthly Chit Pool = <strong>{formatCurrency(monthlyPool)}</strong>
        </div>

        <h3 style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '0.95rem', marginBottom: 8 }}>
          Monthly Pay Schedule ({schedule.length} Months)
        </h3>
        <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 12, marginBottom: 18 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead style={{ background: '#F8FAFC', position: 'sticky', top: 0 }}>
              <tr style={{ textAlign: 'left', color: '#475569', borderBottom: '1px solid #E2E8F0' }}>
                <th style={{ padding: '8px 10px' }}>Month</th>
                <th style={{ padding: '8px 10px' }}>Amount (₹)</th>
                <th style={{ padding: '8px 10px' }}>Due Day</th>
                <th style={{ padding: '8px 10px' }}>Auction Day</th>
                <th style={{ padding: '8px 10px' }}>Note</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((row, idx) => (
                <tr key={row.month} style={{ borderBottom: '1px solid #F8FAFC' }}>
                  <td style={{ padding: '6px 10px', fontWeight: 700 }}>Month {row.month}</td>
                  <td style={{ padding: '6px 10px' }}>
                    <input type="number" className="input-field" style={{ padding: '4px 8px', fontSize: '0.8rem' }} value={row.amount} onChange={(e) => updateScheduleRow(idx, 'amount', e.target.value)} />
                  </td>
                  <td style={{ padding: '6px 10px' }}>
                    <input type="number" min="1" max="28" className="input-field" style={{ padding: '4px 8px', fontSize: '0.8rem', width: 66 }} value={row.due_day} onChange={(e) => updateScheduleRow(idx, 'due_day', e.target.value)} />
                  </td>
                  <td style={{ padding: '6px 10px' }}>
                    <input type="number" min="1" max="28" className="input-field" style={{ padding: '4px 8px', fontSize: '0.8rem', width: 66 }} value={row.auction_day} onChange={(e) => updateScheduleRow(idx, 'auction_day', e.target.value)} />
                  </td>
                  <td style={{ padding: '6px 10px' }}>
                    <input type="text" className="input-field" style={{ padding: '4px 8px', fontSize: '0.8rem' }} value={row.notes || ''} onChange={(e) => updateScheduleRow(idx, 'notes', e.target.value)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Creating Group...' : 'Publish Chit Group'}
        </button>
      </form>
    </ModalShell>
  );
}
