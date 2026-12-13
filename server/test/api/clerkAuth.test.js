import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from '../../src/models/User.js';
import { findOrProvisionClerkUser } from '../../src/services/authService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Clerk User Provisioning', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('provisions a new MongoDB user for a Clerk userId and reuses it on repeat lookups', async () => {
    const mockClerkApi = {
      users: {
        getUser: vi.fn().mockResolvedValue({
          id: 'user_clerk_123',
          primaryEmailAddressId: 'email_1',
          emailAddresses: [{ id: 'email_1', emailAddress: 'ClerkUser@Example.com' }],
        }),
      },
    };

    const created = await findOrProvisionClerkUser('user_clerk_123', mockClerkApi);
    expect(created.clerkId).toBe('user_clerk_123');
    expect(created.email).toBe('clerkuser@example.com');
    expect(created.role).toBe('member');
    expect(mockClerkApi.users.getUser).toHaveBeenCalledTimes(1);

    const repeated = await findOrProvisionClerkUser('user_clerk_123', mockClerkApi);
    expect(repeated._id.toString()).toBe(created._id.toString());
    expect(mockClerkApi.users.getUser).toHaveBeenCalledTimes(1);
  });

  it('links clerkId to an existing MongoDB user sharing the same email', async () => {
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
});
