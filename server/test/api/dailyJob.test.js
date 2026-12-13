import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Item } from '../../src/models/Item.js';
import { ItemEvent } from '../../src/models/ItemEvent.js';
import { JobRun } from '../../src/models/JobRun.js';
import { User } from '../../src/models/User.js';
import { hashPassword, signToken } from '../../src/services/authService.js';
import { formatDateKey, runDaily } from '../../src/services/jobService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Daily job routes & idempotency service', () => {
  let app;
  let memberToken;
  let adminToken;
  let memberUser;

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();

    memberUser = await User.create({
      email: 'member@example.com',
      passwordHash: await hashPassword('Password123!'),
      role: 'member',
      webhookUrl: 'https://discord.com/api/webhooks/123/abc',
      notifications: { email: true, webhook: true },
    });
    memberToken = signToken(memberUser);

    const adminUser = await User.create({
      email: 'admin@example.com',
      passwordHash: await hashPassword('Password123!'),
      role: 'admin',
    });
    adminToken = signToken(adminUser);
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('guards cron route with X-JOB-SECRET and admin route with JWT + admin role', async () => {
    const noSecret = await request(app).post('/internal/jobs/daily-run');
    expect(noSecret.status).toBe(401);

    const wrongSecret = await request(app)
      .post('/internal/jobs/daily-run')
      .set('X-JOB-SECRET', 'wrong-secret');
    expect(wrongSecret.status).toBe(401);

    const memberAdminRoute = await request(app)
      .post('/internal/jobs/daily-run/admin')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(memberAdminRoute.status).toBe(403);

    const validCron = await request(app)
      .post('/internal/jobs/daily-run')
      .set('X-JOB-SECRET', process.env.JOB_SECRET);
    expect(validCron.status).toBe(200);
    expect(validCron.body.skipped).toBe(false);
    expect(validCron.body.jobRun.status).toBe('completed');

    // Second call same day is idempotent
    const secondAdminCall = await request(app)
      .post('/internal/jobs/daily-run/admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(secondAdminCall.status).toBe(200);
    expect(secondAdminCall.body.skipped).toBe(true);
    expect(secondAdminCall.body.reason).toBe('already_completed');
  });

  it('sends one grouped digest per owner, logs status_changed, and prevents duplicate send on retry', async () => {
    const now = new Date('2026-06-01T10:00:00Z');
    await Item.create([
      {
        name: 'Key 1',
        type: 'api_key',
        expiresAt: new Date('2026-06-08T00:00:00Z'), // 7 days -> Critical (milestone 7)
        status: 'OK',
        owner: memberUser._id,
      },
      {
        name: 'Domain 1',
        type: 'domain',
        expiresAt: new Date('2026-06-15T00:00:00Z'), // 14 days -> Expiring soon (milestone 14)
        status: 'OK',
        owner: memberUser._id,
      },
    ]);

    const mockNotifier = { send: vi.fn().mockResolvedValue({ email: { sent: true } }) };
    const first = await runDaily({ now, notifier: mockNotifier });

    expect(first.skipped).toBe(false);
    expect(first.jobRun.stats.statusChanges).toBe(2);
    expect(first.jobRun.stats.notificationsSent).toBe(1);
    expect(mockNotifier.send).toHaveBeenCalledTimes(1);
    expect(mockNotifier.send.mock.calls[0][0].items).toHaveLength(2);

    const statusEvents = await ItemEvent.find({ eventType: 'status_changed' }).lean();
    expect(statusEvents).toHaveLength(2);

    // Simulate failed run retry on same day: perOwnerDigests prevents double send
    await JobRun.updateOne({ dateKey: formatDateKey(now) }, { $set: { status: 'failed' } });
    const retry = await runDaily({ now, notifier: mockNotifier });
    expect(retry.skipped).toBe(false);
    expect(mockNotifier.send).toHaveBeenCalledTimes(1); // still 1!
  });

  it('takes over a stale running JobRun older than 10 minutes and isolates per-item failures', async () => {
    const now = new Date('2026-06-02T10:00:00Z');
    const dateKey = formatDateKey(now);

    await JobRun.create({
      dateKey,
      status: 'running',
      startedAt: new Date(now.getTime() - 15 * 60 * 1000), // 15 min ago
    });

    await Item.create([
      {
        name: 'Bad SSRF Host SSL',
        type: 'ssl',
        source: 'auto',
        hostname: 'localhost', // throws SSRF_BLOCKED during daily run
        owner: memberUser._id,
        status: 'Unknown',
      },
      {
        name: 'Valid Manual License',
        type: 'other',
        source: 'manual',
        expiresAt: new Date('2026-06-01T00:00:00Z'), // Expired
        owner: memberUser._id,
        status: 'OK',
      },
    ]);

    const mockNotifier = { send: vi.fn().mockResolvedValue({}) };
    const res = await runDaily({ now, notifier: mockNotifier });

    expect(res.skipped).toBe(false);
    expect(res.jobRun.status).toBe('completed');
    expect(res.jobRun.stats.itemsChecked).toBe(2);
    expect(res.jobRun.stats.failures).toBe(1);
    expect(res.jobRun.stats.statusChanges).toBe(1);
    expect(mockNotifier.send).toHaveBeenCalledTimes(1);
  });

  it('respects weekly and monthly notification frequency cooldowns via lastDigestSentAt', async () => {
    await User.updateOne(
      { _id: memberUser._id },
      {
        $set: {
          'notifications.frequency': 'weekly',
          'notifications.lastDigestSentAt': new Date('2026-06-05T10:00:00Z'),
        },
      }
    );

    await Item.create({
      name: 'Weekly Watched Cert',
      type: 'domain',
      expiresAt: new Date('2026-06-15T00:00:00Z'),
      status: 'Expiring soon',
      owner: memberUser._id,
    });

    const mockNotifier = { send: vi.fn().mockResolvedValue({ email: { sent: true } }) };

    // Only 3 days later -> skipped due to weekly cadence
    const tooSoon = await runDaily({
      now: new Date('2026-06-08T10:00:00Z'),
      notifier: mockNotifier,
    });
    expect(tooSoon.skipped).toBe(false);
    expect(tooSoon.jobRun.stats.notificationsSent).toBe(0);
    expect(mockNotifier.send).not.toHaveBeenCalled();

    // 7 days later -> due again and sends
    const due = await runDaily({ now: new Date('2026-06-12T10:00:00Z'), notifier: mockNotifier });
    expect(due.skipped).toBe(false);
    expect(due.jobRun.stats.notificationsSent).toBe(1);
    expect(mockNotifier.send).toHaveBeenCalledTimes(1);

    const updatedUser = await User.findById(memberUser._id).lean();
    expect(new Date(updatedUser.notifications.lastDigestSentAt).toISOString()).toBe(
      '2026-06-12T10:00:00.000Z'
    );
  });
});
