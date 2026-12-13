import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react';

export function EmailField({ id, value, onChange, label = 'Email', autoFocus = false }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-action-wrap">
        <Mail size={17} className="input-leading-icon" />
        <input
          id={id}
          className="auth-input"
          type="email"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="you@company.com"
          autoComplete="email"
          autoFocus={autoFocus}
          required
        />
      </div>
    </div>
  );
}

export function PasswordField({ id, value, onChange, label = 'Password', autoComplete }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-action-wrap">
        <Lock size={17} className="input-leading-icon" />
        <input
          id={id}
          className="auth-input"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="••••••••"
          autoComplete={autoComplete}
          required
        />
        <button
          type="button"
          className="input-trailing-btn"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide characters' : 'Reveal characters'}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );
}

export function ErrorAlert({ message }) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
    </div>
  );
}
