import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Email is required');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        email: email.trim(),
        password,
        webhookUrl: webhookUrl.trim() || undefined,
      });
      navigate('/items', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to register'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <span className="eyebrow">Get Started</span>
        <h2>Set up expiry monitoring in under a minute.</h2>
        <p className="muted" style={{ fontSize: '0.98rem', maxWidth: 420 }}>
          Create your account to start tracking TLS endpoints, registrar renewals, and critical
          access tokens.
        </p>

        <div className="auth-feature-list">
          <div className="auth-feature-item">
            <span className="auth-feature-icon">
              <CheckCircle2 size={16} />
            </span>
            <div>
              <strong>Complete Audit History</strong>
              <div className="muted" style={{ fontSize: '0.86rem' }}>
                Every creation, renewal, status transition, and TLS check is logged automatically.
              </div>
            </div>
          </div>

          <div className="auth-feature-item">
            <span className="auth-feature-icon">
              <ShieldCheck size={16} />
            </span>
            <div>
              <strong>Slack & Discord Ready</strong>
              <div className="muted" style={{ fontSize: '0.86rem' }}>
                Optionally attach an HTTPS webhook now or configure notifications anytime later.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="auth-card">
        <h1>Create an Account</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: '1.35rem', fontSize: '0.9rem' }}>
          Start monitoring your infrastructure renewals today.
        </p>

        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="reg-password">Password (min 8 chars)</label>
            <input
              id="reg-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="reg-webhook">Slack/Discord Webhook URL (optional)</label>
            <input
              id="reg-webhook"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/..."
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create Account'}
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
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
