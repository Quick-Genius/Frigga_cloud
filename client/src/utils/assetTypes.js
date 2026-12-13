export const TYPE_LABELS = {
  ssl: 'SSL certificate',
  domain: 'Domain',
  api_key: 'API key',
  subscription: 'Subscription',
  other: 'License',
};

export function typeLabel(type) {
  return TYPE_LABELS[type] || TYPE_LABELS.other;
}

/** Maps an item status to the `data-tone` value that drives status colours in CSS. */
const STATUS_TONES = {
  OK: 'ok',
  'Expiring soon': 'soon',
  Critical: 'critical',
  Expired: 'expired',
  Unknown: 'unknown',
};

export function statusTone(status) {
  return STATUS_TONES[status] || 'unknown';
}

/** Mirrors server/src/services/statusEngine.js THRESHOLDS_BY_CRITICALITY. */
export const THRESHOLDS = {
  low: { expiringSoon: 30, critical: 7 },
  medium: { expiringSoon: 30, critical: 7 },
  high: { expiringSoon: 45, critical: 14 },
};

export function thresholdsFor(criticality) {
  return THRESHOLDS[criticality] || THRESHOLDS.medium;
}

const SOURCE_LABELS = {
  auto: 'Auto-checked',
  api: 'Pushed via API',
  manual: 'Manual entry',
};

export function sourceLabel(source) {
  return SOURCE_LABELS[source] || SOURCE_LABELS.manual;
}

export function isApiManaged(item) {
  return item?.source === 'api';
}
