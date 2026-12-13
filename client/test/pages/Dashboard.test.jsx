import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from '../../src/pages/Dashboard.jsx';
import { api } from '../../src/services/api.js';

vi.mock('../../src/services/api.js', () => ({
  TOKEN_STORAGE_KEY: 'expirywatch_token',
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  extractErrorMessage: (err, fallback) => err?.response?.data?.error?.message || fallback,
}));

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders status counts, needs-attention items, and grouped expiries', async () => {
    api.get.mockResolvedValue({
      data: {
        counts: {
          total: 5,
          Expired: 1,
          Critical: 2,
          'Expiring soon': 1,
          OK: 1,
          Unknown: 0,
        },
        needsAttention: [
          {
            _id: 'i1',
            name: 'Expired API Key',
            type: 'api_key',
            status: 'Expired',
            expiresAt: '2026-12-01T00:00:00.000Z',
          },
        ],
        upcomingGroups: {
          overdue: [
            {
              _id: 'i1',
              name: 'Expired API Key',
              type: 'api_key',
              expiresAt: '2026-12-01T00:00:00.000Z',
            },
          ],
          thisWeek: [],
          next30Days: [],
          later: [],
          unknown: [],
        },
      },
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /expiry dashboard/i })).toBeInTheDocument();
    expect(screen.getByText('Total Tracked')).toBeInTheDocument();
    expect(screen.getAllByText('Expired API Key').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Due Within 7 Days')).toBeInTheDocument();
  });

  it('shows quick-start onboarding instead of empty healthy state when total is 0', async () => {
    api.get.mockResolvedValue({
      data: {
        counts: {
          total: 0,
          Expired: 0,
          Critical: 0,
          'Expiring soon': 0,
          OK: 0,
          Unknown: 0,
        },
        needsAttention: [],
        upcomingGroups: {
          overdue: [],
          thisWeek: [],
          next30Days: [],
          later: [],
          unknown: [],
        },
      },
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no assets tracked yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/everything looks healthy/i)).not.toBeInTheDocument();
    const firstItemLinks = screen.getAllByRole('link', { name: /add your first item/i });
    expect(firstItemLinks[0]).toHaveAttribute('href', '/items/new');
    expect(screen.getByRole('link', { name: /manage api keys/i })).toHaveAttribute(
      'href',
      '/settings/api-keys'
    );
  });
});
