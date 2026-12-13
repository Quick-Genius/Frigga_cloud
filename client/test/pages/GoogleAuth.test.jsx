import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GoogleAuthButton from '../../src/components/GoogleAuthButton.jsx';
import SsoCallback from '../../src/pages/SsoCallback.jsx';

const mockSso = vi.fn().mockResolvedValue({ error: null });
let capturedCallbackProps = null;

vi.mock('@clerk/react', () => ({
  useSignIn: () => ({
    fetchStatus: 'idle',
    signIn: {
      sso: mockSso,
    },
  }),
  HandleSSOCallback: (props) => {
    capturedCallbackProps = props;
    return <div data-testid="handle-sso-callback" />;
  },
}));

describe('GoogleAuthButton & SsoCallback (Clerk Core 3 OAuth)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedCallbackProps = null;
  });

  it('triggers Clerk Core 3 signIn.sso with oauth_google on click', async () => {
    const user = userEvent.setup();
    render(<GoogleAuthButton enabled={true} />);

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(mockSso).toHaveBeenCalledWith({
        strategy: 'oauth_google',
        redirectCallbackUrl: '/sso-callback',
        redirectUrl: '/sso-complete',
      });
    });
  });

  it('surfaces Core 3 ClerkError returned by signIn.sso without hanging', async () => {
    const user = userEvent.setup();
    const onError = vi.fn();
    mockSso.mockResolvedValueOnce({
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

  it('wires HandleSSOCallback to in-app routes instead of hosted accounts.dev pages', async () => {
    render(
      <MemoryRouter initialEntries={['/sso-callback']}>
        <Routes>
          <Route path="/sso-callback" element={<SsoCallback />} />
          <Route path="/sso-complete" element={<div>SSO Complete Target</div>} />
          <Route path="/login" element={<div>Login Target</div>} />
          <Route path="/register" element={<div>Register Target</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId('handle-sso-callback')).toBeInTheDocument();
    expect(capturedCallbackProps).toBeTruthy();

    act(() => {
      capturedCallbackProps.navigateToApp();
    });
    expect(await screen.findByText('SSO Complete Target')).toBeInTheDocument();
  });
});
