import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import Landing from '../../src/pages/Landing.jsx';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: false,
    getToken: vi.fn().mockResolvedValue(null),
    signOut: vi.fn(),
  }),
  useUser: () => ({ user: null }),
}));

describe('Landing page', () => {
  it('renders hero headline, preview, and auth CTAs', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Landing />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(
      screen.getByRole('heading', { name: /never miss a renewal again/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /get started/i })).toHaveAttribute('href', '/register');
    const signInLinks = screen.getAllByRole('link', { name: /sign in/i });
    expect(signInLinks[0]).toHaveAttribute('href', '/login');
    expect(screen.getByText(/live ssl checks/i)).toBeInTheDocument();
  });
});
