import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  HelpCircle,
  KeyRound,
  Layers,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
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

const ONBOARDING_STEPS = [
  {
    id: 'ssl',
    tone: 'accent',
    icon: Lock,
    title: 'Monitor SSL & Domains',
    description:
      'Add any public HTTPS host on port 443 or 8443. ExpiryWatch verifies certificates daily with DNS-first SSRF protection.',
    cta: 'Add your first item',
    to: '/items/new',
  },
  {
    id: 'api',
    tone: 'ok',
    icon: KeyRound,
    title: 'Push via CI/CD API',
    description:
      'Mint a scoped ew_live_ key to upsert API tokens, cloud certs, and vendor renewals automatically from GitHub Actions.',
    cta: 'Manage API keys',
    to: '/settings/api-keys',
  },
  {
    id: 'alerts',
    tone: 'violet',
    icon: Bell,
    title: 'Grouped Daily Digests',
    description:
      'Receive one calm summary per day via Resend email or Slack/Discord webhooks before anything lapses.',
    cta: 'Configure alerts',
    to: '/settings',
  },
];

const RING_GAP = 1.4;

function plural(count, one, many) {
  return count === 1 ? one : many;
}

function describeHealth({ total, expired, critical, soon, unknown }) {
  if (total === 0) {
    return {
      tone: 'accent',
      title: 'Start tracking your expiry portfolio',
      body: 'Add an SSL host, domain, or API key to unlock live countdowns, urgency buckets, and grouped daily alerts.',
      action: { label: 'Add your first item', to: '/items/new' },
    };
  }
  const urgent = expired + critical;
  if (urgent > 0) {
    return {
      tone: expired > 0 ? 'expired' : 'critical',
      title: `${urgent} ${plural(urgent, 'asset needs', 'assets need')} action now`,
      body: 'Expired and critical items are surfaced first so you can renew before downtime.',
      action: {
        label: expired > 0 ? 'Review expired items' : 'Review critical items',
        to: expired > 0 ? '/items?status=Expired' : '/items?status=Critical',
      },
    };
  }
  if (soon > 0) {
    return {
      tone: 'soon',
      title: `${soon} ${plural(soon, 'renewal is', 'renewals are')} coming up`,
      body: 'Nothing is critical yet. Schedule these renewals early to stay comfortably ahead.',
      action: { label: 'View expiring soon', to: '/items?status=Expiring+soon' },
    };
  }
  if (unknown > 0) {
    return {
      tone: 'unknown',
      title: `${unknown} ${plural(unknown, 'asset is', 'assets are')} awaiting a first check`,
      body: 'Run an on-demand TLS inspection or wait for the daily job to fetch live certificate dates.',
      action: { label: 'Inspect pending SSL', to: '/items?status=Unknown' },
    };
  }
  return {
    tone: 'ok',
    title: 'All clear across your fleet',
    body: 'Every tracked asset is comfortably inside its safe renewal window.',
    action: { label: 'Browse all items', to: '/items' },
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
          <strong>0</strong>
        ) : (
          <strong className="tabular">
            {percent}
            <small>%</small>
          </strong>
        )}
        <span>{total === 0 ? 'tracked' : 'healthy'}</span>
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
            <Skeleton key={i} className="skeleton-block" height={112} radius={20} />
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

function EmptyPortfolioDashboard() {
  return (
    <>
      <section className="card dash-onboarding-hero" aria-label="Getting started">
        <div className="dash-onboarding-copy">
          <span className="pill">
            <Sparkles size={13} aria-hidden="true" />
            Ready to monitor
          </span>
          <h2>No assets tracked yet</h2>
          <p>
            Centralize SSL/TLS certificates, domains, API tokens, and vendor renewals in one place.
            Add your first asset manually or stream them from CI/CD via Push API.
          </p>
          <div className="dash-onboarding-actions">
            <Link to="/items/new" className="btn btn-primary">
              <Plus size={16} strokeWidth={2.5} />
              Add your first item
            </Link>
            <Link to="/integrations" className="btn btn-secondary">
              Connect Push API
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>

        <div className="dash-onboarding-preview" aria-hidden="true">
          <div className="dash-preview-row">
            <span className="timeframe-dot" data-tone="ok" />
            <span className="dash-preview-name">api.production.cloud</span>
            <span className="badge" data-tone="ok">
              148d left · OK
            </span>
          </div>
          <div className="dash-preview-row">
            <span className="timeframe-dot" data-tone="soon" />
            <span className="dash-preview-name">Stripe Production Key</span>
            <span className="badge" data-tone="soon">
              14d left · Expiring
            </span>
          </div>
          <div className="dash-preview-row">
            <span className="timeframe-dot" data-tone="critical" />
            <span className="dash-preview-name">edge-gateway.io TLS</span>
            <span className="badge" data-tone="critical">
              4d left · Critical
            </span>
          </div>
        </div>
      </section>

      <div className="dash-onboarding-grid" aria-label="Quick start workflows">
        {ONBOARDING_STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <section key={step.id} className="card dash-step-card">
              <div>
                <span className="group-icon" data-tone={step.tone} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
              <Link to={step.to} className="link-arrow">
                {step.cta} <ArrowRight size={14} />
              </Link>
            </section>
          );
        })}
      </div>

      <section className="card dash-thresholds" aria-label="Alert threshold rules">
        <div className="dash-threshold-item">
          <span className="badge" data-tone="ok">
            OK
          </span>
          <span>&gt; 30d (low/med) · &gt; 45d (high)</span>
        </div>
        <div className="dash-threshold-item">
          <span className="badge" data-tone="soon">
            Expiring soon
          </span>
          <span>≤ 30d (low/med) · ≤ 45d (high)</span>
        </div>
        <div className="dash-threshold-item">
          <span className="badge" data-tone="critical">
            Critical
          </span>
          <span>≤ 7d (low/med) · ≤ 14d (high)</span>
        </div>
        <div className="dash-threshold-item">
          <span className="badge" data-tone="expired">
            Expired
          </span>
          <span>≤ 0d · Immediate attention</span>
        </div>
      </section>
    </>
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
  const healthyPct = total > 0 ? Math.round((okCount / total) * 100) : 0;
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
    {
      label: 'Total Tracked',
      hint: 'All monitored assets',
      value: total,
      tone: 'neutral',
      icon: Layers,
      to: '/items',
    },
    {
      label: 'OK',
      hint: 'Within safe window',
      value: okCount,
      tone: 'ok',
      icon: CheckCircle2,
      to: '/items?status=OK',
    },
    {
      label: 'Expiring soon',
      hint: 'Due within 30–45d',
      value: soonCount,
      tone: 'soon',
      icon: Clock,
      to: '/items?status=Expiring+soon',
    },
    {
      label: 'Critical',
      hint: 'Due within 7–14d',
      value: criticalCount,
      tone: 'critical',
      icon: AlertTriangle,
      to: '/items?status=Critical',
    },
    {
      label: 'Expired',
      hint: 'Past renewal date',
      value: expiredCount,
      tone: 'expired',
      icon: ShieldAlert,
      to: '/items?status=Expired',
    },
    {
      label: 'Unknown',
      hint: 'Awaiting TLS check',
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

      {total === 0 ? (
        <EmptyPortfolioDashboard />
      ) : (
        <>
          <div className="dash-top">
            <section
              className="card health-card"
              aria-label="Portfolio health"
              data-tone={health.tone}
            >
              <HealthRing segments={ringSegments} total={total} percent={healthyPct} />
              <div className="health-copy">
                <span className="label-sm">Fleet Health</span>
                <h2>{health.title}</h2>
                <p>{health.body}</p>
                <div className="health-bar" aria-hidden="true">
                  {ringSegments.map((seg) => (
                    <span
                      key={seg.tone}
                      className="health-bar-seg"
                      data-tone={seg.tone}
                      style={{ flexGrow: seg.count }}
                    />
                  ))}
                </div>
                <div className="health-foot-row">
                  <span className="health-foot tabular">
                    {okCount} of {total} assets healthy
                  </span>
                  <Link to={health.action.to} className="link-arrow">
                    {health.action.label} <ArrowRight size={14} />
                  </Link>
                </div>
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
                    <div className="stat-tile-top">
                      <span className="stat-icon">
                        <Icon size={17} />
                      </span>
                      <ArrowUpRight size={14} className="stat-arrow" aria-hidden="true" />
                    </div>
                    <span className="stat-value tabular">{card.value}</span>
                    <span className="stat-label">{card.label}</span>
                    <span className="stat-hint">{card.hint}</span>
                  </Link>
                );
              })}
            </section>
          </div>

          <div className="two-col">
            <section className="card panel">
              <div className="panel-head">
                <div>
                  <div className="panel-title-row">
                    <h2>Needs Attention</h2>
                    <span className="count-chip tabular">{needsAttention.length}</span>
                  </div>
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
                  <p>All {total} tracked items are inside safe expiration thresholds.</p>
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
        </>
      )}
    </div>
  );
}
