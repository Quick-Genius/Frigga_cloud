import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GoogleAuthButton from '../../src/components/GoogleAuthButton.jsx';

const mockAuthenticateWithRedirect = vi.fn().mockResolvedValue(undefined);

vi.mock('@clerk/react/legacy', () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: {
      authenticateWithRedirect: mockAuthenticateWithRedirect,
    },
  }),
}));

describe('GoogleAuthButton (Clerk headless OAuth)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('triggers Clerk oauth_google redirect on click', async () => {
    const user = userEvent.setup();
    render(<GoogleAuthButton enabled={true} />);

    await user.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(mockAuthenticateWithRedirect).toHaveBeenCalledWith({
        strategy: 'oauth_google',
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/sso-complete',
      });
    });
  });

  it('renders nothing when Clerk is disabled', () => {
    const { container } = render(<GoogleAuthButton enabled={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
