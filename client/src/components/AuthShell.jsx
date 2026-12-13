import { Link } from 'react-router-dom';
import { Bell, Globe, KeyRound, Lock } from 'lucide-react';
import { BrandLockup } from './BrandMark.jsx';
import ThemeToggle from './ThemeToggle.jsx';

function AuthAside() {
  return (
    <aside className="auth-aside" aria-hidden="true">
      <div className="auth-aside-glow" />
      <div className="auth-aside-content">
        <p className="auth-aside-kicker">Renewals, handled.</p>
        <p className="auth-aside-title">One calm place for everything that expires.</p>

        <div className="auth-aside-stack">
          <div className="glass-card glass-card-a">
            <span className="glass-icon" data-tone="critical">
              <Lock size={16} />
            </span>
            <div className="glass-text">
              <strong>api.production.cloud</strong>
              <span>SSL certificate expires in 4 days</span>
            </div>
            <span className="glass-pill" data-tone="critical">
              Critical
            </span>
          </div>

          <div className="glass-card glass-card-b">
            <span className="glass-icon" data-tone="soon">
              <KeyRound size={16} />
            </span>
            <div className="glass-text">
              <strong>Stripe production key</strong>
              <span>Rotate within 14 days</span>
            </div>
            <span className="glass-pill" data-tone="soon">
              Soon
            </span>
          </div>

          <div className="glass-card glass-card-c">
            <span className="glass-icon" data-tone="ok">
              <Globe size={16} />
            </span>
            <div className="glass-text">
              <strong>frigga-platform.io</strong>
              <span>Domain renews in 148 days</span>
            </div>
            <span className="glass-pill" data-tone="ok">
              OK
            </span>
          </div>
        </div>

        <p className="auth-aside-note">
          <Bell size={14} />
          One daily digest by email, Slack, or Discord.
        </p>
      </div>
    </aside>
  );
}

/** Two-pane auth layout. Pass `solo` for single-card status screens (SSO callbacks). */
export default function AuthShell({ children, solo = false }) {
  return (
    <div className={`auth-shell ${solo ? 'auth-shell-solo' : ''}`}>
      <div className="auth-main">
        <div className="auth-topbar">
          <Link to="/" className="brand">
            <BrandLockup />
          </Link>
          <ThemeToggle />
        </div>
        <div className="auth-panel">{children}</div>
        <p className="auth-footnote">Secure sign-in. Your data stays yours.</p>
      </div>
      {!solo && <AuthAside />}
    </div>
  );
}
