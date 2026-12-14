import crypto from 'node:crypto';
import { ApiKey, effectiveScopes } from '../models/ApiKey.js';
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

function extractRawKey(req) {
  const apiKeyHeader = req.headers['x-api-key'];
  if (apiKeyHeader && typeof apiKeyHeader === 'string') {
    return apiKeyHeader.trim();
  }
  // RFC 7235: the auth scheme is case-insensitive ("Bearer", "bearer", "BEARER").
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  return match ? match[1].trim() : null;
}

/**
 * Authenticates a request with an `ew_live_` API key and requires `scope` ("ingest" or "read").
 * 401 = unknown/revoked key. 403 = valid key that was not granted this scope.
 */
export function apiKeyAuth(scope) {
  return async function apiKeyAuthMiddleware(req, _res, next) {
    const rawKey = extractRawKey(req);
    if (!rawKey) {
      throw new AppError(401, 'UNAUTHORIZED', 'API key is required');
    }

    const keyHash = hashApiKey(rawKey);
    const apiKey = await ApiKey.findOne({ keyHash }).lean();

    if (!apiKey || apiKey.revokedAt || !safeCompare(keyHash, apiKey.keyHash)) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid API key');
    }

    const scopes = effectiveScopes(apiKey);
    if (scope && !scopes.includes(scope)) {
      throw new AppError(
        403,
        'FORBIDDEN',
        `This API key does not have the "${scope}" scope. Create a key with that scope in Settings → API Keys.`
      );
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
      name: apiKey.name,
      keyPrefix: apiKey.keyPrefix,
      scopes,
    };

    return next();
  };
}
