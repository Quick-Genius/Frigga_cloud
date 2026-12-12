import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { RefreshCw, Edit, Trash2, ExternalLink } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import StatusBadge from '../components/StatusBadge.jsx';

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
          {error || 'Item not found'}
        </div>
        <Link to="/items" className="btn btn-secondary">
          Back to Items
        </Link>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h1>{item.name}</h1>
            <StatusBadge status={item.status} />
          </div>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Type: {item.type} · Criticality: {item.criticality} · Source: {item.source}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {item.type === 'ssl' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCheckNow}
              disabled={checking}
            >
              <RefreshCw size={15} />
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
          {checkMessage}
        </div>
      )}

      {error && (
        <div className="alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="two-col" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Configuration & Status</h2>
          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: '140px 1fr',
              gap: '0.5rem 1rem',
              margin: 0,
            }}
          >
            <dt className="muted">Expires At</dt>
            <dd style={{ margin: 0 }}>
              {item.expiresAt
                ? format(new Date(item.expiresAt), 'yyyy-MM-dd HH:mm')
                : 'Unknown (pending check)'}
            </dd>

            {item.type === 'ssl' && (
              <>
                <dt className="muted">Host / Port</dt>
                <dd style={{ margin: 0 }}>
                  {item.hostname}:{item.port || 443}
                </dd>
                <dt className="muted">Last Checked</dt>
                <dd style={{ margin: 0 }}>
                  {item.lastCheckedAt
                    ? format(new Date(item.lastCheckedAt), 'yyyy-MM-dd HH:mm')
                    : 'Never'}
                </dd>
                <dt className="muted">Last Check Error</dt>
                <dd style={{ margin: 0, color: item.lastCheckError ? '#dc2626' : 'inherit' }}>
                  {item.lastCheckError || 'None'}
                </dd>
              </>
            )}

            <dt className="muted">Renewal URL</dt>
            <dd style={{ margin: 0 }}>
              {item.renewalUrl ? (
                <a href={item.renewalUrl} target="_blank" rel="noreferrer">
                  Open renewal link <ExternalLink size={12} />
                </a>
              ) : (
                '—'
              )}
            </dd>

            <dt className="muted">Notes</dt>
            <dd style={{ margin: 0 }}>{item.notes || '—'}</dd>
          </dl>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Event History</h2>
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
                      <td style={{ fontWeight: 500 }}>{ev.eventType}</td>
                      <td>
                        {ev.previousStatus || '—'} → {ev.newStatus || '—'}
                      </td>
                      <td>{format(new Date(ev.createdAt), 'yyyy-MM-dd HH:mm')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Link to="/items" className="btn btn-secondary">
        Back to Items
      </Link>
    </div>
  );
}
