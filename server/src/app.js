import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { clerkMiddleware } from '@clerk/express';
import { getEnv } from './config/env.js';
import authRoutes from './routes/auth.js';
import apiKeyRoutes from './routes/api-keys.js';
import dashboardRoutes from './routes/dashboard.js';
import ingestRoutes from './routes/ingest.js';
import internalRoutes from './routes/internal.js';
import publicRoutes from './routes/public.js';
import itemRoutes from './routes/items.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  const { clientUrl, clerkPublishableKey, clerkSecretKey, trustProxy } = getEnv();
  const allowedOrigins = clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (trustProxy !== undefined) {
    app.set('trust proxy', trustProxy);
  }

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  if (clerkPublishableKey && clerkSecretKey) {
    app.use(
      clerkMiddleware({
        publishableKey: clerkPublishableKey,
        secretKey: clerkSecretKey,
      })
    );
  }

  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'expirywatch-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/auth', authRoutes);
  app.use('/dashboard', dashboardRoutes);
  app.use('/items', itemRoutes);
  app.use('/internal', internalRoutes);
  app.use('/v1/api-keys', apiKeyRoutes);
  app.use('/v1/ingest', ingestRoutes);
  app.use('/v1', publicRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
