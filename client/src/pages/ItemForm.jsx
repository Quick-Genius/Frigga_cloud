import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock, PlugZap } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import Skeleton from '../components/Skeleton.jsx';

const INITIAL_FORM = {
  name: '',
  type: 'ssl',
  hostname: '',
  port: '443',
  expiresAt: '',
  criticality: 'medium',
  renewalUrl: '',
  notes: '',
};

const TYPE_CHOICES = [
  { value: 'ssl', title: 'SSL certificate', hint: 'Auto-checked' },
  { value: 'domain', title: 'Domain', hint: 'Registration' },
  { value: 'api_key', title: 'API key', hint: 'Token or secret' },
  { value: 'subscription', title: 'Subscription', hint: 'Plan or seat' },
  { value: 'other', title: 'Other', hint: 'Any license' },
];

const CRITICALITY_CHOICES = [
  { value: 'low', title: 'Low', hint: '30d / 7d' },
  { value: 'medium', title: 'Medium', hint: '30d / 7d' },
  { value: 'high', title: 'High', hint: '45d / 14d' },
];

export default function ItemForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [apiExternalId, setApiExternalId] = useState(null);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    async function loadItem() {
      try {
        const res = await api.get(`/items/${id}`);
        if (!active) return;
        const item = res.data.item;
        setApiExternalId(item.source === 'api' ? item.externalId || '' : null);
        setForm({
          name: item.name || '',
          type: item.type || 'ssl',
          hostname: item.hostname || '',
          port: String(item.port || 443),
          expiresAt: item.expiresAt ? item.expiresAt.slice(0, 10) : '',
          criticality: item.criticality || 'medium',
          renewalUrl: item.renewalUrl || '',
          notes: item.notes || '',
        });
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Failed to load item'));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadItem();
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Item name is required');
      return;
    }

    if (form.type === 'ssl' && !form.hostname.trim()) {
      setError('Hostname is required for SSL certificate items');
      return;
    }

    if (form.type !== 'ssl' && !form.expiresAt) {
      setError('Expiry date is required for non-SSL items');
      return;
    }

    const payload = {
      name: form.name.trim(),
      type: form.type,
      criticality: form.criticality,
      renewalUrl: form.renewalUrl.trim(),
      notes: form.notes.trim(),
    };

    if (form.type === 'ssl') {
      payload.hostname = form.hostname.trim();
      payload.port = Number(form.port);
      payload.expiresAt = form.expiresAt
        ? new Date(`${form.expiresAt}T00:00:00.000Z`).toISOString()
        : null;
    } else {
      payload.expiresAt = new Date(`${form.expiresAt}T00:00:00.000Z`).toISOString();
    }

    setSubmitting(true);
    try {
      if (isEdit) {
        await api.put(`/items/${id}`, payload);
        navigate(`/items/${id}`);
      } else {
        const res = await api.post('/items', payload);
        navigate(`/items/${res.data.item._id}`);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save item'));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="container container-narrow" aria-busy="true">
        <span className="sr-only">Loading item...</span>
        <Skeleton width={140} height={16} />
        <Skeleton width={300} height={34} style={{ marginTop: 14 }} />
        <Skeleton className="skeleton-block" height={420} radius={24} style={{ marginTop: 28 }} />
      </div>
    );
  }

  const isSsl = form.type === 'ssl';

  return (
    <div className="container container-narrow">
      <Link to="/items" className="back-link">
        <ArrowLeft size={16} />
        Back to Items
      </Link>

      <div className="page-header page-header-stacked">
        <div>
          <span className="eyebrow">{isEdit ? 'Update asset' : 'New asset'}</span>
          <h1>{isEdit ? 'Edit Item' : 'Add Tracked Item'}</h1>
          <p className="page-subtitle">
            Configure renewal tracking, criticality thresholds, and automated TLS inspection.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {apiExternalId !== null && (
          <div className="notice notice-info" role="note">
            <PlugZap size={18} />
            <span>
              This item is managed by your pipeline through the Push API
              {apiExternalId && (
                <>
                  {' '}
                  (<code>{apiExternalId}</code>)
                </>
              )}
              . Changes you save here are overwritten the next time it is pushed. Change it at the
              source instead.
            </span>
          </div>
        )}

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <div className="card form-card">
          <section className="form-section">
            <div className="field">
              <label htmlFor="item-name">Name</label>
              <input
                id="item-name"
                className="input-lg"
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Production API TLS Certificate"
                required
              />
            </div>

            <fieldset className="choice-group">
              <legend>Type</legend>
              <div className="choice-grid choice-grid-5">
                {TYPE_CHOICES.map((choice) => (
                  <label
                    key={choice.value}
                    className={`choice ${form.type === choice.value ? 'checked' : ''}`}
                  >
                    <input
                      type="radio"
                      name="item-type"
                      value={choice.value}
                      checked={form.type === choice.value}
                      onChange={() => updateField('type', choice.value)}
                    />
                    <AssetTypeIcon type={choice.value} />
                    <span className="choice-title">{choice.title}</span>
                    <span className="choice-hint">{choice.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {isSsl && (
              <div className="ssl-panel">
                <div className="ssl-panel-head">
                  <Lock size={16} />
                  <span>TLS Endpoint Target</span>
                </div>
                <div className="form-row-2">
                  <div className="field">
                    <label htmlFor="item-hostname">Hostname</label>
                    <input
                      id="item-hostname"
                      type="text"
                      value={form.hostname}
                      onChange={(e) => updateField('hostname', e.target.value)}
                      placeholder="api.example.com"
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="item-port">TLS Port</label>
                    <select
                      id="item-port"
                      value={form.port}
                      onChange={(e) => updateField('port', e.target.value)}
                    >
                      <option value="443">443 (HTTPS)</option>
                      <option value="8443">8443 (Alt HTTPS)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="form-section">
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="item-expires">
                  {isSsl ? 'Expiry Date (optional — auto-fetched via Check Now)' : 'Expiry Date'}
                </label>
                <input
                  id="item-expires"
                  type="date"
                  value={form.expiresAt}
                  onChange={(e) => updateField('expiresAt', e.target.value)}
                  required={!isSsl}
                />
              </div>

              <div className="field">
                <label htmlFor="item-renewal-url">Renewal URL (optional)</label>
                <input
                  id="item-renewal-url"
                  type="url"
                  value={form.renewalUrl}
                  onChange={(e) => updateField('renewalUrl', e.target.value)}
                  placeholder="https://dash.cloudflare.com/..."
                />
              </div>
            </div>
          </section>

          <section className="form-section">
            <fieldset className="choice-group">
              <legend>Criticality</legend>
              <p className="choice-help">
                Higher criticality starts warning you earlier. Hints show expiring soon / critical
                thresholds.
              </p>
              <div className="choice-grid choice-grid-3">
                {CRITICALITY_CHOICES.map((choice) => (
                  <label
                    key={choice.value}
                    className={`choice choice-compact ${
                      form.criticality === choice.value ? 'checked' : ''
                    }`}
                  >
                    <input
                      type="radio"
                      name="item-criticality"
                      value={choice.value}
                      checked={form.criticality === choice.value}
                      onChange={() => updateField('criticality', choice.value)}
                    />
                    <span className="choice-title">{choice.title}</span>
                    <span className="choice-hint tabular">{choice.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field">
              <label htmlFor="item-notes">Notes (optional)</label>
              <textarea
                id="item-notes"
                rows={3}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Renewal owner, billing account, or rotation instructions..."
              />
            </div>
          </section>

          <div className="form-actions">
            <Link to="/items" className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Item'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
