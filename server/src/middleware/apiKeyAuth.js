import crypto from 'node:crypto';
import { ApiKey } from '../models/ApiKey.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

export function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function safeCompare(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function apiKeyAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  const apiKeyHeader = req.headers['x-api-key'];

  let rawKey = null;
  if (apiKeyHeader && typeof apiKeyHeader === 'string') {
    rawKey = apiKeyHeader.trim();
  } else if (authHeader && authHeader.startsWith('Bearer ')) {
    rawKey = authHeader.slice('Bearer '.length).trim();
  }

  if (!rawKey) {
    throw new AppError(401, 'UNAUTHORIZED', 'API key is required');
  }

  const keyHash = hashApiKey(rawKey);
  const apiKey = await ApiKey.findOne({ keyHash }).lean();

  if (!apiKey || apiKey.revokedAt) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid API key');
  }

  // Verify hash matches (constant-time; lookup already filtered but double-check)
  if (!safeCompare(keyHash, apiKey.keyHash)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid API key');
  }

  const user = await User.findById(apiKey.user).select('-passwordHash').lean();
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid API key');
  }

  req.user = {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    clerkId: user.clerkId || null,
  };
  req.apiKey = {
    id: apiKey._id.toString(),
    keyPrefix: apiKey.keyPrefix,
    lastUsedAt: apiKey.lastUsedAt,
  };

  // Throttle lastUsedAt writes: atomic conditional update once per minute per key
  const lastUsed = apiKey.lastUsedAt ? new Date(apiKey.lastUsedAt).getTime() : 0;
  const now = Date.now();
  if (now - lastUsed > 60_000) {
    const cutoff = new Date(now - 60_000);
    try {
      await ApiKey.updateOne(
        {
          _id: apiKey._id,
          $or: [{ lastUsedAt: null }, { lastUsedAt: { $lte: cutoff } }],
        },
        { $set: { lastUsedAt: new Date(now) } }
      );
    } catch {
      // Non-fatal telemetry update failure should not reject valid ingest traffic
    }
  }

  return next();
}
