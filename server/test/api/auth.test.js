import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import {
  comparePassword,
  hashPassword,
  signToken,
  verifyToken,
} from '../../src/services/authService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Auth API & Service', () => {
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

  it('hashes and compares passwords securely', async () => {
    const hash = await hashPassword('SecretPass123!');
    expect(hash).not.toBe('SecretPass123!');
    expect(await comparePassword('SecretPass123!', hash)).toBe(true);
    expect(await comparePassword('WrongPass', hash)).toBe(false);
  });

  it('registers a user, returns JWT without passwordHash, and rejects duplicate email', async () => {
    const res = await request(app).post('/auth/register').send({
      email: 'alice@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.role).toBe('member');
    expect(res.body.user.passwordHash).toBeUndefined();

    const dbUser = await User.findOne({ email: 'alice@example.com' }).lean();
    expect(dbUser.passwordHash).not.toBe('Password123!');

    const decoded = verifyToken(res.body.token);
    expect(decoded.email).toBe('alice@example.com');

    const dup = await request(app).post('/auth/register').send({
      email: 'ALICE@example.com',
      password: 'Password123!',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE_KEY');
  });

  it('rejects invalid Slack/Discord webhookUrl on register', async () => {
    const res = await request(app).post('/auth/register').send({
      email: 'bob@example.com',
      password: 'Password123!',
      webhookUrl: 'https://evil.example.com/hook',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in valid user and rejects wrong password', async () => {
    await request(app).post('/auth/register').send({
      email: 'carol@example.com',
      password: 'Password123!',
    });

    const badRes = await request(app).post('/auth/login').send({
      email: 'carol@example.com',
      password: 'WrongPassword',
    });
    expect(badRes.status).toBe(401);
    expect(badRes.body.error.code).toBe('INVALID_CREDENTIALS');

    const okRes = await request(app).post('/auth/login').send({
      email: 'carol@example.com',
      password: 'Password123!',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.token).toBeTypeOf('string');
    expect(okRes.body.user.passwordHash).toBeUndefined();
  });

  it('returns current user on GET /auth/me and rejects missing or tampered token', async () => {
    const noToken = await request(app).get('/auth/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const reg = await request(app).post('/auth/register').send({
      email: 'dave@example.com',
      password: 'Password123!',
    });

    const meRes = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('dave@example.com');
    expect(meRes.body.user.passwordHash).toBeUndefined();
  });

  it('updates notification preferences and accepts valid Slack webhook URL on PATCH /auth/me', async () => {
    const reg = await request(app).post('/auth/register').send({
      email: 'erin@example.com',
      password: 'Password123!',
    });

    const patchRes = await request(app)
      .patch('/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({
        webhookUrl: 'https://hooks.slack.com/services/T000/B000/XXXX',
        notifications: { email: true, webhook: true, frequency: 'weekly' },
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.webhookUrl).toBe('https://hooks.slack.com/services/T000/B000/XXXX');
    expect(patchRes.body.user.notifications.webhook).toBe(true);
    expect(patchRes.body.user.notifications.frequency).toBe('weekly');

    const badFreq = await request(app)
      .patch('/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({ notifications: { frequency: 'hourly' } });
    expect(badFreq.status).toBe(400);
  });

  it('saves notification email override and handles POST /auth/me/test-email', async () => {
    const reg = await request(app).post('/auth/register').send({
      email: 'alerts-owner@example.com',
      password: 'Password123!',
    });

    const patchRes = await request(app)
      .patch('/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({
        notifications: {
          email: true,
          emailAddress: 'Ops-Team@Example.com',
          frequency: 'monthly',
        },
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.email).toBe('alerts-owner@example.com');
    expect(patchRes.body.user.notifications.emailAddress).toBe('ops-team@example.com');

    const badEmail = await request(app)
      .patch('/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({ notifications: { emailAddress: 'not-an-email' } });
    expect(badEmail.status).toBe(400);

    const testInvalid = await request(app)
      .post('/auth/me/test-email')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({ email: 'bad-address' });
    expect(testInvalid.status).toBe(400);

    const prevSmtpUser = process.env.SMTP_USER;
    const prevSmtpPass = process.env.SMTP_PASS;
    process.env.SMTP_USER = '';
    process.env.SMTP_PASS = '';

    const testSkipped = await request(app)
      .post('/auth/me/test-email')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({});
    process.env.SMTP_USER = prevSmtpUser;
    process.env.SMTP_PASS = prevSmtpPass;

    expect(testSkipped.status).toBe(200);
    expect(testSkipped.body).toEqual({
      skipped: true,
      reason: 'missing_smtp_credentials',
      to: 'ops-team@example.com',
    });

    const resetRes = await request(app)
      .patch('/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({ notifications: { emailAddress: '' } });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.user.notifications.emailAddress).toBe('');
  });

  it('rejects malformed JSON body with consistent error shape', async () => {
    const res = await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad-json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('signs tokens with expected claims', async () => {
    const user = await User.create({
      email: 'admin@example.com',
      passwordHash: await hashPassword('Password123!'),
      role: 'admin',
    });
    const token = signToken(user);
    const decoded = verifyToken(token);
    expect(decoded.role).toBe('admin');
    expect(decoded.sub).toBe(user._id.toString());
  });
});
