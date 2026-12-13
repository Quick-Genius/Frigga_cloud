import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import ProtectedRoute from '../../src/components/ProtectedRoute.jsx';
import Login from '../../src/pages/Login.jsx';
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

describe('Login & ProtectedRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('redirects unauthenticated users from protected route to login', () => {
    render(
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
    );

    expect(screen.getByRole('heading', { name: /sign in to expirywatch/i })).toBeInTheDocument();
  });

  it('shows inline error on invalid credentials and redirects on successful login', async () => {
    const user = userEvent.setup();
    api.post
      .mockRejectedValueOnce({
        response: { data: { error: { message: 'Invalid email or password' } } },
      })
      .mockResolvedValueOnce({
        data: {
          token: 'jwt-token-123',
          user: { _id: 'u1', email: 'alice@example.com', role: 'member' },
        },
      });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/items" element={<div>Items Landing</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');

    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Items Landing')).toBeInTheDocument();
    });
    expect(localStorage.getItem('expirywatch_token')).toBe('jwt-token-123');
  });
});
