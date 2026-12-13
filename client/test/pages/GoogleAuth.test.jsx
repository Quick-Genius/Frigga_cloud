import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GoogleAuthButton from '../../src/components/GoogleAuthButton.jsx';
import SsoCallback from '../../src/pages/SsoCallback.jsx';
import { runProtectCheck } from '@clerk/shared/internal/clerk-js/protectCheckRunner';

const mockSignInSso = vi.fn().mockResolvedValue({ error: null });
const mockSignUpSso = vi.fn().mockResolvedValue({ error: null });
const mockRunProtectCheck = vi.fn().mockResolvedValue({ status: 'resolved' });

const clerkState = {
  clerk: {
    loaded: true,
    client: {},
    setActive: vi.fn(),
    __internal_resolvePendingProtectCheck: vi.fn().mockResolvedValue(undefined),
  },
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

vi.mock('@clerk/shared/internal/clerk-js/protectCheckRunner', () => ({
  runProtectCheck: (...args) => mockRunProtectCheck(...args),
}));

vi.mock('@clerk/react', () => ({
  useClerk: () => clerkState.clerk,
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

describe('GoogleAuthButton & SsoCallback (Clerk Core 3 OAuth)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkState.clerk.__internal_resolvePendingProtectCheck = vi.fn().mockResolvedValue(undefined);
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
    const { unmount } = render(<GoogleAuthButton enabled={true} mode="signIn" />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    await waitFor(() => {
      expect(mockSignInSso).toHaveBeenCalledWith({
        strategy: 'oauth_google',
        redirectCallbackUrl: '/sso-callback?intent=signIn',
        redirectUrl: '/sso-complete',
      });
    });
    unmount();

    render(<GoogleAuthButton enabled={true} mode="signUp" />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    await waitFor(() => {
      expect(mockSignUpSso).toHaveBeenCalledWith({
        strategy: 'oauth_google',
        redirectCallbackUrl: '/sso-callback?intent=signUp',
        redirectUrl: '/sso-complete',
      });
    });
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

    render(<GoogleAuthButton enabled={true} onError={onError} />);
    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith('Google authentication was cancelled.');
    });
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeEnabled();
  });

  it('renders nothing when Clerk is disabled', () => {
    const { container } = render(<GoogleAuthButton enabled={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('resolves post-transfer signUp protectCheck cleanly and finalizes into /sso-complete', async () => {
    clerkState.signIn.isTransferable = true;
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

    render(
      <MemoryRouter initialEntries={['/sso-callback?intent=signIn']}>
        <Routes>
          <Route path="/sso-callback" element={<SsoCallback />} />
          <Route path="/sso-complete" element={<div>SSO Complete Target</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('SSO Complete Target')).toBeInTheDocument();
    expect(runProtectCheck).toBeDefined();
    expect(mockRunProtectCheck).toHaveBeenCalledTimes(1);
    expect(clerkState.signUp.finalize).toHaveBeenCalledTimes(1);
  });

  it('prompts inline when Clerk signUp requires password after Google OAuth', async () => {
    const user = userEvent.setup();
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

    render(
      <MemoryRouter initialEntries={['/sso-callback?intent=signUp']}>
        <Routes>
          <Route path="/sso-callback" element={<SsoCallback />} />
          <Route path="/sso-complete" element={<div>SSO Complete Target</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/finish creating your account/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /complete account/i }));

    expect(await screen.findByText('SSO Complete Target')).toBeInTheDocument();
  });
});
