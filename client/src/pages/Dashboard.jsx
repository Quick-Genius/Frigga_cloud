import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  Layers,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDateShort, formatRelativeExpiry } from '../utils/dateFormat.js';

const GROUP_SECTIONS = [
  { key: 'overdue', title: 'Overdue / Expires Today', tone: 'timeframe-overdue' },
  { key: 'thisWeek', title: 'Due Within 7 Days', tone: 'timeframe-week' },
  { key: 'next30Days', title: 'Due Within 8–30 Days', tone: 'timeframe-month' },
  { key: 'later', title: 'Due in 30+ Days', tone: 'timeframe-later' },
  { key: 'unknown', title: 'Pending SSL Check (Unknown)', tone: 'timeframe-unknown' },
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
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  const counts = stats?.counts || {};
  const total = counts.total ?? 0;
  const okCount = counts.OK ?? 0;
  const healthyPct = total > 0 ? Math.round((okCount / total) * 100) : 100;
  const needsAttention = stats?.needsAttention || [];
  const upcomingGroups = stats?.upcomingGroups || {};

  const kpiCards = [
    { label: 'Total Tracked', value: total, color: 'var(--ink)', icon: Layers, to: '/items' },
    {
      label: 'Expired',
      value: counts.Expired ?? 0,
      color: 'var(--danger)',
      icon: ShieldAlert,
      to: '/items?status=Expired',
    },
    {
      label: 'Critical',
      value: counts.Critical ?? 0,
      color: 'var(--critical)',
      icon: AlertTriangle,
      to: '/items?status=Critical',
    },
    {
      label: 'Expiring soon',
      value: counts['Expiring soon'] ?? 0,
      color: 'var(--warning)',
      icon: Clock,
      to: '/items?status=Expiring+soon',
    },
    {
      label: 'OK',
      value: okCount,
      color: 'var(--success)',
      icon: CheckCircle2,
      to: '/items?status=OK',
    },
    {
      label: 'Unknown',
      value: counts.Unknown ?? 0,
      color: 'var(--unknown)',
      icon: HelpCircle,
      to: '/items?status=Unknown',
    },
  ];

  const barSegments = [
    { count: okCount, color: '#10b981' },
    { count: counts['Expiring soon'] ?? 0, color: '#f59e0b' },
    { count: counts.Critical ?? 0, color: '#f97316' },
    { count: counts.Expired ?? 0, color: '#ef4444' },
    { count: counts.Unknown ?? 0, color: '#94a3b8' },
  ].filter((seg) => seg.count > 0);

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <span className="eyebrow">Portfolio Overview</span>
          <h1>Expiry Dashboard</h1>
          <p className="page-subtitle">
            Real-time health across your certificates, domains, keys, and vendor licenses.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Link to="/items" className="btn btn-secondary">
            View All Items
          </Link>
          <Link to="/items/new" className="btn btn-primary">
            <Plus size={16} />
            Add Item
          </Link>
        </div>
      </div>

      <section className="health-banner" aria-label="Portfolio health">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>Fleet Health</span>
            <span className="muted" style={{ marginLeft: '0.55rem', fontSize: '0.86rem' }}>
              {okCount} of {total} assets within safe renewal window
            </span>
          </div>
          <span
            className="tabular"
            style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--success)' }}
          >
            {healthyPct}% healthy
          </span>
        </div>
        <div className="health-bar-track">
          {barSegments.map((seg, idx) => (
            <div
              key={idx}
              style={{
                width: `${(seg.count / Math.max(1, total)) * 100}%`,
                background: seg.color,
              }}
            />
          ))}
        </div>
      </section>

      <section className="stats-grid" aria-label="Status counts">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} to={card.to} className="stat-card">
              <div className="stat-label">
                <span>{card.label}</span>
                <Icon size={15} style={{ color: card.color, opacity: 0.85 }} />
              </div>
              <div className="stat-value" style={{ color: card.color }}>
                {card.value}
              </div>
            </Link>
          );
        })}
      </section>

      <div className="two-col">
        <section className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '1rem',
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Needs Attention</h2>
              <p className="muted" style={{ margin: '0.15rem 0 0', fontSize: '0.84rem' }}>
                Assets expired, critical, expiring soon, or awaiting TLS check.
              </p>
            </div>
            <Link to="/items" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              All items <ArrowRight size={13} style={{ verticalAlign: 'middle' }} />
            </Link>
          </div>

          {needsAttention.length === 0 ? (
            <div className="empty-state" style={{ padding: '2rem 1rem' }}>
              <div className="empty-state-icon" style={{ color: 'var(--success)' }}>
                <CheckCircle2 size={24} />
              </div>
              <div style={{ fontWeight: 600 }}>Everything looks healthy</div>
              <p className="muted" style={{ margin: '0.25rem 0 0', fontSize: '0.88rem' }}>
                All tracked items are currently within safe expiration thresholds.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Status</th>
                    <th>Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {needsAttention.map((item) => (
                    <tr key={item._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <AssetTypeIcon type={item.type} />
                          <div>
                            <Link to={`/items/${item._id}`} style={{ fontWeight: 600 }}>
                              {item.name}
                            </Link>
                            <div className="muted" style={{ fontSize: '0.78rem' }}>
                              {item.hostname ? `${item.hostname}:${item.port || 443}` : item.type}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="tabular">
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                          {formatDateShort(item.expiresAt)}
                        </div>
                        <div className="muted" style={{ fontSize: '0.76rem' }}>
                          {formatRelativeExpiry(item.expiresAt)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div style={{ marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Grouped by Timeframe</h2>
            <p className="muted" style={{ margin: '0.15rem 0 0', fontSize: '0.84rem' }}>
              Renewal horizon organized by urgency window.
            </p>
          </div>

          <div style={{ display: 'grid', gap: '0.8rem' }}>
            {GROUP_SECTIONS.map((section) => {
              const groupItems = upcomingGroups[section.key] || [];
              return (
                <div key={section.key} className={`timeframe-card ${section.tone}`}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                    }}
                  >
                    <span>{section.title}</span>
                    <span className="role-tag tabular">{groupItems.length}</span>
                  </div>
                  {groupItems.length > 0 && (
                    <ul className="timeframe-list">
                      {groupItems.map((item) => (
                        <li key={item._id} className="timeframe-item">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Link to={`/items/${item._id}`} style={{ fontWeight: 600 }}>
                              {item.name}
                            </Link>
                            <span className="muted" style={{ fontSize: '0.78rem' }}>
                              ({item.type})
                            </span>
                          </div>
                          <span className="muted tabular" style={{ fontSize: '0.82rem' }}>
                            {formatDateShort(item.expiresAt)}
                          </span>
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
