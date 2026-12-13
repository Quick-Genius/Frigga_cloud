import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
  dotenv.config({ path: serverEnvPath, override: false });
  dotenv.config({ path: rootEnvPath, override: false });
}

if (!process.env.CLERK_PUBLISHABLE_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
  process.env.CLERK_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
}

const REQUIRED_IN_RUNTIME = ['MONGO_URI', 'JWT_SECRET', 'JOB_SECRET'];

export function validateEnv(overrides = process.env) {
  const missing = REQUIRED_IN_RUNTIME.filter((key) => !overrides[key]?.trim());
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

export function getEnv() {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT) || 5000,
    mongoUri: process.env.MONGO_URI || '',
    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
    jobSecret: process.env.JOB_SECRET || '',
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(process.env.SMTP_PORT) || 465,
    smtpSecure:
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === 'true'
        : (Number(process.env.SMTP_PORT) || 465) === 465,
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
    smtpFrom:
      process.env.SMTP_FROM ||
      (process.env.SMTP_USER
        ? `ExpiryWatch <${process.env.SMTP_USER}>`
        : 'ExpiryWatch <noreply@expirywatch.dev>'),
    clerkPublishableKey:
      process.env.CLERK_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '',
    clerkSecretKey: process.env.CLERK_SECRET_KEY || '',
  };
}
