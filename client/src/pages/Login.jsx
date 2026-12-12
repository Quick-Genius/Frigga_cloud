import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, BellRing, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/items';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Email and password are required');
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <span className="eyebrow">Expiry Intelligence</span>
        <h2>Never let a certificate, domain, or key expire silently.</h2>
        <p className="muted" style={{ fontSize: '0.98rem', maxWidth: 420 }}>
          Centralize SSL/TLS inspections, domain renewals, API credentials, and vendor licenses in
          one calm workspace.
        </p>

        <div className="auth-feature-list">
          <div className="auth-feature-item">
            <span className="auth-feature-icon">
              <LockKeyhole size={16} />
            </span>
            <div>
              <strong>Live TLS Inspection</strong>
              <div className="muted" style={{ fontSize: '0.86rem' }}>
                Verify public certificates on demand with SSRF-protected DNS-first checks.
              </div>
            </div>
          </div>

          <div className="auth-feature-item">
            <span className="auth-feature-icon">
              <ShieldCheck size={16} />
            </span>
            <div>
              <strong>Criticality Thresholds</strong>
              <div className="muted" style={{ fontSize: '0.86rem' }}>
                Surface high-impact assets up to 45 days before expiry.
              </div>
            </div>
          </div>

          <div className="auth-feature-item">
            <span className="auth-feature-icon">
              <BellRing size={16} />
            </span>
            <div>
              <strong>Grouped Daily Digests</strong>
              <div className="muted" style={{ fontSize: '0.86rem' }}>
                One clean daily summary delivered via email, Slack, or Discord.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="auth-card">
        <h1>Sign in to ExpiryWatch</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: '1.35rem', fontSize: '0.9rem' }}>
          Enter your workspace credentials to continue.
        </p>

        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p
          className="muted"
          style={{
            marginBottom: 0,
            marginTop: '1.25rem',
            fontSize: '0.88rem',
            textAlign: 'center',
          }}
        >
          New to ExpiryWatch? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
