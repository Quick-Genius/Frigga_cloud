import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from '../../src/models/User.js';
import {
  exchangeClerkToken,
  findOrProvisionClerkUser,
  loginUser,
  registerUser,
} from '../../src/services/authService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Clerk Backend Auth Provider', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('registers a user in Clerk via backend SDK and stores clerkId in MongoDB', async () => {
    const mockClerkApi = {
      users: {
        createUser: vi.fn().mockResolvedValue({
          id: 'user_clerk_reg_1',
        }),
      },
    };

    const result = await registerUser(
      { email: 'NewClerk@Example.com', password: 'StrongPassword123!' },
      mockClerkApi
    );

    expect(mockClerkApi.users.createUser).toHaveBeenCalledWith({
      emailAddress: ['newclerk@example.com'],
      password: 'StrongPassword123!',
    });
    expect(result.token).toBeTypeOf('string');
    expect(result.user.clerkId).toBe('user_clerk_reg_1');
    expect(result.user.email).toBe('newclerk@example.com');

    const dbUser = await User.findById(result.user._id).lean();
    expect(dbUser.passwordHash).toBeNull();
  });

  it('authenticates credentials against Clerk verifyPassword and rejects wrong passwords', async () => {
    const mockClerkApi = {
      users: {
        getUserList: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'user_clerk_login_1',
              primaryEmailAddressId: 'em_1',
              emailAddresses: [{ id: 'em_1', emailAddress: 'login@example.com' }],
            },
          ],
        }),
        getUser: vi.fn().mockResolvedValue({
          id: 'user_clerk_login_1',
          primaryEmailAddressId: 'em_1',
          emailAddresses: [{ id: 'em_1', emailAddress: 'login@example.com' }],
        }),
        verifyPassword: vi
          .fn()
          .mockResolvedValueOnce({ verified: true })
          .mockRejectedValueOnce(new Error('Invalid password')),
      },
    };

    const ok = await loginUser(
      { email: 'login@example.com', password: 'CorrectPassword123!' },
      mockClerkApi
    );
    expect(ok.token).toBeTypeOf('string');
    expect(ok.user.clerkId).toBe('user_clerk_login_1');

    await expect(
      loginUser({ email: 'login@example.com', password: 'WrongPassword' }, mockClerkApi)
    ).rejects.toThrow(/Invalid email or password/i);
  });

  it('provisions and links existing MongoDB users by email for Clerk userIds', async () => {
    const existing = await User.create({
      email: 'existing@example.com',
      role: 'admin',
    });

    const mockClerkApi = {
      users: {
        getUser: vi.fn().mockResolvedValue({
          id: 'user_clerk_456',
          primaryEmailAddressId: 'email_2',
          emailAddresses: [{ id: 'email_2', emailAddress: 'existing@example.com' }],
        }),
      },
    };

    const linked = await findOrProvisionClerkUser('user_clerk_456', mockClerkApi);
    expect(linked._id.toString()).toBe(existing._id.toString());
    expect(linked.clerkId).toBe('user_clerk_456');
    expect(linked.role).toBe('admin');
  });

  it('exchanges a verified Clerk OAuth session token for an ExpiryWatch JWT', async () => {
    const mockVerifyFn = vi.fn().mockResolvedValue({ sub: 'user_oauth_google_1' });
    const mockClerkApi = {
      users: {
        getUser: vi.fn().mockResolvedValue({
          id: 'user_oauth_google_1',
          primaryEmailAddressId: 'em_g1',
          emailAddresses: [{ id: 'em_g1', emailAddress: 'googleuser@gmail.com' }],
        }),
      },
    };

    const result = await exchangeClerkToken('clerk-oauth-jwt', {
      verifyFn: mockVerifyFn,
      clerkApi: mockClerkApi,
    });

    expect(result.token).toBeTypeOf('string');
    expect(result.user.email).toBe('googleuser@gmail.com');
    expect(result.user.clerkId).toBe('user_oauth_google_1');
  });
});
