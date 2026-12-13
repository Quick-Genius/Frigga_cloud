import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { ClerkAvailableContext } from '../../src/context/ClerkBridgeContext.jsx';
import ProtectedRoute from '../../src/components/ProtectedRoute.jsx';
import Login from '../../src/pages/Login.jsx';
import { api } from '../../src/services/api.js';

const clerk = vi.hoisted(() => ({
  signIn: {
    create: vi.fn(),
    prepareSecondFactor: vi.fn(),
    attemptSecondFactor: vi.fn(),
    attemptFirstFactor: vi.fn(),
    sso: vi.fn().mockResolvedValue({ error: null }),
    supportedSecondFactors: [],
  },
  setActive: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock('@clerk/react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  useClerk: () => ({ session: { getToken: clerk.getToken } }),
  useSignIn: () => ({ fetchStatus: 'idle', signIn: clerk.signIn }),
  useSignUp: () => ({ fetchStatus: 'idle', signUp: { sso: vi.fn() } }),
}));

vi.mock('@clerk/react/legacy', () => ({
  useSignIn: () => ({ isLoaded: true, signIn: clerk.signIn, setActive: clerk.setActive }),
}));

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

function renderLogin({ clerkAvailable = true } = {}) {
  return render(
    <ClerkAvailableContext.Provider value={clerkAvailable}>
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/items" element={<div>Items Landing</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </ClerkAvailableContext.Provider>
  );
}

async function fillCredentials(user, password = 'Password123!') {
  await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
  await user.type(screen.getByLabelText(/password/i), password);
  await user.click(screen.getByRole('button', { name: /sign in/i }));
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('redirects unauthenticated users from protected route to login', () => {
    render(
      <ClerkAvailableContext.Provider value={true}>
        <MemoryRouter initialEntries={['/items']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                path="/items"
                element={
                  <ProtectedRoute>
                    <div>Protected Items</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </ClerkAvailableContext.Provider>
    );

    expect(screen.getByRole('heading', { name: /sign in to expirywatch/i })).toBeInTheDocument();
  });
});

describe('Login (Clerk-backed)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clerk.signIn.supportedSecondFactors = [];
    clerk.getToken.mockResolvedValue('clerk-jwt');
    api.post.mockResolvedValue({
      data: {
        token: 'app-jwt-123',
        user: { _id: 'u1', email: 'alice@example.com', role: 'member' },
      },
    });
  });

  it('shows Clerk’s detailed message when credentials are wrong', async () => {
    const user = userEvent.setup();
    clerk.signIn.create.mockRejectedValue({
      errors: [
        {
          code: 'form_password_incorrect',
          message: 'Password is incorrect',
          longMessage: 'Password is incorrect. Try again, or use another method.',
        },
      ],
    });
    renderLogin();

    await fillCredentials(user, 'WrongPass');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password is incorrect. Try again, or use another method.'
    );
    expect(clerk.setActive).not.toHaveBeenCalled();
  });

  it('signs in through Clerk, exchanges the token with our API, and redirects', async () => {
    const user = userEvent.setup();
    clerk.signIn.create.mockResolvedValue({ status: 'complete', createdSessionId: 'sess_1' });
    clerk.setActive.mockResolvedValue(undefined);
    renderLogin();

    await fillCredentials(user);

    await waitFor(() => {
      expect(clerk.signIn.create).toHaveBeenCalledWith({
        identifier: 'alice@example.com',
        password: 'Password123!',
      });
    });
    expect(clerk.setActive).toHaveBeenCalledWith({ session: 'sess_1' });
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/clerk', { token: 'clerk-jwt' });
    });
    expect(await screen.findByText('Items Landing')).toBeInTheDocument();
    expect(localStorage.getItem('expirywatch_token')).toBe('app-jwt-123');
  });

  it('asks for an emailed code when Clerk requires a second factor', async () => {
    const user = userEvent.setup();
    const attempt = {
      status: 'needs_second_factor',
      supportedSecondFactors: [{ strategy: 'email_code', safeIdentifier: 'a***@example.com' }],
      prepareSecondFactor: clerk.signIn.prepareSecondFactor,
      attemptSecondFactor: clerk.signIn.attemptSecondFactor,
    };
    clerk.signIn.create.mockResolvedValue(attempt);
    clerk.signIn.prepareSecondFactor.mockResolvedValue(undefined);
    clerk.signIn.attemptSecondFactor.mockResolvedValue({
      status: 'complete',
      createdSessionId: 'sess_2',
    });
    renderLogin();

    await fillCredentials(user);

    expect(await screen.findByRole('heading', { name: /two-step verification/i })).toBeVisible();
    expect(clerk.signIn.prepareSecondFactor).toHaveBeenCalledWith({ strategy: 'email_code' });

    await user.type(screen.getByLabelText(/verification code/i), '424242');
    await user.click(screen.getByRole('button', { name: /verify/i }));

    await waitFor(() => {
      expect(clerk.signIn.attemptSecondFactor).toHaveBeenCalledWith({
        strategy: 'email_code',
        code: '424242',
      });
    });
    expect(clerk.setActive).toHaveBeenCalledWith({ session: 'sess_2' });
    expect(await screen.findByText('Items Landing')).toBeInTheDocument();
  });

  it('falls back to /auth/login when Clerk reports form_identifier_not_found for local/seeded accounts', async () => {
    const user = userEvent.setup();
    clerk.signIn.create.mockRejectedValue({
      errors: [{ code: 'form_identifier_not_found', message: "Couldn't find your account." }],
    });
    api.post.mockResolvedValue({
      data: {
        token: 'local-jwt-999',
        user: { _id: 'u_demo', email: 'alice@example.com', role: 'admin' },
      },
    });
    renderLogin();

    await fillCredentials(user);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/login', {
        email: 'alice@example.com',
        password: 'Password123!',
      });
    });
    expect(await screen.findByText('Items Landing')).toBeInTheDocument();
    expect(localStorage.getItem('expirywatch_token')).toBe('local-jwt-999');
  });

  it('explains how to configure auth when Clerk is not available', () => {
    renderLogin({ clerkAvailable: false });

    expect(screen.getByText(/authentication isn’t configured/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
  });

  it('redirects already-authenticated users straight into /items', async () => {
    localStorage.setItem('expirywatch_token', 'existing-app-jwt');
    api.get.mockResolvedValueOnce({
      data: { user: { _id: 'u1', email: 'alice@example.com', role: 'member' } },
    });

    renderLogin();

    expect(await screen.findByText('Items Landing')).toBeInTheDocument();
  });
});
