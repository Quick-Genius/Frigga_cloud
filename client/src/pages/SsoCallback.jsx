import { AuthenticateWithRedirectCallback } from '@clerk/clerk-react';
import { ShieldCheck } from 'lucide-react';

export default function SsoCallback() {
  return (
    <div className="auth-simple-wrap">
      <div className="auth-simple-card" style={{ textAlign: 'center' }}>
        <div className="auth-emblem" aria-hidden="true">
          <ShieldCheck size={22} />
        </div>
        <h1>Signing you in</h1>
        <p className="auth-subtitle">Completing Google authentication...</p>
        <AuthenticateWithRedirectCallback
          signInForceRedirectUrl="/sso-complete"
          signUpForceRedirectUrl="/sso-complete"
        />
      </div>
    </div>
  );
}
