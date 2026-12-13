import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import ProtectedRoute from '../../src/components/ProtectedRoute.jsx';
import Login from '../../src/pages/Login.jsx';

const clerkState = {
  isLoaded: true,
  isSignedIn: false,
  getToken: vi.fn().mockResolvedValue(null),
  signOut: vi.fn().mockResolvedValue(undefined),
  user: null,
};

vi.mock('@clerk/clerk-react', () => ({
  SignIn: () => <div data-testid="clerk-sign-in">Clerk SignIn Widget</div>,
  useAuth: () => clerkState,
  useUser: () => ({ user: clerkState.user }),
}));

describe('Clerk Login & ProtectedRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkState.isLoaded = true;
    clerkState.isSignedIn = false;
    clerkState.user = null;
  });

  it('redirects unauthenticated users from protected route to Clerk login', () => {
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

    expect(screen.getByTestId('clerk-sign-in')).toBeInTheDocument();
  });

  it('renders protected content when signed in via Clerk', () => {
    clerkState.isSignedIn = true;
    clerkState.user = {
      primaryEmailAddress: { emailAddress: 'alice@example.com' },
    };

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

    expect(screen.getByText('Protected Items')).toBeInTheDocument();
  });
});
