import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Pencil,
  PlugZap,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import Skeleton from '../components/Skeleton.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { daysUntil, formatExpiryLong, formatRelativeExpiry } from '../utils/dateFormat.js';
import {
  isApiManaged,
  sourceLabel,
  statusTone,
  thresholdsFor,
  typeLabel,
} from '../utils/assetTypes.js';

function capitalize(value = '') {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function describeCountdown(days) {
  if (days === null) return { value: '—', label: 'Awaiting check' };
  if (days < 0)
    return { value: String(Math.abs(days)), label: days === -1 ? 'day overdue' : 'days overdue' };
  if (days === 0) return { value: '0', label: 'Expires today' };
  return { value: String(days), label: days === 1 ? 'day left' : 'days left' };
}

/** Shows where today's runway ends relative to the item's alert thresholds. */
function Runway({ days, criticality, tone }) {
  const { expiringSoon, critical } = thresholdsFor(criticality);
  const max = Math.max(90, expiringSoon * 2);
  const position = (Math.min(Math.max(days, 0), max) / max) * 100;
  const pct = (value) => `${(value / max) * 100}%`;

  return (
    <section className="card runway-card" aria-label="Renewal runway">
      <div className="panel-head">
        <div>
          <h2>Renewal runway</h2>
          <p>
            Alerts escalate at {expiringSoon} days (expiring soon) and {critical} days (critical)
            for {criticality} criticality.
          </p>
        </div>
      </div>

      <div className="runway">
        <div className="runway-track">
          <span className="runway-zone" data-tone="critical" style={{ flex: critical }} />
          <span
            className="runway-zone"
            data-tone="soon"
            style={{ flex: expiringSoon - critical }}
          />
          <span className="runway-zone" data-tone="ok" style={{ flex: max - expiringSoon }} />
          <span className="runway-pin" data-tone={tone} style={{ left: `${position}%` }} />
        </div>
        <div className="runway-scale tabular" aria-hidden="true">
          <span style={{ left: 0 }}>Today</span>
          <span style={{ left: pct(critical) }}>{critical}d</span>
          <span style={{ left: pct(expiringSoon) }}>{expiringSoon}d</span>
          <span style={{ left: '100%' }}>{max}d+</span>
        </div>
      </div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="container" aria-busy="true">
      <span className="sr-only">Loading item details...</span>
      <Skeleton width={110} height={30} radius={999} />
      <Skeleton className="skeleton-block" height={176} radius={24} style={{ marginTop: 20 }} />
      <div className="two-col" style={{ marginTop: 20 }}>
        <Skeleton className="skeleton-block" height={320} radius={24} />
        <Skeleton className="skeleton-block" height={320} radius={24} />
      </div>
    </div>
  );
}

export default function ItemDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [item, setItem] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [checkMessage, setCheckMessage] = useState('');

  const loadDetail = useCallback(async () => {
    setError('');
    try {
      const res = await api.get(`/items/${id}`);
      setItem(res.data.item);
      setEvents(res.data.events || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load item details'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handleCheckNow() {
    setChecking(true);
    setError('');
    setCheckMessage('');
    try {
      const res = await api.post(`/items/${id}/check-now`);
      if (res.data.check?.ok) {
        setCheckMessage('SSL certificate checked and updated successfully.');
      } else {
        setError(res.data.check?.error || 'SSL check failed');
      }
      await loadDetail();
    } catch (err) {
      setError(extractErrorMessage(err, 'SSL check failed'));
    } finally {
      setChecking(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${item?.name}"?`)) {
      return;
    }
    try {
      await api.delete(`/items/${id}`);
      navigate('/items');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete item'));
    }
  }

  if (loading) {
    return <DetailSkeleton />;
  }

  if (!item) {
    return (
      <div className="container">
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error || 'Item not found'}</span>
        </div>
        <Link to="/items" className="btn btn-secondary">
          <ArrowLeft size={16} />
          Back to Items
        </Link>
      </div>
    );
  }

  const tone = statusTone(item.status);
  const days = daysUntil(item.expiresAt);
  const countdown = describeCountdown(days);
  const isSsl = item.type === 'ssl';

  return (
    <div className="container">
      <div className="detail-bar">
        <Link to="/items" className="back-link">
          <ArrowLeft size={16} />
          Back to Items
        </Link>

        <div className="page-actions">
          {isSsl && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCheckNow}
              disabled={checking}
            >
              <RefreshCw size={16} className={checking ? 'spin' : ''} />
              {checking ? 'Checking...' : 'Check now'}
            </button>
          )}
          <Link to={`/items/${item._id}/edit`} className="btn btn-secondary">
            <Pencil size={15} />
            Edit
          </Link>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            <Trash2 size={15} />
            Delete
          </button>
        </div>
      </div>

      {checkMessage && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{checkMessage}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {isApiManaged(item) && (
        <div className="notice notice-info" role="note">
          <PlugZap size={18} />
          <span>
            This item is managed by your pipeline through the Push API
            {item.externalId && (
              <>
                {' '}
                (<code>{item.externalId}</code>)
              </>
            )}
            . Edits made here are overwritten the next time it is pushed.
          </span>
        </div>
      )}

      <section className="card detail-hero" data-tone={tone}>
        <div className="detail-identity">
          <AssetTypeIcon type={item.type} size="lg" />
          <div className="detail-identity-text">
            <h1>{item.name}</h1>
            <p className="page-subtitle">
              {typeLabel(item.type)} · {capitalize(item.criticality)} criticality ·{' '}
              {sourceLabel(item.source)}
            </p>
            <div className="detail-status">
              <StatusBadge status={item.status} />
            </div>
          </div>
        </div>

        <div className="countdown">
          <span className="countdown-value tabular">{countdown.value}</span>
          <span className="countdown-label">{countdown.label}</span>
        </div>
      </section>

      {days !== null && (
        <Runway days={days} criticality={item.criticality || 'medium'} tone={tone} />
      )}

      <div className="two-col two-col-even">
        <section className="card panel">
          <div className="panel-head">
            <div>
              <h2>Configuration &amp; Diagnostics</h2>
            </div>
          </div>

          <dl className="kv">
            <div className="kv-row">
              <dt>Expires at</dt>
              <dd className="tabular">
                {formatExpiryLong(item.expiresAt) || 'Unknown (pending check)'}
                <span className="kv-sub">{formatRelativeExpiry(item.expiresAt)}</span>
              </dd>
            </div>

            {isSsl && (
              <>
                <div className="kv-row">
                  <dt>Host / Port</dt>
                  <dd className="mono">
                    {item.hostname}:{item.port || 443}
                  </dd>
                </div>
                <div className="kv-row">
                  <dt>Last checked</dt>
                  <dd className="tabular">
                    {item.lastCheckedAt
                      ? format(new Date(item.lastCheckedAt), 'MMM d, yyyy · HH:mm')
                      : 'Never'}
                  </dd>
                </div>
                <div className="kv-row">
                  <dt>Last check error</dt>
                  <dd className={item.lastCheckError ? 'kv-bad' : 'kv-good'}>
                    {item.lastCheckError || 'None'}
                  </dd>
                </div>
              </>
            )}

            <div className="kv-row">
              <dt>Renewal URL</dt>
              <dd>
                {item.renewalUrl ? (
                  <a href={item.renewalUrl} target="_blank" rel="noreferrer" className="link-arrow">
                    Open link <ExternalLink size={13} />
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>

            {item.externalId && (
              <div className="kv-row">
                <dt>External ID</dt>
                <dd className="mono">{item.externalId}</dd>
              </div>
            )}

            <div className="kv-row kv-row-block">
              <dt>Notes</dt>
              <dd className="kv-notes">{item.notes || 'No notes recorded.'}</dd>
            </div>
          </dl>
        </section>

        <section className="card panel">
          <div className="panel-head">
            <div>
              <h2>Event History</h2>
            </div>
          </div>

          {events.length === 0 ? (
            <p className="muted">No events recorded yet.</p>
          ) : (
            <ol className="timeline">
              {events.map((ev) => (
                <li key={ev._id} className="timeline-item" data-tone={statusTone(ev.newStatus)}>
                  <span className="timeline-dot" aria-hidden="true" />
                  <div className="timeline-body">
                    <div className="timeline-head">
                      <span className="role-tag">{String(ev.eventType).replaceAll('_', ' ')}</span>
                      <time className="timeline-time tabular" dateTime={ev.createdAt}>
                        {format(new Date(ev.createdAt), 'MMM d, yyyy · HH:mm')}
                      </time>
                    </div>
                    <div className="timeline-transition">
                      {ev.previousStatus || '—'} → <strong>{ev.newStatus || '—'}</strong>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
