import React from 'react';
import { formatCurrency } from '../../utils/formatters';

export default function MonthlyScheduleTable({ schedule = [], maxHeight = 240, verboseDays = false }) {
  return (
    <div style={{ maxHeight, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
      <table className="data-table">
        <thead style={{ position: 'sticky', top: 0 }}>
          <tr>
            <th>Month</th>
            <th>Installment</th>
            <th>Due Day</th>
            <th>Auction Day</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {schedule.map((row) => (
            <tr key={row.month}>
              <td style={{ fontWeight: 700, color: 'var(--ink)' }}>Month {row.month}</td>
              <td className="tabular" style={{ fontWeight: 700, color: 'var(--gold)' }}>
                {formatCurrency(row.amount)}
              </td>
              <td style={{ color: 'var(--ink-soft)' }}>
                {row.due_day || 5}th{verboseDays ? ' of month' : ''}
              </td>
              <td style={{ color: 'var(--ink-soft)' }}>
                {row.auction_day || 15}th{verboseDays ? ' of month' : ''}
              </td>
              <td style={{ color: 'var(--muted)' }}>
                {row.notes || `Month ${row.month} installment`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
