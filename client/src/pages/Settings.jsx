import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Hash,
  KeyRound,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../services/api.js';

const FREQUENCY_OPTIONS = [
  { value: 'daily', title: 'Daily', hint: 'Once a day' },
  { value: 'weekly', title: 'Weekly', hint: 'Once a week' },
  { value: 'monthly', title: 'Monthly', hint: 'Every 30 days' },
];

const FREQUENCY_COPY = {
  daily: 'daily',
  weekly: 'weekly',
  monthly: 'monthly',
};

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
  const [frequency, setFrequency] = useState(user?.notifications?.frequency || 'daily');
  const [webhookUrl, setWebhookUrl] = useState(user?.webhookUrl || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');

  const syncedUserIdRef = useRef(user?._id || null);
  useEffect(() => {
    if (user?._id && syncedUserIdRef.current !== user._id) {
      syncedUserIdRef.current = user._id;
      setEmailEnabled(user.notifications?.email ?? true);
      setWebhookEnabled(user.notifications?.webhook ?? false);
      setFrequency(user.notifications?.frequency || 'daily');
      setWebhookUrl(user.webhookUrl || '');
    }
  }, [user]);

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
          frequency,
        },
      });
      setSavedMessage('Notification preferences saved.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update notification preferences'));
    } finally {
      setSaving(false);
    }
  }

  const cadenceWord = FREQUENCY_COPY[frequency] || 'daily';

  return (
    <div className="container container-narrow">
      <div className="page-header page-header-stacked">
        <div>
          <span className="eyebrow">Preferences</span>
          <h1>Notification Settings</h1>
          <p className="page-subtitle">
            Choose how and how often ExpiryWatch delivers your grouped expiry digests.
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
              <div className="group-desc">
                Receive one grouped {cadenceWord} summary at {user?.email}
              </div>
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
                Post {cadenceWord} digest updates to a verified HTTPS Slack or Discord webhook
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

          <div className="group-row" style={{ alignItems: 'flex-start' }}>
            <span className="group-icon" data-tone="soon" aria-hidden="true">
              <CalendarClock size={19} />
            </span>
            <div className="group-text">
              <div className="group-title" id="digest-frequency-label">
                Digest Frequency
              </div>
              <div className="group-desc" style={{ marginBottom: 12 }}>
                Control the minimum interval between digest notifications for upcoming expiries.
              </div>
              <div
                className="choice-grid choice-grid-3"
                role="radiogroup"
                aria-labelledby="digest-frequency-label"
              >
                {FREQUENCY_OPTIONS.map((option) => {
                  const selected = frequency === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`choice choice-compact ${selected ? 'checked' : ''}`}
                    >
                      <input
                        type="radio"
                        name="notificationFrequency"
                        value={option.value}
                        checked={selected}
                        onChange={() => setFrequency(option.value)}
                      />
                      <span className="choice-title">{option.title}</span>
                      <span className="choice-hint">{option.hint}</span>
                    </label>
                  );
                })}
              </div>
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
