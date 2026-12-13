import { format } from 'date-fns';

const MS_PER_DAY = 86_400_000;

export function formatDateShort(value) {
  if (!value) return 'Pending check';
  return format(new Date(value), 'yyyy-MM-dd');
}

/** Whole days between today and the expiry date (UTC calendar days). Null when unknown. */
export function daysUntil(value) {
  if (!value) return null;
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  const nowUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.floor((targetUtc - nowUtc) / MS_PER_DAY);
}

export function formatRelativeExpiry(value) {
  if (!value) return 'Awaiting check';
  const days = daysUntil(value);

  if (days === null) return 'Awaiting check';
  if (days === 0) return 'Expires today';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 1) return 'In 1 day';
  return `In ${days} days`;
}
