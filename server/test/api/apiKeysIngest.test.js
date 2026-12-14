import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ApiKey } from '../../src/models/ApiKey.js';
import { Item } from '../../src/models/Item.js';
import { ItemEvent } from '../../src/models/ItemEvent.js';
import { runDaily } from '../../src/services/jobService.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('API keys + ingest', () => {
  let app;
  let tokenA;
  let tokenB;

  function registerUser(email) {
    return request(app).post('/auth/register').send({ email, password: 'Password123!' });
  }

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  async function setupUsers() {
    const regA = await registerUser('alice@example.com');
    tokenA = regA.body.token;
    const regB = await registerUser('bob@example.com');
    tokenB = regB.body.token;
  }

  it('creates a key once, returns prefix, and lists without exposing hash or raw key', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'CI prod' });

    expect(create.status).toBe(201);
    expect(create.body.key).toMatch(/^ew_live_[A-Za-z0-9_-]{43}$/);
    expect(create.body.keyPrefix).toBe(create.body.key.slice(0, 12));
    expect(create.body.scopes).toEqual(['ingest']);
    expect(create.body.id).toBeTruthy();
    expect(create.body.keyHash).toBeUndefined();

    const storedDoc = await ApiKey.findOne({});
    expect(storedDoc.keyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedDoc.keyHash).not.toBe(create.body.key);
    expect(storedDoc.toJSON().keyHash).toBeUndefined();

    const list = await request(app).get('/v1/api-keys').set('Authorization', `Bearer ${tokenA}`);

    expect(list.status).toBe(200);
    expect(list.body.keys).toHaveLength(1);
    expect(list.body.keys[0].keyPrefix).toBe(create.body.key.slice(0, 12));
    expect(list.body.keys[0].name).toBe('CI prod');
    expect(list.body.keys[0].keyHash).toBeUndefined();
    expect(list.body.keys[0].key).toBeUndefined();
  });

  it('ingests by API key, is idempotent, and logs renewed event on forward expiry', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'CI prod' });
    const key = create.body.key;

    const first = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send([
        {
          externalId: 'dom-1',
          name: 'example.com',
          type: 'domain',
          expiresAt: '2027-01-01T00:00:00.000Z',
          criticality: 'medium',
        },
      ]);

    expect(first.status).toBe(200);
    expect(first.body.results[0].result).toBe('created');

    const second = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send([
        {
          externalId: 'dom-1',
          name: 'example.com',
          type: 'domain',
          expiresAt: '2028-01-01T00:00:00.000Z',
          criticality: 'medium',
        },
      ]);

    expect(second.status).toBe(200);
    expect(second.body.results[0].result).toBe('updated');
    expect(await Item.countDocuments({ externalId: 'dom-1' })).toBe(1);

    const events = await ItemEvent.find({}).sort({ createdAt: 1 }).lean();
    expect(events.some((e) => e.eventType === 'renewed')).toBe(true);

    // Re-push same value -> unchanged: no write, no history event, no duplicate
    const third = await request(app)
      .post('/v1/ingest/items')
      .set('Authorization', `Bearer ${key}`)
      .send({
        externalId: 'dom-1',
        name: 'example.com',
        type: 'domain',
        expiresAt: '2028-01-01T00:00:00.000Z',
      });
    expect(third.status).toBe(200);
    expect(third.body.results[0].result).toBe('unchanged');
    expect(third.body.summary).toEqual({
      received: 1,
      created: 0,
      updated: 0,
      unchanged: 1,
      failed: 0,
    });
    expect(await Item.countDocuments({ externalId: 'dom-1' })).toBe(1);
    expect(await ItemEvent.countDocuments({})).toBe(2); // created + renewed, nothing for the no-op
  });

  it('returns partial success for a mixed batch and 400 for oversized batch', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'CI prod' });
    const key = create.body.key;

    const mixed = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send([
        { externalId: 'ok-1', name: 'Good', type: 'domain', expiresAt: '2027-06-01T00:00:00.000Z' },
        { externalId: 'bad-1', name: 'Bad', type: 'domain' }, // missing expiresAt
        { name: 'No external', type: 'other', expiresAt: '2027-06-01T00:00:00.000Z' }, // missing externalId
      ]);

    expect(mixed.status).toBe(207);
    expect(mixed.body.summary).toEqual({
      received: 3,
      created: 1,
      updated: 0,
      unchanged: 0,
      failed: 2,
    });
    expect(mixed.body.results.map((r) => r.index)).toEqual([0, 1, 2]);
    expect(mixed.body.results[0].result).toBe('created');
    expect(mixed.body.results[1].result).toBe('failed');
    expect(mixed.body.results[2].result).toBe('failed');

    const tooMany = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send(
        Array.from({ length: 51 }, (_, i) => ({
          externalId: `x-${i}`,
          name: 'X',
          type: 'other',
          expiresAt: '2027-01-01T00:00:00.000Z',
        }))
      );
    expect(tooMany.status).toBe(400);
  });

  it('rejects missing, invalid, and revoked keys with generic 401; JWT alone is not accepted on ingest', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'CI prod' });
    const key = create.body.key;

    const noKey = await request(app)
      .post('/v1/ingest/items')
      .send({ externalId: 'a', name: 'A', type: 'other', expiresAt: '2027-01-01T00:00:00.000Z' });
    expect(noKey.status).toBe(401);

    const badKey = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', 'ew_live_not-a-real-key-000000000000000000000000000')
      .send({ externalId: 'a', name: 'A', type: 'other', expiresAt: '2027-01-01T00:00:00.000Z' });
    expect(badKey.status).toBe(401);
    expect(badKey.body.error.message).toBe('Invalid API key');

    // JWT bearer alone must not pass ingest auth (it's not a key hash match)
    const jwtOnly = await request(app)
      .post('/v1/ingest/items')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ externalId: 'a', name: 'A', type: 'other', expiresAt: '2027-01-01T00:00:00.000Z' });
    expect(jwtOnly.status).toBe(401);

    // Revoke, then reuse must fail
    const keys = await ApiKey.find({}).lean();
    const revoke = await request(app)
      .delete(`/v1/api-keys/${keys[0]._id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(revoke.status).toBe(200);

    const afterRevoke = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send({ externalId: 'a', name: 'A', type: 'other', expiresAt: '2027-01-01T00:00:00.000Z' });
    expect(afterRevoke.status).toBe(401);
  });

  it('enforces max 5 active keys per user', async () => {
    await setupUsers();

    for (let i = 0; i < 5; i += 1) {
      const res = await request(app)
        .post('/v1/api-keys')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: `key-${i}` });
      expect(res.status).toBe(201);
    }

    const sixth = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'key-6' });
    expect(sixth.status).toBe(409);
    expect(sixth.body.error.code).toBe('QUOTA_EXCEEDED');
    expect(sixth.body.error.message).toMatch(/Maximum of 5/);
  });

  it('returns 429 when ingest rate limit (10/min in test) is exceeded', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'CI prod' });
    const key = create.body.key;

    let got429 = false;
    for (let i = 0; i < 15; i += 1) {
      const res = await request(app)
        .post('/v1/ingest/items')
        .set('X-API-Key', key)
        .send({
          externalId: `rl-${i}`,
          name: 'RL',
          type: 'other',
          expiresAt: '2027-01-01T00:00:00.000Z',
        });
      if (res.status === 429) {
        got429 = true;
        expect(res.body.error.code).toBe('RATE_LIMITED');
        break;
      }
    }
    expect(got429).toBe(true);
  });

  it('rejects SSRF hostnames on ingest ssl entries and scopes items to the key owner', async () => {
    await setupUsers();

    const createA = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'A key' });
    const keyA = createA.body.key;

    const createB = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'B key' });
    const keyB = createB.body.key;

    // SSRF hostname from ingest must be rejected
    const ssrf = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', keyA)
      .send([{ externalId: 'ssl-bad', name: 'Bad SSL', type: 'ssl', hostname: 'localhost' }]);
    expect(ssrf.status).toBe(422); // every item in the batch failed
    expect(ssrf.body.summary.failed).toBe(1);
    expect(ssrf.body.results[0].result).toBe('failed');

    const metadata = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', keyA)
      .send([{ externalId: 'ssl-meta', name: 'Meta', type: 'ssl', hostname: '169.254.169.254' }]);
    expect(metadata.body.results[0].result).toBe('failed');

    // Valid ssl ingest without expiresAt -> Unknown, daily job fills it in
    const good = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', keyA)
      .send([{ externalId: 'ssl-good', name: 'Good SSL', type: 'ssl', hostname: 'example.com' }]);
    expect(good.body.results[0].result).toBe('created');
    const item = await Item.findOne({ externalId: 'ssl-good' }).lean();
    expect(item.source).toBe('api');
    expect(item.status).toBe('Unknown');
    expect(item.expiresAt).toBeNull();

    // Cross-user: B's key cannot read/modify A's item via ingest (creates separate doc, not A's)
    const cross = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', keyB)
      .send([{ externalId: 'ssl-good', name: 'Hijacked', type: 'ssl', hostname: 'example.com' }]);
    expect(cross.body.results[0].result).toBe('created');
    const items = await Item.find({ externalId: 'ssl-good' }).lean();
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.owner.toString()).sort()).not.toEqual([
      item.owner.toString(),
      item.owner.toString(),
    ]);
  });

  it('records lastUsedAt and usage stats per key, and supports owner-scoped revoke', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Usage key' });
    const key = create.body.key;
    const keyId = create.body.id;

    const entry = {
      externalId: 'usage-1',
      name: 'Usage Item',
      type: 'domain',
      expiresAt: '2027-06-01T00:00:00.000Z',
    };
    expect(
      (await request(app).post('/v1/ingest/items').set('X-API-Key', key).send(entry)).status
    ).toBe(200);
    expect(
      (await request(app).post('/v1/ingest/items').set('X-API-Key', key).send(entry)).status
    ).toBe(200);
    const bad = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send({ name: 'no id' });
    expect(bad.status).toBe(422);

    const stored = await ApiKey.findById(keyId).lean();
    expect(stored.lastUsedAt).toBeTruthy();
    expect(stored.stats).toMatchObject({
      requests: 3,
      items: 3,
      created: 1,
      unchanged: 1,
      failed: 1,
    });
    expect(stored.lastError.message).toMatch(/externalId is required/);

    const usage = await request(app)
      .get(`/v1/api-keys/${keyId}/usage?days=7`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(usage.status).toBe(200);
    expect(usage.body.series).toHaveLength(7);
    expect(usage.body.totals).toMatchObject({ requests: 3, items: 3, created: 1, failed: 1 });
    expect(usage.body.series.at(-1).requests).toBe(3);

    const listed = await request(app).get('/v1/api-keys').set('Authorization', `Bearer ${tokenA}`);
    expect(listed.body.keys[0].stats.requests).toBe(3);
    expect(listed.body.keys[0].lastError.message).toMatch(/failed/);

    const otherUsage = await request(app)
      .get(`/v1/api-keys/${keyId}/usage`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(otherUsage.status).toBe(404);

    // User B cannot revoke User A's key (404)
    const crossRevoke = await request(app)
      .delete(`/v1/api-keys/${keyId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(crossRevoke.status).toBe(404);

    // Member owner A can revoke own key (not admin-only)
    const ownerRevoke = await request(app)
      .delete(`/v1/api-keys/${keyId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerRevoke.status).toBe(200);
    expect(ownerRevoke.body.revoked).toBe(true);
  });

  it('rejects malformed payloads, validates SSL ports/renewalUrl/dates, and fills ingested SSL in daily job', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Validation key' });
    const key = create.body.key;

    // Malformed JSON -> 400
    const badJson = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    // Empty array -> 400
    const emptyArr = await request(app).post('/v1/ingest/items').set('X-API-Key', key).send([]);
    expect(emptyArr.status).toBe(400);

    // Per-item validation: bad port, bad renewalUrl, bad ssl expiresAt vs valid 8443 + trimmed externalId
    const batch = await request(app)
      .post('/v1/ingest/items')
      .set('X-API-Key', key)
      .send([
        { externalId: 'bad-port', name: 'Port 80', type: 'ssl', hostname: 'example.com', port: 80 },
        {
          externalId: 'bad-url',
          name: 'XSS URL',
          type: 'domain',
          expiresAt: '2027-09-01T00:00:00.000Z',
          renewalUrl: 'javascript:alert(1)',
        },
        {
          externalId: 'bad-ssl-date',
          name: 'Bad SSL Date',
          type: 'ssl',
          hostname: 'example.com',
          expiresAt: 'not-a-date',
        },
        {
          externalId: ' ssl-8443 ',
          name: 'Valid 8443 SSL',
          type: 'ssl',
          hostname: 'EXAMPLE.COM',
          port: 8443,
        },
      ]);

    expect(batch.status).toBe(207); // 3 failed, 1 created
    expect(batch.body.results[0].result).toBe('failed');
    expect(batch.body.results[1].result).toBe('failed');
    expect(batch.body.results[2].result).toBe('failed');
    expect(batch.body.results[3]).toMatchObject({ externalId: 'ssl-8443', result: 'created' });

    // Daily job fills in expiresAt for ingested SSL without expiresAt
    const sslItem = await Item.findOne({ externalId: 'ssl-8443' }).lean();
    expect(sslItem.hostname).toBe('example.com');
    expect(sslItem.port).toBe(8443);
    expect(sslItem.status).toBe('Unknown');

    const fakeLookup = async () => [{ address: '93.184.216.34', family: 4 }];
    const futureValidTo = new Date(Date.now() + 90 * 86_400_000).toUTCString();
    const fakeConnect = (_opts, onConnect) => {
      const sock = new EventEmitter();
      sock.authorized = true;
      sock.getPeerCertificate = () => ({ valid_to: futureValidTo, subject: { CN: 'example.com' } });
      sock.end = () => {};
      sock.destroy = () => {};
      sock.setTimeout = () => {};
      setImmediate(onConnect);
      return sock;
    };

    const daily = await runDaily({
      lookupFn: fakeLookup,
      connectFn: fakeConnect,
      notifier: { send: async () => ({ skipped: true }) },
    });
    expect(daily.skipped).toBe(false);

    const updatedSsl = await Item.findOne({ externalId: 'ssl-8443' }).lean();
    expect(updatedSsl.expiresAt).toBeTruthy();
    expect(updatedSsl.status).toBe('OK');
  });

  it('verifies active API keys via GET /v1/verify and rejects revoked, invalid, or JWT requests', async () => {
    await setupUsers();

    const create = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Verify Check Key', scopes: ['ingest'] });
    expect(create.status).toBe(201);
    const rawKey = create.body.key;

    await request(app).post('/v1/ingest/items').set('Authorization', `Bearer ${rawKey}`).send({
      externalId: 'verify-item-1',
      name: 'Verify Item',
      type: 'domain',
      expiresAt: '2027-08-01',
    });

    const okRes = await request(app).get('/v1/verify').set('Authorization', `Bearer ${rawKey}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({
      valid: true,
      key: {
        id: create.body.id,
        name: 'Verify Check Key',
        keyPrefix: create.body.keyPrefix,
        scopes: ['ingest'],
      },
      owner: {
        id: expect.any(String),
        itemCount: 1,
      },
    });

    const xKeyRes = await request(app).get('/v1/verify').set('X-API-Key', rawKey);
    expect(xKeyRes.status).toBe(200);

    const jwtRejected = await request(app)
      .get('/v1/verify')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(jwtRejected.status).toBe(401);

    const badRejected = await request(app)
      .get('/v1/verify')
      .set('Authorization', 'Bearer ew_live_bogus_key_000000');
    expect(badRejected.status).toBe(401);

    await request(app)
      .delete(`/v1/api-keys/${create.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`);

    const revokedRejected = await request(app)
      .get('/v1/verify')
      .set('Authorization', `Bearer ${rawKey}`);
    expect(revokedRejected.status).toBe(401);
  });

  afterAll(async () => {
    await disconnectTestDB();
  });
});
