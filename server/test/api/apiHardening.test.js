import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import express from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { parseTrustProxy } from '../../src/config/env.js';
import { createPublicIpLimiter } from '../../src/middleware/rateLimit.js';
import { Item } from '../../src/models/Item.js';
import { ItemEvent } from '../../src/models/ItemEvent.js';
import { User } from '../../src/models/User.js';
import { runDaily } from '../../src/services/jobService.js';
import { parseStrictIsoDate } from '../../src/utils/isoDate.js';
import { buildWebhookPayload } from '../../src/services/webhookProvider.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

describe('Push API hardening (regressions from the audit)', () => {
  let app;
  let tokenA;
  let tokenB;
  let userA;

  const register = (email) =>
    request(app).post('/auth/register').send({ email, password: 'Password123!' });

  async function newKey(token, body = { name: 'ci' }) {
    const res = await request(app)
      .post('/v1/api-keys')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    expect(res.status).toBe(201);
    return res.body;
  }
  const push = (key, body) =>
    request(app).post('/v1/ingest/items').set('X-API-Key', key).send(body);
  const domain = (o = {}) => ({
    externalId: 'dom-1',
    name: 'example.com',
    type: 'domain',
    expiresAt: '2027-06-01',
    ...o,
  });

  beforeAll(async () => {
    await connectTestDB();
    app = createApp();
  });

  beforeEach(async () => {
    await clearTestDB();
    const a = await register('alice@example.com');
    tokenA = a.body.token;
    userA = a.body.user;
    tokenB = (await register('bob@example.com')).body.token;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.MAX_ITEMS_PER_ACCOUNT;
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  // ── Data integrity ─────────────────────────────────────────────────────────
  describe('idempotency under concurrency', () => {
    it('builds the unique (owner, externalId) index and still allows many manual items', async () => {
      await Item.init();
      const idx = (await Item.collection.indexes()).find((i) => i.name === 'owner_1_externalId_1');
      expect(idx?.unique).toBe(true);

      const owner = userA.id || userA._id;
      await Item.create({
        name: 'm1',
        type: 'other',
        owner,
        expiresAt: new Date(),
        source: 'manual',
      });
      await Item.create({
        name: 'm2',
        type: 'other',
        owner,
        expiresAt: new Date(),
        source: 'manual',
      });
      await Item.create({
        name: 'k1',
        type: 'other',
        owner,
        expiresAt: new Date(),
        externalId: 'k',
      });
      await expect(
        Item.create({ name: 'k2', type: 'other', owner, expiresAt: new Date(), externalId: 'k' })
      ).rejects.toMatchObject({ code: 11000 });
    });

    it('creates exactly one item when many CI jobs push the same new externalId at once', async () => {
      const keys = [await newKey(tokenA), await newKey(tokenA), await newKey(tokenA)];
      const responses = await Promise.all(
        Array.from({ length: 9 }, (_, i) => push(keys[i % 3].key, domain({ name: `n${i}` })))
      );

      expect(responses.every((r) => r.status === 200 || r.status === 207)).toBe(true);
      const results = responses.map((r) => r.body.results[0]);
      expect(results.filter((r) => r.result === 'failed')).toEqual([]);
      expect(results.filter((r) => r.result === 'created')).toHaveLength(1);
      expect(await Item.countDocuments({ externalId: 'dom-1' })).toBe(1);
      expect(await ItemEvent.countDocuments({ eventType: 'created' })).toBe(1);
    });

    it('never leaks database error text to API clients', async () => {
      const { key } = await newKey(tokenA);
      vi.spyOn(Item, 'create').mockRejectedValueOnce(
        new Error('E11000 duplicate key error collection: prod.items index: owner_1_externalId_1')
      );
      const res = await push(key, domain());
      expect(res.status).toBe(422);
      expect(res.body.results[0].error).toBe('Internal error while saving this item');
      expect(res.body.results[0].error).not.toMatch(/E11000|duplicate key|collection|owner_1/i);
    });

    it('enforces the per-account item quota but still lets existing items update', async () => {
      process.env.MAX_ITEMS_PER_ACCOUNT = '3';
      const { key } = await newKey(tokenA);
      const batch = Array.from({ length: 5 }, (_, i) =>
        domain({ externalId: `q-${i}`, name: `q${i}` })
      );
      const res = await push(key, batch);

      expect(res.status).toBe(207);
      expect(res.body.summary).toMatchObject({ created: 3, failed: 2 });
      expect(res.body.results[3].error).toMatch(/quota/i);
      expect(await Item.countDocuments({})).toBe(3);

      const again = await push(key, domain({ externalId: 'q-0', name: 'renamed' }));
      expect(again.body.results[0].result).toBe('updated');
    });
  });

  describe('daily job keeps pipeline-managed SSL items fresh', () => {
    it('re-checks api-sourced SSL items even after CI re-pushes them, and keeps source=api', async () => {
      const { key } = await newKey(tokenA);
      const ssl = {
        externalId: 'prod-tls',
        name: 'Prod TLS',
        type: 'ssl',
        hostname: 'example.com',
      };
      await push(key, ssl);

      let connects = 0;
      const certValidTo = (iso) => (_opts, onConnect) => {
        connects += 1;
        const sock = new EventEmitter();
        sock.authorized = true;
        sock.getPeerCertificate = () => ({
          valid_to: new Date(iso).toUTCString(),
          subject: { CN: 'x' },
        });
        sock.end = sock.destroy = sock.setTimeout = () => {};
        setImmediate(onConnect);
        return sock;
      };
      const lookupFn = async () => [{ address: '93.184.216.34', family: 4 }];
      const notifier = { send: async () => ({ skipped: true }) };

      await runDaily({
        now: new Date('2026-12-14T09:00:00Z'),
        lookupFn,
        notifier,
        connectFn: certValidTo('2026-12-30'),
      });
      const afterFirst = await Item.findOne({ externalId: 'prod-tls' }).lean();
      expect(afterFirst.expiresAt.toISOString().slice(0, 10)).toBe('2026-12-30');
      expect(afterFirst.source).toBe('api');

      // Nightly CI push (identical, no expiresAt) must not freeze the item...
      const repush = await push(key, ssl);
      expect(repush.body.results[0].result).toBe('unchanged');

      // ...so when the certificate is renewed upstream, the next job run sees it.
      connects = 0;
      await runDaily({
        now: new Date('2026-12-20T09:00:00Z'),
        lookupFn,
        notifier,
        connectFn: certValidTo('2027-03-20'),
      });
      expect(connects).toBe(1);
      const afterRenewal = await Item.findOne({ externalId: 'prod-tls' }).lean();
      expect(afterRenewal.expiresAt.toISOString().slice(0, 10)).toBe('2027-03-20');
      expect(afterRenewal.status).toBe('OK');
      expect(afterRenewal.source).toBe('api');
    });

    it('does not erase a known SSL expiry when CI sends expiresAt null or empty', async () => {
      const { key } = await newKey(tokenA);
      const ssl = {
        externalId: 'tls',
        name: 'TLS',
        type: 'ssl',
        hostname: 'example.com',
        expiresAt: '2027-06-01',
      };
      await push(key, ssl);
      for (const empty of [null, '']) {
        const res = await push(key, { ...ssl, expiresAt: empty });
        expect(res.body.results[0].result).toBe('unchanged');
        expect(res.body.results[0].warnings[0]).toMatch(/ignored/);
      }
      const stored = await Item.findOne({ externalId: 'tls' }).lean();
      expect(stored.expiresAt.toISOString().slice(0, 10)).toBe('2027-06-01');
    });
  });

  // ── Contract / developer experience ───────────────────────────────────────
  describe('batch responses make failures visible to CI', () => {
    it('uses 200 / 207 / 422 and a summary, and indexes every result', async () => {
      const { key } = await newKey(tokenA);

      const ok = await push(key, [domain({ externalId: 'a' }), domain({ externalId: 'b' })]);
      expect(ok.status).toBe(200);
      expect(ok.body.summary).toEqual({
        received: 2,
        created: 2,
        updated: 0,
        unchanged: 0,
        failed: 0,
      });

      const partial = await push(key, [domain({ externalId: 'a' }), { nope: 1 }]);
      expect(partial.status).toBe(207);
      expect(partial.body.summary).toMatchObject({ unchanged: 1, failed: 1 });
      expect(partial.body.results.map((r) => r.index)).toEqual([0, 1]);

      const allBad = await push(key, [{ nope: 1 }, { type: 'zzz' }]);
      expect(allBad.status).toBe(422);
      expect(allBad.body.summary).toMatchObject({ received: 2, failed: 2 });
      expect(allBad.body.results.map((r) => r.index)).toEqual([0, 1]);
    });

    it('rejects empty and non-object bodies with 400, and oversized bodies with 413', async () => {
      const { key } = await newKey(tokenA);
      const send = (raw, type = 'application/json') =>
        request(app)
          .post('/v1/ingest/items')
          .set('X-API-Key', key)
          .set('Content-Type', type)
          .send(raw);

      expect((await send('{}')).status).toBe(400);
      expect((await send('')).status).toBe(400);
      expect((await send('[]')).status).toBe(400);
      expect((await send('{"broken":')).body.error.code).toBe('INVALID_JSON');

      const big = await send(JSON.stringify({ pad: 'x'.repeat(1.2 * 1024 * 1024) }));
      expect(big.status).toBe(413);
      expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('does not write history for no-op pushes and warns on risky changes', async () => {
      const { key } = await newKey(tokenA);
      await push(key, domain());
      for (let i = 0; i < 5; i += 1) {
        expect((await push(key, domain())).body.results[0].result).toBe('unchanged');
      }
      expect(await ItemEvent.countDocuments({})).toBe(1);

      const earlier = await push(key, domain({ expiresAt: '2026-12-20' }));
      expect(earlier.body.results[0].result).toBe('updated');
      expect(earlier.body.results[0].warnings.join(' ')).toMatch(/moved earlier/);

      const typeChange = await push(key, { ...domain({ expiresAt: '2026-12-20' }), type: 'other' });
      expect(typeChange.body.results[0].warnings.join(' ')).toMatch(
        /type changed from domain to other/
      );
    });

    it('flags unknown (probably misspelled) fields instead of silently dropping them', async () => {
      const { key } = await newKey(tokenA);
      const res = await push(key, {
        externalId: 'typo',
        name: 'Typo',
        type: 'ssl',
        hostname: 'example.com',
        expires_at: '2027-01-01',
      });
      expect(res.body.results[0].result).toBe('created');
      expect(res.body.results[0].warnings).toEqual(['unknown field "expires_at" was ignored']);
    });
  });

  describe('strict input validation', () => {
    it.each([
      ['1', false],
      ['12', false],
      ['2027', false],
      ['2027-02-30', false],
      ['2027-13-01', false],
      ['09/01/2027', false],
      ['Sept 1 2027', false],
      ['2027-09-01T10:00:00', false], // no timezone: would depend on server TZ
      ['1960-01-01', false],
      ['2027-09-01', true],
      ['2027-09-01T10:00:00Z', true],
      ['2027-09-01T10:00:00.123+05:30', true],
    ])('parseStrictIsoDate(%j) -> %s', (value, valid) => {
      expect(parseStrictIsoDate(value) !== null).toBe(valid);
    });

    it('treats date-only values as UTC midnight', () => {
      expect(parseStrictIsoDate('2027-09-01').toISOString()).toBe('2027-09-01T00:00:00.000Z');
    });

    it('rejects every alternative spelling of loopback and single-label hosts, normalizes trailing dots', async () => {
      const { key } = await newKey(tokenA);
      const bad = [
        'localhost.',
        '2130706433',
        '0x7f000001',
        '127.1',
        '0177.0.0.1',
        'intranet',
        'foo..bar.com',
      ];
      for (const hostname of bad) {
        const res = await push(key, {
          externalId: `h-${hostname}`,
          name: 'h',
          type: 'ssl',
          hostname,
        });
        expect(res.body.results[0].result, hostname).toBe('failed');
      }
      const dot = await push(key, {
        externalId: 'dot',
        name: 'dot',
        type: 'ssl',
        hostname: 'Example.COM.',
      });
      expect(dot.body.results[0].result).toBe('created');
      expect((await Item.findOne({ externalId: 'dot' }).lean()).hostname).toBe('example.com');
    });
  });

  // ── Auth, scopes, limits ──────────────────────────────────────────────────
  describe('authentication, scopes and keys', () => {
    it('accepts the Bearer scheme case-insensitively', async () => {
      const { key } = await newKey(tokenA);
      const res = await request(app)
        .post('/v1/ingest/items')
        .set('Authorization', `bearer ${key}`)
        .send(domain());
      expect(res.status).toBe(200);
    });

    it('gives each key a distinguishable prefix', async () => {
      const keys = [await newKey(tokenA), await newKey(tokenA), await newKey(tokenA)];
      expect(new Set(keys.map((k) => k.keyPrefix)).size).toBe(3);
      expect(keys[0].keyPrefix).toHaveLength(12);
    });

    it('validates requested scopes', async () => {
      const bad = await request(app)
        .post('/v1/api-keys')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'x', scopes: ['admin'] });
      expect(bad.status).toBe(400);
      const empty = await request(app)
        .post('/v1/api-keys')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'x', scopes: [] });
      expect(empty.status).toBe(400);
      const both = await newKey(tokenA, { name: 'both', scopes: ['read', 'ingest', 'read'] });
      expect(both.scopes.sort()).toEqual(['ingest', 'read']);
    });

    it('enforces scopes with 403 in both directions, and treats legacy keys as write-only', async () => {
      const writeOnly = await newKey(tokenA);
      const readOnly = await newKey(tokenA, { name: 'ro', scopes: ['read'] });

      const readWithWriteKey = await request(app).get('/v1/items').set('X-API-Key', writeOnly.key);
      expect(readWithWriteKey.status).toBe(403);
      expect(readWithWriteKey.body.error.code).toBe('FORBIDDEN');

      const writeWithReadKey = await push(readOnly.key, domain());
      expect(writeWithReadKey.status).toBe(403);
      expect(await Item.countDocuments({})).toBe(0);

      // A key stored before scopes existed has no `scopes` field at all
      const legacy = await newKey(tokenA, { name: 'legacy' });
      const { ApiKey } = await import('../../src/models/ApiKey.js');
      await ApiKey.collection.updateOne(
        { _id: new (await import('mongoose')).default.Types.ObjectId(legacy.id) },
        { $unset: { scopes: '' } }
      );
      expect((await push(legacy.key, domain({ externalId: 'legacy' }))).status).toBe(200);
      expect((await request(app).get('/v1/items').set('X-API-Key', legacy.key)).status).toBe(403);
    });
  });

  describe('rate limiting and proxies', () => {
    it('caps requests per client IP before any key lookup', async () => {
      const mini = express();
      mini.use(createPublicIpLimiter(3, 60_000));
      mini.get('/', (_req, res) => res.json({ ok: true }));
      const codes = [];
      for (let i = 0; i < 5; i += 1) codes.push((await request(mini).get('/')).status);
      expect(codes).toEqual([200, 200, 200, 429, 429]);
    });

    it('gives each real client its own bucket behind a proxy once TRUST_PROXY is set', async () => {
      const behind = express();
      behind.set('trust proxy', 1);
      behind.use(createPublicIpLimiter(2, 60_000));
      behind.get('/', (_req, res) => res.json({ ok: true }));

      for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.3']) {
        for (let i = 0; i < 2; i += 1) {
          expect((await request(behind).get('/').set('X-Forwarded-For', ip)).status).toBe(200);
        }
      }
      expect((await request(behind).get('/').set('X-Forwarded-For', '203.0.113.1')).status).toBe(
        429
      );
    });

    it('parses TRUST_PROXY safely', () => {
      expect(parseTrustProxy('')).toBeUndefined();
      expect(parseTrustProxy('0')).toBeUndefined();
      expect(parseTrustProxy('1')).toBe(1);
      expect(parseTrustProxy('loopback')).toBe('loopback');
      expect(() => parseTrustProxy('true')).toThrow(/hop count/);
    });
  });

  // ── Read API ──────────────────────────────────────────────────────────────
  describe('read API for integrations', () => {
    async function seed() {
      const write = await newKey(tokenA);
      const read = await newKey(tokenA, { name: 'reader', scopes: ['read'] });
      const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
      await push(write.key, [
        domain({ externalId: 'soon', name: 'Soon', expiresAt: day(3) }),
        domain({ externalId: 'later', name: 'Later', expiresAt: day(200) }),
        domain({ externalId: 'gone', name: 'Gone', expiresAt: day(-4), type: 'api_key' }),
        { externalId: 'tls', name: 'TLS', type: 'ssl', hostname: 'example.com' },
      ]);
      return read.key;
    }

    it('lists, filters and paginates items with a stable shape', async () => {
      const key = await seed();
      const all = await request(app).get('/v1/items').set('Authorization', `Bearer ${key}`);
      expect(all.status).toBe(200);
      expect(all.body.pagination.total).toBe(4);
      const soon = all.body.items.find((i) => i.externalId === 'soon');
      expect(soon).toMatchObject({
        name: 'Soon',
        type: 'domain',
        status: 'Critical',
        daysRemaining: 3,
        source: 'api',
      });
      expect(soon).not.toHaveProperty('notes');
      expect(soon).not.toHaveProperty('owner');

      const expiring = await request(app)
        .get('/v1/items?expiringWithinDays=30')
        .set('X-API-Key', key);
      expect(expiring.body.items.map((i) => i.externalId).sort()).toEqual(['gone', 'soon']);

      const byType = await request(app).get('/v1/items?type=api_key').set('X-API-Key', key);
      expect(byType.body.items.map((i) => i.externalId)).toEqual(['gone']);

      const byId = await request(app).get('/v1/items?externalId=later').set('X-API-Key', key);
      expect(byId.body.items).toHaveLength(1);

      const page = await request(app).get('/v1/items?limit=2&page=2').set('X-API-Key', key);
      expect(page.body.items).toHaveLength(2);
      expect(page.body.pagination).toMatchObject({ page: 2, total: 4, totalPages: 2 });

      expect((await request(app).get('/v1/items?status=Bogus').set('X-API-Key', key)).status).toBe(
        400
      );
      expect((await request(app).get('/v1/items?limit=1000').set('X-API-Key', key)).status).toBe(
        400
      );
    });

    it('returns a compact health summary', async () => {
      const key = await seed();
      const res = await request(app).get('/v1/summary').set('X-API-Key', key);
      expect(res.status).toBe(200);
      expect(res.body.counts).toMatchObject({
        total: 4,
        Expired: 1,
        Critical: 1,
        Unknown: 1,
        OK: 1,
      });
      expect(res.body.ok).toBe(false);
      expect(res.body.nextExpiry.externalId).toBe('gone');
    });

    it('requires a key and records read usage', async () => {
      const key = await seed();
      expect((await request(app).get('/v1/items')).status).toBe(401);
      expect(
        (await request(app).get('/v1/items').set('Authorization', `Bearer ${tokenA}`)).status
      ).toBe(401);

      await request(app).get('/v1/items').set('X-API-Key', key);
      const keys = await request(app).get('/v1/api-keys').set('Authorization', `Bearer ${tokenA}`);
      const reader = keys.body.keys.find((k) => k.name === 'reader');
      expect(reader.stats.requests).toBe(1);
    });

    it("never exposes other tenants' data, even to an admin's key", async () => {
      const bobWrite = await newKey(tokenB);
      await push(bobWrite.key, domain({ externalId: 'bobs', name: 'Bob only' }));

      await User.updateOne({ email: 'alice@example.com' }, { $set: { role: 'admin' } });
      const adminRead = await newKey(tokenA, { name: 'admin reader', scopes: ['read'] });

      const items = await request(app).get('/v1/items').set('X-API-Key', adminRead.key);
      expect(items.body.items).toEqual([]);
      const summary = await request(app).get('/v1/summary').set('X-API-Key', adminRead.key);
      expect(summary.body.counts.total).toBe(0);
    });
  });

  // ── Outbound ──────────────────────────────────────────────────────────────
  describe('digest webhooks treat item names as untrusted', () => {
    const hostile = {
      name: '@everyone <!channel> [Renew now](https://evil.example/login) *bold*',
      type: 'domain',
      status: 'Critical',
      expiresAt: '2027-01-01',
    };

    it('defuses Slack control characters and Discord mentions/markdown', () => {
      const payload = buildWebhookPayload({
        owner: { email: 'o@x.test' },
        dateKey: '2026-12-14',
        items: [hostile],
      });

      expect(payload.text).toContain('&lt;!channel&gt;');
      expect(payload.text).not.toContain('<!channel>');

      expect(payload.content).not.toContain('@everyone');
      expect(payload.content).toContain('@\u200beveryone');
      expect(payload.content).toContain('\\[Renew now\\]\\(https://evil.example/login\\)');
      expect(payload.allowed_mentions).toEqual({ parse: [] });
    });
  });
});
