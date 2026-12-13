import { Router } from 'express';
import crypto from 'node:crypto';
import { hashApiKey } from '../middleware/apiKeyAuth.js';
import { authenticate } from '../middleware/auth.js';
import { rateLimit } from 'express-rate-limit';
import { API_KEY_SCOPES, ApiKey, effectiveScopes } from '../models/ApiKey.js';
import { getKeyUsageSeries } from '../services/apiKeyUsage.js';
import { AppError } from '../utils/AppError.js';

export const MAX_ACTIVE_KEYS = 5;
export const KEY_PREFIX_LENGTH = 12;

const keyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many API key requests, please try again later',
      },
    });
  },
});

const router = Router();

function parseScopes(input) {
  if (input === undefined) return ['ingest'];
  if (!Array.isArray(input) || input.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'scopes must be a non-empty array', [
      {
        path: 'scopes',
        message: `scopes must be a non-empty array of: ${API_KEY_SCOPES.join(', ')}`,
      },
    ]);
  }
  const invalid = input.filter((scope) => !API_KEY_SCOPES.includes(scope));
  if (invalid.length > 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Unknown API key scope', [
      { path: 'scopes', message: `Unknown scope(s). Allowed: ${API_KEY_SCOPES.join(', ')}` },
    ]);
  }
  return [...new Set(input)];
}

function serializeKey(key) {
  return {
    _id: key._id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    scopes: effectiveScopes(key),
    revokedAt: key.revokedAt,
    lastUsedAt: key.lastUsedAt,
    createdAt: key.createdAt,
    stats: {
      requests: key.stats?.requests || 0,
      items: key.stats?.items || 0,
      created: key.stats?.created || 0,
      updated: key.stats?.updated || 0,
      unchanged: key.stats?.unchanged || 0,
      failed: key.stats?.failed || 0,
    },
    lastError: key.lastError?.at ? { message: key.lastError.message, at: key.lastError.at } : null,
  };
}

// POST /v1/api-keys: create a key (JWT auth). Full key returned only once.
router.post('/', authenticate, keyLimiter, async (req, res, next) => {
  try {
    if (!req.body?.name || typeof req.body.name !== 'string' || !req.body.name.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'name is required', [
        { path: 'name', message: 'name is required' },
      ]);
    }
    const trimmedName = req.body.name.trim();
    if (trimmedName.length > 80) {
      throw new AppError(400, 'VALIDATION_ERROR', 'name must be 80 characters or fewer', [
        { path: 'name', message: 'name must be 80 characters or fewer' },
      ]);
    }
    const scopes = parseScopes(req.body.scopes);

    const activeCount = await ApiKey.countDocuments({ user: req.user.id, revokedAt: null });
    if (activeCount >= MAX_ACTIVE_KEYS) {
      throw new AppError(
        409,
        'QUOTA_EXCEEDED',
        `Maximum of ${MAX_ACTIVE_KEYS} active API keys per user. Revoke an unused key first.`
      );
    }

    // Format: "ew_live_" + 32 random bytes, base64url
    const rawKey = `ew_live_${Buffer.from(crypto.randomBytes(32)).toString('base64url')}`;
    const keyHash = hashApiKey(rawKey);

    const apiKey = await ApiKey.create({
      user: req.user.id,
      name: trimmedName,
      keyPrefix: rawKey.slice(0, KEY_PREFIX_LENGTH),
      keyHash,
      scopes,
    });

    res.status(201).json({
      id: apiKey._id.toString(),
      key: rawKey,
      keyPrefix: apiKey.keyPrefix,
      name: apiKey.name,
      scopes: apiKey.scopes,
      status: 'Active',
      createdAt: apiKey.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

// GET /v1/api-keys: list active keys with usage totals (never returns keyHash or raw key)
router.get('/', authenticate, keyLimiter, async (req, res, next) => {
  try {
    const keys = await ApiKey.find({ user: req.user.id, revokedAt: null })
      .select('name keyPrefix scopes revokedAt lastUsedAt createdAt stats lastError')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({
      keys: keys.map(serializeKey),
      note: 'keyPrefix shows the first 12 chars only; the raw key cannot be retrieved after create',
    });
  } catch (err) {
    next(err);
  }
});

// GET /v1/api-keys/:id/usage?days=14: zero-filled daily request/item counts for one key (owner-scoped)
router.get('/:id/usage', authenticate, keyLimiter, async (req, res, next) => {
  try {
    const days = Math.min(90, Math.max(1, Number.parseInt(req.query.days, 10) || 14));
    const apiKey = await ApiKey.findOne({ _id: req.params.id, user: req.user.id }).lean();
    if (!apiKey) {
      throw new AppError(404, 'NOT_FOUND', 'API key not found');
    }
    const series = await getKeyUsageSeries(apiKey._id, days);
    const totals = series.reduce(
      (acc, d) => {
        for (const field of [
          'requests',
          'reads',
          'items',
          'created',
          'updated',
          'unchanged',
          'failed',
        ]) {
          acc[field] += d[field];
        }
        return acc;
      },
      { requests: 0, reads: 0, items: 0, created: 0, updated: 0, unchanged: 0, failed: 0 }
    );
    res.status(200).json({ id: apiKey._id.toString(), days, series, totals });
  } catch (err) {
    next(err);
  }
});

// DELETE /v1/api-keys/:id: revoke (owner-scoped JWT)
router.delete('/:id', authenticate, keyLimiter, async (req, res, next) => {
  try {
    const apiKey = await ApiKey.findOne({ _id: req.params.id, user: req.user.id }).lean();
    if (!apiKey) {
      throw new AppError(404, 'NOT_FOUND', 'API key not found');
    }

    if (!apiKey.revokedAt) {
      await ApiKey.updateOne({ _id: apiKey._id }, { $set: { revokedAt: new Date() } });
    }

    res.status(200).json({
      revoked: true,
      id: apiKey._id.toString(),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
