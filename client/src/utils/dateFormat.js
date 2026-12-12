import { format } from 'date-fns';

export function formatDateShort(value) {
  if (!value) return 'Pending check';
  return format(new Date(value), 'yyyy-MM-dd');
}

export function formatRelativeExpiry(value) {
  if (!value) return 'Awaiting check';
  const target = new Date(value);
  const now = new Date();
  const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  const nowUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.floor((targetUtc - nowUtc) / 86_400_000);

  if (days === 0) return 'Expires today';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 1) return 'In 1 day';
  return `In ${days} days`;
}
