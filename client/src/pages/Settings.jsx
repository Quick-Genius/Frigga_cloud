import { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';

export default function Settings() {
  const { user, updateProfile } = useAuth();

  const [emailEnabled, setEmailEnabled] = useState(user?.notifications?.email ?? true);
  const [webhookEnabled, setWebhookEnabled] = useState(user?.notifications?.webhook ?? false);
  const [webhookUrl, setWebhookUrl] = useState(user?.webhookUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSavedMessage('');

    setSaving(true);
    try {
      await updateProfile({
        webhookUrl: webhookUrl.trim(),
        notifications: {
          email: emailEnabled,
          webhook: webhookEnabled,
        },
      });
      setSavedMessage('Notification preferences saved.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update notification preferences'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <span className="eyebrow">Preferences</span>
          <h1>Notification Settings</h1>
          <p className="page-subtitle">
            Choose how ExpiryWatch delivers your grouped daily expiry digests.
          </p>
        </div>
      </div>

      <div className="card" style={{ maxWidth: 660 }}>
        {savedMessage && (
          <div className="alert-success" role="status">
            <CheckCircle2 size={17} />
            <span>{savedMessage}</span>
          </div>
        )}

        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div
            className="meta-tile"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>Email Digests (Resend)</div>
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                Receive one grouped daily summary at {user?.email}
              </div>
            </div>
            <label className="toggle-switch">
              <input
                id="pref-email"
                aria-label="Enable email digests"
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
              />
              <span className="toggle-slider" />
            </label>
          </div>

          <div
            className="meta-tile"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>Slack / Discord Webhook</div>
              <div className="muted" style={{ fontSize: '0.84rem' }}>
                Post daily digest updates to a verified HTTPS Slack or Discord webhook
              </div>
            </div>
            <label className="toggle-switch">
              <input
                id="pref-webhook"
                aria-label="Enable webhook notifications"
                type="checkbox"
                checked={webhookEnabled}
                onChange={(e) => setWebhookEnabled(e.target.checked)}
              />
              <span className="toggle-slider" />
            </label>
          </div>

          <div className="field">
            <label htmlFor="pref-webhook-url">Slack / Discord Webhook URL</label>
            <input
              id="pref-webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/..."
            />
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
