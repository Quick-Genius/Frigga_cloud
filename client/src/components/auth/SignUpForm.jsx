import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useSignUp } from '@clerk/react/legacy';
import { ArrowRight } from 'lucide-react';
import GoogleAuthButton from '../GoogleAuthButton.jsx';
import CodeStep from './CodeStep.jsx';
import { EmailField, ErrorAlert, PasswordField } from './AuthFields.jsx';
import {
  describeAuthError,
  useFinishSignIn,
  useResumeClerkSession,
} from '../../hooks/useFinishSignIn.js';
import { clerkErrorCode } from '../../utils/clerkErrors.js';

const MIN_PASSWORD = 8;

/** Our own sign-up UI on top of Clerk's headless API: credentials, then email code. */
export default function SignUpForm({ redirectTo }) {
  const { isLoaded, signUp, setActive } = useSignUp();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const finish = useFinishSignIn();

  const [step, setStep] = useState('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState(() => {
    if (location.state?.ssoError) return location.state.ssoError;
    return searchParams.get('sso_error')
      ? 'Google sign-up could not be completed. Please try again or create an account with email.'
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

  async function completeIfDone(attempt) {
    if (attempt.status === 'complete') {
      await setActive({ session: attempt.createdSessionId });
      await finish(redirectTo);
      return true;
    }
    return false;
  }

  async function sendCode() {
    await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
    setCode('');
    setStep('verify');
  }

  function handleCredentials(e) {
    e.preventDefault();
    if (!isLoaded) return;
    if (!email.trim()) {
      setError('Email is required');
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters`);
      return;
    }
    run(async () => {
      const attempt = await signUp.create({ emailAddress: email.trim(), password });
      if (await completeIfDone(attempt)) return;
      if (attempt.unverifiedFields?.includes('email_address')) {
        await sendCode();
        return;
      }
      setError(
        'Your account needs more information than this screen collects. Try Google sign-in.'
      );
    }, 'Unable to create your account');
  }

  function handleVerify(e) {
    e.preventDefault();
    if (!code) {
      setError('Enter the verification code');
      return;
    }
    run(async () => {
      const attempt = await signUp.attemptEmailAddressVerification({ code });
      if (await completeIfDone(attempt)) return;
      setError(
        'Your account needs more information than this screen collects. Try Google sign-in.'
      );
    }, 'That code did not work');
  }

  if (step === 'verify') {
    return (
      <CodeStep
        title="Check your email"
        description={`We sent a 6-digit code to ${email.trim()}.`}
        code={code}
        onCodeChange={setCode}
        onSubmit={handleVerify}
        onBack={() => {
          setStep('credentials');
          setError('');
        }}
        onResend={() => run(sendCode, 'Unable to resend the code')}
        submitting={submitting}
        error={error}
        submitLabel="Verify and continue"
      />
    );
  }

  return (
    <>
      <div className="auth-heading">
        <h1>Create an Account</h1>
        <p className="auth-subtitle">Start tracking renewals in under a minute.</p>
      </div>

      <ErrorAlert message={error} />

      {resuming ? (
        <div className="auth-resuming" role="status">
          <span className="spinner" aria-hidden="true" />
          Restoring your session...
        </div>
      ) : (
        <>
          <GoogleAuthButton mode="signUp" redirectTo={redirectTo} onError={setError} />

          <form onSubmit={handleCredentials} className="form-grid" noValidate>
            <EmailField id="reg-email" value={email} onChange={setEmail} />
            <PasswordField
              id="reg-password"
              label="Password (min 8 chars)"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
            />

            {/* Clerk renders its bot-protection challenge here when it is enabled. */}
            <div id="clerk-captcha" />

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting || !isLoaded}
            >
              {submitting ? 'Creating account...' : 'Create Account'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </>
      )}
    </>
  );
}
