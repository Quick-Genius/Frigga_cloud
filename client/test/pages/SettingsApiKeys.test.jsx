import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsApiKeys from '../../src/pages/SettingsApiKeys.jsx';
import { api } from '../../src/services/api.js';

vi.mock('../../src/services/api.js', () => ({
  TOKEN_STORAGE_KEY: 'expirywatch_token',
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  extractErrorMessage: (err, fallback) => err?.response?.data?.error?.message || fallback,
}));

describe('SettingsApiKeys page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows loading state, empty state, and API error alert cleanly', async () => {
    api.get.mockRejectedValueOnce({
      response: { data: { error: { message: 'Could not reach server' } } },
    });

    render(
      <MemoryRouter>
        <SettingsApiKeys />
      </MemoryRouter>
    );

    expect(screen.getByText(/loading api keys/i)).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach server');

    api.get.mockResolvedValueOnce({ data: { keys: [] } });
    render(
      <MemoryRouter>
        <SettingsApiKeys />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no active api keys/i)).toBeInTheDocument();
  });

  it('creates an API key, shows the one-time key modal with copy + warning, and confirms revoke', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    api.get
      .mockResolvedValueOnce({ data: { keys: [] } })
      .mockResolvedValueOnce({
        data: {
          keys: [
            {
              _id: 'k1',
              name: 'CI Production',
              keyPrefix: 'ew_live_',
              createdAt: '2026-12-13T10:00:00.000Z',
              lastUsedAt: null,
              revokedAt: null,
            },
          ],
        },
      })
      .mockResolvedValueOnce({ data: { keys: [] } });

    api.post.mockResolvedValueOnce({
      data: {
        id: 'k1',
        key: 'ew_live_secretvalue_1234567890',
        keyPrefix: 'ew_live_',
        name: 'CI Production',
        status: 'Active',
      },
    });
    api.delete.mockResolvedValueOnce({ data: { revoked: true, id: 'k1' } });

    render(
      <MemoryRouter>
        <SettingsApiKeys />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no active api keys/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/create new api key/i), 'CI Production');
    await user.click(screen.getByRole('button', { name: /create key/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/v1/api-keys', { name: 'CI Production' });
    });

    const modal = await screen.findByRole('dialog');
    expect(modal).toHaveTextContent('ew_live_secretvalue_1234567890');
    expect(modal).toHaveTextContent(/will not be shown again/i);

    await user.click(within(modal).getByRole('button', { name: /copy key/i }));
    expect(writeText).toHaveBeenCalledWith('ew_live_secretvalue_1234567890');
    expect(within(modal).getByRole('button', { name: /copied/i })).toBeInTheDocument();

    await user.click(within(modal).getByRole('button', { name: /done/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    expect(await screen.findByText('CI Production')).toBeInTheDocument();
    expect(screen.getByText('1 / 5 active')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /revoke/i }));
    const revokeModal = await screen.findByRole('dialog');
    expect(revokeModal).toHaveTextContent(/revoke/i);

    await user.click(within(revokeModal).getByRole('button', { name: /revoke key/i }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/v1/api-keys/k1');
    });
    expect(await screen.findByText(/no active api keys/i)).toBeInTheDocument();
  });
});
