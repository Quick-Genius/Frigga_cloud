import { statusTone } from '../utils/assetTypes.js';

export default function StatusBadge({ status }) {
  return (
    <span className="badge" data-tone={statusTone(status)}>
      <span className="badge-dot" aria-hidden="true" />
      {status || 'Unknown'}
    </span>
  );
}
