/** Formatting and status badge helpers shared across UI views. */

const LEGACY_DEFAULT_REMARKS = new Set([
  'Verified by Platform Admin',
  'Rejected by Platform Admin. Please re-upload clear documents.',
]);

const STATUS_BADGE_MAP = {
  verified: 'badge-verified',
  approved: 'badge-verified',
  active: 'badge-active',
  open: 'badge-open',
  pending: 'badge-pending',
  invited: 'badge-gold',
  rejected: 'badge-rejected',
  declined: 'badge-rejected',
  left: 'badge-rejected',
  paused: 'badge-rejected',
  archived: 'badge-rejected',
  in_review: 'badge-open',
  resolved: 'badge-verified',
  closed: 'badge-verified',
  temporary: 'badge-pending',
  permanent: 'badge-rejected',
  important: 'badge-rejected',
  normal: 'badge-navy',
};

export function formatCurrency(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getStatusBadgeClass(status) {
  return STATUS_BADGE_MAP[status] || 'badge-pending';
}

export function extractCustomRemarks(remarks) {
  if (!remarks) return '';
  const trimmed = remarks.trim();
  return LEGACY_DEFAULT_REMARKS.has(trimmed) ? '' : trimmed;
}
