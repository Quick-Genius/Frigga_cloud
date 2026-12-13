import mongoose from 'mongoose';
import { getAuth } from '@clerk/express';
import { getEnv } from '../config/env.js';
import { User } from '../models/User.js';
import { findOrProvisionClerkUser, verifyToken } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

export async function authenticate(req, _res, next) {
  const { clerkSecretKey } = getEnv();

  if (clerkSecretKey) {
    let clerkAuth = null;
    try {
      clerkAuth = getAuth(req);
    } catch {
      clerkAuth = null;
    }

    if (clerkAuth?.userId) {
      const user = await findOrProvisionClerkUser(clerkAuth.userId);
      req.user = {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        clerkId: user.clerkId,
      };
      return next();
    }
  }

  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
  }

  const decoded = verifyToken(token);
  if (!decoded?.sub || !mongoose.Types.ObjectId.isValid(decoded.sub)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
  }

  const user = await User.findById(decoded.sub).select('-passwordHash').lean();
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User account no longer exists');
  }

  req.user = {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
  };
  return next();
}
