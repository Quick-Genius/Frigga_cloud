import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Plus, Trash2, Edit } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const STATUS_OPTIONS = ['OK', 'Expiring soon', 'Critical', 'Expired', 'Unknown'];
const TYPE_OPTIONS = ['ssl', 'domain', 'api_key', 'subscription', 'other'];
const CRITICALITY_OPTIONS = ['low', 'medium', 'high'];

export default function ItemList() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    type: '',
    criticality: '',
    sort: 'expiresAt',
    page: 1,
  });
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
          <h1>Tracked Items</h1>
          <p className="muted" style={{ margin: '0.25rem 0 0' }}>
            Monitor upcoming renewals across certificates, domains, keys, and licenses.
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
            <input
              id="filter-search"
              type="search"
              placeholder="Search name or hostname..."
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
            />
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
            {error}
          </div>
        )}

        {loading ? (
          <p className="muted">Loading items...</p>
        ) : items.length === 0 ? (
          <p className="muted">No matching items found. Try adjusting filters or add a new item.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Criticality</th>
                  <th>Expires</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <Link to={`/items/${item._id}`} style={{ fontWeight: 600 }}>
                        {item.name}
                      </Link>
                      {item.hostname && (
                        <div className="muted" style={{ fontSize: '0.82rem' }}>
                          {item.hostname}:{item.port || 443}
                        </div>
                      )}
                    </td>
                    <td>{item.type}</td>
                    <td>
                      <StatusBadge status={item.status} />
                      {item.lastCheckError && (
                        <div className="muted" style={{ fontSize: '0.78rem', color: '#dc2626' }}>
                          Check failed
                        </div>
                      )}
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{item.criticality}</td>
                    <td>
                      {item.expiresAt
                        ? format(new Date(item.expiresAt), 'yyyy-MM-dd')
                        : 'Pending check'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <Link
                          to={`/items/${item._id}/edit`}
                          className="btn btn-secondary btn-sm"
                          aria-label={`Edit ${item.name}`}
                        >
                          <Edit size={14} />
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(item._id, item.name)}
                          aria-label={`Delete ${item.name}`}
                        >
                          <Trash2 size={14} />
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
          <span className="muted" style={{ fontSize: '0.875rem' }}>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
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
