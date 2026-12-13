import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CheckCircle2, Layers, Lock, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import BrandMark, { BrandLockup } from '../components/BrandMark.jsx';

const PREVIEW_ITEMS = {
  all: [
    {
      title: 'api.production.cloud',
      meta: 'SSL certificate · Port 443 · High priority',
      badge: '4d left · Critical',
      tone: 'critical',
      type: 'ssl',
    },
    {
      title: 'Stripe Production Key',
      meta: 'API key · Medium priority',
      badge: '14d left · Expiring',
      tone: 'soon',
      type: 'api_key',
    },
    {
      title: 'frigga-platform.io',
      meta: 'Domain registration · Auto-renew verified',
      badge: '148d left · OK',
      tone: 'ok',
      type: 'domain',
    },
  ],
  ssl: [
    {
      title: 'api.production.cloud',
      meta: 'TLS 1.3 · Port 443 · Certificate inspected',
      badge: '4d left · Critical',
      tone: 'critical',
      type: 'ssl',
    },
    {
      title: 'auth.internal-edge.dev',
      meta: 'TLS 1.3 · Port 8443 · DigiCert',
      badge: '82d left · OK',
      tone: 'ok',
      type: 'ssl',
    },
    {
      title: 'shop.frigga-platform.io',
      meta: 'TLS 1.3 · Port 443 · Let’s Encrypt',
      badge: '61d left · OK',
      tone: 'ok',
      type: 'ssl',
    },
  ],
  keys: [
    {
      title: 'Stripe Production Key',
      meta: 'API key · Rotate before billing cycle',
      badge: '14d left · Expiring',
      tone: 'soon',
      type: 'api_key',
    },
    {
      title: 'Datadog Pro Annual Plan',
      meta: 'Subscription · Finance team owner',
      badge: '112d left · OK',
      tone: 'ok',
      type: 'subscription',
    },
    {
      title: 'Figma Organization',
      meta: 'Subscription · Design team owner',
      badge: '203d left · OK',
      tone: 'ok',
      type: 'subscription',
    },
  ],
};

const PREVIEW_TABS = [
  { key: 'all', label: 'All assets' },
  { key: 'ssl', label: 'SSL' },
  { key: 'keys', label: 'Keys & plans' },
];

const ASSET_TYPES = [
  { type: 'ssl', label: 'SSL certificates' },
  { type: 'domain', label: 'Domains' },
  { type: 'api_key', label: 'API keys' },
  { type: 'subscription', label: 'Subscriptions' },
  { type: 'other', label: 'Licenses' },
];

const STEPS = [
  {
    title: 'Add what matters',
    body: 'Paste a hostname for SSL, or enter an expiry date for domains, keys, and plans.',
  },
  {
    title: 'Let the calendar work',
    body: 'Status updates on its own as deadlines close in at 30, 14, 7, 3, and 1 days.',
  },
  {
    title: 'Get nudged once',
    body: 'One grouped digest by email, Slack, or Discord. No alert fatigue, no spreadsheets.',
  },
];

function MiniRing({ percent }) {
  return (
    <svg className="mini-ring" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="17" className="mini-ring-track" />
      <circle
        cx="22"
        cy="22"
        r="17"
        className="mini-ring-fill"
        pathLength="100"
        strokeDasharray={`${percent} 100`}
        transform="rotate(-90 22 22)"
      />
    </svg>
  );
}

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('all');

  const visibleItems = PREVIEW_ITEMS[activeTab] || PREVIEW_ITEMS.all;

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero-glow" aria-hidden="true" />

        <div className="hero-copy">
          <span className="pill-badge">
            <span className="live-dot" aria-hidden="true" />
            Real-time expiry tracking for modern teams
          </span>

          <h1>
            Never miss a renewal <span className="hero-accent">again.</span>
          </h1>

          <p className="hero-subtitle">
            Track SSL certificates, domains, API keys, and subscriptions in one calm workspace, and
            get timely reminders before anything breaks.
          </p>

          <div className="hero-cta">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary btn-xl">
                Open Dashboard
                <ArrowRight size={18} />
              </Link>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary btn-xl">
                  Get Started
                  <ArrowRight size={18} />
                </Link>
                <Link to="/login" className="btn btn-secondary btn-xl">
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="hero-stage">
          <div className="app-window">
            <div className="window-bar">
              <div className="window-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              <div className="segmented" role="tablist" aria-label="Preview views">
                {PREVIEW_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    className={`segmented-btn ${activeTab === tab.key ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <span className="live-chip">
                <span className="live-dot" aria-hidden="true" />
                Live
              </span>
            </div>

            <div className="window-body">
              <div className="mini-stats">
                <div className="mini-stat">
                  <span>Tracked</span>
                  <strong className="tabular">18</strong>
                </div>
                <div className="mini-stat" data-tone="ok">
                  <span>Healthy</span>
                  <strong className="tabular">14</strong>
                </div>
                <div className="mini-stat" data-tone="soon">
                  <span>Expiring</span>
                  <strong className="tabular">3</strong>
                </div>
                <div className="mini-stat" data-tone="critical">
                  <span>Critical</span>
                  <strong className="tabular">1</strong>
                </div>
              </div>

              <ul className="mini-list" role="tabpanel">
                {visibleItems.map((entry) => (
                  <li key={entry.title} className="mini-row">
                    <AssetTypeIcon type={entry.type} />
                    <div className="mini-row-text">
                      <span className="mini-row-title">{entry.title}</span>
                      <span className="mini-row-meta">{entry.meta}</span>
                    </div>
                    <span className="tag" data-tone={entry.tone}>
                      {entry.badge}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="float float-notif" aria-hidden="true">
            <BrandMark size={34} />
            <div className="float-notif-text">
              <div className="float-notif-head">
                <strong>ExpiryWatch</strong>
                <span>now</span>
              </div>
              <p>api.production.cloud expires in 4 days. Renew before Friday.</p>
            </div>
          </div>

          <div className="float float-health" aria-hidden="true">
            <div className="float-health-ring">
              <MiniRing percent={78} />
              <span className="tabular">78%</span>
            </div>
            <div>
              <strong>Fleet health</strong>
              <span>14 of 18 within window</span>
            </div>
          </div>
        </div>
      </section>

      <section className="types-strip" aria-label="Supported asset types">
        <p>Everything on your renewal calendar</p>
        <ul>
          {ASSET_TYPES.map((entry) => (
            <li key={entry.type}>
              <AssetTypeIcon type={entry.type} size="sm" />
              {entry.label}
            </li>
          ))}
        </ul>
      </section>

      <section className="section" aria-label="Key features">
        <div className="section-heading">
          <span className="eyebrow">Why ExpiryWatch</span>
          <h2>Everything you need to prevent silent outages</h2>
          <p>
            Built to keep every teammate informed without noisy dashboards or spreadsheet guesswork.
          </p>
        </div>

        <div className="bento">
          <article className="bento-card bento-ssl">
            <div className="bento-copy">
              <span className="bento-icon" data-tone="accent">
                <Lock size={20} />
              </span>
              <h3>Live SSL Checks</h3>
              <p>
                Inspect public TLS certificates in one click and keep expiry dates up to date
                automatically.
              </p>
            </div>

            <div className="viz viz-cert" aria-hidden="true">
              <div className="viz-cert-head">
                <AssetTypeIcon type="ssl" size="sm" />
                <strong>api.production.cloud</strong>
                <span className="tag" data-tone="ok">
                  Valid
                </span>
              </div>
              <dl>
                <div>
                  <dt>Issuer</dt>
                  <dd>Let’s Encrypt R11</dd>
                </div>
                <div>
                  <dt>Protocol</dt>
                  <dd>TLS 1.3</dd>
                </div>
                <div>
                  <dt>Expires</dt>
                  <dd>In 62 days</dd>
                </div>
              </dl>
              <div className="viz-cert-foot">
                <RefreshCw size={13} />
                Checked just now
              </div>
            </div>
          </article>

          <article className="bento-card bento-windows">
            <div className="bento-copy">
              <span className="bento-icon" data-tone="ok">
                <CheckCircle2 size={20} />
              </span>
              <h3>Clear Priority Windows</h3>
              <p>
                See what needs attention first, with status buckets sorted by the soonest deadline.
              </p>
            </div>

            <div className="viz viz-runway" aria-hidden="true">
              <div className="runway-track">
                <span className="runway-zone" data-tone="critical" style={{ flex: 7 }} />
                <span className="runway-zone" data-tone="soon" style={{ flex: 23 }} />
                <span className="runway-zone" data-tone="ok" style={{ flex: 60 }} />
                <span className="runway-pin" style={{ left: '22%' }} />
              </div>
              <div className="runway-legend">
                <span data-tone="critical">Critical</span>
                <span data-tone="soon">Soon</span>
                <span data-tone="ok">Safe</span>
              </div>
            </div>
          </article>

          <article className="bento-card bento-digest">
            <div className="bento-copy">
              <span className="bento-icon" data-tone="violet">
                <Bell size={20} />
              </span>
              <h3>Calm Daily Digests</h3>
              <p>One clean summary by email, Slack, or Discord instead of noisy repeated alerts.</p>
            </div>

            <div className="viz viz-digest" aria-hidden="true">
              <div className="digest-head">
                <BrandMark size={22} />
                <strong>ExpiryWatch</strong>
                <span>9:00 AM</span>
              </div>
              <ul>
                <li data-tone="critical">
                  <span /> api.production.cloud · 4 days
                </li>
                <li data-tone="soon">
                  <span /> Stripe Production Key · 14 days
                </li>
                <li data-tone="soon">
                  <span /> staging.frigga.io · 21 days
                </li>
              </ul>
            </div>
          </article>

          <article className="bento-card bento-types">
            <div className="bento-copy">
              <span className="bento-icon" data-tone="soon">
                <Layers size={20} />
              </span>
              <h3>One place for every renewal</h3>
              <p>
                Certificates are checked for you. Domains, keys, and subscriptions follow the date
                you set, with the same clear status.
              </p>
            </div>

            <div className="viz viz-types" aria-hidden="true">
              {ASSET_TYPES.map((entry) => (
                <div key={entry.type} className="viz-type">
                  <AssetTypeIcon type={entry.type} size="lg" />
                  {entry.label}
                </div>
              ))}
            </div>
          </article>
        </div>
      </section>

      <section className="section section-tight" aria-label="How it works">
        <div className="section-heading">
          <span className="eyebrow">How it works</span>
          <h2>Set it up once. Stay ahead of every deadline.</h2>
        </div>

        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="step">
              <span className="step-num tabular">{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section section-tight">
        <div className="cta-banner">
          <div className="cta-glow" aria-hidden="true" />
          <h2>Start tracking renewals in under a minute</h2>
          <p>Create your account to monitor certificates, domains, and API keys in one place.</p>
          <Link to={isAuthenticated ? '/dashboard' : '/register'} className="btn btn-light btn-xl">
            {isAuthenticated ? 'Go to Dashboard' : 'Create Free Account'}
            <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="footer-brand">
            <BrandLockup size={26} />
            <span className="muted footer-tagline">
              Track certificates, domains, keys, and licenses with clarity.
            </span>
          </div>
          <div className="footer-links">
            <Link to="/login">Sign In</Link>
            <Link to="/register">Create Account</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
