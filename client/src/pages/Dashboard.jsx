import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Plus } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const GROUP_SECTIONS = [
  { key: 'overdue', title: 'Overdue / Expires Today' },
  { key: 'thisWeek', title: 'Due Within 7 Days' },
  { key: 'next30Days', title: 'Due Within 8–30 Days' },
  { key: 'later', title: 'Due in 30+ Days' },
  { key: 'unknown', title: 'Pending SSL Check (Unknown)' },
];

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadStats() {
      try {
        const res = await api.get('/dashboard/stats');
        if (active) setStats(res.data);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Failed to load dashboard stats'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadStats();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="container">
        <p className="muted">Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container">
        <div className="alert-error" role="alert">
          {error}
        </div>
      </div>
    );
  }

  const counts = stats?.counts || {};
  const needsAttention = stats?.needsAttention || [];
  const upcomingGroups = stats?.upcomingGroups || {};

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>Expiry Dashboard</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Overview of item health, items needing attention, and upcoming renewal windows.
          </p>
        </div>
        <Link to="/items/new" className="btn btn-primary">
          <Plus size={16} />
          Add Item
        </Link>
      </div>

      <section className="stats-grid" aria-label="Status counts">
        <div className="stat-card">
          <div className="muted">Total Tracked</div>
          <div className="stat-value">{counts.total ?? 0}</div>
        </div>
        <div className="stat-card">
          <div className="muted">Expired</div>
          <div className="stat-value" style={{ color: '#dc2626' }}>
            {counts.Expired ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="muted">Critical</div>
          <div className="stat-value" style={{ color: '#c2410c' }}>
            {counts.Critical ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="muted">Expiring soon</div>
          <div className="stat-value" style={{ color: '#b45309' }}>
            {counts['Expiring soon'] ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="muted">OK</div>
          <div className="stat-value" style={{ color: '#15803d' }}>
            {counts.OK ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="muted">Unknown</div>
          <div className="stat-value" style={{ color: '#475569' }}>
            {counts.Unknown ?? 0}
          </div>
        </div>
      </section>

      <div className="two-col">
        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Needs Attention</h2>
          {needsAttention.length === 0 ? (
            <p className="muted">All tracked items are currently healthy.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Status</th>
                    <th>Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {needsAttention.map((item) => (
                    <tr key={item._id}>
                      <td>
                        <Link to={`/items/${item._id}`} style={{ fontWeight: 600 }}>
                          {item.name}
                        </Link>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        {item.expiresAt
                          ? format(new Date(item.expiresAt), 'yyyy-MM-dd')
                          : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.15rem' }}>Grouped by Timeframe</h2>
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            {GROUP_SECTIONS.map((section) => {
              const groupItems = upcomingGroups[section.key] || [];
              return (
                <div
                  key={section.key}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '0.75rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 600,
                      marginBottom: groupItems.length ? '0.45rem' : 0,
                    }}
                  >
                    <span>{section.title}</span>
                    <span className="muted">{groupItems.length}</span>
                  </div>
                  {groupItems.length > 0 && (
                    <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.9rem' }}>
                      {groupItems.map((item) => (
                        <li key={item._id}>
                          <Link to={`/items/${item._id}`}>{item.name}</Link> ({item.type}) —{' '}
                          {item.expiresAt
                            ? format(new Date(item.expiresAt), 'yyyy-MM-dd')
                            : 'Pending check'}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
