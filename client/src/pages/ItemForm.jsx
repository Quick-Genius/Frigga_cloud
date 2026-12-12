import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';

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

export default function ItemForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    async function loadItem() {
      try {
        const res = await api.get(`/items/${id}`);
        if (!active) return;
        const item = res.data.item;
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
      <div className="container">
        <p className="muted">Loading item...</p>
      </div>
    );
  }

  const isSsl = form.type === 'ssl';

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <span className="eyebrow">{isEdit ? 'Update Asset' : 'New Asset'}</span>
          <h1>{isEdit ? 'Edit Item' : 'Add Tracked Item'}</h1>
          <p className="page-subtitle">
            Configure renewal tracking, criticality thresholds, and automated TLS inspection.
          </p>
        </div>
        <Link to="/items" className="btn btn-secondary">
          <ArrowLeft size={15} />
          Back to Items
        </Link>
      </div>

      <div className="card" style={{ maxWidth: 720 }}>
        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          <div className="field">
            <label htmlFor="item-name">Name</label>
            <input
              id="item-name"
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Production API TLS Certificate"
              required
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="item-type">Type</label>
              <select
                id="item-type"
                value={form.type}
                onChange={(e) => updateField('type', e.target.value)}
              >
                <option value="ssl">SSL Certificate (auto-checked)</option>
                <option value="domain">Domain Registration</option>
                <option value="api_key">API Key / Token</option>
                <option value="subscription">Subscription</option>
                <option value="other">Other License</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="item-criticality">Criticality</label>
              <select
                id="item-criticality"
                value={form.criticality}
                onChange={(e) => updateField('criticality', e.target.value)}
              >
                <option value="low">Low (30d / 7d)</option>
                <option value="medium">Medium (30d / 7d)</option>
                <option value="high">High (45d / 14d)</option>
              </select>
            </div>
          </div>

          {isSsl && (
            <div className="ssl-panel">
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}
              >
                <Lock size={15} color="var(--accent)" />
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

          <div style={{ display: 'flex', gap: '0.75rem', paddingTop: '0.25rem' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Item'}
            </button>
            <Link to="/items" className="btn btn-secondary">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
