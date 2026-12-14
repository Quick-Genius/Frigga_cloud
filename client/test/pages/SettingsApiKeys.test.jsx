import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsApiKeys from '../../src/pages/SettingsApiKeys.jsx';
import { api } from '../../src/services/api.js';

vi.mock('../../src/services/api.js', () => ({
  TOKEN_STORAGE_KEY: 'expirywatch_token',
  API_BASE_URL: '/api',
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
              keyPrefix: 'ew_live_AbCd',
              scopes: ['ingest'],
              stats: { requests: 0, items: 0, failed: 0 },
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
      expect(api.post).toHaveBeenCalledWith('/v1/api-keys', {
        name: 'CI Production',
        scopes: ['ingest'],
      });
    });

    const modal = await screen.findByRole('dialog');
    expect(modal).toHaveTextContent('ew_live_secretvalue_1234567890');
    expect(modal).toHaveTextContent(/will not be shown again/i);

    await user.click(within(modal).getByRole('button', { name: /copy key/i }));
    expect(writeText).toHaveBeenCalledWith('ew_live_secretvalue_1234567890');
    expect(within(modal).getByRole('button', { name: /copied/i })).toBeInTheDocument();

    // Focus moves into the dialog and Tab cannot escape it
    expect(modal).toContainElement(document.activeElement);
    await user.tab();
    await user.tab();
    await user.tab();
    expect(modal).toContainElement(document.activeElement);

    await user.click(within(modal).getByRole('button', { name: /done/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The button that opened the dialog was disabled mid-request; focus must not fall to <body>
    expect(screen.getByLabelText(/create new api key/i)).toHaveFocus();

    expect(await screen.findByText('CI Production')).toBeInTheDocument();
    expect(screen.getByText('1 / 5 active')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /revoke ci production/i }));
    const revokeModal = await screen.findByRole('dialog');
    expect(revokeModal).toHaveTextContent(/revoke/i);

    await user.click(within(revokeModal).getByRole('button', { name: /revoke key/i }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/v1/api-keys/k1');
    });
    expect(await screen.findByText(/no active api keys/i)).toBeInTheDocument();
  });

  it('lets the user pick permissions and blocks creation with none selected', async () => {
    const user = userEvent.setup();
    api.get.mockResolvedValue({ data: { keys: [] } });
    api.post.mockResolvedValue({
      data: {
        id: 'k2',
        key: 'ew_live_x',
        keyPrefix: 'ew_live_zzzz',
        name: 'Dash',
        status: 'Active',
      },
    });

    render(
      <MemoryRouter>
        <SettingsApiKeys />
      </MemoryRouter>
    );
    await screen.findByText(/no active api keys/i);

    await user.type(screen.getByLabelText(/create new api key/i), 'Dash');
    await user.click(screen.getByRole('checkbox', { name: /push items/i })); // untick the default
    expect(screen.getByRole('button', { name: /create key/i })).toBeDisabled();
    expect(screen.getByText(/choose at least one permission/i)).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /read items/i }));
    await user.click(screen.getByRole('button', { name: /create key/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/v1/api-keys', { name: 'Dash', scopes: ['read'] });
    });
  });

  it('shows per-key stats, last error and a usage chart on demand', async () => {
    const user = userEvent.setup();
    api.get.mockImplementation((url) => {
      if (url === '/v1/api-keys') {
        return Promise.resolve({
          data: {
            keys: [
              {
                _id: 'k1',
                name: 'Nightly CI',
                keyPrefix: 'ew_live_QwEr',
                scopes: ['ingest', 'read'],
                createdAt: '2026-12-01T00:00:00.000Z',
                lastUsedAt: '2026-12-13T01:00:00.000Z',
                stats: { requests: 12, items: 40, failed: 3 },
                lastError: {
                  message: '3 of 4 failed: hostname is required for SSL items',
                  at: '2026-12-13T01:00:00.000Z',
                },
              },
            ],
          },
        });
      }
      return Promise.resolve({
        data: {
          id: 'k1',
          series: Array.from({ length: 14 }, (_, i) => ({
            day: `2026-12-${String(i + 1).padStart(2, '0')}`,
            requests: i === 12 ? 12 : 0,
            reads: 0,
            items: i === 12 ? 40 : 0,
            created: 30,
            updated: 4,
            unchanged: 3,
            failed: i === 12 ? 3 : 0,
          })),
          totals: {
            requests: 12,
            reads: 2,
            items: 40,
            created: 30,
            updated: 4,
            unchanged: 3,
            failed: 3,
          },
        },
      });
    });

    render(
      <MemoryRouter>
        <SettingsApiKeys />
      </MemoryRouter>
    );

    expect(await screen.findByText('Nightly CI')).toBeInTheDocument();
    expect(screen.getByText(/12 requests · 40 items pushed/i)).toBeInTheDocument();
    expect(screen.getByText(/hostname is required for SSL items/i)).toBeInTheDocument();
    expect(screen.getByText('Push')).toBeInTheDocument();
    expect(screen.getByText('Read')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /usage for nightly ci/i }));
    expect(api.get).toHaveBeenCalledWith('/v1/api-keys/k1/usage', { params: { days: 14 } });
    expect(await screen.findByRole('img', { name: /40 in total/i })).toBeInTheDocument();
    expect(screen.getByText(/failed 3/i)).toBeInTheDocument();
  });

  it('builds copy-paste snippets from the real API base URL and fails CI on partial errors', async () => {
    const { buildSnippets, publicApiBase } = await import('../../src/pages/SettingsApiKeys.jsx');

    expect(publicApiBase('/api', 'https://app.example.com')).toBe('https://app.example.com/api');
    expect(publicApiBase('https://api.example.com/', 'https://app.example.com')).toBe(
      'https://api.example.com'
    );

    const snippets = buildSnippets('https://api.example.com');
    expect(snippets.curl).toContain('https://api.example.com/v1/ingest/items');
    expect(snippets.curl).toContain('--fail-with-body');
    expect(snippets.gha).toContain("jq -e '.summary.failed == 0'");
    expect(snippets.read).toContain('/v1/summary');
  });

  it('tests a newly created key inside the modal and verifies pasted keys via GET /v1/verify', async () => {
    const user = userEvent.setup();
    api.get.mockImplementation((url) => {
      if (url === '/v1/api-keys') {
        return Promise.resolve({ data: { keys: [] } });
      }
      if (url === '/v1/verify') {
        return Promise.resolve({
          data: {
            valid: true,
            key: {
              id: 'k3',
              name: 'CI Verify Key',
              keyPrefix: 'ew_live_abcd',
              scopes: ['ingest', 'read'],
            },
            owner: { id: 'u1', itemCount: 4 },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    api.post.mockResolvedValueOnce({
      data: {
        id: 'k3',
        key: 'ew_live_abcd_secret_98765',
        keyPrefix: 'ew_live_abcd',
        name: 'CI Verify Key',
        scopes: ['ingest', 'read'],
      },
    });

    render(
      <MemoryRouter>
        <SettingsApiKeys />
      </MemoryRouter>
    );

    expect(await screen.findByText(/no active api keys/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/create new api key/i), 'CI Verify Key');
    await user.click(screen.getByRole('button', { name: /create key/i }));

    const modal = await screen.findByRole('dialog');
    await user.click(within(modal).getByRole('button', { name: /test this key/i }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/v1/verify', {
        skipAuth: true,
        headers: { Authorization: 'Bearer ew_live_abcd_secret_98765' },
      });
    });
    expect(
      await within(modal).findByText(
        /valid key "CI Verify Key".*Push & Read access.*4 items in scope/i
      )
    ).toBeInTheDocument();

    await user.click(within(modal).getByRole('button', { name: /done/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /test a key/i }));
    const verifyInput = screen.getByLabelText(/verify an.*api key/i);
    await user.type(verifyInput, 'sk-live-external-third-party-key');
    await user.click(screen.getByRole('button', { name: /verify key/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      /only expirywatch keys starting with ew_live_/i
    );

    await user.clear(verifyInput);
    await user.type(verifyInput, 'ew_live_revoked_key');

    api.get.mockRejectedValueOnce({
      response: { data: { error: { message: 'Invalid API key' } } },
    });
    await user.click(screen.getByRole('button', { name: /verify key/i }));

    expect(await screen.findByRole('status')).toHaveTextContent('Invalid API key');
  });
});
