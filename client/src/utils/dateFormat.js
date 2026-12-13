const MS_PER_DAY = 86_400_000;

// Expiry dates are calendar days in UTC everywhere else in the product (the server computes
// "days remaining" in UTC and the edit form shows the UTC date). Formatting them in the browser's
// local timezone made every CI-pushed "2027-09-01" show as Aug 31 for anyone west of UTC.
export function formatDateShort(value) {
  if (!value) return 'Pending check';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Pending check';
  return date.toISOString().slice(0, 10);
}

const longParts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "Dec 17, 2026 · 20:59 UTC", always in UTC so it matches the date shown in lists. */
export function formatExpiryLong(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const p = Object.fromEntries(
    longParts.formatToParts(date).map((part) => [part.type, part.value])
  );
  return `${p.month} ${p.day}, ${p.year} · ${p.hour}:${p.minute} UTC`;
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
