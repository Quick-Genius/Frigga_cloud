export const MILESTONES = [30, 14, 7, 3, 1, 0];

export const THRESHOLDS_BY_CRITICALITY = {
  low: { expiringSoon: 30, critical: 7 },
  medium: { expiringSoon: 30, critical: 7 },
  high: { expiringSoon: 45, critical: 14 },
};

const MS_PER_DAY = 86_400_000;

export function toUtcStartOfDay(date) {
  const d = date instanceof Date ? date : new Date(date);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function getDaysRemaining(expiresAt, now = new Date()) {
  if (!expiresAt) {
    return null;
  }
  const parsed = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return Math.floor((toUtcStartOfDay(parsed) - toUtcStartOfDay(now)) / MS_PER_DAY);
}

export function getStatus(expiresAt, criticality = 'medium', now = new Date()) {
  const days = getDaysRemaining(expiresAt, now);
  if (days === null) {
    return 'Unknown';
  }

  const thresholds = THRESHOLDS_BY_CRITICALITY[criticality] || THRESHOLDS_BY_CRITICALITY.medium;

  if (days <= 0) {
    return 'Expired';
  }
  if (days <= thresholds.critical) {
    return 'Critical';
  }
  if (days <= thresholds.expiringSoon) {
    return 'Expiring soon';
  }
  return 'OK';
}

export function getMilestoneForDays(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) {
    return null;
  }
  if (daysRemaining <= 0) {
    return 0;
  }
  for (let i = MILESTONES.length - 1; i >= 0; i -= 1) {
    if (daysRemaining <= MILESTONES[i]) {
      return MILESTONES[i];
    }
  }
  return null;
}

export function shouldNotify(item, milestone) {
  if (milestone === null || milestone === undefined) {
    return false;
  }
  if (!item || !item.expiresAt || item.status === 'Unknown') {
    return false;
  }
  if (item.lastNotifiedMilestone === null || item.lastNotifiedMilestone === undefined) {
    return true;
  }
  return milestone < item.lastNotifiedMilestone;
}
