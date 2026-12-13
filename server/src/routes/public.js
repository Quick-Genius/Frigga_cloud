import { Router } from 'express';
import mongoose from 'mongoose';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import { publicIpLimiter, readRateLimiter } from '../middleware/rateLimit.js';
import { recordKeyUsage } from '../services/apiKeyUsage.js';
import {
  listItemsForKey,
  publicItemsQuerySchema,
  summaryForKey,
} from '../services/publicApiService.js';

const router = Router();

// Read API for integrations (dashboards, Terraform checks, Slack bots, uptime monitors).
// Requires a key with the "read" scope. A key can only ever see its owner's items.
router.get(
  '/items',
  publicIpLimiter,
  apiKeyAuth('read'),
  readRateLimiter,
  async (req, res, next) => {
    try {
      const query = publicItemsQuerySchema.parse(req.query);
      const body = await listItemsForKey(query, new mongoose.Types.ObjectId(req.user.id));
      await recordKeyUsage(req.apiKey.id, { kind: 'read' });
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/summary',
  publicIpLimiter,
  apiKeyAuth('read'),
  readRateLimiter,
  async (req, res, next) => {
    try {
      const body = await summaryForKey(new mongoose.Types.ObjectId(req.user.id));
      await recordKeyUsage(req.apiKey.id, { kind: 'read' });
      res.status(200).json(body);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
