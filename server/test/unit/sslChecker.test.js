import { EventEmitter } from 'node:events';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Item } from '../../src/models/Item.js';
import { ItemEvent } from '../../src/models/ItemEvent.js';
import { User } from '../../src/models/User.js';
import { checkSslItem, inspectTlsCertificate } from '../../src/services/sslChecker.js';
import { clearTestDB, connectTestDB, disconnectTestDB } from '../helpers/db.js';

function createFakeTlsConnect({
  cert,
  authorized = true,
  authorizationError,
  error,
  timeout = false,
}) {
  let capturedOptions;
  const connectFn = (options, onSecureConnect) => {
    capturedOptions = options;
    const socket = new EventEmitter();
    socket.authorized = authorized;
    socket.authorizationError = authorizationError;
    socket.getPeerCertificate = () => cert;
    socket.end = () => {};
    socket.destroy = () => {};
    socket.setTimeout = (_ms, onTimeout) => {
      if (timeout) {
        queueMicrotask(onTimeout);
      }
    };

    queueMicrotask(() => {
      if (error) {
        socket.emit('error', error);
      } else if (!timeout) {
        onSecureConnect();
      }
    });

    return socket;
  };
  connectFn.getCapturedOptions = () => capturedOptions;
  return connectFn;
}

describe('sslChecker with injectable connect', () => {
  let owner;

  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    owner = await User.create({
      email: 'ssl@example.com',
      passwordHash: 'hash',
    });
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it('connects to resolved public IP with original hostname as SNI and parses valid_to', async () => {
    const fakeConnect = createFakeTlsConnect({
      cert: {
        valid_to: 'Dec 31 23:59:59 2030 GMT',
        subject: { CN: 'example.com' },
        issuer: { O: 'DigiCert' },
      },
    });

    const res = await inspectTlsCertificate({
      hostname: 'example.com',
      port: 443,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      connectFn: fakeConnect,
    });

    expect(res.resolvedIp).toBe('93.184.216.34');
    expect(res.expiresAt.toISOString()).toBe('2030-12-31T23:59:59.000Z');
    expect(fakeConnect.getCapturedOptions()).toMatchObject({
      host: '93.184.216.34',
      port: 443,
      servername: 'example.com',
      rejectUnauthorized: false,
    });
  });

  it('keeps expiresAt null and Unknown on first check failure, preserves last expiresAt on subsequent failure', async () => {
    const item = await Item.create({
      name: 'API TLS',
      type: 'ssl',
      hostname: 'api.example.com',
      port: 443,
      source: 'auto',
      owner: owner._id,
      expiresAt: null,
      status: 'Unknown',
    });

    const firstFail = await checkSslItem(item, {
      userId: owner._id,
      lookupFn: async () => {
        throw new Error('ENOTFOUND');
      },
    });

    expect(firstFail.ok).toBe(false);
    expect(firstFail.item.expiresAt).toBeNull();
    expect(firstFail.item.status).toBe('Unknown');
    expect(firstFail.item.lastCheckError).toContain('DNS lookup failed');

    const futureDate = new Date(Date.now() + 60 * 86_400_000);
    const successConnect = createFakeTlsConnect({
      cert: {
        valid_to: futureDate.toUTCString(),
        subject: { CN: 'api.example.com' },
        issuer: { O: "Let's Encrypt" },
      },
    });

    const okCheck = await checkSslItem(item, {
      userId: owner._id,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      connectFn: successConnect,
    });

    expect(okCheck.ok).toBe(true);
    expect(okCheck.item.status).toBe('OK');
    expect(okCheck.item.lastCheckError).toBeNull();
    expect(okCheck.item.expiresAt).not.toBeNull();

    const selfSignedConnect = createFakeTlsConnect({
      authorized: false,
      authorizationError: 'DEPTH_ZERO_SELF_SIGNED_CERT',
      cert: { valid_to: futureDate.toUTCString() },
    });

    const secondFail = await checkSslItem(item, {
      userId: owner._id,
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      connectFn: selfSignedConnect,
    });

    expect(secondFail.ok).toBe(false);
    expect(secondFail.item.expiresAt).not.toBeNull();
    expect(secondFail.item.status).toBe('OK');
    expect(secondFail.item.lastCheckError).toContain('DEPTH_ZERO_SELF_SIGNED_CERT');

    const events = await ItemEvent.find({ item: item._id }).sort({ createdAt: 1 }).lean();
    expect(events.map((e) => e.eventType)).toEqual(['check_failed', 'checked', 'check_failed']);
  });

  it('rejects timed-out TLS connections', async () => {
    const timeoutConnect = createFakeTlsConnect({ timeout: true });

    await expect(
      inspectTlsCertificate({
        hostname: 'slow.example.com',
        port: 443,
        timeoutMs: 100,
        lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
        connectFn: timeoutConnect,
      })
    ).rejects.toThrow(/timed out/i);
  });
});
