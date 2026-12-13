import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import Settings from '../../src/pages/Settings.jsx';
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

describe('Settings page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('expirywatch_token', 'jwt-123');
    api.get.mockResolvedValue({
      data: {
        user: {
          _id: 'u1',
          email: 'owner@example.com',
          role: 'member',
          webhookUrl: '',
          notifications: { email: true, webhook: false, frequency: 'daily' },
        },
      },
    });
  });

  it('shows Slack/Discord as coming soon and saves email & frequency via PATCH /auth/me', async () => {
    const user = userEvent.setup();
    const patchPayload = {
      _id: 'u1',
      email: 'owner@example.com',
      role: 'member',
      webhookUrl: '',
      notifications: { email: true, emailAddress: '', webhook: false, frequency: 'weekly' },
    };
    api.patch.mockResolvedValue({ data: { user: patchPayload } });

    render(
      <MemoryRouter>
        <AuthProvider>
          <Settings />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/owner@example.com/i)).toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(screen.getByText('Slack / Discord Webhook')).toBeInTheDocument();
    expect(screen.queryByLabelText(/new notification delivery email/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /weekly/i }));
    await user.click(screen.getByRole('button', { name: /save preferences/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/auth/me', {
        notifications: { email: true, emailAddress: '', webhook: false, frequency: 'weekly' },
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Notification preferences saved.');
  });

  it('asks before revealing the delivery email input, saves the new email, and sends a test mail to it', async () => {
    const user = userEvent.setup();
    api.patch.mockResolvedValue({
      data: {
        user: {
          _id: 'u1',
          email: 'owner@example.com',
          role: 'member',
          webhookUrl: '',
          notifications: {
            email: true,
            emailAddress: 'oncall@company.com',
            webhook: false,
            frequency: 'daily',
          },
        },
      },
    });
    api.post.mockResolvedValue({
      data: { sent: true, id: 'email_123', to: 'oncall@company.com' },
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <Settings />
        </AuthProvider>
      </MemoryRouter>
    );

    await screen.findByText(/owner@example\.com/i);
    expect(screen.queryByLabelText(/new notification delivery email/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /change email/i }));
    expect(screen.getByText(/change notification delivery email\?/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/new notification delivery email/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /yes, change email/i }));
    const emailInput = screen.getByLabelText(/new notification delivery email/i);
    await user.clear(emailInput);
    await user.type(emailInput, 'oncall@company.com');
    await user.click(screen.getByRole('button', { name: /^set email$/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/auth/me', {
        notifications: {
          email: true,
          emailAddress: 'oncall@company.com',
          webhook: false,
          frequency: 'daily',
        },
      });
    });
    expect(screen.queryByLabelText(/new notification delivery email/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /send test email/i }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/me/test-email', {
        email: 'oncall@company.com',
      });
    });
    expect(await screen.findByText(/test email sent to oncall@company\.com/i)).toBeInTheDocument();
  });
});
