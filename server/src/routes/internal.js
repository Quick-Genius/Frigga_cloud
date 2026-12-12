import crypto from 'node:crypto';
import { Router } from 'express';
import { getEnv } from '../config/env.js';
import { triggerDailyJob } from '../controllers/jobController.js';
import { authenticate } from '../middleware/auth.js';
import { internalJobRateLimiter } from '../middleware/rateLimit.js';
import { requireRole } from '../middleware/role.js';
import { AppError } from '../utils/AppError.js';

function verifyJobSecret(req, _res, next) {
  const { jobSecret } = getEnv();
  const provided = req.headers['x-job-secret'];

  if (!jobSecret || typeof provided !== 'string' || !provided) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or missing job secret');
  }

  const expectedBuf = Buffer.from(jobSecret, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or missing job secret');
  }

  next();
}

const router = Router();

router.post('/jobs/daily-run', internalJobRateLimiter, verifyJobSecret, triggerDailyJob);
router.post('/jobs/daily-run/admin', authenticate, requireRole('admin'), triggerDailyJob);

export default router;
