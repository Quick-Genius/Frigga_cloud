import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useClerk, useSignIn, useSignUp } from '@clerk/react';
import { runProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheckRunner';
import { ArrowRight } from 'lucide-react';
import AuthShell from '../components/AuthShell.jsx';
import { ErrorAlert, PasswordField } from '../components/auth/AuthFields.jsx';
import { clerkErrorCode, clerkErrorMessage } from '../utils/clerkErrors.js';

const COMPLETABLE_FIELDS = new Set(['password', 'first_name', 'last_name']);

function extractSsoDiagnostic(err, signIn, signUp, signInErrors, signUpErrors) {
  if (err) {
    return clerkErrorMessage(err, 'Google authentication could not be completed.');
  }
  const externalErr =
    signUp?.verifications?.externalAccount?.error || signIn?.verifications?.externalAccount?.error;
  if (externalErr) {
    return clerkErrorMessage(externalErr, 'Google verification failed.');
  }
  const globalErr = signUpErrors?.global?.[0] || signInErrors?.global?.[0];
  if (globalErr) {
    return clerkErrorMessage(globalErr, 'Authentication check failed.');
  }
  if (signUp?.missingFields?.length) {
    return `Additional sign-up fields required by Clerk: ${signUp.missingFields.join(', ')}.`;
  }
  if (signUp?.status === 'needs_protect_check' || signIn?.status === 'needs_protect_check') {
    return 'Security verification (Clerk Protect) did not complete. Check browser extensions or try again.';
  }
  return 'Google authentication did not complete. Please try again.';
}

export default function SsoCallback() {
  const navigate = useNavigate();
  const clerk = useClerk();
  const { signIn, errors: signInErrors } = useSignIn();
  const { signUp, errors: signUpErrors } = useSignUp();

  const hasRun = useRef(false);
  const protectRef = useRef(null);
  const expiredReloads = useRef(0);

  const [missingFormFields, setMissingFormFields] = useState(null);
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const errorsRef = useRef({ signInErrors, signUpErrors });
  errorsRef.current = { signInErrors, signUpErrors };

  useEffect(() => {
    if (!clerk.loaded || !signIn || !signUp || hasRun.current) {
      return;
    }
    hasRun.current = true;

    async function resolveResourceProtect(resource, reloadTarget) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        if (!resource.protectCheck && resource.status !== 'needs_protect_check') {
          return;
        }
        const challenge = resource.protectCheck;
        if (!challenge) {
          return;
        }
        const outcome = await runProtectCheck(
          {
            getProtectCheck: () => resource.protectCheck,
            getResource: () => resource,
            reload: () => reloadTarget?.reload() ?? Promise.resolve(),
            submitProtectCheck: async (params) => {
              const res = await resource.submitProtectCheck(params);
              if (res?.error) throw res.error;
              return resource;
            },
          },
          challenge,
          {
            container: protectRef.current,
            expiredReloads,
          }
        );
        if (outcome?.status === 'resolved' && !resource.protectCheck) {
          return;
        }
      }
    }

    function failTo(target, err) {
      if (clerk.session?.id || clerkErrorCode(err) === 'session_exists') {
        navigateRef.current('/sso-complete', { replace: true });
        return;
      }
      const { signInErrors: sInErr, signUpErrors: sUpErr } = errorsRef.current;
      const detail = extractSsoDiagnostic(err, signIn, signUp, sInErr, sUpErr);
      const path = target === 'signUp' ? '/register?sso_error=sign_up' : '/login?sso_error=sign_in';
      navigateRef.current(path, { replace: true, state: { ssoError: detail } });
    }

    async function finalizeResource(resource) {
      const res = await resource.finalize({
        navigate: async () => {
          navigateRef.current('/sso-complete', { replace: true });
        },
      });
      if (res?.error) throw res.error;
    }

    (async () => {
      if (clerk.session?.id) {
        navigateRef.current('/sso-complete', { replace: true });
        return;
      }

      const intent = new URLSearchParams(window.location.search).get('intent');
      const flow = intent === 'signIn' || intent === 'signUp' ? intent : undefined;

      try {
        await clerk.__internal_resolvePendingProtectCheck?.(flow);
      } catch (err) {
        const failedSignUp = flow
          ? flow === 'signUp'
          : !signIn.protectCheck && !!signUp.protectCheck;
        failTo(failedSignUp ? 'signUp' : 'signIn', err);
        return;
      }

      try {
        if (clerk.session?.id) {
          navigateRef.current('/sso-complete', { replace: true });
          return;
        }

        await resolveResourceProtect(signIn, clerk.client?.signIn);
        await resolveResourceProtect(signUp, clerk.client?.signUp);

        if (signIn.status === 'complete') {
          await finalizeResource(signIn);
          return;
        }

        if (signUp.isTransferable) {
          const res = await signIn.create({ transfer: true });
          if (res?.error) throw res.error;
          await resolveResourceProtect(signIn, clerk.client?.signIn);
          if (signIn.status === 'complete') {
            await finalizeResource(signIn);
            return;
          }
          failTo('signIn');
          return;
        }

        if (
          signIn.status === 'needs_first_factor' &&
          !signIn.supportedFirstFactors?.every((f) => f.strategy === 'enterprise_sso')
        ) {
          failTo('signIn');
          return;
        }

        if (signIn.isTransferable) {
          const res = await signUp.create({ transfer: true });
          if (res?.error) throw res.error;
          await resolveResourceProtect(signUp, clerk.client?.signUp);
          if (signUp.status === 'complete') {
            await finalizeResource(signUp);
            return;
          }
          const missing = signUp.missingFields || [];
          if (
            signUp.status === 'missing_requirements' &&
            missing.length > 0 &&
            missing.every((f) => COMPLETABLE_FIELDS.has(f))
          ) {
            setMissingFormFields(missing);
            return;
          }
          failTo('signUp');
          return;
        }

        if (signUp.status === 'complete') {
          await finalizeResource(signUp);
          return;
        }

        if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_new_password') {
          failTo('signIn');
          return;
        }

        if (signIn.existingSession || signUp.existingSession) {
          const sessionId = signIn.existingSession?.sessionId || signUp.existingSession?.sessionId;
          if (sessionId) {
            await clerk.setActive({
              session: sessionId,
              navigate: async () => {
                navigateRef.current('/sso-complete', { replace: true });
              },
            });
            return;
          }
        }

        const missing = signUp.missingFields || [];
        if (
          signUp.status === 'missing_requirements' &&
          missing.length > 0 &&
          missing.every((f) => COMPLETABLE_FIELDS.has(f))
        ) {
          setMissingFormFields(missing);
          return;
        }

        failTo(flow === 'signUp' || signUp.id ? 'signUp' : 'signIn');
      } catch (err) {
        const failedSignUp = flow === 'signUp' || (!signIn.protectCheck && !!signUp.id);
        failTo(failedSignUp ? 'signUp' : 'signIn', err);
      }
    })();
  }, [clerk, clerk.loaded, signIn, signUp]);

  async function handleCompleteMissingFields(e) {
    e.preventDefault();
    if (!signUp) return;
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {};
      if (missingFormFields.includes('first_name')) payload.firstName = firstName.trim();
      if (missingFormFields.includes('last_name')) payload.lastName = lastName.trim();
      if (missingFormFields.includes('password')) payload.password = password;

      const res = await signUp.update(payload);
      if (res?.error) throw res.error;

      if (signUp.status === 'complete') {
        const fin = await signUp.finalize({
          navigate: async () => {
            navigate('/sso-complete', { replace: true });
          },
        });
        if (fin?.error) throw fin.error;
        return;
      }
      setFormError(extractSsoDiagnostic(null, signIn, signUp, signInErrors, signUpErrors));
    } catch (err) {
      setFormError(clerkErrorMessage(err, 'Could not complete your account details.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell solo>
      {missingFormFields ? (
        <>
          <div className="auth-heading">
            <h1>Finish creating your account</h1>
            <p className="auth-subtitle">
              Your Google account is verified. Complete the remaining workspace requirement(s)
              below.
            </p>
          </div>
          <ErrorAlert message={formError} />
          <form onSubmit={handleCompleteMissingFields} className="form-grid" noValidate>
            {missingFormFields.includes('first_name') && (
              <div className="field">
                <label htmlFor="sso-first-name">First name</label>
                <input
                  id="sso-first-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required
                />
              </div>
            )}
            {missingFormFields.includes('last_name') && (
              <div className="field">
                <label htmlFor="sso-last-name">Last name</label>
                <input
                  id="sso-last-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </div>
            )}
            {missingFormFields.includes('password') && (
              <PasswordField
                id="sso-password"
                label="Password (min 8 chars)"
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
              />
            )}
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? 'Completing...' : 'Complete Account'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>
        </>
      ) : (
        <div className="auth-status">
          <span className="spinner spinner-lg" aria-hidden="true" />
          <h1>Signing you in</h1>
          <p className="auth-subtitle">Completing Google authentication...</p>
        </div>
      )}
      <div id="clerk-captcha" />
      <div ref={protectRef} id="clerk-protect-check" />
    </AuthShell>
  );
}
