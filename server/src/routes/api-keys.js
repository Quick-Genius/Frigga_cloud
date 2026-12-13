import { Router } from 'express';
import crypto from 'node:crypto';
import { hashApiKey } from '../middleware/apiKeyAuth.js';
import { authenticate } from '../middleware/auth.js';
import { rateLimit } from 'express-rate-limit';
import { ApiKey } from '../models/ApiKey.js';
import { AppError } from '../utils/AppError.js';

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

// POST /v1/api-keys — create a key (JWT auth). Full key returned only once.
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

    const activeCount = await ApiKey.countDocuments({ user: req.user.id, revokedAt: null });
    if (activeCount >= 5) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Maximum of 5 active API keys per user');
    }

    // Format: "ew_live_" + 32 random bytes, base64url
    const rawKey = `ew_live_${Buffer.from(crypto.randomBytes(32)).toString('base64url')}`;
    const keyHash = hashApiKey(rawKey);

    const apiKey = await ApiKey.create({
      user: req.user.id,
      name: trimmedName,
      keyPrefix: rawKey.slice(0, 8),
      keyHash,
    });

    res.status(201).json({
      id: apiKey._id.toString(),
      key: rawKey,
      keyPrefix: apiKey.keyPrefix,
      name: apiKey.name,
      status: 'Active',
      createdAt: apiKey.createdAt,
    });
  } catch (err) {
    next(err);
  }
});

// GET /v1/api-keys — list keys (never returns keyHash or raw key)
router.get('/', authenticate, keyLimiter, async (req, res, next) => {
  try {
    const keys = await ApiKey.find({ user: req.user.id, revokedAt: null })
      .select('name keyPrefix revokedAt lastUsedAt createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({
      keys,
      note: 'keyPrefix shows first 8 chars only; raw key cannot be retrieved after create',
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /v1/api-keys/:id — revoke (owner-scoped JWT)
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
