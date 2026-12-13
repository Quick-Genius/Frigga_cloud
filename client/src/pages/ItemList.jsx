import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Edit, Plus, Search, ShieldOff, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDateShort, formatRelativeExpiry } from '../utils/dateFormat.js';

const STATUS_OPTIONS = ['OK', 'Expiring soon', 'Critical', 'Expired', 'Unknown'];
const TYPE_OPTIONS = ['ssl', 'domain', 'api_key', 'subscription', 'other'];
const CRITICALITY_OPTIONS = ['low', 'medium', 'high'];

export default function ItemList() {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [filters, setFilters] = useState(() => ({
    search: searchParams.get('search') || '',
    status: searchParams.get('status') || '',
    type: searchParams.get('type') || '',
    criticality: searchParams.get('criticality') || '',
    sort: 'expiresAt',
    page: 1,
  }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page: filters.page,
        limit: 10,
        sort: filters.sort,
      };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.status) params.status = filters.status;
      if (filters.type) params.type = filters.type;
      if (filters.criticality) params.criticality = filters.criticality;

      const res = await api.get('/items', { params });
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load items'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  function updateFilter(key, value) {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === 'page' ? value : 1,
    }));
  }

  async function handleDelete(itemId, itemName) {
    if (!window.confirm(`Delete "${itemName}"?`)) {
      return;
    }
    try {
      await api.delete(`/items/${itemId}`);
      fetchItems();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to delete item'));
    }
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <span className="eyebrow">Asset Inventory</span>
          <h1>Tracked Items</h1>
          <p className="page-subtitle">
            Monitor upcoming renewals across SSL certificates, domains, API keys, and licenses.
          </p>
        </div>
        <Link to="/items/new" className="btn btn-primary">
          <Plus size={16} />
          Add Item
        </Link>
      </div>

      <div className="card">
        <div className="filters-bar">
          <div className="field">
            <label htmlFor="filter-search">Search</label>
            <div className="input-icon-wrap">
              <Search size={15} />
              <input
                id="filter-search"
                type="search"
                placeholder="Search name or hostname..."
                value={filters.search}
                onChange={(e) => updateFilter('search', e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              value={filters.status}
              onChange={(e) => updateFilter('status', e.target.value)}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-type">Type</label>
            <select
              id="filter-type"
              value={filters.type}
              onChange={(e) => updateFilter('type', e.target.value)}
            >
              <option value="">All types</option>
              {TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-criticality">Criticality</label>
            <select
              id="filter-criticality"
              value={filters.criticality}
              onChange={(e) => updateFilter('criticality', e.target.value)}
            >
              <option value="">All levels</option>
              {CRITICALITY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-sort">Sort</label>
            <select
              id="filter-sort"
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
            >
              <option value="expiresAt">Soonest expiry</option>
              <option value="-expiresAt">Latest expiry</option>
              <option value="-createdAt">Newest added</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={17} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <p className="muted">Loading items...</p>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <ShieldOff size={24} />
            </div>
            <div style={{ fontWeight: 600, fontSize: '1.05rem' }}>No matching items found</div>
            <p className="muted" style={{ margin: '0.35rem 0 1.1rem', fontSize: '0.9rem' }}>
              Try adjusting your search or filter criteria, or add a new asset to monitor.
            </p>
            <Link to="/items/new" className="btn btn-primary btn-sm">
              <Plus size={15} />
              Add Item
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Criticality</th>
                  <th>Expires</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <AssetTypeIcon type={item.type} />
                        <div>
                          <Link to={`/items/${item._id}`} style={{ fontWeight: 600 }}>
                            {item.name}
                          </Link>
                          {item.hostname && (
                            <div className="muted mono" style={{ fontSize: '0.78rem' }}>
                              {item.hostname}:{item.port || 443}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td
                      style={{ textTransform: 'uppercase', fontSize: '0.78rem', fontWeight: 600 }}
                    >
                      <span className="role-tag">{item.type}</span>
                    </td>
                    <td>
                      <StatusBadge status={item.status} />
                      {item.lastCheckError && (
                        <div style={{ fontSize: '0.76rem', color: 'var(--danger)', marginTop: 4 }}>
                          Check failed
                        </div>
                      )}
                    </td>
                    <td style={{ textTransform: 'capitalize', fontWeight: 500 }}>
                      {item.criticality}
                    </td>
                    <td className="tabular">
                      <div style={{ fontWeight: 600 }}>{formatDateShort(item.expiresAt)}</div>
                      <div className="muted" style={{ fontSize: '0.77rem' }}>
                        {formatRelativeExpiry(item.expiresAt)}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.45rem' }}>
                        <Link
                          to={`/items/${item._id}/edit`}
                          className="btn btn-secondary btn-sm"
                          aria-label={`Edit ${item.name}`}
                        >
                          <Edit size={13} />
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(item._id, item.name)}
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pagination">
          <span className="muted tabular" style={{ fontSize: '0.86rem' }}>
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => updateFilter('page', pagination.page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateFilter('page', pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
