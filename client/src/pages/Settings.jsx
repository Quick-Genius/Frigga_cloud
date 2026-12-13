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
  Pencil,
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
  const [savedEmailOverride, setSavedEmailOverride] = useState(
    user?.notifications?.emailAddress || ''
  );
  const [draftEmail, setDraftEmail] = useState('');
  const [emailEditorStep, setEmailEditorStep] = useState('idle'); // 'idle' | 'confirm' | 'edit'
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailFieldError, setEmailFieldError] = useState('');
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
      setSavedEmailOverride(user.notifications?.emailAddress || '');
      setFrequency(user.notifications?.frequency || 'daily');
    }
  }, [user]);

  const accountEmail = (user?.email || '').trim().toLowerCase();
  const activeDeliveryEmail = (savedEmailOverride || accountEmail).trim().toLowerCase();
  const isCustomEmail = Boolean(
    savedEmailOverride && accountEmail && savedEmailOverride.toLowerCase() !== accountEmail
  );

  function openChangeEmailPrompt() {
    setEmailFieldError('');
    setTestStatus(null);
    setEmailEditorStep((prev) => (prev === 'idle' ? 'confirm' : 'idle'));
  }

  function startEditingEmail() {
    setEmailFieldError('');
    setDraftEmail(activeDeliveryEmail);
    setEmailEditorStep('edit');
  }

  function cancelEmailEditor() {
    setEmailFieldError('');
    setEmailEditorStep('idle');
  }

  async function saveDeliveryEmailValue(rawValue) {
    const trimmed = rawValue.trim().toLowerCase();
    if (trimmed && !EMAIL_PATTERN.test(trimmed)) {
      setEmailFieldError('Enter a valid email address.');
      return;
    }

    const nextEmailAddress = !trimmed || trimmed === accountEmail ? '' : trimmed;

    setSavingEmail(true);
    setEmailFieldError('');
    setError('');
    try {
      await updateProfile({
        notifications: {
          email: emailEnabled,
          emailAddress: nextEmailAddress,
          webhook: false,
          frequency,
        },
      });
      setSavedEmailOverride(nextEmailAddress);
      setEmailEditorStep('idle');
      setTestStatus({
        tone: 'ok',
        message: `Delivery email updated to ${nextEmailAddress || accountEmail}. You can send a test email now.`,
      });
    } catch (err) {
      setEmailFieldError(extractErrorMessage(err, 'Failed to update delivery email'));
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSavedMessage('');

    setSaving(true);
    try {
      await updateProfile({
        notifications: {
          email: emailEnabled,
          emailAddress: savedEmailOverride,
          webhook: false,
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

  async function handleSendTestEmail() {
    setError('');
    setTestStatus(null);

    if (!activeDeliveryEmail || !EMAIL_PATTERN.test(activeDeliveryEmail)) {
      setTestStatus({
        tone: 'error',
        message: 'Set a valid notification email address first.',
      });
      return;
    }

    setSendingTest(true);
    try {
      const { data } = await api.post('/auth/me/test-email', { email: activeDeliveryEmail });
      if (data?.skipped) {
        setTestStatus({
          tone: 'warn',
          message: `Test email skipped locally for ${data.to} (configure SMTP_USER and SMTP_PASS to send live emails).`,
        });
      } else {
        setTestStatus({
          tone: 'ok',
          message: `Test email sent to ${data?.to || activeDeliveryEmail}.`,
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
              <div className="group-title">Email Digests (Gmail SMTP)</div>
              <div className="group-desc">
                Receive one grouped {cadenceWord} summary at{' '}
                <strong>{activeDeliveryEmail || 'your inbox'}</strong>
                {isCustomEmail ? ` (account: ${user?.email})` : ''}
              </div>
              <div className="email-inline-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={handleSendTestEmail}
                  disabled={sendingTest || !activeDeliveryEmail}
                >
                  <Send size={12} />
                  {sendingTest ? 'Sending...' : 'Send test email'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={openChangeEmailPrompt}
                >
                  <Pencil size={12} />
                  {emailEditorStep === 'idle' ? 'Change email' : 'Close'}
                </button>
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
            <Switch
              id="pref-email"
              label="Enable email digests"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
            />
          </div>

          {emailEditorStep === 'confirm' && (
            <div className="group-row group-row-field delivery-email-row">
              <div className="delivery-confirm-box">
                <div>
                  <div className="group-title">Change notification delivery email?</div>
                  <div className="group-desc">
                    Alerts are currently sent to <strong>{activeDeliveryEmail}</strong>. Update
                    where expiry digests are delivered without changing your login email.
                  </div>
                </div>
                <div className="delivery-confirm-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={cancelEmailEditor}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={startEditingEmail}
                  >
                    Yes, change email
                  </button>
                </div>
              </div>
            </div>
          )}

          {emailEditorStep === 'edit' && (
            <div className="group-row group-row-field delivery-email-row">
              <div className="field">
                <label htmlFor="pref-email-address">New notification delivery email</label>
                <div className="input-action-row">
                  <input
                    id="pref-email-address"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={draftEmail}
                    onChange={(e) => {
                      setDraftEmail(e.target.value);
                      if (emailFieldError) setEmailFieldError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        saveDeliveryEmailValue(draftEmail);
                      }
                    }}
                    placeholder={user?.email || 'alerts@company.com'}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => saveDeliveryEmailValue(draftEmail)}
                    disabled={savingEmail}
                  >
                    {savingEmail ? 'Setting...' : 'Set email'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={cancelEmailEditor}
                    disabled={savingEmail}
                  >
                    Cancel
                  </button>
                </div>
                <div className="field-hint-row">
                  <span>
                    Defaults to your signed-in email ({user?.email}). Once set, use{' '}
                    <strong>Send test email</strong> above to verify delivery.
                  </span>
                  {isCustomEmail && (
                    <button
                      type="button"
                      className="link-inline"
                      onClick={() => saveDeliveryEmailValue('')}
                      disabled={savingEmail}
                    >
                      Use account email
                    </button>
                  )}
                </div>
                {emailFieldError && (
                  <div className="inline-status" data-tone="error" role="alert">
                    <AlertCircle size={14} />
                    <span>{emailFieldError}</span>
                  </div>
                )}
              </div>
            </div>
          )}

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
