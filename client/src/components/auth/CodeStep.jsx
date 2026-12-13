import { ArrowLeft } from 'lucide-react';
import { ErrorAlert } from './AuthFields.jsx';

/**
 * One-time-code screen used for email verification, second factors, and password reset.
 * `children` renders extra fields (for example the new password) above the submit button.
 */
export default function CodeStep({
  title,
  description,
  code,
  onCodeChange,
  onSubmit,
  onBack,
  onResend,
  submitting,
  error,
  submitLabel = 'Verify',
  children,
}) {
  return (
    <>
      <div className="auth-heading">
        <h1>{title}</h1>
        <p className="auth-subtitle">{description}</p>
      </div>

      <ErrorAlert message={error} />

      <form onSubmit={onSubmit} className="form-grid" noValidate>
        <div className="field">
          <label htmlFor="auth-code">Verification code</label>
          <input
            id="auth-code"
            className="code-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={8}
            value={code}
            onChange={(e) => onCodeChange(e.target.value.replace(/\s/g, ''))}
            placeholder="000000"
            autoFocus
            required
          />
        </div>

        {children}

        <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
          {submitting ? 'Verifying...' : submitLabel}
        </button>
      </form>

      <div className="code-actions">
        <button type="button" className="link-btn" onClick={onBack}>
          <ArrowLeft size={14} />
          Back
        </button>
        {onResend && (
          <button type="button" className="link-btn" onClick={onResend} disabled={submitting}>
            Resend code
          </button>
        )}
      </div>
    </>
  );
}
