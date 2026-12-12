import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { hashPassword, signToken } from '../../src/services/authService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

function daysFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

describe('GET /dashboard/stats', () => {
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
      email: 'a@example.com',
      password: 'Password123!',
    });
    userAToken = regA.body.token;

    const regB = await request(app).post('/auth/register').send({
      email: 'b@example.com',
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

  it('aggregates counts and groups by expiry timeframe scoped to owner (admin sees all)', async () => {
    await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ name: 'A Overdue', type: 'domain', expiresAt: daysFromNow(-2) });

    await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ name: 'A This Week', type: 'api_key', expiresAt: daysFromNow(4) });

    await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ name: 'A Unknown SSL', type: 'ssl', hostname: 'a.example.com' });

    await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ name: 'B OK', type: 'subscription', expiresAt: daysFromNow(60) });

    const resA = await request(app)
      .get('/dashboard/stats')
      .set('Authorization', `Bearer ${userAToken}`);

    expect(resA.status).toBe(200);
    expect(resA.body.counts).toMatchObject({
      total: 3,
      Expired: 1,
      Critical: 1,
      Unknown: 1,
      OK: 0,
      'Expiring soon': 0,
    });
    expect(resA.body.upcomingGroups.overdue).toHaveLength(1);
    expect(resA.body.upcomingGroups.thisWeek).toHaveLength(1);
    expect(resA.body.upcomingGroups.unknown).toHaveLength(1);
    expect(resA.body.needsAttention).toHaveLength(3);

    const resAdmin = await request(app)
      .get('/dashboard/stats')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(resAdmin.status).toBe(200);
    expect(resAdmin.body.counts.total).toBe(4);
    expect(resAdmin.body.counts.OK).toBe(1);
  });
});
