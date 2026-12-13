import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  HelpCircle,
  Layers,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import Skeleton from '../components/Skeleton.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDateShort, formatRelativeExpiry } from '../utils/dateFormat.js';
import { statusTone, typeLabel } from '../utils/assetTypes.js';

const GROUP_SECTIONS = [
  { key: 'overdue', title: 'Overdue / Expires Today', tone: 'expired' },
  { key: 'thisWeek', title: 'Due Within 7 Days', tone: 'critical' },
  { key: 'next30Days', title: 'Due Within 8–30 Days', tone: 'soon' },
  { key: 'later', title: 'Due in 30+ Days', tone: 'ok' },
  { key: 'unknown', title: 'Pending SSL Check (Unknown)', tone: 'unknown' },
];

const RING_GAP = 1.4;

function plural(count, one, many) {
  return count === 1 ? one : many;
}

function describeHealth({ total, expired, critical, soon, unknown }) {
  if (total === 0) {
    return {
      tone: 'unknown',
      title: 'Nothing tracked yet',
      body: 'Add your first certificate, domain, or key and ExpiryWatch will start counting down.',
    };
  }
  const urgent = expired + critical;
  if (urgent > 0) {
    return {
      tone: expired > 0 ? 'expired' : 'critical',
      title: `${urgent} ${plural(urgent, 'asset needs', 'assets need')} action now`,
      body: 'Expired and critical items are listed first. Renew these before anything else.',
    };
  }
  if (soon > 0) {
    return {
      tone: 'soon',
      title: `${soon} ${plural(soon, 'renewal is', 'renewals are')} coming up`,
      body: 'Nothing is critical yet. Plan these now to stay ahead of the deadline.',
    };
  }
  if (unknown > 0) {
    return {
      tone: 'unknown',
      title: `${unknown} ${plural(unknown, 'asset is', 'assets are')} awaiting a first check`,
      body: 'Run a check on pending SSL items to fetch their real expiry dates.',
    };
  }
  return {
    tone: 'ok',
    title: 'All clear',
    body: 'Every tracked asset is comfortably inside its safe renewal window.',
  };
}

function HealthRing({ segments, total, percent }) {
  let offset = 0;
  const gap = segments.length > 1 ? RING_GAP : 0;

  return (
    <div className="ring" role="img" aria-label={`${percent}% of tracked assets are healthy`}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ring-track" cx="60" cy="60" r="50" />
        {segments.map((seg) => {
          const length = (seg.count / Math.max(1, total)) * 100;
          const drawn = Math.max(length - gap, 0.01);
          const circle = (
            <circle
              key={seg.tone}
              className="ring-seg"
              data-tone={seg.tone}
              cx="60"
              cy="60"
              r="50"
              pathLength="100"
              strokeDasharray={`${drawn} ${100 - drawn}`}
              strokeDashoffset={-offset - gap / 2}
              transform="rotate(-90 60 60)"
            />
          );
          offset += length;
          return circle;
        })}
      </svg>
      <div className="ring-center" aria-hidden="true">
        {total === 0 ? (
          <strong>—</strong>
        ) : (
          <strong className="tabular">
            {percent}
            <small>%</small>
          </strong>
        )}
        <span>{total === 0 ? 'no data' : 'healthy'}</span>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="container" aria-busy="true">
      <span className="sr-only">Loading dashboard...</span>
      <div className="page-header">
        <div>
          <Skeleton width={120} height={14} />
          <Skeleton width={280} height={34} style={{ marginTop: 12 }} />
        </div>
      </div>
      <div className="dash-top">
        <Skeleton className="skeleton-block" height={236} radius={24} />
        <div className="stat-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="skeleton-block" height={110} radius={20} />
          ))}
        </div>
      </div>
      <div className="two-col">
        <Skeleton className="skeleton-block" height={340} radius={24} />
        <Skeleton className="skeleton-block" height={340} radius={24} />
      </div>
    </div>
  );
}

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
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="container">
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  const counts = stats?.counts || {};
  const total = counts.total ?? 0;
  const okCount = counts.OK ?? 0;
  const soonCount = counts['Expiring soon'] ?? 0;
  const criticalCount = counts.Critical ?? 0;
  const expiredCount = counts.Expired ?? 0;
  const unknownCount = counts.Unknown ?? 0;
  const healthyPct = total > 0 ? Math.round((okCount / total) * 100) : 100;
  const needsAttention = stats?.needsAttention || [];
  const upcomingGroups = stats?.upcomingGroups || {};

  const health = describeHealth({
    total,
    expired: expiredCount,
    critical: criticalCount,
    soon: soonCount,
    unknown: unknownCount,
  });

  const kpiCards = [
    { label: 'Total Tracked', value: total, tone: 'neutral', icon: Layers, to: '/items' },
    { label: 'OK', value: okCount, tone: 'ok', icon: CheckCircle2, to: '/items?status=OK' },
    {
      label: 'Expiring soon',
      value: soonCount,
      tone: 'soon',
      icon: Clock,
      to: '/items?status=Expiring+soon',
    },
    {
      label: 'Critical',
      value: criticalCount,
      tone: 'critical',
      icon: AlertTriangle,
      to: '/items?status=Critical',
    },
    {
      label: 'Expired',
      value: expiredCount,
      tone: 'expired',
      icon: ShieldAlert,
      to: '/items?status=Expired',
    },
    {
      label: 'Unknown',
      value: unknownCount,
      tone: 'unknown',
      icon: HelpCircle,
      to: '/items?status=Unknown',
    },
  ];

  const ringSegments = [
    { count: okCount, tone: 'ok' },
    { count: soonCount, tone: 'soon' },
    { count: criticalCount, tone: 'critical' },
    { count: expiredCount, tone: 'expired' },
    { count: unknownCount, tone: 'unknown' },
  ].filter((seg) => seg.count > 0);

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <span className="eyebrow">Portfolio overview</span>
          <h1>Expiry Dashboard</h1>
          <p className="page-subtitle">
            Real-time health across your certificates, domains, keys, and vendor licenses.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/items" className="btn btn-secondary">
            View All Items
          </Link>
          <Link to="/items/new" className="btn btn-primary">
            <Plus size={17} strokeWidth={2.5} />
            Add Item
          </Link>
        </div>
      </div>

      <div className="dash-top">
        <section className="card health-card" aria-label="Portfolio health" data-tone={health.tone}>
          <HealthRing segments={ringSegments} total={total} percent={healthyPct} />
          <div className="health-copy">
            <span className="label-sm">Fleet Health</span>
            <h2>{health.title}</h2>
            <p>{health.body}</p>
            <p className="health-foot tabular">
              {okCount} of {total} assets within safe renewal window
            </p>
          </div>
        </section>

        <section className="stat-grid" aria-label="Status counts">
          {kpiCards.map((card, index) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                to={card.to}
                className="stat-tile"
                data-tone={card.tone}
                style={{ '--i': index }}
              >
                <span className="stat-icon">
                  <Icon size={18} />
                </span>
                <span className="stat-value tabular">{card.value}</span>
                <span className="stat-label">{card.label}</span>
              </Link>
            );
          })}
        </section>
      </div>

      <div className="two-col">
        <section className="card panel">
          <div className="panel-head">
            <div>
              <h2>Needs Attention</h2>
              <p>Assets expired, critical, expiring soon, or awaiting TLS check.</p>
            </div>
            <Link to="/items" className="link-arrow">
              All items <ArrowRight size={14} />
            </Link>
          </div>

          {needsAttention.length === 0 ? (
            <div className="empty-state empty-state-compact">
              <div className="empty-state-icon" data-tone="ok">
                <CheckCircle2 size={26} />
              </div>
              <h3>Everything looks healthy</h3>
              <p>All tracked items are currently within safe expiration thresholds.</p>
            </div>
          ) : (
            <ul className="row-list">
              {needsAttention.map((item) => (
                <li key={item._id}>
                  <Link to={`/items/${item._id}`} className="row-link">
                    <AssetTypeIcon type={item.type} />
                    <span className="row-main">
                      <span className="row-title">{item.name}</span>
                      <span className="row-sub">
                        {item.hostname
                          ? `${item.hostname}:${item.port || 443}`
                          : typeLabel(item.type)}
                      </span>
                    </span>
                    <span className="row-end">
                      <StatusBadge status={item.status} />
                      <span className="row-meta tabular" data-tone={statusTone(item.status)}>
                        {formatRelativeExpiry(item.expiresAt)}
                      </span>
                    </span>
                    <ChevronRight size={16} className="row-chevron" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card panel">
          <div className="panel-head">
            <div>
              <h2>Grouped by Timeframe</h2>
              <p>Renewal horizon organized by urgency window.</p>
            </div>
          </div>

          <div className="timeframes">
            {GROUP_SECTIONS.map((section) => {
              const groupItems = upcomingGroups[section.key] || [];
              return (
                <div
                  key={section.key}
                  className="timeframe"
                  data-tone={section.tone}
                  data-empty={groupItems.length === 0}
                >
                  <div className="timeframe-head">
                    <span className="timeframe-dot" aria-hidden="true" />
                    <span className="timeframe-title">{section.title}</span>
                    <span className="count-chip tabular">{groupItems.length}</span>
                  </div>
                  {groupItems.length > 0 && (
                    <ul className="timeframe-list">
                      {groupItems.map((item) => (
                        <li key={item._id}>
                          <Link to={`/items/${item._id}`} className="timeframe-item">
                            <span className="timeframe-name">{item.name}</span>
                            <span className="timeframe-type">{typeLabel(item.type)}</span>
                            <span className="timeframe-date tabular">
                              {formatDateShort(item.expiresAt)}
                            </span>
                          </Link>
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
