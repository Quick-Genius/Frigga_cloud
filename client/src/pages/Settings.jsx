import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Hash,
  Info,
  KeyRound,
  Mail,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api, extractErrorMessage } from '../services/api.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FREQUENCY_OPTIONS = [
  { value: 'daily', title: 'Daily', hint: 'Once every 24h' },
  { value: 'weekly', title: 'Weekly', hint: 'Every 7 days' },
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
  const [deliveryEmail, setDeliveryEmail] = useState(
    user?.notifications?.emailAddress || user?.email || ''
  );
  const [frequency, setFrequency] = useState(user?.notifications?.frequency || 'daily');
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const [testStatus, setTestStatus] = useState(null);

  const syncedUserIdRef = useRef(user?._id || null);
  useEffect(() => {
    if (user?._id && syncedUserIdRef.current !== user._id) {
      syncedUserIdRef.current = user._id;
      setEmailEnabled(user.notifications?.email ?? true);
      setDeliveryEmail(user.notifications?.emailAddress || user.email || '');
      setFrequency(user.notifications?.frequency || 'daily');
    }
  }, [user]);

  const trimmedEmail = deliveryEmail.trim().toLowerCase();
  const accountEmail = (user?.email || '').trim().toLowerCase();
  const effectiveEmail = trimmedEmail || accountEmail;
  const isCustomEmail = Boolean(trimmedEmail && accountEmail && trimmedEmail !== accountEmail);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSavedMessage('');

    if (trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Enter a valid notification email address.');
      return;
    }

    const nextEmailAddress = !trimmedEmail || trimmedEmail === accountEmail ? '' : trimmedEmail;

    setSaving(true);
    try {
      await updateProfile({
        notifications: {
          email: emailEnabled,
          emailAddress: nextEmailAddress,
          webhook: false,
          frequency,
        },
      });
      if (!trimmedEmail && accountEmail) {
        setDeliveryEmail(accountEmail);
      }
      setSavedMessage('Notification preferences saved.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update notification preferences'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTestEmail() {
    setError('');
    setTestStatus(null);

    if (!effectiveEmail || !EMAIL_PATTERN.test(effectiveEmail)) {
      setTestStatus({
        tone: 'error',
        message: 'Enter a valid notification email address before sending a test.',
      });
      return;
    }

    setSendingTest(true);
    try {
      const { data } = await api.post('/auth/me/test-email', { email: effectiveEmail });
      if (data?.skipped) {
        setTestStatus({
          tone: 'warn',
          message: `Test email skipped locally for ${data.to} (configure RESEND_API_KEY to send live emails).`,
        });
      } else {
        setTestStatus({
          tone: 'ok',
          message: `Test email sent to ${data?.to || effectiveEmail}.`,
        });
      }
    } catch (err) {
      setTestStatus({
        tone: 'error',
        message: extractErrorMessage(err, 'Failed to send test email'),
      });
    } finally {
      setSendingTest(false);
    }
  }

  const cadenceWord = FREQUENCY_COPY[frequency] || 'daily';

  return (
    <div className="container container-narrow">
      <div className="page-header">
        <div>
          <span className="eyebrow">Preferences</span>
          <h1>Notification Settings</h1>
          <p className="page-subtitle">
            Choose how and how often ExpiryWatch delivers your grouped expiry digests.
          </p>
        </div>
        <span className="badge" data-tone={emailEnabled ? 'ok' : 'unknown'}>
          {emailEnabled ? `Email · ${cadenceWord}` : 'Digests paused'}
        </span>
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
          <div className="group-section-head">
            <span>Delivery Channels</span>
          </div>

          <div className="group-row">
            <span className="group-icon" data-tone="accent" aria-hidden="true">
              <Mail size={19} />
            </span>
            <div className="group-text">
              <div className="group-title">Email Digests (Resend)</div>
              <div className="group-desc">
                Receive one grouped {cadenceWord} summary at{' '}
                <strong>{effectiveEmail || 'your inbox'}</strong>
              </div>
            </div>
            <Switch
              id="pref-email"
              label="Enable email digests"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
            />
          </div>

          <div className="group-row group-row-field delivery-email-row">
            <div className="field">
              <label htmlFor="pref-email-address">Notification delivery email</label>
              <div className="input-action-row">
                <input
                  id="pref-email-address"
                  type="email"
                  autoComplete="email"
                  value={deliveryEmail}
                  onChange={(e) => {
                    setDeliveryEmail(e.target.value);
                    if (testStatus) setTestStatus(null);
                  }}
                  placeholder={user?.email || 'alerts@company.com'}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleSendTestEmail}
                  disabled={sendingTest || !effectiveEmail}
                >
                  <Send size={13} />
                  {sendingTest ? 'Sending...' : 'Send test email'}
                </button>
              </div>
              <div className="field-hint-row">
                <span>
                  {isCustomEmail
                    ? `Custom delivery address (account login remains ${user?.email}).`
                    : 'Defaults to your account email. Edit to send alerts elsewhere.'}
                </span>
                {isCustomEmail && (
                  <button
                    type="button"
                    className="link-inline"
                    onClick={() => {
                      setDeliveryEmail(user?.email || '');
                      setTestStatus(null);
                    }}
                  >
                    Use account email
                  </button>
                )}
              </div>
              {testStatus && (
                <div className="inline-status" data-tone={testStatus.tone} role="status">
                  {testStatus.tone === 'ok' ? (
                    <CheckCircle2 size={14} />
                  ) : testStatus.tone === 'warn' ? (
                    <Info size={14} />
                  ) : (
                    <AlertCircle size={14} />
                  )}
                  <span>{testStatus.message}</span>
                </div>
              )}
            </div>
          </div>

          <div className="group-row group-row-muted">
            <span className="group-icon" data-tone="violet" aria-hidden="true">
              <Hash size={19} />
            </span>
            <div className="group-text">
              <div className="group-title">Slack / Discord Webhook</div>
              <div className="group-desc">Channel webhook alerts are currently in development.</div>
            </div>
            <span className="badge" data-tone="unknown">
              Coming soon
            </span>
          </div>

          <div className="cadence-block">
            <div className="cadence-head">
              <span className="group-icon" data-tone="soon" aria-hidden="true">
                <CalendarClock size={19} />
              </span>
              <div className="group-text">
                <div className="group-title" id="digest-frequency-label">
                  Digest Frequency
                </div>
                <div className="group-desc">
                  Minimum cooldown between grouped expiry alerts when thresholds are met.
                </div>
              </div>
            </div>

            <div
              className="choice-grid choice-grid-3"
              role="radiogroup"
              aria-labelledby="digest-frequency-label"
            >
              {FREQUENCY_OPTIONS.map((option) => {
                const selected = frequency === option.value;
                return (
                  <label key={option.value} className={`cadence-card ${selected ? 'checked' : ''}`}>
                    <input
                      type="radio"
                      name="notificationFrequency"
                      value={option.value}
                      checked={selected}
                      onChange={() => setFrequency(option.value)}
                    />
                    <span className="cadence-card-top">
                      <span className="choice-title">{option.title}</span>
                      <span className="cadence-radio" aria-hidden="true" />
                    </span>
                    <span className="choice-hint">{option.hint}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="group-footer">
            <span className="group-footer-note">
              {emailEnabled
                ? `Active schedule: ${cadenceWord} email digest.`
                : 'Email digests are currently turned off.'}
            </span>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </div>
      </form>

      <h2 className="settings-section-label">Developer Access</h2>
      <section className="group" aria-labelledby="developer-access-heading">
        <div className="group-row">
          <span className="group-icon" data-tone="ok" aria-hidden="true">
            <KeyRound size={19} />
          </span>
          <div className="group-text">
            <div className="group-title" id="developer-access-heading">
              Push API &amp; CI/CD Keys
            </div>
            <div className="group-desc">
              Create and revoke scoped <code>ew_live_</code> keys to push expiry metadata from
              GitHub Actions or cron scripts.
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
