import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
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
    <div className="auth-simple-wrap">
      <div className="auth-simple-card">
        <h1>Create an Account</h1>
        <p className="muted" style={{ margin: '0 0 1.6rem', fontSize: '0.92rem' }}>
          Start tracking renewals in under a minute.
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
            marginTop: '1.4rem',
            fontSize: '0.88rem',
            textAlign: 'center',
          }}
        >
          Already have an account?{' '}
          <Link to="/login" style={{ fontWeight: 600, textDecoration: 'underline' }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
