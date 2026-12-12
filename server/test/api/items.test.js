import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ItemEvent } from '../../src/models/ItemEvent.js';
import { User } from '../../src/models/User.js';
import { hashPassword, signToken } from '../../src/services/authService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

function daysFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

describe('Items CRUD API', () => {
  let app;
  let userAToken;
  let userBToken;
  let adminToken;

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();

    const regA = await request(app).post('/auth/register').send({
      email: 'usera@example.com',
      password: 'Password123!',
    });
    userAToken = regA.body.token;

    const regB = await request(app).post('/auth/register').send({
      email: 'userb@example.com',
      password: 'Password123!',
    });
    userBToken = regB.body.token;

    const admin = await User.create({
      email: 'admin@example.com',
      passwordHash: await hashPassword('Password123!'),
      role: 'admin',
    });
    adminToken = signToken(admin);
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/items');
    expect(res.status).toBe(401);
  });

  it('validates create payload and requires hostname for SSL items', async () => {
    const missingHost = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Prod SSL',
        type: 'ssl',
      });

    expect(missingHost.status).toBe(400);
    expect(missingHost.body.error.code).toBe('VALIDATION_ERROR');
    expect(missingHost.body.error.details.some((d) => d.path === 'hostname')).toBe(true);

    const invalidPort = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Prod SSL',
        type: 'ssl',
        hostname: 'example.com',
        port: 8080,
      });

    expect(invalidPort.status).toBe(400);
    expect(invalidPort.body.error.code).toBe('VALIDATION_ERROR');

    const missingDate = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Primary Domain',
        type: 'domain',
      });
    expect(missingDate.status).toBe(400);
  });

  it('creates items, computes status, and records created ItemEvent', async () => {
    const sslRes = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Marketing SSL',
        type: 'ssl',
        hostname: 'example.com',
        port: 443,
        criticality: 'high',
      });

    expect(sslRes.status).toBe(201);
    expect(sslRes.body.item.status).toBe('Unknown');
    expect(sslRes.body.item.expiresAt).toBeNull();
    expect(sslRes.body.item.source).toBe('auto');

    const domainRes = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'example.com domain',
        type: 'domain',
        expiresAt: daysFromNow(5),
        criticality: 'medium',
      });

    expect(domainRes.status).toBe(201);
    expect(domainRes.body.item.status).toBe('Critical');

    const events = await ItemEvent.find({ item: domainRes.body.item._id }).lean();
    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('created');
    expect(events[0].newStatus).toBe('Critical');
  });

  it('enforces owner scoping (user B gets 404 on user A item, admin sees all)', async () => {
    const created = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Secret API Key',
        type: 'api_key',
        expiresAt: daysFromNow(20),
      });

    const itemId = created.body.item._id;

    const userBGet = await request(app)
      .get(`/items/${itemId}`)
      .set('Authorization', `Bearer ${userBToken}`);
    expect(userBGet.status).toBe(404);

    const userBUpdate = await request(app)
      .put(`/items/${itemId}`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ name: 'Hijacked' });
    expect(userBUpdate.status).toBe(404);

    const userBDelete = await request(app)
      .delete(`/items/${itemId}`)
      .set('Authorization', `Bearer ${userBToken}`);
    expect(userBDelete.status).toBe(404);

    const adminGet = await request(app)
      .get(`/items/${itemId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.item.name).toBe('Secret API Key');
  });

  it('supports pagination, filtering, search, and sorting by soonest expiry', async () => {
    const itemsToCreate = [
      { name: 'Alpha Cert', type: 'ssl', hostname: 'alpha.com', expiresAt: daysFromNow(60) },
      { name: 'Beta Domain', type: 'domain', expiresAt: daysFromNow(2), criticality: 'high' },
      { name: 'Gamma Key', type: 'api_key', expiresAt: daysFromNow(15), criticality: 'medium' },
      { name: 'Delta Sub', type: 'subscription', expiresAt: daysFromNow(-2), criticality: 'low' },
    ];

    for (const item of itemsToCreate) {
      await request(app).post('/items').set('Authorization', `Bearer ${userAToken}`).send(item);
    }

    const page1 = await request(app)
      .get('/items?page=1&limit=2&sort=expiresAt')
      .set('Authorization', `Bearer ${userAToken}`);

    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.items[0].name).toBe('Delta Sub');
    expect(page1.body.items[1].name).toBe('Beta Domain');
    expect(page1.body.pagination.total).toBe(4);
    expect(page1.body.pagination.totalPages).toBe(2);

    const filtered = await request(app)
      .get('/items?status=Critical&search=Beta')
      .set('Authorization', `Bearer ${userAToken}`);

    expect(filtered.status).toBe(200);
    expect(filtered.body.items).toHaveLength(1);
    expect(filtered.body.items[0].name).toBe('Beta Domain');
  });

  it('recomputes status and logs renewed event when expiresAt moves forward', async () => {
    const created = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Expired License',
        type: 'other',
        expiresAt: daysFromNow(-3),
      });

    expect(created.body.item.status).toBe('Expired');
    const itemId = created.body.item._id;

    const renewed = await request(app)
      .put(`/items/${itemId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        expiresAt: daysFromNow(90),
      });

    expect(renewed.status).toBe(200);
    expect(renewed.body.item.status).toBe('OK');

    const detail = await request(app)
      .get(`/items/${itemId}`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.events.some((e) => e.eventType === 'renewed')).toBe(true);
  });

  it('deletes item and cascades ItemEvents, and returns 400 on invalid ObjectId', async () => {
    const badId = await request(app)
      .get('/items/not-a-valid-objectid')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('INVALID_ID');

    const created = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        name: 'Temp Key',
        type: 'api_key',
        expiresAt: daysFromNow(10),
      });
    const itemId = created.body.item._id;

    const del = await request(app)
      .delete(`/items/${itemId}`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(del.status).toBe(200);
    expect(del.body.deleted).toBe(true);

    const remainingEvents = await ItemEvent.countDocuments({ item: itemId });
    expect(remainingEvents).toBe(0);
  });
});
