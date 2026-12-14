import { Router } from 'express';
import mongoose from 'mongoose';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import { readRateLimiter, publicIpLimiter } from '../middleware/rateLimit.js';
import { Item } from '../models/Item.js';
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

router.get('/verify', publicIpLimiter, apiKeyAuth(), readRateLimiter, async (req, res, next) => {
  try {
    const itemCount = await Item.countDocuments({
      owner: new mongoose.Types.ObjectId(req.user.id),
    });
    res.status(200).json({
      valid: true,
      key: {
        id: req.apiKey.id,
        name: req.apiKey.name,
        keyPrefix: req.apiKey.keyPrefix,
        scopes: req.apiKey.scopes,
      },
      owner: {
        id: req.user.id,
        itemCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/verify', publicIpLimiter, apiKeyAuth(), readRateLimiter, async (req, res, next) => {
  try {
    const itemCount = await Item.countDocuments({
      owner: new mongoose.Types.ObjectId(req.user.id),
    });
    res.status(200).json({
      valid: true,
      key: {
        id: req.apiKey.id,
        name: req.apiKey.name,
        keyPrefix: req.apiKey.keyPrefix,
        scopes: req.apiKey.scopes,
      },
      owner: {
        id: req.user.id,
        itemCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
