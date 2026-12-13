import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';
import { clerkErrorMessage } from '../utils/clerkErrors.js';

/**
 * Clerk owns identity; our API owns the app session. Once Clerk has an active session,
 * this exchanges the Clerk token for an app token (POST /auth/clerk) and navigates on.
 */
export function useFinishSignIn() {
  const clerk = useClerk();
  const { loginWithClerk } = useAuth();
  const navigate = useNavigate();

  return useCallback(
    async (redirectTo = '/items') => {
      const clerkToken = await clerk.session?.getToken();
      if (!clerkToken) {
        throw new Error('Could not retrieve your session. Please try signing in again.');
      }
      await loginWithClerk(clerkToken);
      navigate(redirectTo, { replace: true });
    },
    [clerk, loginWithClerk, navigate]
  );
}

/** Message for a failure that may come from Clerk or from our own API. */
export function describeAuthError(err, fallback) {
  if (err?.errors?.length) return clerkErrorMessage(err, fallback);
  return extractErrorMessage(err, fallback);
}

/**
 * If Clerk already has a session (for example the app token expired but the Clerk session did not),
 * skip the form and finish signing in. Runs at most once per mount.
 */
export function useResumeClerkSession(redirectTo, onError) {
  const { isLoaded, isSignedIn } = useClerkAuth();
  const { isAuthenticated } = useAuth();
  const finish = useFinishSignIn();
  const started = useRef(false);
  const [resuming, setResuming] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || isAuthenticated || started.current) return;
    started.current = true;
    setResuming(true);
    finish(redirectTo)
      .catch((err) => onError(describeAuthError(err, 'Unable to restore your session')))
      .finally(() => setResuming(false));
  }, [isLoaded, isSignedIn, isAuthenticated, finish, redirectTo, onError]);

  return resuming;
}
