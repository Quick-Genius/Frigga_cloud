import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CheckCircle2, CreditCard, Globe, KeyRound, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const PREVIEW_ITEMS = {
  all: [
    {
      title: 'api.production.cloud',
      meta: 'SSL Certificate · Port 443 · High priority',
      badge: '4d left · Critical',
      tone: 'showcase-tag-critical',
      icon: Lock,
      color: '#60a5fa',
    },
    {
      title: 'Stripe Production Key',
      meta: 'API Key · Medium priority',
      badge: '14d left · Expiring',
      tone: 'showcase-tag-soon',
      icon: KeyRound,
      color: '#fbbf24',
    },
    {
      title: 'frigga-platform.io',
      meta: 'Domain Registration · Auto-renew verified',
      badge: '148d left · OK',
      tone: 'showcase-tag-ok',
      icon: Globe,
      color: '#34d399',
    },
  ],
  ssl: [
    {
      title: 'api.production.cloud',
      meta: 'TLS 1.3 · Port 443 · Live cert inspected',
      badge: '4d left · Critical',
      tone: 'showcase-tag-critical',
      icon: Lock,
      color: '#60a5fa',
    },
    {
      title: 'auth.internal-edge.dev',
      meta: 'TLS 1.3 · Port 8443 · DigiCert',
      badge: '82d left · OK',
      tone: 'showcase-tag-ok',
      icon: Lock,
      color: '#34d399',
    },
  ],
  keys: [
    {
      title: 'Stripe Production Key',
      meta: 'API Key · Rotate before billing cycle',
      badge: '14d left · Expiring',
      tone: 'showcase-tag-soon',
      icon: KeyRound,
      color: '#fbbf24',
    },
    {
      title: 'Datadog Pro Annual Plan',
      meta: 'Subscription · Finance team owner',
      badge: '112d left · OK',
      tone: 'showcase-tag-ok',
      icon: CreditCard,
      color: '#34d399',
    },
  ],
};

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState('all');

  const visibleItems = PREVIEW_ITEMS[activeTab] || PREVIEW_ITEMS.all;

  return (
    <main className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero-inner">
          <span className="landing-badge">
            <span className="live-pulse" aria-hidden="true" />
            Real-time expiry tracking for modern teams
          </span>

          <h1>
            Never miss a renewal <span className="text-gradient">again.</span>
          </h1>

          <p className="landing-subtitle">
            Track SSL certificates, domains, API keys, and subscriptions in one calm workspace—and
            get timely reminders before anything breaks.
          </p>

          <div className="landing-cta-row">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary btn-landing">
                Open Dashboard
                <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary btn-landing">
                  Get Started
                  <ArrowRight size={16} />
                </Link>
                <Link to="/login" className="btn btn-secondary btn-landing">
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="landing-preview-wrap">
          <div className="landing-preview-window">
            <div className="preview-topbar">
              <div className="preview-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>

              <div className="preview-tabs" role="tablist" aria-label="Preview views">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'all'}
                  className={`preview-tab ${activeTab === 'all' ? 'active' : ''}`}
                  onClick={() => setActiveTab('all')}
                >
                  All Assets
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'ssl'}
                  className={`preview-tab ${activeTab === 'ssl' ? 'active' : ''}`}
                  onClick={() => setActiveTab('ssl')}
                >
                  SSL Certificates
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'keys'}
                  className={`preview-tab ${activeTab === 'keys' ? 'active' : ''}`}
                  onClick={() => setActiveTab('keys')}
                >
                  Keys & Plans
                </button>
              </div>

              <span className="preview-live">Live Monitor</span>
            </div>

            <div className="preview-stats">
              <div className="preview-stat">
                <span>Tracked</span>
                <strong className="tabular">18</strong>
              </div>
              <div className="preview-stat">
                <span>Healthy</span>
                <strong className="tabular" style={{ color: '#34d399' }}>
                  14
                </strong>
              </div>
              <div className="preview-stat">
                <span>Expiring</span>
                <strong className="tabular" style={{ color: '#fbbf24' }}>
                  3
                </strong>
              </div>
              <div className="preview-stat">
                <span>Critical</span>
                <strong className="tabular" style={{ color: '#fb7185' }}>
                  1
                </strong>
              </div>
            </div>

            <div className="showcase-board">
              {visibleItems.map((entry) => {
                const Icon = entry.icon;
                return (
                  <div key={entry.title} className="showcase-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <Icon size={17} color={entry.color} />
                      <div>
                        <div className="showcase-row-title">{entry.title}</div>
                        <div className="showcase-row-meta mono">{entry.meta}</div>
                      </div>
                    </div>
                    <span className={`showcase-tag ${entry.tone}`}>{entry.badge}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" aria-label="Key features">
        <div className="section-heading">
          <span className="eyebrow">Why ExpiryWatch</span>
          <h2>Everything you need to prevent silent outages</h2>
          <p className="muted" style={{ margin: 0 }}>
            Designed to keep every team member informed without noisy dashboards or spreadsheet
            guesswork.
          </p>
        </div>

        <div className="landing-features-grid">
          <article className="feature-card">
            <div className="feature-icon feature-icon-blue">
              <Lock size={20} />
            </div>
            <h3>Live SSL Checks</h3>
            <p>
              Inspect public TLS certificates in one click and keep expiry dates automatically up to
              date.
            </p>
          </article>

          <article className="feature-card">
            <div className="feature-icon feature-icon-emerald">
              <CheckCircle2 size={20} />
            </div>
            <h3>Clear Priority Windows</h3>
            <p>
              See what needs attention immediately with automatic status buckets sorted by soonest
              deadline.
            </p>
          </article>

          <article className="feature-card">
            <div className="feature-icon feature-icon-violet">
              <Bell size={20} />
            </div>
            <h3>Calm Daily Digests</h3>
            <p>
              Get one clean daily summary via email, Slack, or Discord instead of noisy repeated
              alerts.
            </p>
          </article>
        </div>
      </section>

      <section className="landing-section" style={{ paddingTop: '0.5rem' }}>
        <div className="landing-cta-banner">
          <h2>Start tracking renewals in under a minute</h2>
          <p>Create your account to monitor certificates, domains, and API keys in one place.</p>
          <Link
            to={isAuthenticated ? '/dashboard' : '/register'}
            className="btn btn-secondary btn-landing"
          >
            {isAuthenticated ? 'Go to Dashboard' : 'Create Free Account'}
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <span className="muted" style={{ fontSize: '0.86rem' }}>
            ExpiryWatch · Track certificates, domains, keys, and licenses with clarity.
          </span>
          <div style={{ display: 'flex', gap: '1.25rem', fontSize: '0.86rem' }}>
            <Link to="/login">Sign In</Link>
            <Link to="/register">Create Account</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
