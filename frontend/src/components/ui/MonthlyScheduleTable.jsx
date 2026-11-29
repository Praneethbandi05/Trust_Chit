import React from 'react';
import { formatCurrency } from '../../utils/formatters';

export default function MonthlyScheduleTable({ schedule = [], maxHeight = 240, verboseDays = false }) {
  return (
    <div style={{ maxHeight, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 12 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
        <thead style={{ background: '#F8FAFC', position: 'sticky', top: 0 }}>
          <tr style={{ textAlign: 'left', color: '#475569', borderBottom: '1px solid #E2E8F0' }}>
            <th style={{ padding: '10px 12px' }}>Month</th>
            <th style={{ padding: '10px 12px' }}>Installment</th>
            <th style={{ padding: '10px 12px' }}>Due Day</th>
            <th style={{ padding: '10px 12px' }}>Auction Day</th>
            <th style={{ padding: '10px 12px' }}>Notes</th>
          </tr>
        </thead>
        <tbody>
          {schedule.map((row) => (
            <tr key={row.month} style={{ borderBottom: '1px solid #F8FAFC' }}>
              <td style={{ padding: '9px 12px', fontWeight: 700, color: '#0F172A' }}>Month {row.month}</td>
              <td style={{ padding: '9px 12px', fontWeight: 700, color: '#2563EB' }}>
                {formatCurrency(row.amount)}
              </td>
              <td style={{ padding: '9px 12px', color: '#475569' }}>
                {row.due_day || 5}th{verboseDays ? ' of month' : ''}
              </td>
              <td style={{ padding: '9px 12px', color: '#475569' }}>
                {row.auction_day || 15}th{verboseDays ? ' of month' : ''}
              </td>
              <td style={{ padding: '9px 12px', color: '#64748B' }}>
                {row.notes || `Month ${row.month} installment`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
