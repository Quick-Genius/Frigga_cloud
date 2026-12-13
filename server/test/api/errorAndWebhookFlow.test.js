import { EventEmitter } from 'node:events';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { validateEnv } from '../../src/config/env.js';
import { Item } from '../../src/models/Item.js';
import { JobRun } from '../../src/models/JobRun.js';
import { User } from '../../src/models/User.js';
import { hashPassword } from '../../src/services/authService.js';
import { createEmailProvider } from '../../src/services/emailProvider.js';
import { formatDateKey, runDaily } from '../../src/services/jobService.js';
import { createNotifier } from '../../src/services/notifier.js';
import { createWebhookProvider } from '../../src/services/webhookProvider.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Coverage gaps: error handler, env validation, email/webhook daily flow', () => {
  let app;

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('returns 404 JSON on unknown routes and validates env vars loudly', async () => {
    const res = await request(app).get('/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');

    expect(() => validateEnv({})).toThrow(/Missing required environment variables/);
    expect(() => validateEnv({ MONGO_URI: 'm', JWT_SECRET: 'j', JOB_SECRET: 's' })).not.toThrow();
  });

  it('skips email when SMTP credentials missing and throws when SMTP sendMail fails', async () => {
    const prevUser = process.env.SMTP_USER;
    const prevPass = process.env.SMTP_PASS;
    process.env.SMTP_USER = '';
    process.env.SMTP_PASS = '';
    const unconfigured = createEmailProvider();
    const skipped = await unconfigured.send({
      owner: { email: 'a@example.com' },
      items: [],
      dateKey: '2026-12-12',
    });
    expect(skipped).toEqual({
      skipped: true,
      reason: 'missing_smtp_credentials',
      to: 'a@example.com',
    });
    process.env.SMTP_USER = prevUser;
    process.env.SMTP_PASS = prevPass;

    const failingTransport = {
      sendMail: vi.fn().mockRejectedValue(new Error('Invalid login')),
    };
    const provider = createEmailProvider(failingTransport);
    await expect(
      provider.send({
        owner: { email: 'a@example.com' },
        items: [{ name: 'Cert', type: 'ssl', status: 'Critical', expiresAt: new Date() }],
        dateKey: '2026-12-12',
      })
    ).rejects.toThrow(/SMTP error: Invalid login/);
  });

  it('skips active non-stale running JobRun and runs webhook + SSL auto-check end-to-end', async () => {
    const now = new Date('2026-07-01T08:00:00Z');
    const dateKey = formatDateKey(now);

    // Active non-stale lock (2 minutes ago)
    await JobRun.create({
      dateKey,
      status: 'running',
      startedAt: new Date(now.getTime() - 2 * 60 * 1000),
    });

    const skipped = await runDaily({ now });
    expect(skipped.skipped).toBe(true);
    expect(skipped.reason).toBe('already_running');

    await JobRun.deleteMany({ dateKey });

    const owner = await User.create({
      email: 'webhook-user@example.com',
      passwordHash: await hashPassword('Password123!'),
      webhookUrl: 'https://hooks.slack.com/services/T111/B222/Z333',
      notifications: { email: false, webhook: true },
    });

    await Item.create({
      name: 'Auto SSL Expiring Soon',
      type: 'ssl',
      source: 'auto',
      hostname: 'soon.example.com',
      port: 443,
      owner: owner._id,
      status: 'Unknown',
    });

    const expiresIn5Days = new Date(now.getTime() + 5 * 86_400_000);
    const fakeConnect = (_opts, onConnect) => {
      const socket = new EventEmitter();
      socket.authorized = true;
      socket.getPeerCertificate = () => ({
        valid_to: expiresIn5Days.toUTCString(),
        subject: { CN: 'soon.example.com' },
        issuer: { O: 'DigiCert' },
      });
      socket.end = () => {};
      socket.destroy = () => {};
      socket.setTimeout = () => {};
      queueMicrotask(onConnect);
      return socket;
    };

    const mockAxios = { post: vi.fn().mockResolvedValue({ status: 200 }) };
    const notifier = createNotifier({
      webhookProvider: createWebhookProvider(mockAxios),
    });

    const res = await runDaily({
      now,
      notifier,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      connectFn: fakeConnect,
    });

    expect(res.skipped).toBe(false);
    expect(res.jobRun.stats.statusChanges).toBe(1);
    expect(res.jobRun.stats.notificationsSent).toBe(1);
    expect(mockAxios.post).toHaveBeenCalledTimes(1);
    expect(mockAxios.post).toHaveBeenCalledWith(
      owner.webhookUrl,
      expect.objectContaining({
        text: expect.stringContaining('Auto SSL Expiring Soon'),
      }),
      expect.objectContaining({ maxRedirects: 0 })
    );
  });
});
