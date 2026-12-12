import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ItemForm from '../../src/pages/ItemForm.jsx';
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

describe('ItemForm page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires hostname for SSL items and submits valid SSL payload', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({
      data: { item: { _id: 'new-1', name: 'Gateway Cert' } },
    });

    render(
      <MemoryRouter initialEntries={['/items/new']}>
        <Routes>
          <Route path="/items/new" element={<ItemForm />} />
          <Route path="/items/:id" element={<div>Item Detail View</div>} />
        </Routes>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/^name$/i), 'Gateway Cert');
    await user.click(screen.getByRole('button', { name: /create item/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Hostname is required for SSL certificate items'
    );

    await user.type(screen.getByLabelText(/hostname/i), 'gateway.example.com');
    await user.click(screen.getByRole('button', { name: /create item/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/items',
        expect.objectContaining({
          name: 'Gateway Cert',
          type: 'ssl',
          hostname: 'gateway.example.com',
          port: 443,
          expiresAt: null,
        })
      );
    });
    expect(screen.getByText('Item Detail View')).toBeInTheDocument();
  });
});
