import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import GoogleAuthButton from '../components/GoogleAuthButton.jsx';
import { extractErrorMessage } from '../services/api.js';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
        <div className="auth-card-header">
          <div className="auth-emblem" aria-hidden="true">
            <ShieldCheck size={22} />
          </div>
          <h1>Create an Account</h1>
          <p className="auth-subtitle">Start tracking renewals in under a minute.</p>
        </div>

        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{error}</span>
          </div>
        )}

        <GoogleAuthButton onError={setError} />

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <div className="input-action-wrap">
              <Mail size={16} className="input-leading-icon" />
              <input
                id="reg-email"
                className="auth-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="reg-password">Password (min 8 chars)</label>
            <div className="input-action-wrap">
              <Lock size={16} className="input-leading-icon" />
              <input
                id="reg-password"
                className="auth-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                required
              />
              <button
                type="button"
                className="input-trailing-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide characters' : 'Reveal characters'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ height: 48, borderRadius: 12, marginTop: '0.25rem' }}
            disabled={submitting}
          >
            {submitting ? 'Creating account...' : 'Create Account'}
            {!submitting && <ArrowRight size={16} />}
          </button>
        </form>

        <div className="auth-divider" />

        <p
          className="muted"
          style={{
            margin: 0,
            fontSize: '0.88rem',
            textAlign: 'center',
          }}
        >
          Already have an account?{' '}
          <Link to="/login" style={{ fontWeight: 600, color: 'var(--ink)' }}>
            Sign in
          </Link>
        </p>
      </div>

      <Link to="/" className="auth-back-link">
        <ArrowLeft size={14} />
        Back to home
      </Link>
    </div>
  );
}
