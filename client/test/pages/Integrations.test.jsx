import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { ClerkAvailableContext } from '../../src/context/ClerkBridgeContext.jsx';
import Navbar from '../../src/components/Navbar.jsx';
import Integrations from '../../src/pages/Integrations.jsx';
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

describe('Integrations page & navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders active Push via API card and disabled coming-soon cloud cards', () => {
    render(
      <MemoryRouter>
        <Integrations />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /integrations/i })).toBeInTheDocument();
    expect(screen.getByText('Push via API')).toBeInTheDocument();
    expect(screen.getByText('Available now')).toBeInTheDocument();

    const manageLink = screen.getByRole('link', { name: /manage api keys/i });
    expect(manageLink).toHaveAttribute('href', '/settings/api-keys');

    expect(screen.getByText('Amazon Web Services (AWS)')).toBeInTheDocument();
    expect(screen.getByText('Google Cloud (GCP)')).toBeInTheDocument();
    expect(screen.getByText('Microsoft Azure')).toBeInTheDocument();

    const connectButtons = screen.getAllByRole('button', { name: 'Connect' });
    expect(connectButtons).toHaveLength(3);
    connectButtons.forEach((btn) => expect(btn).toBeDisabled());
  });

  it('exposes Integrations nav link and API keys user menu link when authenticated', async () => {
    const user = userEvent.setup();
    localStorage.setItem('expirywatch_token', 'jwt-123');
    api.get.mockResolvedValue({
      data: {
        user: {
          _id: 'u1',
          email: 'owner@example.com',
          role: 'member',
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ClerkAvailableContext.Provider value={false}>
          <AuthProvider>
            <Navbar />
          </AuthProvider>
        </ClerkAvailableContext.Provider>
      </MemoryRouter>
    );

    const integrationsLinks = await screen.findAllByRole('link', { name: /integrations/i });
    expect(integrationsLinks[0]).toHaveAttribute('href', '/integrations');

    await user.click(screen.getByRole('button', { name: /account menu/i }));
    const apiKeysMenuItem = screen.getByRole('menuitem', { name: /api keys/i });
    expect(apiKeysMenuItem).toHaveAttribute('href', '/settings/api-keys');
  });
});
