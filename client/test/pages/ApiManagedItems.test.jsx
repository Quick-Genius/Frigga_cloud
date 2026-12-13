import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import ItemDetail from '../../src/pages/ItemDetail.jsx';
import ItemForm from '../../src/pages/ItemForm.jsx';
import ItemList from '../../src/pages/ItemList.jsx';
import { formatDateShort, formatExpiryLong } from '../../src/utils/dateFormat.js';
import { sourceLabel } from '../../src/utils/assetTypes.js';
import { api } from '../../src/services/api.js';

vi.mock('../../src/services/api.js', () => ({
  TOKEN_STORAGE_KEY: 'expirywatch_token',
  API_BASE_URL: '/api',
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  extractErrorMessage: (err, fallback) => err?.response?.data?.error?.message || fallback,
}));

const apiItem = {
  _id: 'api-1',
  name: 'Payments API key',
  type: 'api_key',
  source: 'api',
  externalId: 'prod-api-key-1',
  status: 'OK',
  criticality: 'high',
  expiresAt: '2027-09-01T00:00:00.000Z',
};

describe('items pushed through the Push API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('labels the source correctly instead of calling everything "Manual entry"', () => {
    expect(sourceLabel('api')).toBe('Pushed via API');
    expect(sourceLabel('auto')).toBe('Auto-checked');
    expect(sourceLabel('manual')).toBe('Manual entry');
    expect(sourceLabel(undefined)).toBe('Manual entry');
  });

  it('detail page explains the item is pipeline-managed and shows its external id', async () => {
    api.get.mockResolvedValue({ data: { item: apiItem, events: [] } });
    render(
      <MemoryRouter initialEntries={['/items/api-1']}>
        <Routes>
          <Route path="/items/:id" element={<ItemDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Payments API key')).toBeInTheDocument();
    expect(screen.getByText(/pushed via api/i)).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/overwritten the next time it is pushed/i);
    expect(screen.getByRole('note')).toHaveTextContent('prod-api-key-1');
    expect(screen.getByText('External ID')).toBeInTheDocument();
    expect(screen.queryByText(/manual entry/i)).not.toBeInTheDocument();
  });

  it('does not show the pipeline notice for manually created items', async () => {
    api.get.mockResolvedValue({
      data: { item: { ...apiItem, source: 'manual', externalId: '' }, events: [] },
    });
    render(
      <MemoryRouter initialEntries={['/items/api-1']}>
        <Routes>
          <Route path="/items/:id" element={<ItemDetail />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Payments API key')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.getByText(/manual entry/i)).toBeInTheDocument();
  });

  it('warns on the edit form that the next push overwrites manual edits', async () => {
    api.get.mockResolvedValue({ data: { item: apiItem } });
    render(
      <MemoryRouter initialEntries={['/items/api-1/edit']}>
        <Routes>
          <Route path="/items/:id/edit" element={<ItemForm />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole('note')).toHaveTextContent(
      /overwritten the next time it is pushed/i
    );
  });

  it('marks API-managed rows in the item list', async () => {
    api.get.mockResolvedValue({
      data: {
        items: [apiItem, { ...apiItem, _id: 'm-1', name: 'Hand made', source: 'manual' }],
        pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
      },
    });
    render(
      <MemoryRouter>
        <ItemList />
      </MemoryRouter>
    );
    await screen.findByText('Payments API key');
    expect(screen.getAllByText('API')).toHaveLength(1);
  });
});

describe('expiry dates are calendar days in UTC, in every timezone', () => {
  const original = process.env.TZ;
  afterAllRestore();

  function afterAllRestore() {
    // vitest globals: restore the process timezone after this block
    afterAll(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });
  }

  it.each(['UTC', 'America/Los_Angeles', 'Pacific/Honolulu', 'Asia/Kolkata', 'Pacific/Auckland'])(
    'a date pushed as 2027-09-01 displays as 2027-09-01 in %s',
    (tz) => {
      process.env.TZ = tz;
      expect(formatDateShort('2027-09-01T00:00:00.000Z')).toBe('2027-09-01');
      expect(formatExpiryLong('2027-09-01T00:00:00.000Z')).toBe('Sep 1, 2027 · 00:00 UTC');
      expect(formatExpiryLong('2026-12-17T20:59:00.000Z')).toBe('Dec 17, 2026 · 20:59 UTC');
    }
  );

  it('handles missing and invalid values', () => {
    expect(formatDateShort(null)).toBe('Pending check');
    expect(formatDateShort('garbage')).toBe('Pending check');
    expect(formatExpiryLong(null)).toBeNull();
  });
});
