import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('POST /items/:id/check-now integration', () => {
  let app;
  let token;

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();
    const reg = await request(app).post('/auth/register').send({
      email: 'checker@example.com',
      password: 'Password123!',
    });
    token = reg.body.token;
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('rejects check-now on non-SSL items with 400', async () => {
    const created = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Domain Item',
        type: 'domain',
        expiresAt: new Date(Date.now() + 20 * 86_400_000).toISOString(),
      });

    const res = await request(app)
      .post(`/items/${created.body.item._id}/check-now`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ITEM_TYPE');
  });

  it('blocks SSRF targets such as localhost with 400', async () => {
    const created = await request(app).post('/items').set('Authorization', `Bearer ${token}`).send({
      name: 'Localhost SSRF Test',
      type: 'ssl',
      hostname: 'localhost',
    });

    const res = await request(app)
      .post(`/items/${created.body.item._id}/check-now`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SSRF_BLOCKED');
  });

  it('enforces per-user rate limit (429 on burst)', async () => {
    const regBurst = await request(app).post('/auth/register').send({
      email: 'burst@example.com',
      password: 'Password123!',
    });
    const burstToken = regBurst.body.token;

    const created = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${burstToken}`)
      .send({
        name: 'Burst Test',
        type: 'ssl',
        hostname: 'localhost',
      });

    let lastStatus = 0;
    for (let i = 0; i < 6; i += 1) {
      const res = await request(app)
        .post(`/items/${created.body.item._id}/check-now`)
        .set('Authorization', `Bearer ${burstToken}`);
      lastStatus = res.status;
    }

    expect(lastStatus).toBe(429);
  });
});
