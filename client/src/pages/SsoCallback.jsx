import { useNavigate } from 'react-router-dom';
import { HandleSSOCallback } from '@clerk/react';
import AuthShell from '../components/AuthShell.jsx';

export default function SsoCallback() {
  const navigate = useNavigate();

  return (
    <AuthShell solo>
      <div className="auth-status">
        <span className="spinner spinner-lg" aria-hidden="true" />
        <h1>Signing you in</h1>
        <p className="auth-subtitle">Completing Google authentication...</p>
        <HandleSSOCallback
          navigateToApp={() => navigate('/sso-complete', { replace: true })}
          navigateToSignIn={() => navigate('/login?sso_error=sign_in', { replace: true })}
          navigateToSignUp={() => navigate('/register?sso_error=sign_up', { replace: true })}
        />
      </div>
    </AuthShell>
  );
}
