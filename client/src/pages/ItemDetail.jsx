import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit,
  ExternalLink,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatRelativeExpiry } from '../utils/dateFormat.js';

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
    return (
      <div className="container">
        <p className="muted">Loading item details...</p>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="container">
        <div className="alert-error" role="alert">
          <AlertCircle size={17} />
          <span>{error || 'Item not found'}</span>
        </div>
        <Link to="/items" className="btn btn-secondary">
          <ArrowLeft size={15} />
          Back to Items
        </Link>
      </div>
    );
  }

  return (
    <div className="container">
      <div style={{ marginBottom: '0.85rem' }}>
        <Link to="/items" className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }}>
          <ArrowLeft size={15} />
          Back to Items
        </Link>
      </div>

      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
          <AssetTypeIcon type={item.type} />
          <div>
            <div
              style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}
            >
              <h1>{item.name}</h1>
              <StatusBadge status={item.status} />
            </div>
            <p className="page-subtitle">
              Type: <span style={{ textTransform: 'uppercase' }}>{item.type}</span> · Criticality:{' '}
              <span style={{ textTransform: 'capitalize' }}>{item.criticality}</span> · Source:{' '}
              {item.source}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
          {item.type === 'ssl' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCheckNow}
              disabled={checking}
            >
              <RefreshCw size={15} className={checking ? 'spin' : ''} />
              {checking ? 'Checking...' : 'Check now'}
            </button>
          )}
          <Link to={`/items/${item._id}/edit`} className="btn btn-secondary">
            <Edit size={15} />
            Edit
          </Link>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            <Trash2 size={15} />
            Delete
          </button>
        </div>
      </div>

      {checkMessage && (
        <div className="alert-success" role="status">
          <CheckCircle2 size={17} />
          <span>{checkMessage}</span>
        </div>
      )}

      {error && (
        <div className="alert-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      <div className="two-col" style={{ marginBottom: '1.25rem' }}>
        <section className="card">
          <h2 style={{ marginTop: 0, marginBottom: '1rem', fontSize: '1.1rem' }}>
            Configuration & Diagnostics
          </h2>
          <div className="meta-grid">
            <div className="meta-tile">
              <div className="meta-tile-label">Expires At</div>
              <div className="meta-tile-value tabular">
                {item.expiresAt
                  ? format(new Date(item.expiresAt), 'yyyy-MM-dd HH:mm')
                  : 'Unknown (pending check)'}
              </div>
              <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                {formatRelativeExpiry(item.expiresAt)}
              </div>
            </div>

            {item.type === 'ssl' && (
              <>
                <div className="meta-tile">
                  <div className="meta-tile-label">Host / Port</div>
                  <div className="meta-tile-value mono">
                    {item.hostname}:{item.port || 443}
                  </div>
                </div>
                <div className="meta-tile">
                  <div className="meta-tile-label">Last Checked</div>
                  <div className="meta-tile-value tabular">
                    {item.lastCheckedAt
                      ? format(new Date(item.lastCheckedAt), 'yyyy-MM-dd HH:mm')
                      : 'Never'}
                  </div>
                </div>
                <div className="meta-tile">
                  <div className="meta-tile-label">Last Check Error</div>
                  <div
                    className="meta-tile-value"
                    style={{ color: item.lastCheckError ? 'var(--danger)' : 'var(--success)' }}
                  >
                    {item.lastCheckError || 'None'}
                  </div>
                </div>
              </>
            )}

            <div className="meta-tile">
              <div className="meta-tile-label">Renewal URL</div>
              <div className="meta-tile-value">
                {item.renewalUrl ? (
                  <a href={item.renewalUrl} target="_blank" rel="noreferrer">
                    Open link <ExternalLink size={12} />
                  </a>
                ) : (
                  '—'
                )}
              </div>
            </div>
          </div>

          <div className="meta-tile" style={{ marginTop: '0.85rem' }}>
            <div className="meta-tile-label">Notes</div>
            <div className="meta-tile-value" style={{ fontWeight: 400 }}>
              {item.notes || 'No notes recorded.'}
            </div>
          </div>
        </section>

        <section className="card">
          <h2 style={{ marginTop: 0, marginBottom: '1rem', fontSize: '1.1rem' }}>Event History</h2>
          {events.length === 0 ? (
            <p className="muted">No events recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Transition</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((ev) => (
                    <tr key={ev._id}>
                      <td>
                        <span className="role-tag">{ev.eventType}</span>
                      </td>
                      <td style={{ fontSize: '0.85rem' }}>
                        {ev.previousStatus || '—'} → <strong>{ev.newStatus || '—'}</strong>
                      </td>
                      <td className="tabular muted" style={{ fontSize: '0.82rem' }}>
                        {format(new Date(ev.createdAt), 'yyyy-MM-dd HH:mm')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
