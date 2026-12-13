import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Globe,
  KeyRound,
  LayoutGrid,
  Lock,
  Pencil,
  Plus,
  Search,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import AssetTypeIcon from '../components/AssetTypeIcon.jsx';
import Skeleton from '../components/Skeleton.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDateShort, formatRelativeExpiry } from '../utils/dateFormat.js';
import { isApiManaged, statusTone, typeLabel } from '../utils/assetTypes.js';

const STATUS_OPTIONS = ['OK', 'Expiring soon', 'Critical', 'Expired', 'Unknown'];
const CRITICALITY_OPTIONS = ['low', 'medium', 'high'];

const TYPE_FILTERS = [
  { value: '', label: 'All', icon: LayoutGrid },
  { value: 'ssl', label: 'SSL', icon: Lock },
  { value: 'domain', label: 'Domains', icon: Globe },
  { value: 'api_key', label: 'API keys', icon: KeyRound },
  { value: 'subscription', label: 'Subscriptions', icon: CreditCard },
  { value: 'other', label: 'Other', icon: FileText },
];

function capitalize(value = '') {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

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

  const hasFilters = Boolean(
    filters.search.trim() || filters.status || filters.type || filters.criticality
  );

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <span className="eyebrow">Asset inventory</span>
          <h1>Tracked Items</h1>
          <p className="page-subtitle">
            Monitor upcoming renewals across SSL certificates, domains, API keys, and licenses.
          </p>
        </div>
        <Link to="/items/new" className="btn btn-primary">
          <Plus size={17} strokeWidth={2.5} />
          Add Item
        </Link>
      </div>

      <div className="chip-bar" role="group" aria-label="Filter by type">
        {TYPE_FILTERS.map(({ value, label, icon: Icon }) => {
          const active = filters.type === value;
          return (
            <button
              key={value || 'all'}
              type="button"
              className={`chip ${active ? 'active' : ''}`}
              aria-pressed={active}
              onClick={() => updateFilter('type', value)}
            >
              <Icon size={16} />
              {label}
            </button>
          );
        })}
      </div>

      <div className="card card-flush">
        <div className="toolbar">
          <div className="field field-search">
            <label htmlFor="filter-search" className="sr-only">
              Search
            </label>
            <div className="input-icon-wrap">
              <Search size={17} />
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
            <label htmlFor="filter-criticality">Criticality</label>
            <select
              id="filter-criticality"
              value={filters.criticality}
              onChange={(e) => updateFilter('criticality', e.target.value)}
            >
              <option value="">All levels</option>
              {CRITICALITY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {capitalize(c)}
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
          <div className="alert alert-error alert-inset" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="list-skeleton" aria-busy="true">
            <span className="sr-only">Loading items...</span>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="list-skeleton-row">
                <Skeleton width={40} height={40} radius={12} />
                <div className="list-skeleton-text">
                  <Skeleton width="38%" height={14} />
                  <Skeleton width="22%" height={11} />
                </div>
                <Skeleton width={88} height={24} radius={999} />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <ShieldOff size={26} />
            </div>
            <h3>No matching items found</h3>
            <p>
              {hasFilters
                ? 'Try adjusting your search or filter criteria, or add a new asset to monitor.'
                : 'Add your first asset and ExpiryWatch will start watching its expiry date.'}
            </p>
            <Link to="/items/new" className="btn btn-primary">
              <Plus size={17} strokeWidth={2.5} />
              Add Item
            </Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Status</th>
                  <th>Criticality</th>
                  <th>Expires</th>
                  <th className="th-actions">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td className="cell-asset">
                      <div className="asset-cell">
                        <AssetTypeIcon type={item.type} />
                        <div className="asset-cell-text">
                          <Link to={`/items/${item._id}`} className="row-title stretched-link">
                            {item.name}
                          </Link>
                          <span className="row-sub">
                            {isApiManaged(item) && (
                              <>
                                <span className="source-tag" title="Managed by the Push API">
                                  API
                                </span>{' '}
                              </>
                            )}
                            {typeLabel(item.type)}
                            {item.hostname && (
                              <>
                                {' · '}
                                <span className="mono">
                                  {item.hostname}:{item.port || 443}
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="cell-status">
                      <StatusBadge status={item.status} />
                      {item.lastCheckError && <div className="cell-error">Check failed</div>}
                    </td>
                    <td className="cell-criticality">
                      <span className="crit" data-level={item.criticality}>
                        {capitalize(item.criticality)}
                      </span>
                    </td>
                    <td className="cell-expires tabular">
                      <div className="cell-date">{formatDateShort(item.expiresAt)}</div>
                      <div className="cell-relative" data-tone={statusTone(item.status)}>
                        {formatRelativeExpiry(item.expiresAt)}
                      </div>
                    </td>
                    <td className="cell-actions">
                      <div className="row-actions">
                        <Link
                          to={`/items/${item._id}/edit`}
                          className="icon-btn"
                          aria-label={`Edit ${item.name}`}
                          title="Edit"
                        >
                          <Pencil size={15} />
                        </Link>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          onClick={() => handleDelete(item._id, item.name)}
                          aria-label={`Delete ${item.name}`}
                          title="Delete"
                        >
                          <Trash2 size={15} />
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
          <span className="muted tabular">
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
          </span>
          <div className="pagination-buttons">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => updateFilter('page', pagination.page - 1)}
            >
              <ChevronLeft size={15} />
              Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => updateFilter('page', pagination.page + 1)}
            >
              Next
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
