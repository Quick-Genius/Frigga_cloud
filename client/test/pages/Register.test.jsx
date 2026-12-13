import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Register from '../../src/pages/Register.jsx';

vi.mock('@clerk/clerk-react', () => ({
  SignUp: (props) => (
    <div data-testid="clerk-sign-up" data-path={props.path}>
      Clerk SignUp Widget
    </div>
  ),
}));

describe('Clerk Register page', () => {
  it('renders Clerk SignUp without Slack/Discord webhook URL field', () => {
    render(
      <MemoryRouter initialEntries={['/register']}>
        <Register />
      </MemoryRouter>
    );

    const widget = screen.getByTestId('clerk-sign-up');
    expect(widget).toBeInTheDocument();
    expect(widget).toHaveAttribute('data-path', '/register');
    expect(screen.queryByLabelText(/webhook/i)).not.toBeInTheDocument();
  });
});
