import { Navigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import AuthUnavailable from '../components/auth/AuthUnavailable.jsx';
import SignUpForm from '../components/auth/SignUpForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useClerkAvailable } from '../context/ClerkBridgeContext.jsx';

/** Sign-up screen. Our UI, Clerk underneath. */
export default function Register() {
  const clerkAvailable = useClerkAvailable();
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="page-loader" role="status" aria-label="Loading session">
        <span className="spinner spinner-lg" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/items" replace />;
  }

  return (
    <AuthShell>
      {clerkAvailable ? (
        <SignUpForm redirectTo="/items" />
      ) : (
        <>
          <div className="auth-heading">
            <h1>Create an Account</h1>
          </div>
          <AuthUnavailable />
        </>
      )}
    </AuthShell>
  );
}
