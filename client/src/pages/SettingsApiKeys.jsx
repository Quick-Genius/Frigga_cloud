import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  KeyRound,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import Modal from '../components/Modal.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { API_BASE_URL, api, extractErrorMessage } from '../services/api.js';

const MAX_KEYS = 5;
const USAGE_DAYS = 14;

const SCOPE_OPTIONS = [
  { value: 'ingest', label: 'Push items', hint: 'Create and update items from CI/CD' },
  { value: 'read', label: 'Read items', hint: 'List items and fetch a health summary' },
];
const SCOPE_NAMES = { ingest: 'Push', read: 'Read' };

/** Absolute URL a script can call: the configured API base, resolved against this site when relative. */
export function publicApiBase(base = API_BASE_URL, origin = window.location.origin) {
  const value = base || '/api';
  if (/^https?:\/\//i.test(value)) return value.replace(/\/+$/, '');
  return `${origin}${value.startsWith('/') ? value : `/${value}`}`.replace(/\/+$/, '');
}

export function buildSnippets(base) {
  return {
    curl: `curl --fail-with-body -sS -X POST "${base}/v1/ingest/items" \\
  -H "Authorization: Bearer ew_live_..." \\
  -H "Content-Type: application/json" \\
  -d '[{"externalId":"prod-api-key-1","name":"Payments API key","type":"api_key","expiresAt":"2027-09-01","criticality":"high"}]'`,
    gha: `- name: Push expiries to ExpiryWatch
  env:
    EXPIRYWATCH_API_KEY: \${{ secrets.EXPIRYWATCH_API_KEY }}
  run: |
    curl --fail-with-body -sS -X POST "${base}/v1/ingest/items" \\
      -H "Authorization: Bearer $EXPIRYWATCH_API_KEY" \\
      -H "Content-Type: application/json" \\
      -d @expiries.json | tee result.json
    # 207 = some items failed. Fail the job so it is noticed.
    jq -e '.summary.failed == 0' result.json`,
    read: `# Needs a key with the "Read items" scope
curl -sS "${base}/v1/summary" -H "X-API-Key: ew_live_..."
curl -sS "${base}/v1/items?expiringWithinDays=30&status=Critical" -H "X-API-Key: ew_live_..."`,
  };
}

function KeysSkeleton() {
  return (
    <div aria-busy="true" style={{ padding: '16px 20px', display: 'grid', gap: 12 }}>
      <span className="sr-only">Loading API keys...</span>
      <Skeleton height={48} radius={10} />
      <Skeleton height={48} radius={10} />
    </div>
  );
}

function UsageChart({ series }) {
  const max = Math.max(1, ...series.map((d) => d.items));
  const barWidth = 100 / series.length;
  const total = series.reduce((sum, d) => sum + d.items, 0);
  const label = `Items pushed per day over the last ${series.length} days: ${total} in total`;

  return (
    <svg
      className="usage-chart"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {series.map((d, i) => {
        const okItems = Math.max(0, d.items - d.failed);
        const okH = (okItems / max) * 30;
        const failH = (d.failed / max) * 30;
        const x = i * barWidth + barWidth * 0.18;
        const w = barWidth * 0.64;
        return (
          <g key={d.day}>
            <title>{`${d.day}: ${d.requests} requests, ${d.items} items, ${d.failed} failed`}</title>
            <rect x={x} y={0} width={w} height={32} className="usage-bar-bg" />
            {okH > 0 && <rect x={x} y={31 - okH} width={w} height={okH} className="usage-bar-ok" />}
            {failH > 0 && (
              <rect
                x={x}
                y={31 - okH - failH}
                width={w}
                height={failH}
                className="usage-bar-fail"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function KeyUsage({ usage, error }) {
  if (error) return <div className="key-usage key-usage-note">{error}</div>;
  if (!usage) {
    return (
      <div className="key-usage" aria-busy="true">
        <Skeleton height={32} radius={8} />
      </div>
    );
  }
  const { series, totals } = usage;
  const active = totals.requests > 0;
  return (
    <div className="key-usage">
      <div className="key-usage-head">
        <span>Last {series.length} days</span>
        <span className="tabular">
          {totals.requests} requests · {totals.items} items · {totals.reads} reads
        </span>
      </div>
      {active ? (
        <>
          <UsageChart series={series} />
          <div className="key-usage-legend">
            <span className="legend-ok">
              Accepted {totals.created + totals.updated + totals.unchanged}
            </span>
            <span className="legend-fail">Failed {totals.failed}</span>
            <span className="muted">
              {totals.created} new · {totals.updated} changed · {totals.unchanged} unchanged
            </span>
          </div>
        </>
      ) : (
        <div className="key-usage-note">No traffic in this period yet.</div>
      )}
    </div>
  );
}

export default function SettingsApiKeys() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [scopes, setScopes] = useState(['ingest']);
  const [createdKey, setCreatedKey] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState('');
  const [creating, setCreating] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [openUsage, setOpenUsage] = useState(null);
  const [usageById, setUsageById] = useState({});
  const [usageErrors, setUsageErrors] = useState({});
  const [modalVerifyStatus, setModalVerifyStatus] = useState(null);
  const [verifyingModal, setVerifyingModal] = useState(false);
  const [verifierOpen, setVerifierOpen] = useState(false);
  const [verifyKeyInput, setVerifyKeyInput] = useState('');
  const [verifierStatus, setVerifierStatus] = useState(null);
  const [verifyingInput, setVerifyingInput] = useState(false);

  const nameInputRef = useRef(null);
  const snippets = useMemo(() => buildSnippets(publicApiBase()), []);

  const loadKeys = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  function toggleScope(value) {
    setScopes((prev) =>
      prev.includes(value) ? prev.filter((scope) => scope !== value) : [...prev, value]
    );
  }

  async function toggleUsage(key) {
    if (openUsage === key._id) {
      setOpenUsage(null);
      return;
    }
    setOpenUsage(key._id);
    if (usageById[key._id]) return;
    try {
      const { data } = await api.get(`/v1/api-keys/${key._id}/usage`, {
        params: { days: USAGE_DAYS },
      });
      setUsageById((prev) => ({ ...prev, [key._id]: data }));
    } catch (err) {
      setUsageErrors((prev) => ({
        ...prev,
        [key._id]: extractErrorMessage(err, 'Could not load usage'),
      }));
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    const trimmed = newKeyName.trim();
    if (!trimmed || scopes.length === 0) return;

    setError('');
    setCreatedKey(null);
    setModalVerifyStatus(null);
    setCopiedKey(false);
    setCreating(true);
    try {
      const { data } = await api.post('/v1/api-keys', { name: trimmed, scopes });
      setCreatedKey({ key: data.key, name: data.name, keyPrefix: data.keyPrefix });
      setNewKeyName('');
      setScopes(['ingest']);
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

  async function runKeyVerify(rawKey, setStatus, setBusy) {
    const trimmed = String(rawKey || '').trim();
    if (!trimmed) {
      setStatus({ tone: 'error', message: 'Paste an ew_live_ API key to verify.' });
      return;
    }
    if (!trimmed.startsWith('ew_live_')) {
      setStatus({
        tone: 'error',
        message:
          'Only ExpiryWatch keys starting with ew_live_ can be verified here. Do not paste third-party API secrets — track their expiry date instead via Add item.',
      });
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      const { data } = await api.get('/v1/verify', {
        skipAuth: true,
        headers: { Authorization: `Bearer ${trimmed}` },
      });
      const granted = (data?.key?.scopes || []).map((s) => SCOPE_NAMES[s] || s).join(' & ');
      const count = data?.owner?.itemCount ?? 0;
      const itemLabel = count === 1 ? '1 item' : `${count} items`;
      setStatus({
        tone: 'ok',
        message: `Valid key "${data?.key?.name}" (${data?.key?.keyPrefix}…) · ${granted || 'Active'} access · ${itemLabel} in scope.`,
      });
    } catch (err) {
      setStatus({
        tone: 'error',
        message: extractErrorMessage(err, 'API key verification failed'),
      });
    } finally {
      setBusy(false);
    }
  }

  const atLimit = keys.length >= MAX_KEYS;
  const canCreate = Boolean(newKeyName.trim()) && scopes.length > 0 && !creating && !atLimit;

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
            Push expiry metadata from CI/CD or scripts, and read your items back into dashboards and
            bots. Keys are scoped exclusively to your account&apos;s items.
          </p>
        </div>
        <span className="badge" data-tone={atLimit ? 'soon' : 'unknown'}>
          {keys.length} / {MAX_KEYS} active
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
                  ref={nameInputRef}
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="e.g. GitHub Actions production"
                  maxLength={80}
                  disabled={creating || atLimit}
                  style={{ flex: '1 1 240px' }}
                />
                <button type="submit" className="btn btn-primary" disabled={!canCreate}>
                  <Plus size={15} />
                  {creating ? 'Creating...' : 'Create key'}
                </button>
              </div>

              <fieldset className="scope-picker" disabled={creating || atLimit}>
                <legend>Permissions</legend>
                {SCOPE_OPTIONS.map((option) => (
                  <label key={option.value} className="scope-option">
                    <input
                      type="checkbox"
                      checked={scopes.includes(option.value)}
                      onChange={() => toggleScope(option.value)}
                    />
                    <span>
                      <strong>{option.label}</strong>
                      <small>{option.hint}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              {scopes.length === 0 && <p className="field-hint">Choose at least one permission.</p>}
              {atLimit && (
                <p className="field-hint">
                  Maximum of {MAX_KEYS} active keys reached. Revoke an unused key before creating
                  another.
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
              Only the first 12 characters are stored for display. Full keys are shown once on
              creation.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            aria-expanded={verifierOpen}
            onClick={() => {
              setVerifierOpen((prev) => !prev);
              setVerifierStatus(null);
            }}
          >
            <ShieldCheck size={14} />
            {verifierOpen ? 'Close tester' : 'Test a key'}
          </button>
        </div>

        {verifierOpen && (
          <div className="group-row group-row-field delivery-email-row">
            <div className="field">
              <label htmlFor="verify-api-key-input">Verify an ExpiryWatch API key</label>
              <div className="input-action-row">
                <input
                  id="verify-api-key-input"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={verifyKeyInput}
                  onChange={(e) => {
                    setVerifyKeyInput(e.target.value);
                    if (verifierStatus) setVerifierStatus(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      runKeyVerify(verifyKeyInput, setVerifierStatus, setVerifyingInput);
                    }
                  }}
                  placeholder="Paste an ew_live_... key to test against /v1/verify"
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={verifyingInput || !verifyKeyInput.trim()}
                  onClick={() => runKeyVerify(verifyKeyInput, setVerifierStatus, setVerifyingInput)}
                >
                  {verifyingInput ? 'Verifying...' : 'Verify key'}
                </button>
              </div>
              <div className="field-hint-row">
                <span>
                  Calls <code>GET /v1/verify</code> using only this key — nothing is stored or
                  counted toward ingest limits.
                </span>
              </div>
              {verifierStatus && (
                <div className="inline-status" data-tone={verifierStatus.tone} role="status">
                  {verifierStatus.tone === 'ok' ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <AlertCircle size={14} />
                  )}
                  <span>{verifierStatus.message}</span>
                </div>
              )}
            </div>
          </div>
        )}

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
          keys.map((k) => {
            const stats = k.stats || {};
            const keyScopes = k.scopes?.length ? k.scopes : ['ingest'];
            const expanded = openUsage === k._id;
            return (
              <div key={k._id || k.keyPrefix} className="key-item">
                <div className="group-row">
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
                      {keyScopes.map((scope) => (
                        <span key={scope} className="badge" data-tone="accent">
                          {SCOPE_NAMES[scope] || scope}
                        </span>
                      ))}
                    </div>
                    <div className="group-desc">
                      Created {k.createdAt ? new Date(k.createdAt).toLocaleDateString() : '—'} ·
                      Last used {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}
                    </div>
                    <div className="group-desc tabular">
                      {stats.requests || 0} requests · {stats.items || 0} items pushed ·{' '}
                      <span className={stats.failed ? 'stat-bad' : undefined}>
                        {stats.failed || 0} failed
                      </span>
                    </div>
                    {k.lastError && (
                      <div className="key-error">
                        <AlertTriangle size={13} aria-hidden="true" />
                        <span>
                          Last error {new Date(k.lastError.at).toLocaleString()}:{' '}
                          {k.lastError.message}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="key-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-expanded={expanded}
                      aria-label={`Usage for ${k.name}`}
                      onClick={() => toggleUsage(k)}
                    >
                      <Activity size={14} />
                      Usage
                      <ChevronDown size={13} className={expanded ? 'chev-open' : ''} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Revoke ${k.name}`}
                      onClick={() => setConfirmRevoke(k)}
                    >
                      <Trash2 size={14} />
                      Revoke
                    </button>
                  </div>
                </div>
                {expanded && <KeyUsage usage={usageById[k._id]} error={usageErrors[k._id]} />}
              </div>
            );
          })}
      </section>

      <section className="card" aria-labelledby="how-heading">
        <div className="panel-head">
          <div>
            <h2 id="how-heading">How to push expiry metadata</h2>
            <p>
              Send metadata only — never secret values or private keys. Upserts are idempotent by{' '}
              <code>externalId</code>, so repeating CI runs updates existing items safely. Dates
              must be ISO-8601 (<code>2027-09-01</code> or <code>2027-09-01T00:00:00Z</code>).
            </p>
          </div>
        </div>

        {[
          { id: 'curl', title: 'cURL (single or batch up to 50 items)', text: snippets.curl },
          { id: 'gha', title: 'GitHub Actions step', text: snippets.gha },
          { id: 'read', title: 'Read items back (Read permission)', text: snippets.read },
        ].map((snippet) => (
          <div className="code-block-wrap" key={snippet.id}>
            <div className="code-block-head">
              <span>{snippet.title}</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={`Copy ${snippet.title}`}
                onClick={() => copySnippet(snippet.id, snippet.text)}
              >
                {copiedSnippet === snippet.id ? <Check size={13} /> : <Copy size={13} />}
                {copiedSnippet === snippet.id ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="code-block">{snippet.text}</pre>
          </div>
        ))}

        <div className="status-legend" aria-label="Push response status codes">
          <span>
            <code>200</code> every item accepted
          </span>
          <span>
            <code>207</code> some items failed: check <code>results</code>
          </span>
          <span>
            <code>422</code> every item failed
          </span>
          <span>
            <code>429</code> slow down, honour <code>Retry-After</code>
          </span>
        </div>
      </section>

      {createdKey && (
        <Modal
          title={`API key created: ${createdKey.name}`}
          description="Copy this key now. For your security, it will not be shown again once you close this dialog."
          onClose={() => setCreatedKey(null)}
          returnFocusRef={nameInputRef}
          icon={
            <span className="group-icon" data-tone="ok" aria-hidden="true">
              <KeyRound size={18} />
            </span>
          }
        >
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

          {modalVerifyStatus && (
            <div
              className="inline-status"
              data-tone={modalVerifyStatus.tone}
              role="status"
              style={{ marginTop: 12 }}
            >
              {modalVerifyStatus.tone === 'ok' ? (
                <CheckCircle2 size={14} />
              ) : (
                <AlertCircle size={14} />
              )}
              <span>{modalVerifyStatus.message}</span>
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={verifyingModal}
              onClick={() => runKeyVerify(createdKey.key, setModalVerifyStatus, setVerifyingModal)}
            >
              <ShieldCheck size={14} />
              {verifyingModal ? 'Testing...' : 'Test this key'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setCreatedKey(null);
                setModalVerifyStatus(null);
              }}
            >
              Done
            </button>
          </div>
        </Modal>
      )}

      {confirmRevoke && (
        <Modal
          title={`Revoke \u201c${confirmRevoke.name}\u201d?`}
          description={
            <>
              Any scripts or CI pipelines authenticating with{' '}
              <code>{confirmRevoke.keyPrefix}…</code> will immediately receive 401 Unauthorized.
              This cannot be undone.
            </>
          }
          onClose={() => !revoking && setConfirmRevoke(null)}
          returnFocusRef={nameInputRef}
          dismissOnBackdrop
          icon={
            <span className="group-icon" data-tone="expired" aria-hidden="true">
              <Trash2 size={18} />
            </span>
          }
        >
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
        </Modal>
      )}
    </div>
  );
}
