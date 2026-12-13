import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { clerkClient, verifyToken as verifyClerkToken } from '@clerk/express';
import { User } from '../models/User.js';
import { getEnv } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { emailProvider } from './emailProvider.js';

const SALT_ROUNDS = 10;

export async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function signToken(user) {
  const { jwtSecret, jwtExpiresIn } = getEnv();
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    jwtSecret,
    { expiresIn: jwtExpiresIn }
  );
}

export function verifyToken(token) {
  const { jwtSecret } = getEnv();
  return jwt.verify(token, jwtSecret);
}

export async function findOrProvisionClerkUser(clerkId, clerkApi = clerkClient) {
  const existingByClerk = await User.findOne({ clerkId }).select('-passwordHash');
  if (existingByClerk) {
    return existingByClerk;
  }

  const clerkUser = await clerkApi.users.getUser(clerkId);
  const primaryEmailObj =
    clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId) ||
    clerkUser.emailAddresses?.[0];

  const email = primaryEmailObj?.emailAddress?.trim().toLowerCase();
  if (!email) {
    throw new AppError(401, 'UNAUTHORIZED', 'Clerk user does not have a verified email address');
  }

  const existingByEmail = await User.findOne({ email }).select('-passwordHash');
  if (existingByEmail) {
    existingByEmail.clerkId = clerkId;
    await existingByEmail.save();
    return existingByEmail;
  }

  return User.create({
    clerkId,
    email,
    role: 'member',
    notifications: { email: true, webhook: false },
  });
}

function mapClerkCreateError(err) {
  const clerkErr = err?.errors?.[0];
  const code = clerkErr?.code || '';
  const message = clerkErr?.longMessage || clerkErr?.message || err?.message || 'Signup failed';

  if (code === 'form_identifier_exists') {
    return new AppError(409, 'DUPLICATE_KEY', 'An account with that email already exists');
  }
  return new AppError(400, 'VALIDATION_ERROR', message);
}

export async function registerUser(
  { email, password, webhookUrl = '', notifications },
  clerkApi = null
) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(409, 'DUPLICATE_KEY', 'An account with that email already exists');
  }

  const useClerk = Boolean(clerkApi || getEnv().clerkSecretKey);
  const activeClerk = clerkApi || clerkClient;

  let clerkId;
  let passwordHash = null;

  if (useClerk) {
    try {
      const clerkUser = await activeClerk.users.createUser({
        emailAddress: [normalizedEmail],
        password,
      });
      clerkId = clerkUser.id;
    } catch (err) {
      throw mapClerkCreateError(err);
    }
  } else {
    passwordHash = await hashPassword(password);
  }

  const user = await User.create({
    ...(clerkId ? { clerkId } : {}),
    email: normalizedEmail,
    passwordHash,
    role: 'member',
    webhookUrl,
    ...(notifications ? { notifications } : {}),
  });

  const token = signToken(user);
  return { token, user: user.toJSON() };
}

export async function loginUser({ email, password }, clerkApi = null) {
  const normalizedEmail = email.trim().toLowerCase();
  const useClerk = Boolean(clerkApi || getEnv().clerkSecretKey);
  const activeClerk = clerkApi || clerkClient;

  if (useClerk) {
    const list = await activeClerk.users.getUserList({ emailAddress: [normalizedEmail] });
    const clerkUser = list?.data?.[0] || (Array.isArray(list) ? list[0] : null);

    if (clerkUser) {
      let verified = false;
      try {
        const check = await activeClerk.users.verifyPassword({
          userId: clerkUser.id,
          password,
        });
        verified = Boolean(check?.verified);
      } catch {
        verified = false;
      }

      if (!verified) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      const user = await findOrProvisionClerkUser(clerkUser.id, activeClerk);
      const token = signToken(user);
      return { token, user: user.toJSON() };
    }
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !user.passwordHash) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await comparePassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const token = signToken(user);
  return { token, user: user.toJSON() };
}

export async function exchangeClerkToken(
  clerkToken,
  { verifyFn = verifyClerkToken, clerkApi = clerkClient } = {}
) {
  const { clerkSecretKey } = getEnv();
  if (!clerkSecretKey && verifyFn === verifyClerkToken) {
    throw new AppError(503, 'CLERK_NOT_CONFIGURED', 'Clerk authentication is not configured');
  }

  let payload;
  try {
    payload = await verifyFn(clerkToken, { secretKey: clerkSecretKey });
  } catch {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired Clerk session');
  }

  const clerkId = payload?.sub;
  if (!clerkId) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired Clerk session');
  }

  const user = await findOrProvisionClerkUser(clerkId, clerkApi);
  const token = signToken(user);
  return { token, user: user.toJSON() };
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId).select('-passwordHash');
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  return user.toJSON();
}

export async function updateCurrentUser(userId, updates) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  if (updates.webhookUrl !== undefined) {
    user.webhookUrl = updates.webhookUrl;
  }
  if (updates.notifications) {
    const rawEmailAddress = updates.notifications.emailAddress;
    const nextEmailAddress =
      rawEmailAddress !== undefined
        ? rawEmailAddress === user.email
          ? ''
          : rawEmailAddress
        : (user.notifications.emailAddress ?? '');

    user.notifications = {
      email: updates.notifications.email ?? user.notifications.email,
      emailAddress: nextEmailAddress,
      webhook: updates.notifications.webhook ?? user.notifications.webhook,
      frequency: updates.notifications.frequency ?? user.notifications.frequency ?? 'daily',
      lastDigestSentAt: user.notifications.lastDigestSentAt ?? null,
    };
  }

  await user.save();
  return user.toJSON();
}

export async function sendTestNotificationEmail(
  userId,
  overrideEmail = '',
  provider = emailProvider
) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const normalizedOverride =
    typeof overrideEmail === 'string' ? overrideEmail.trim().toLowerCase() : '';
  const recipient = normalizedOverride || user.notifications?.emailAddress?.trim() || user.email;
  const frequency = user.notifications?.frequency || 'daily';

  try {
    return await provider.sendTest({
      to: recipient,
      accountEmail: user.email,
      frequency,
    });
  } catch (error) {
    throw new AppError(
      502,
      'EMAIL_DELIVERY_FAILED',
      error.message || 'Failed to send test email via Gmail SMTP'
    );
  }
}
