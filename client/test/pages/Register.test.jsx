import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { ClerkAvailableContext } from '../../src/context/ClerkBridgeContext.jsx';
import Register from '../../src/pages/Register.jsx';
import { api } from '../../src/services/api.js';

const clerk = vi.hoisted(() => ({
  signUp: {
    create: vi.fn(),
    prepareEmailAddressVerification: vi.fn(),
    attemptEmailAddressVerification: vi.fn(),
  },
  signIn: { sso: vi.fn().mockResolvedValue({ error: null }) },
  setActive: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock('@clerk/react', () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
  useClerk: () => ({ session: { getToken: clerk.getToken } }),
  useSignIn: () => ({ fetchStatus: 'idle', signIn: clerk.signIn }),
  useSignUp: () => ({
    fetchStatus: 'idle',
    signUp: { ...clerk.signUp, sso: vi.fn().mockResolvedValue({ error: null }) },
  }),
}));

vi.mock('@clerk/react/legacy', () => ({
  useSignUp: () => ({ isLoaded: true, signUp: clerk.signUp, setActive: clerk.setActive }),
  useSignIn: () => ({ isLoaded: true, signIn: clerk.signIn }),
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

function renderRegister() {
  return render(
    <ClerkAvailableContext.Provider value={true}>
      <MemoryRouter initialEntries={['/register']}>
        <AuthProvider>
          <Routes>
            <Route path="/register" element={<Register />} />
            <Route path="/items" element={<div>Items Landing</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </ClerkAvailableContext.Provider>
  );
}

describe('Register (Clerk-backed)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clerk.getToken.mockResolvedValue('clerk-jwt');
    api.post.mockResolvedValue({
      data: { token: 'app-jwt-456', user: { _id: 'u2', email: 'new@example.com', role: 'member' } },
    });
  });

  it('validates password length before calling Clerk', async () => {
    const user = userEvent.setup();
    renderRegister();

    await user.type(screen.getByLabelText(/email/i), 'new@example.com');
    await user.type(screen.getByLabelText(/password/i), 'short');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must be at least 8 characters'
    );
    expect(clerk.signUp.create).not.toHaveBeenCalled();
  });

  it('creates the account in Clerk, verifies the emailed code, then signs in to the app', async () => {
    const user = userEvent.setup();
    clerk.signUp.create.mockResolvedValue({
      status: 'missing_requirements',
      unverifiedFields: ['email_address'],
    });
    clerk.signUp.prepareEmailAddressVerification.mockResolvedValue(undefined);
    clerk.signUp.attemptEmailAddressVerification.mockResolvedValue({
      status: 'complete',
      createdSessionId: 'sess_new',
    });
    clerk.setActive.mockResolvedValue(undefined);
    renderRegister();

    await user.type(screen.getByLabelText(/email/i), 'new@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: /check your email/i })).toBeVisible();
    expect(clerk.signUp.create).toHaveBeenCalledWith({
      emailAddress: 'new@example.com',
      password: 'StrongPass123!',
    });
    expect(clerk.signUp.prepareEmailAddressVerification).toHaveBeenCalledWith({
      strategy: 'email_code',
    });

    await user.type(screen.getByLabelText(/verification code/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify and continue/i }));

    await waitFor(() => {
      expect(clerk.signUp.attemptEmailAddressVerification).toHaveBeenCalledWith({ code: '123456' });
    });
    expect(clerk.setActive).toHaveBeenCalledWith({ session: 'sess_new' });
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/clerk', { token: 'clerk-jwt' });
    });
    expect(await screen.findByText('Items Landing')).toBeInTheDocument();
    expect(localStorage.getItem('expirywatch_token')).toBe('app-jwt-456');
  });

  it('redirects already-authenticated users straight into /items', async () => {
    localStorage.setItem('expirywatch_token', 'existing-app-jwt');
    api.get.mockResolvedValueOnce({
      data: { user: { _id: 'u2', email: 'new@example.com', role: 'member' } },
    });

    renderRegister();

    expect(await screen.findByText('Items Landing')).toBeInTheDocument();
  });
});
