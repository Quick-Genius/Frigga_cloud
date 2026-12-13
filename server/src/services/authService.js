import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { clerkClient } from '@clerk/express';
import { User } from '../models/User.js';
import { getEnv } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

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

export async function registerUser({ email, password, webhookUrl = '', notifications }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(409, 'DUPLICATE_KEY', 'An account with that email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    email: normalizedEmail,
    passwordHash,
    role: 'member',
    webhookUrl,
    ...(notifications ? { notifications } : {}),
  });

  const token = signToken(user);
  return { token, user: user.toJSON() };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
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
    user.notifications = {
      email: updates.notifications.email ?? user.notifications.email,
      webhook: updates.notifications.webhook ?? user.notifications.webhook,
    };
  }

  await user.save();
  return user.toJSON();
}
