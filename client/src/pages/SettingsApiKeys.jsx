import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import Skeleton from '../components/Skeleton.jsx';
import { api, extractErrorMessage } from '../services/api.js';

const CONFIGURED_BACKEND_URL = import.meta.env.VITE_BACKEND_URL?.trim()?.replace(/\/+$/, '');
const INGEST_ENDPOINT_EXAMPLE = CONFIGURED_BACKEND_URL
  ? `${CONFIGURED_BACKEND_URL}/v1/ingest/items`
  : 'https://your-app.example.com/api/v1/ingest/items';

const CURL_EXAMPLE = `curl -X POST "${INGEST_ENDPOINT_EXAMPLE}" \\
  -H "Authorization: Bearer ew_live_..." \\
  -H "Content-Type: application/json" \\
  -d '[{"externalId":"prod-api-key-1","name":"Payments API key","type":"api_key","expiresAt":"2027-09-01","criticality":"high"}]'`;

const GHA_EXAMPLE = `- name: Push expiries to ExpiryWatch
  env:
    EXPIRYWATCH_API_KEY: \${{ secrets.EXPIRYWATCH_API_KEY }}
  run: |
    curl -sS -X POST "$EXPIRYWATCH_URL/api/v1/ingest/items" \\
      -H "Authorization: Bearer $EXPIRYWATCH_API_KEY" \\
      -H "Content-Type: application/json" \\
      -d '[{"externalId":"cert-1","name":"Prod SSL","type":"ssl","hostname":"example.com"}]'`;

function KeysSkeleton() {
  return (
    <div aria-busy="true" style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
      <span className="sr-only">Loading API keys...</span>
      <Skeleton height={48} radius={10} />
      <Skeleton height={48} radius={10} />
    </div>
  );
}

export default function SettingsApiKeys() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [revoking, setRevoking] = useState(false);

  async function loadKeys() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/v1/api-keys');
      setKeys(data.keys || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load API keys'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadKeys();
  }, []);

  useEffect(() => {
    if (!createdKey && !confirmRevoke) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (confirmRevoke && !revoking) setConfirmRevoke(null);
        else if (createdKey) setCreatedKey(null);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [createdKey, confirmRevoke, revoking]);

  async function handleCreate(e) {
    e.preventDefault();
    const trimmed = newKeyName.trim();
    if (!trimmed) return;

    setError('');
    setCreatedKey(null);
    setCopiedKey(false);
    setCreating(true);
    try {
      const { data } = await api.post('/v1/api-keys', { name: trimmed });
      setCreatedKey({ key: data.key, name: data.name, keyPrefix: data.keyPrefix });
      setNewKeyName('');
      await loadKeys();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to create API key'));
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!confirmRevoke) return;
    setError('');
    setRevoking(true);
    try {
      await api.delete(`/v1/api-keys/${confirmRevoke._id}`);
      setConfirmRevoke(null);
      await loadKeys();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to revoke API key'));
      setConfirmRevoke(null);
    } finally {
      setRevoking(false);
    }
  }

  async function copyCreatedKey() {
    if (!createdKey?.key) return;
    try {
      await navigator.clipboard.writeText(createdKey.key);
      setCopiedKey(true);
    } catch {
      setCopiedKey(false);
    }
  }

  async function copySnippet(label, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSnippet(label);
      setTimeout(() => setCopiedSnippet(''), 2000);
    } catch {
      setCopiedSnippet('');
    }
  }

  const atLimit = keys.length >= 5;

  return (
    <div className="container container-narrow">
      <div style={{ marginBottom: 16 }}>
        <Link to="/integrations" className="back-link">
          <ArrowLeft size={16} />
          Back to Integrations
        </Link>
      </div>

      <div className="page-header">
        <div>
          <span className="eyebrow">Settings</span>
          <h1>API Keys</h1>
          <p className="page-subtitle">
            Push expiry metadata from CI/CD or scripts. Keys are scoped exclusively to your
            account&apos;s items.
          </p>
        </div>
        <span className="badge" data-tone={atLimit ? 'soon' : 'unknown'}>
          {keys.length} / 5 active
        </span>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <section className="group" aria-label="Create API key" style={{ marginBottom: 22 }}>
        <form onSubmit={handleCreate} noValidate>
          <div className="group-row group-row-field">
            <div className="field">
              <label htmlFor="api-key-name">Create new API key</label>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <input
                  id="api-key-name"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="e.g. GitHub Actions production"
                  maxLength={80}
                  disabled={creating || atLimit}
                  style={{ flex: '1 1 240px' }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={creating || !newKeyName.trim() || atLimit}
                >
                  <Plus size={15} />
                  {creating ? 'Creating...' : 'Create key'}
                </button>
              </div>
              {atLimit && (
                <p className="field-hint">
                  Maximum of 5 active keys reached. Revoke an unused key before creating another.
                </p>
              )}
            </div>
          </div>
        </form>
      </section>

      <section className="group" aria-labelledby="keys-heading" style={{ marginBottom: 22 }}>
        <div className="group-row">
          <div className="group-text">
            <div className="group-title" id="keys-heading">
              Active API keys
            </div>
            <div className="group-desc">
              Only the 8-character prefix is stored for display. Full keys are shown once on
              creation.
            </div>
          </div>
        </div>

        {loading && <KeysSkeleton />}

        {!loading && keys.length === 0 && (
          <div className="key-empty">
            <div className="key-empty-icon" aria-hidden="true">
              <KeyRound size={20} />
            </div>
            <div className="group-title">No active API keys</div>
            <div className="group-desc">Create your first key above to push items from CI/CD.</div>
          </div>
        )}

        {!loading &&
          keys.length > 0 &&
          keys.map((k) => (
            <div key={k._id || k.keyPrefix} className="group-row">
              <span className="group-icon" data-tone="accent" aria-hidden="true">
                <KeyRound size={18} />
              </span>
              <div className="group-text">
                <div
                  className="group-title"
                  style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                >
                  <span>{k.name}</span>
                  <code className="key-prefix">{k.keyPrefix}…</code>
                  <span className="badge" data-tone="ok">
                    Active
                  </span>
                </div>
                <div className="group-desc">
                  Created {k.createdAt ? new Date(k.createdAt).toLocaleDateString() : '—'} · Last
                  used {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmRevoke(k)}
              >
                <Trash2 size={14} />
                Revoke
              </button>
            </div>
          ))}
      </section>

      <section className="card" aria-labelledby="how-heading">
        <div className="panel-head">
          <div>
            <h2 id="how-heading">How to push expiry metadata</h2>
            <p>
              Send metadata only — never secret values or private keys. Upserts are idempotent by{' '}
              <code>externalId</code>, so repeating CI runs updates existing items safely.
            </p>
          </div>
        </div>

        <div className="code-block-wrap">
          <div className="code-block-head">
            <span>cURL (single or batch up to 50 items)</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => copySnippet('curl', CURL_EXAMPLE)}
            >
              {copiedSnippet === 'curl' ? <Check size={13} /> : <Copy size={13} />}
              {copiedSnippet === 'curl' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="code-block">{CURL_EXAMPLE}</pre>
        </div>

        <div className="code-block-wrap">
          <div className="code-block-head">
            <span>GitHub Actions step</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => copySnippet('gha', GHA_EXAMPLE)}
            >
              {copiedSnippet === 'gha' ? <Check size={13} /> : <Copy size={13} />}
              {copiedSnippet === 'gha' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="code-block">{GHA_EXAMPLE}</pre>
        </div>
      </section>

      {createdKey && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-key-modal-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title" id="new-key-modal-title">
                  API key created: {createdKey.name}
                </h2>
                <p className="modal-desc">
                  Copy this key now. For your security, it will not be shown again once you close
                  this dialog.
                </p>
              </div>
              <span className="group-icon" data-tone="ok" aria-hidden="true">
                <KeyRound size={18} />
              </span>
            </div>

            <div className="alert alert-error" role="status" style={{ marginBottom: 12 }}>
              <ShieldAlert size={18} />
              <span>Save this key now — it will not be shown again.</span>
            </div>

            <div className="key-secret-box">
              <code>{createdKey.key}</code>
              <button type="button" className="btn btn-secondary btn-sm" onClick={copyCreatedKey}>
                {copiedKey ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey ? 'Copied' : 'Copy key'}
              </button>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-primary" onClick={() => setCreatedKey(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRevoke && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="revoke-modal-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 className="modal-title" id="revoke-modal-title">
                  Revoke &ldquo;{confirmRevoke.name}&rdquo;?
                </h2>
                <p className="modal-desc">
                  Any scripts or CI pipelines authenticating with{' '}
                  <code>{confirmRevoke.keyPrefix}…</code> will immediately receive 401 Unauthorized.
                  This cannot be undone.
                </p>
              </div>
              <span className="group-icon" data-tone="expired" aria-hidden="true">
                <Trash2 size={18} />
              </span>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={revoking}
                onClick={() => setConfirmRevoke(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={revoking}
                onClick={handleConfirmRevoke}
              >
                {revoking ? 'Revoking...' : 'Revoke key'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
