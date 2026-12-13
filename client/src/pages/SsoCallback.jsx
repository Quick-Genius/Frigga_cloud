import { AuthenticateWithRedirectCallback } from '@clerk/react';
import AuthShell from '../components/AuthShell.jsx';

export default function SsoCallback() {
  return (
    <AuthShell solo>
      <div className="auth-status">
        <span className="spinner spinner-lg" aria-hidden="true" />
        <h1>Signing you in</h1>
        <p className="auth-subtitle">Completing Google authentication...</p>
        <AuthenticateWithRedirectCallback
          signInForceRedirectUrl="/sso-complete"
          signUpForceRedirectUrl="/sso-complete"
        />
      </div>
    </AuthShell>
  );
}
