import { Router } from 'express';
import mongoose from 'mongoose';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import { AppError } from '../utils/AppError.js';
import { MAX_BATCH, ingestItems } from '../services/ingestService.js';
import { recordKeyUsage } from '../services/apiKeyUsage.js';
import { getEnv } from '../config/env.js';
import { ingestRateLimiter, publicIpLimiter } from '../middleware/rateLimit.js';

const router = Router();

function isEmptyObject(value) {
  return !Array.isArray(value) && Object.keys(value).length === 0;
}

// POST /v1/ingest/items (proxied as /api/v1/ingest/items): one item object or an array (max 50).
// Upserts by (owner, externalId); repeated CI runs are idempotent.
//
// Status codes (so `curl --fail` and CI can tell what happened):
//   200  every item succeeded      207  some items failed      422  every item failed
//   400  malformed request         401/403  bad key / missing scope     429  rate limited
router.post(
  '/items',
  publicIpLimiter,
  apiKeyAuth('ingest'),
  ingestRateLimiter,
  async (req, res, next) => {
    try {
      const body = req.body;
      if (body === undefined || body === null || typeof body !== 'object' || isEmptyObject(body)) {
        throw new AppError(
          400,
          'INVALID_JSON',
          'Request body must be a JSON object or an array of up to 50 objects'
        );
      }
      const entries = Array.isArray(body) ? body : [body];
      if (entries.length === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Batch must include at least 1 item');
      }
      if (entries.length > MAX_BATCH) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `Batch size exceeds limit of ${MAX_BATCH} items`
        );
      }

      const { results, summary } = await ingestItems(
        entries,
        new mongoose.Types.ObjectId(req.user.id),
        {
          maxItems: getEnv().maxItemsPerAccount,
        }
      );

      const firstError = results.find((r) => r.result === 'failed');
      await recordKeyUsage(req.apiKey.id, {
        kind: 'ingest',
        summary,
        error: firstError
          ? `${summary.failed} of ${summary.received} failed: ${firstError.error}`
          : null,
      });

      const status = summary.failed === 0 ? 200 : summary.failed === summary.received ? 422 : 207;
      res.status(status).json({ summary, results });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
