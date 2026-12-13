import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Hash, KeyRound, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';

function Switch({ id, label, checked, onChange }) {
  return (
    <label className="switch">
      <input id={id} aria-label={label} type="checkbox" checked={checked} onChange={onChange} />
      <span className="switch-track" aria-hidden="true" />
    </label>
  );
}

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
    <div className="container container-narrow">
      <div className="page-header page-header-stacked">
        <div>
          <span className="eyebrow">Preferences</span>
          <h1>Notification Settings</h1>
          <p className="page-subtitle">
            Choose how ExpiryWatch delivers your grouped daily expiry digests.
          </p>
        </div>
      </div>

      {savedMessage && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{savedMessage}</span>
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="group">
          <div className="group-row">
            <span className="group-icon" data-tone="accent" aria-hidden="true">
              <Mail size={19} />
            </span>
            <div className="group-text">
              <div className="group-title">Email Digests (Resend)</div>
              <div className="group-desc">Receive one grouped daily summary at {user?.email}</div>
            </div>
            <Switch
              id="pref-email"
              label="Enable email digests"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
            />
          </div>

          <div className="group-row">
            <span className="group-icon" data-tone="violet" aria-hidden="true">
              <Hash size={19} />
            </span>
            <div className="group-text">
              <div className="group-title">Slack / Discord Webhook</div>
              <div className="group-desc">
                Post daily digest updates to a verified HTTPS Slack or Discord webhook
              </div>
            </div>
            <Switch
              id="pref-webhook"
              label="Enable webhook notifications"
              checked={webhookEnabled}
              onChange={(e) => setWebhookEnabled(e.target.checked)}
            />
          </div>

          <div className="group-row group-row-field">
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
          </div>
        </div>

        <div className="form-actions form-actions-start">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      <section
        className="group"
        aria-labelledby="developer-access-heading"
        style={{ marginTop: 28 }}
      >
        <div className="group-row">
          <span className="group-icon" data-tone="ok" aria-hidden="true">
            <KeyRound size={19} />
          </span>
          <div className="group-text">
            <div className="group-title" id="developer-access-heading">
              Push API &amp; CI/CD Keys
            </div>
            <div className="group-desc">
              Create and revoke scoped API keys to push expiry metadata from GitHub Actions or cron
              scripts.
            </div>
          </div>
          <Link to="/settings/api-keys" className="btn btn-secondary btn-sm">
            Manage API keys
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}
