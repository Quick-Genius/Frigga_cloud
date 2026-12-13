import { useState } from 'react';
import { useSignIn, useSignUp } from '@clerk/react';
import { useClerkAvailable } from '../context/ClerkBridgeContext.jsx';
import { describeAuthError, useFinishSignIn } from '../hooks/useFinishSignIn.js';
import { clerkErrorCode, clerkErrorMessage } from '../utils/clerkErrors.js';

export const CLERK_ENABLED = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.24 0-5.985-2.19-6.965-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.035 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.385-2.04V6.82H1.03A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4.005-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.03 6.82l4.005 3.14C6.015 6.94 8.76 4.75 12 4.75Z"
      />
    </svg>
  );
}

function ClerkGoogleButton({ mode = 'signIn', redirectTo = '/items', onError }) {
  const { signIn, fetchStatus: signInFetchStatus } = useSignIn();
  const { signUp, fetchStatus: signUpFetchStatus } = useSignUp();
  const finish = useFinishSignIn();
  const [redirecting, setRedirecting] = useState(false);

  const isSignUpMode = mode === 'signUp';
  const activeResource = isSignUpMode ? signUp : signIn;
  const activeFetchStatus = isSignUpMode ? signUpFetchStatus : signInFetchStatus;
  const isReady = Boolean(activeResource) && activeFetchStatus !== 'fetching';

  async function completeExistingSession(fallbackErr) {
    try {
      await finish(redirectTo);
    } catch (finishErr) {
      setRedirecting(false);
      onError?.(describeAuthError(finishErr, fallbackErr));
    }
  }

  async function handleGoogleClick() {
    if (!activeResource) return;
    setRedirecting(true);
    try {
      const intent = isSignUpMode ? 'signUp' : 'signIn';
      const result = await activeResource.sso({
        strategy: 'oauth_google',
        redirectCallbackUrl: `/sso-callback?intent=${intent}`,
        redirectUrl: '/sso-complete',
      });
      if (result?.error) {
        if (clerkErrorCode(result.error) === 'session_exists') {
          await completeExistingSession('Google sign-in failed');
          return;
        }
        setRedirecting(false);
        onError?.(clerkErrorMessage(result.error, 'Google sign-in failed'));
      }
    } catch (err) {
      if (clerkErrorCode(err) === 'session_exists') {
        await completeExistingSession('Google sign-in failed');
        return;
      }
      setRedirecting(false);
      onError?.(clerkErrorMessage(err, 'Google sign-in failed'));
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-google"
        onClick={handleGoogleClick}
        disabled={!isReady || redirecting}
      >
        <GoogleGlyph />
        <span>{redirecting ? 'Connecting to Google...' : 'Continue with Google'}</span>
      </button>

      <div className="auth-or-divider" aria-hidden="true">
        <span>or</span>
      </div>
    </>
  );
}

export default function GoogleAuthButton({
  mode = 'signIn',
  redirectTo = '/items',
  onError,
  enabled,
}) {
  const clerkAvailable = useClerkAvailable();
  const isActive = enabled !== undefined ? enabled : CLERK_ENABLED && clerkAvailable;
  if (!isActive) {
    return null;
  }
  return <ClerkGoogleButton mode={mode} redirectTo={redirectTo} onError={onError} />;
}
