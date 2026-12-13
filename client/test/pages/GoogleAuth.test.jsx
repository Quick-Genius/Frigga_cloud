import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import GoogleAuthButton from '../../src/components/GoogleAuthButton.jsx';
import SsoCallback from '../../src/pages/SsoCallback.jsx';
import SsoComplete from '../../src/pages/SsoComplete.jsx';
import { api } from '../../src/services/api.js';
import { runProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheckRunner';

const mockSignInSso = vi.fn().mockResolvedValue({ error: null });
const mockSignUpSso = vi.fn().mockResolvedValue({ error: null });
const mockGetToken = vi.fn().mockResolvedValue('clerk-session-jwt');
const mockRunProtectCheck = vi.fn().mockResolvedValue({ status: 'resolved' });

const clerkState = {
  clerk: {
    loaded: true,
    session: null,
    client: {},
    setActive: vi.fn(),
    __internal_resolvePendingProtectCheck: vi.fn().mockResolvedValue(undefined),
  },
  isSignedIn: false,
  signIn: {
    status: 'needs_identifier',
    isTransferable: false,
    protectCheck: null,
    sso: mockSignInSso,
    create: vi.fn(),
    finalize: vi.fn(),
    submitProtectCheck: vi.fn(),
  },
  signUp: {
    status: 'missing_requirements',
    isTransferable: false,
    missingFields: [],
    protectCheck: null,
    verifications: { externalAccount: {} },
    sso: mockSignUpSso,
    create: vi.fn(),
    update: vi.fn(),
    finalize: vi.fn(),
    submitProtectCheck: vi.fn(),
  },
};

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

vi.mock('@clerk/shared/internal/clerk-js/protectCheckRunner', () => ({
  runProtectCheck: (...args) => mockRunProtectCheck(...args),
}));

vi.mock('@clerk/react', () => ({
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: clerkState.isSignedIn,
    getToken: mockGetToken,
  }),
  useClerk: () => ({
    ...clerkState.clerk,
    session: clerkState.clerk.session
      ? { ...clerkState.clerk.session, getToken: mockGetToken }
      : { getToken: mockGetToken },
  }),
  useSignIn: () => ({
    fetchStatus: 'idle',
    errors: { global: [] },
    signIn: clerkState.signIn,
  }),
  useSignUp: () => ({
    fetchStatus: 'idle',
    errors: { global: [] },
    signUp: clerkState.signUp,
  }),
}));

function renderWithAuth(ui, initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={ui} />
          <Route path="/items" element={<div>Items Workspace</div>} />
          <Route path="/sso-callback" element={<SsoCallback />} />
          <Route path="/sso-complete" element={<SsoComplete />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('GoogleAuthButton & SsoCallback (Clerk Core 3 OAuth)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    clerkState.isSignedIn = false;
    clerkState.clerk.session = null;
    clerkState.clerk.__internal_resolvePendingProtectCheck = vi.fn().mockResolvedValue(undefined);
    api.post.mockResolvedValue({
      data: {
        token: 'app-jwt-sso',
        user: { _id: 'u1', email: 'google@example.com', role: 'member' },
      },
    });
    clerkState.signIn = {
      status: 'needs_identifier',
      isTransferable: false,
      protectCheck: null,
      sso: mockSignInSso,
      create: vi.fn(),
      finalize: vi.fn(),
      submitProtectCheck: vi.fn(),
    };
    clerkState.signUp = {
      status: 'missing_requirements',
      isTransferable: false,
      missingFields: [],
      protectCheck: null,
      verifications: { externalAccount: {} },
      sso: mockSignUpSso,
      create: vi.fn(),
      update: vi.fn(),
      finalize: vi.fn(),
      submitProtectCheck: vi.fn(),
    };
  });

  it('triggers signIn.sso on login and signUp.sso on register', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithAuth(<GoogleAuthButton enabled={true} mode="signIn" />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    await waitFor(() => {
      expect(mockSignInSso).toHaveBeenCalledWith({
        strategy: 'oauth_google',
        redirectCallbackUrl: '/sso-callback?intent=signIn',
        redirectUrl: '/sso-complete',
      });
    });
    unmount();

    renderWithAuth(<GoogleAuthButton enabled={true} mode="signUp" />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    await waitFor(() => {
      expect(mockSignUpSso).toHaveBeenCalledWith({
        strategy: 'oauth_google',
        redirectCallbackUrl: '/sso-callback?intent=signUp',
        redirectUrl: '/sso-complete',
      });
    });
  });

  it('finishes sign-in automatically into /items if Clerk reports session_exists on button click', async () => {
    const user = userEvent.setup();
    mockSignUpSso.mockResolvedValueOnce({
      error: {
        code: 'session_exists',
        message: "You're already signed in.",
      },
    });

    renderWithAuth(<GoogleAuthButton enabled={true} mode="signUp" />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    expect(await screen.findByText('Items Workspace')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/auth/clerk', { token: 'clerk-session-jwt' });
  });

  it('routes /sso-callback straight through /sso-complete into /items if Clerk session already exists', async () => {
    clerkState.clerk.session = { id: 'sess_existing' };
    clerkState.isSignedIn = true;

    renderWithAuth(null, '/sso-callback?intent=signUp');

    expect(await screen.findByText('Items Workspace')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/auth/clerk', { token: 'clerk-session-jwt' });
  });

  it('surfaces Core 3 ClerkError returned by sso() without hanging', async () => {
    const user = userEvent.setup();
    const onError = vi.fn();
    mockSignInSso.mockResolvedValueOnce({
      error: {
        code: 'oauth_error',
        message: 'Failed',
        longMessage: 'Google authentication was cancelled.',
      },
    });

    renderWithAuth(<GoogleAuthButton enabled={true} onError={onError} />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith('Google authentication was cancelled.');
    });
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  });

  it('renders nothing when Clerk is disabled', () => {
    const { container } = renderWithAuth(<GoogleAuthButton enabled={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('resolves post-transfer signUp protectCheck cleanly and finalizes into /sso-complete', async () => {
    clerkState.signIn.isTransferable = true;
    clerkState.isSignedIn = true;
    clerkState.signUp.create.mockImplementation(async () => {
      clerkState.signUp.status = 'needs_protect_check';
      clerkState.signUp.protectCheck = {
        sdkUrl: 'https://cdn.protect.clerk.com/test.js',
        token: 't1',
      };
      return { error: null };
    });
    mockRunProtectCheck.mockImplementationOnce(async () => {
      clerkState.signUp.protectCheck = null;
      clerkState.signUp.status = 'complete';
      return { status: 'resolved' };
    });
    clerkState.signUp.finalize.mockImplementation(async ({ navigate }) => {
      await navigate();
      return { error: null };
    });

    renderWithAuth(null, '/sso-callback?intent=signIn');

    expect(await screen.findByText('Items Workspace')).toBeInTheDocument();
    expect(runProtectCheck).toBeDefined();
    expect(mockRunProtectCheck).toHaveBeenCalledTimes(1);
    expect(clerkState.signUp.finalize).toHaveBeenCalledTimes(1);
  });

  it('prompts inline when Clerk signUp requires password after Google OAuth', async () => {
    const user = userEvent.setup();
    clerkState.isSignedIn = true;
    clerkState.signUp.id = 'sua_123';
    clerkState.signUp.status = 'missing_requirements';
    clerkState.signUp.missingFields = ['password'];
    clerkState.signUp.update.mockImplementation(async () => {
      clerkState.signUp.status = 'complete';
      return { error: null };
    });
    clerkState.signUp.finalize.mockImplementation(async ({ navigate }) => {
      await navigate();
      return { error: null };
    });

    renderWithAuth(null, '/sso-callback?intent=signUp');

    expect(await screen.findByText(/finish creating your account/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /complete account/i }));

    expect(await screen.findByText('Items Workspace')).toBeInTheDocument();
  });
});
