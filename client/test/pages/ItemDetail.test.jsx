import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ItemDetail from '../../src/pages/ItemDetail.jsx';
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

describe('ItemDetail page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays item details, event history, and triggers Check now for SSL items', async () => {
    const user = userEvent.setup();
    api.get
      .mockResolvedValueOnce({
        data: {
          item: {
            _id: 'ssl-1',
            name: 'Gateway TLS',
            type: 'ssl',
            hostname: 'gateway.example.com',
            port: 443,
            criticality: 'high',
            source: 'auto',
            status: 'Unknown',
            expiresAt: null,
          },
          events: [
            {
              _id: 'ev1',
              eventType: 'created',
              previousStatus: null,
              newStatus: 'Unknown',
              createdAt: '2026-12-12T10:00:00.000Z',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          item: {
            _id: 'ssl-1',
            name: 'Gateway TLS',
            type: 'ssl',
            hostname: 'gateway.example.com',
            port: 443,
            criticality: 'high',
            source: 'auto',
            status: 'OK',
            expiresAt: '2027-06-01T00:00:00.000Z',
          },
          events: [
            {
              _id: 'ev2',
              eventType: 'checked',
              previousStatus: 'Unknown',
              newStatus: 'OK',
              createdAt: '2026-12-12T10:01:00.000Z',
            },
          ],
        },
      });

    api.post.mockResolvedValue({
      data: {
        item: { _id: 'ssl-1', status: 'OK' },
        check: { ok: true },
      },
    });

    render(
      <MemoryRouter initialEntries={['/items/ssl-1']}>
        <Routes>
          <Route path="/items/:id" element={<ItemDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Gateway TLS')).toBeInTheDocument();
    expect(screen.getByText('created')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /check now/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/items/ssl-1/check-now');
    });
    expect(await screen.findByRole('status')).toHaveTextContent(
      'SSL certificate checked and updated successfully.'
    );
    expect(screen.getByText('checked')).toBeInTheDocument();
  });
});
