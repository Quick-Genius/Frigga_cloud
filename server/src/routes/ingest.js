import { Router } from 'express';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import { AppError } from '../utils/AppError.js';
import { ingestItems } from '../services/ingestService.js';
import { ingestRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

// POST /v1/ingest/items (proxied as /api/v1/ingest/items) — accept single object or array (max 50)
// Upserts by (owner, externalId); repeated CI runs are idempotent
router.post('/items', apiKeyAuth, ingestRateLimiter, async (req, res, next) => {
  try {
    const body = req.body;
    if (body === undefined || body === null || typeof body !== 'object') {
      throw new AppError(400, 'INVALID_JSON', 'Malformed JSON request body');
    }
    const entries = Array.isArray(body) ? body : [body];
    if (entries.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Batch must include at least 1 item');
    }
    if (entries.length > 50) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Batch size exceeds limit of 50 items');
    }

    const results = await ingestItems(entries, req.user.id);

    // Return 200 with per-item results (partial success)
    res.status(200).json({ results });
  } catch (err) {
    next(err);
  }
});

export default router;
