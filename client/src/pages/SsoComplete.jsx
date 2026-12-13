import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth as useClerkAuth } from '@clerk/clerk-react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';

export default function SsoComplete() {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const { loginWithClerk } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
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
        setError(extractErrorMessage(err, 'Unable to complete Google sign-in'));
      }
    })();
  }, [isLoaded, isSignedIn, getToken, loginWithClerk, navigate]);

  return (
    <div className="auth-simple-wrap">
      <div className="auth-simple-card" style={{ textAlign: 'center' }}>
        <div className="auth-emblem" aria-hidden="true">
          <ShieldCheck size={22} />
        </div>
        <h1>{error ? 'Sign-in could not complete' : 'Finalizing your session'}</h1>

        {error ? (
          <>
            <div
              className="alert-error"
              role="alert"
              style={{ marginTop: '1rem', textAlign: 'left' }}
            >
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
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
    </div>
  );
}
