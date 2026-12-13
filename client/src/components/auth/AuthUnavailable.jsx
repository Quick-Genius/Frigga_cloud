import { KeyRound } from 'lucide-react';

/** Shown when the app is built without a Clerk publishable key. */
export default function AuthUnavailable() {
  return (
    <div className="auth-unavailable" role="note">
      <span className="auth-unavailable-icon" aria-hidden="true">
        <KeyRound size={18} />
      </span>
      <div>
        <strong>Authentication isn’t configured</strong>
        <p>
          Add <code>VITE_CLERK_PUBLISHABLE_KEY</code> to <code>client/.env</code> and restart the
          dev server.
        </p>
      </div>
    </div>
  );
}
