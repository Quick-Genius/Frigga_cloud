import { Navigate, useLocation } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import AuthUnavailable from '../components/auth/AuthUnavailable.jsx';
import SignInForm from '../components/auth/SignInForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useClerkAvailable } from '../context/ClerkBridgeContext.jsx';

/** Sign-in screen. Our UI, Clerk underneath. */
export default function Login() {
  const location = useLocation();
  const clerkAvailable = useClerkAvailable();
  const { isAuthenticated, loading } = useAuth();
  const redirectTo = location.state?.from?.pathname || '/items';

  if (loading) {
    return (
      <div className="page-loader" role="status" aria-label="Loading session">
        <span className="spinner spinner-lg" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  return (
    <AuthShell>
      {clerkAvailable ? (
        <SignInForm redirectTo={redirectTo} />
      ) : (
        <>
          <div className="auth-heading">
            <h1>Sign in to ExpiryWatch</h1>
          </div>
          <AuthUnavailable />
        </>
      )}
    </AuthShell>
  );
}
