import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth as useClerkAuth } from '@clerk/react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AuthShell from '../components/AuthShell.jsx';
import { describeAuthError } from '../hooks/useFinishSignIn.js';

export default function SsoComplete() {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { isAuthenticated, loginWithClerk } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/items', { replace: true });
      return;
    }
    if (!isLoaded || started.current) return;

    if (!isSignedIn) {
      setError('Google sign-in did not complete. Please try again.');
      return;
    }

    started.current = true;
    (async () => {
      try {
        const clerkToken = await getToken();
        if (!clerkToken) {
          throw new Error('Could not retrieve Clerk session token');
        }
        await loginWithClerk(clerkToken);
        navigate('/items', { replace: true });
      } catch (err) {
        started.current = false;
        setError(describeAuthError(err, 'Unable to complete Google sign-in'));
      }
    })();
  }, [isAuthenticated, isLoaded, isSignedIn, getToken, loginWithClerk, navigate]);

  return (
    <AuthShell solo>
      <div className="auth-status">
        {!error && <span className="spinner spinner-lg" aria-hidden="true" />}
        <h1>{error ? 'Sign-in could not complete' : 'Finalizing your session'}</h1>

        {error ? (
          <>
            <div className="alert alert-error" role="alert">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <Link to="/login" className="btn btn-primary btn-lg">
              Back to Sign In
            </Link>
          </>
        ) : (
          <p className="auth-subtitle">Preparing your ExpiryWatch workspace...</p>
        )}
      </div>
    </AuthShell>
  );
}
