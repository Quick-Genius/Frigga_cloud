import rateLimit from 'express-rate-limit';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts, please try again later',
      },
    });
  },
});

export function createCheckNowRateLimiter(maxRequests = 10, windowMs = 60 * 1000) {
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => req.user?.id || req.ip,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many SSL check requests. Please wait before checking again.',
        },
      });
    },
  });
}

export const checkNowRateLimiter = createCheckNowRateLimiter(
  process.env.NODE_ENV === 'test' ? 5 : 10,
  60 * 1000
);

export const internalJobRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many internal job requests',
      },
    });
  },
});

// Rate limiter for ingest endpoints: 60 requests/minute per API key
// The keyGenerator attaches the ApiKey document id if present, else falls back to IP.
export function createIngestRateLimiter(maxRequests = 60, windowMs = 60 * 1000) {
  return rateLimit({
    windowMs,
    max: maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => {
      // req.apiKey is set by apiKeyAuth middleware
      const keyId = req.apiKey?.id || (typeof req.apiKey === 'string' ? req.apiKey : null);
      return keyId || req.ip;
    },
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many ingest requests. Please retry after the window resets.',
        },
      });
    },
  });
}

export const ingestRateLimiter = createIngestRateLimiter(
  process.env.NODE_ENV === 'test' ? 10 : 60,
  60 * 1000
);
