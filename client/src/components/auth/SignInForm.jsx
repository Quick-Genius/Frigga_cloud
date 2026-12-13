import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSignIn } from '@clerk/react/legacy';
import { ArrowRight } from 'lucide-react';
import GoogleAuthButton from '../GoogleAuthButton.jsx';
import CodeStep from './CodeStep.jsx';
import { EmailField, ErrorAlert, PasswordField } from './AuthFields.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  describeAuthError,
  useFinishSignIn,
  useResumeClerkSession,
} from '../../hooks/useFinishSignIn.js';
import { clerkErrorCode } from '../../utils/clerkErrors.js';

const MIN_PASSWORD = 8;

function pickSecondFactor(signIn) {
  const factors = signIn.supportedSecondFactors || [];
  return (
    factors.find((f) => f.strategy === 'email_code') ||
    factors.find((f) => f.strategy === 'phone_code') ||
    factors.find((f) => f.strategy === 'totp') ||
    null
  );
}

function secondFactorCopy(factor) {
  if (factor?.strategy === 'totp') {
    return 'Enter the code from your authenticator app.';
  }
  if (factor?.strategy === 'phone_code') {
    return `We sent a code to ${factor.safeIdentifier || 'your phone'}.`;
  }
  return `We sent a code to ${factor?.safeIdentifier || 'your email'}.`;
}

/**
 * Our own sign-in UI on top of Clerk's headless API.
 * Steps: credentials -> (second factor code) | forgot password -> reset code + new password.
 */
export default function SignInForm({ redirectTo }) {
  const { isLoaded, signIn, setActive } = useSignIn();
  const { loginWithPassword } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const finish = useFinishSignIn();

  const [step, setStep] = useState('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [factor, setFactor] = useState(null);
  const [error, setError] = useState(() => {
    if (location.state?.ssoError) return location.state.ssoError;
    return searchParams.get('sso_error')
      ? 'Google sign-in could not be completed. Please try again or use email and password.'
      : '';
  });
  const [submitting, setSubmitting] = useState(false);

  const resuming = useResumeClerkSession(redirectTo, setError);

  async function run(task, fallback) {
    setError('');
    setSubmitting(true);
    try {
      await task();
    } catch (err) {
      if (clerkErrorCode(err) === 'session_exists') {
        try {
          await finish(redirectTo);
          return;
        } catch (finishErr) {
          setError(describeAuthError(finishErr, fallback));
          return;
        }
      }
      setError(describeAuthError(err, fallback));
    } finally {
      setSubmitting(false);
    }
  }

  async function beginSecondFactor(attempt) {
    const chosen = pickSecondFactor(attempt);
    if (!chosen) {
      setError(
        'This account needs a verification method this screen does not support. Try Google sign-in or contact support.'
      );
      return;
    }
    if (chosen.strategy === 'email_code') {
      await attempt.prepareSecondFactor({ strategy: 'email_code' });
    } else if (chosen.strategy === 'phone_code') {
      await attempt.prepareSecondFactor({
        strategy: 'phone_code',
        phoneNumberId: chosen.phoneNumberId,
      });
    }
    setFactor(chosen);
    setCode('');
    setStep('second-factor');
  }

  async function handleAttempt(attempt) {
    if (attempt.status === 'complete') {
      await setActive({ session: attempt.createdSessionId });
      await finish(redirectTo);
      return;
    }
    if (attempt.status === 'needs_second_factor' || attempt.status === 'needs_client_trust') {
      await beginSecondFactor(attempt);
      return;
    }
    setError(
      'We could not finish signing you in. Try Google sign-in, reset your password, or contact support.'
    );
  }

  function handleCredentials(e) {
    e.preventDefault();
    if (!isLoaded) return;
    if (!email.trim() || !password) {
      setError('Email and password are required');
      return;
    }
    run(async () => {
      try {
        const attempt = await signIn.create({ identifier: email.trim(), password });
        await handleAttempt(attempt);
      } catch (err) {
        if (clerkErrorCode(err) === 'form_identifier_not_found' && loginWithPassword) {
          await loginWithPassword(email.trim(), password);
          navigate(redirectTo, { replace: true });
          return;
        }
        throw err;
      }
    }, 'Unable to sign in');
  }

  function handleSecondFactor(e) {
    e.preventDefault();
    if (!code) {
      setError('Enter the verification code');
      return;
    }
    run(async () => {
      const attempt = await signIn.attemptSecondFactor({ strategy: factor.strategy, code });
      await handleAttempt(attempt);
    }, 'That code did not work');
  }

  function startReset() {
    if (!isLoaded) return;
    if (!email.trim()) {
      setError('Enter your email above first, then choose “Forgot password?”');
      return;
    }
    run(async () => {
      await signIn.create({ strategy: 'reset_password_email_code', identifier: email.trim() });
      setCode('');
      setNewPassword('');
      setStep('reset');
    }, 'Unable to start a password reset');
  }

  function handleReset(e) {
    e.preventDefault();
    if (!code) {
      setError('Enter the verification code');
      return;
    }
    if (newPassword.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters`);
      return;
    }
    run(async () => {
      const attempt = await signIn.attemptFirstFactor({
        strategy: 'reset_password_email_code',
        code,
        password: newPassword,
      });
      await handleAttempt(attempt);
    }, 'Unable to reset your password');
  }

  function backToCredentials() {
    setStep('credentials');
    setCode('');
    setError('');
  }

  if (step === 'second-factor') {
    return (
      <CodeStep
        title="Two-step verification"
        description={secondFactorCopy(factor)}
        code={code}
        onCodeChange={setCode}
        onSubmit={handleSecondFactor}
        onBack={backToCredentials}
        onResend={factor?.strategy === 'totp' ? undefined : () => beginSecondFactor(signIn)}
        submitting={submitting}
        error={error}
      />
    );
  }

  if (step === 'reset') {
    return (
      <CodeStep
        title="Reset your password"
        description={`We sent a code to ${email.trim()}. Enter it with your new password.`}
        code={code}
        onCodeChange={setCode}
        onSubmit={handleReset}
        onBack={backToCredentials}
        onResend={startReset}
        submitting={submitting}
        error={error}
        submitLabel="Reset password"
      >
        <PasswordField
          id="reset-password"
          label="New password (min 8 chars)"
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
        />
      </CodeStep>
    );
  }

  return (
    <>
      <div className="auth-heading">
        <h1>Sign in to ExpiryWatch</h1>
        <p className="auth-subtitle">Welcome back. Enter your credentials to continue.</p>
      </div>

      <ErrorAlert message={error} />

      {resuming ? (
        <div className="auth-resuming" role="status">
          <span className="spinner" aria-hidden="true" />
          Restoring your session...
        </div>
      ) : (
        <>
          <GoogleAuthButton onError={setError} redirectTo={redirectTo} />

          <form onSubmit={handleCredentials} className="form-grid" noValidate>
            <EmailField id="login-email" value={email} onChange={setEmail} />

            <div className="field-stack">
              <PasswordField
                id="login-password"
                value={password}
                onChange={setPassword}
                autoComplete="current-password"
              />
              <button type="button" className="link-btn field-aside" onClick={startReset}>
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting || !isLoaded}
            >
              {submitting ? 'Signing in...' : 'Sign In'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-switch">
            New to ExpiryWatch? <Link to="/register">Create an account</Link>
          </p>
        </>
      )}
    </>
  );
}
