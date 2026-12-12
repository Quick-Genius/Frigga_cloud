import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Item } from '../../src/models/Item.js';
import { JobRun } from '../../src/models/JobRun.js';
import { User } from '../../src/models/User.js';
import { hashPassword } from '../../src/services/authService.js';
import { formatDateKey, runDaily } from '../../src/services/jobService.js';
import { isValidWebhookUrl } from '../../src/utils/urlValidation.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Security & edge-case checks', () => {
  let app;
  let token;
  let user;

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();
    const reg = await request(app).post('/auth/register').send({
      email: 'edge@example.com',
      password: 'Password123!',
    });
    token = reg.body.token;
    user = await User.findById(reg.body.user._id);
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('rejects JWT with invalid ObjectId sub with 401 instead of 400 CastError', async () => {
    const forgedSubToken = jwt.sign(
      { sub: 'not-an-objectid', email: 'edge@example.com', role: 'member' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${forgedSubToken}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects Basic auth scheme and empty Bearer token with 401', async () => {
    const basic = await request(app).get('/auth/me').set('Authorization', 'Basic dXNlcjpwYXNz');
    expect(basic.status).toBe(401);

    const emptyBearer = await request(app).get('/auth/me').set('Authorization', 'Bearer   ');
    expect(emptyBearer.status).toBe(401);
  });

  it('prevents webhook hostname spoofing and userinfo SSRF bypasses', () => {
    expect(isValidWebhookUrl('https://hooks.slack.com.evil.com/services/T1/B2/X3')).toBe(false);
    expect(isValidWebhookUrl('https://user:pass@hooks.slack.com/services/T1/B2/X3')).toBe(false);
    expect(isValidWebhookUrl('https://discord.com.attacker.io/api/webhooks/1/2')).toBe(false);
  });

  it('validates type transition invariants on PUT /items/:id', async () => {
    const sslItem = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Switch Type', type: 'ssl', hostname: 'example.com' });

    const switchToDomainWithoutDate = await request(app)
      .put(`/items/${sslItem.body.item._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'domain' });
    expect(switchToDomainWithoutDate.status).toBe(400);
    expect(switchToDomainWithoutDate.body.error.code).toBe('VALIDATION_ERROR');

    const domainItem = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Domain To SSL',
        type: 'domain',
        expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      });

    const switchToSslWithoutHost = await request(app)
      .put(`/items/${domainItem.body.item._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'ssl' });
    expect(switchToSslWithoutHost.status).toBe(400);
  });

  it('does not double-count itemsChecked when retrying a failed JobRun', async () => {
    const now = new Date('2026-08-10T09:00:00Z');
    const dateKey = formatDateKey(now);

    const owner = await User.create({
      email: 'retry@example.com',
      passwordHash: await hashPassword('Password123!'),
    });

    await Item.create({
      name: 'Retry Item',
      type: 'api_key',
      expiresAt: new Date('2026-08-20T00:00:00Z'),
      owner: owner._id,
      status: 'OK',
    });

    await JobRun.create({
      dateKey,
      status: 'failed',
      startedAt: new Date(now.getTime() - 60_000),
      stats: { itemsChecked: 1, statusChanges: 0, notificationsSent: 0, failures: 1 },
    });

    const mockNotifier = { send: vi.fn().mockResolvedValue({}) };
    const result = await runDaily({ now, notifier: mockNotifier });

    expect(result.skipped).toBe(false);
    expect(result.jobRun.stats.itemsChecked).toBe(1);
    expect(result.jobRun.stats.failures).toBe(0);
    expect(user).toBeTruthy();
  });
});
