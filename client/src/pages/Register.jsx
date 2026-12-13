import { SignUp } from '@clerk/clerk-react';

const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: '#111111',
    colorText: '#111111',
    colorTextSecondary: '#717580',
    colorBackground: '#ffffff',
    borderRadius: '10px',
    fontFamily: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, sans-serif',
  },
  elements: {
    card: {
      boxShadow: '0 1px 3px rgba(16, 24, 40, 0.05), 0 4px 14px -2px rgba(16, 24, 40, 0.05)',
      border: '1px solid #e6e7eb',
      borderRadius: '20px',
    },
    formButtonPrimary: {
      backgroundColor: '#111111',
    },
  },
};

export default function Register() {
  return (
    <div className="auth-simple-wrap">
      <SignUp
        routing="path"
        path="/register"
        signInUrl="/login"
        forceRedirectUrl="/dashboard"
        appearance={CLERK_APPEARANCE}
      />
    </div>
  );
}
