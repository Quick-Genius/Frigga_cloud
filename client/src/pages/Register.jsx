import AuthShell from '../components/AuthShell.jsx';
import AuthUnavailable from '../components/auth/AuthUnavailable.jsx';
import SignUpForm from '../components/auth/SignUpForm.jsx';
import { useClerkAvailable } from '../context/ClerkBridgeContext.jsx';

/** Sign-up screen. Our UI, Clerk underneath. */
export default function Register() {
  const clerkAvailable = useClerkAvailable();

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
