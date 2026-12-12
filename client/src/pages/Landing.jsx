import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CheckCircle2, Globe, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Landing() {
  const { isAuthenticated } = useAuth();

  return (
    <main className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero-inner">
          <span className="landing-badge">
            <ShieldCheck size={14} />
            Built for calm operations
          </span>

          <h1>Never miss a renewal again.</h1>

          <p className="landing-subtitle">
            Track SSL certificates, domains, API keys, and subscriptions in one simple workspace—and
            get notified before anything expires.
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
              <span className="preview-url mono">expirywatch.app/dashboard</span>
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
              <div className="showcase-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <Lock size={16} color="#60a5fa" />
                  <div>
                    <div className="showcase-row-title">api.production.cloud</div>
                    <div className="showcase-row-meta mono">SSL Certificate · Port 443</div>
                  </div>
                </div>
                <span className="showcase-tag showcase-tag-critical">4d left · Critical</span>
              </div>

              <div className="showcase-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <KeyRound size={16} color="#fbbf24" />
                  <div>
                    <div className="showcase-row-title">Stripe Production Key</div>
                    <div className="showcase-row-meta">API Key · High priority</div>
                  </div>
                </div>
                <span className="showcase-tag showcase-tag-soon">14d left · Expiring</span>
              </div>

              <div className="showcase-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <Globe size={16} color="#34d399" />
                  <div>
                    <div className="showcase-row-title">frigga-platform.io</div>
                    <div className="showcase-row-meta">Domain Registration</div>
                  </div>
                </div>
                <span className="showcase-tag showcase-tag-ok">148d left · OK</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-features" aria-label="Key features">
        <div className="landing-features-grid">
          <article className="feature-card">
            <div className="feature-icon">
              <Lock size={18} />
            </div>
            <h3>Live SSL Checks</h3>
            <p>
              Inspect public TLS certificates in one click and keep expiry dates automatically up to
              date.
            </p>
          </article>

          <article className="feature-card">
            <div className="feature-icon">
              <CheckCircle2 size={18} />
            </div>
            <h3>Clear Priority Windows</h3>
            <p>
              See what needs attention immediately with automatic status buckets sorted by soonest
              deadline.
            </p>
          </article>

          <article className="feature-card">
            <div className="feature-icon">
              <Bell size={18} />
            </div>
            <h3>Calm Daily Digests</h3>
            <p>
              Get one clean daily summary via email, Slack, or Discord instead of noisy repeated
              alerts.
            </p>
          </article>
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
