const STATUS_CLASS_MAP = {
  OK: 'badge-ok',
  'Expiring soon': 'badge-expiring',
  Critical: 'badge-critical',
  Expired: 'badge-expired',
  Unknown: 'badge-unknown',
};

export default function StatusBadge({ status }) {
  const cls = STATUS_CLASS_MAP[status] || 'badge-unknown';
  return (
    <span className={`badge ${cls}`}>
      <span className="badge-dot" aria-hidden="true" />
      {status || 'Unknown'}
    </span>
  );
}
