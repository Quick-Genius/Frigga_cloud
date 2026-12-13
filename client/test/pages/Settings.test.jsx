import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import Settings from '../../src/pages/Settings.jsx';
import { api } from '../../src/services/api.js';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: true,
    getToken: vi.fn().mockResolvedValue('clerk-jwt-123'),
    signOut: vi.fn(),
  }),
  useUser: () => ({
    user: { primaryEmailAddress: { emailAddress: 'owner@example.com' } },
  }),
}));

vi.mock('../../src/services/api.js', () => ({
  TOKEN_STORAGE_KEY: 'expirywatch_token',
  setTokenGetter: vi.fn(),
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  extractErrorMessage: (err, fallback) => err?.response?.data?.error?.message || fallback,
}));

describe('Settings page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({
      data: {
        user: {
          _id: 'u1',
          email: 'owner@example.com',
          role: 'member',
          webhookUrl: '',
          notifications: { email: true, webhook: false },
        },
      },
    });
  });

  it('updates webhook URL and notification preferences via PATCH /auth/me', async () => {
    const user = userEvent.setup();
    api.patch.mockResolvedValue({
      data: {
        user: {
          _id: 'u1',
          email: 'owner@example.com',
          role: 'member',
          webhookUrl: 'https://hooks.slack.com/services/T1/B2/X3',
          notifications: { email: true, webhook: true },
        },
      },
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <Settings />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/owner@example.com/i)).toBeInTheDocument();

    await user.click(screen.getByLabelText(/enable webhook notifications/i));
    await user.type(
      screen.getByLabelText(/slack \/ discord webhook url/i),
      'https://hooks.slack.com/services/T1/B2/X3'
    );
    await user.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/auth/me', {
        webhookUrl: 'https://hooks.slack.com/services/T1/B2/X3',
        notifications: { email: true, webhook: true },
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Notification preferences saved.');
  });
});
