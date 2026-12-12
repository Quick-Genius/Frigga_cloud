import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ItemList from '../../src/pages/ItemList.jsx';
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

describe('ItemList page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders items, applies server-side filters, and paginates', async () => {
    const user = userEvent.setup();
    api.get.mockResolvedValue({
      data: {
        items: [
          {
            _id: 'item1',
            name: 'Prod API SSL',
            type: 'ssl',
            hostname: 'api.example.com',
            port: 443,
            status: 'Critical',
            criticality: 'high',
            expiresAt: '2026-12-20T00:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 10, total: 15, totalPages: 2 },
      },
    });

    render(
      <MemoryRouter>
        <ItemList />
      </MemoryRouter>
    );

    expect(await screen.findByText('Prod API SSL')).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Critical')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/status/i), 'Critical');
    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/items', {
        params: expect.objectContaining({ status: 'Critical', page: 1 }),
      });
    });

    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith('/items', {
        params: expect.objectContaining({ page: 2 }),
      });
    });
  });
});
