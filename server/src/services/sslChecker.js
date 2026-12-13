import dns from 'node:dns';
import net from 'node:net';
import tls from 'node:tls';
import { AppError } from '../utils/AppError.js';
import { ALLOWED_SSL_PORTS } from '../validations/item.schema.js';
import { getStatus } from './statusEngine.js';
import { logItemEvent } from './itemService.js';

const DEFAULT_TIMEOUT_MS = 5000;

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal', '.arpa'];
const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata']);

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr(ipInt, networkStr, prefixLen) {
  const netInt = ipv4ToInt(networkStr);
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (netInt & mask);
}

function isBlockedIpv4Int(ipInt) {
  if (ipInt === null) {
    return true;
  }
  const blockedCidrs = [
    ['0.0.0.0', 8], // Current network / unspecified
    ['10.0.0.0', 8], // RFC 1918 private
    ['100.64.0.0', 10], // Carrier-grade NAT
    ['127.0.0.0', 8], // Loopback
    ['169.254.0.0', 16], // Link-local + cloud metadata (169.254.169.254)
    ['172.16.0.0', 12], // RFC 1918 private
    ['192.0.0.0', 24], // IETF protocol assignments
    ['192.0.2.0', 24], // TEST-NET-1
    ['192.168.0.0', 16], // RFC 1918 private
    ['198.18.0.0', 15], // Benchmarking
    ['198.51.100.0', 24], // TEST-NET-2
    ['203.0.113.0', 24], // TEST-NET-3
    ['224.0.0.0', 4], // Multicast
    ['240.0.0.0', 4], // Reserved / broadcast
  ];

  return blockedCidrs.some(([network, prefix]) => inCidr(ipInt, network, prefix));
}

function parseIpv6Groups(rawIp) {
  const ip = rawIp.split('%')[0].toLowerCase();
  const halves = ip.split('::');
  if (halves.length > 2) {
    return null;
  }

  const expandSide = (side) => {
    if (!side) {
      return [];
    }
    const tokens = side.split(':');
    const groups = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token.includes('.')) {
        if (i !== tokens.length - 1) {
          return null;
        }
        const v4Int = ipv4ToInt(token);
        if (v4Int === null) {
          return null;
        }
        groups.push((v4Int >>> 16) & 0xffff, v4Int & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) {
          return null;
        }
        groups.push(parseInt(token, 16));
      }
    }
    return groups;
  };

  const left = expandSide(halves[0]);
  if (!left) {
    return null;
  }

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = expandSide(halves[1]);
  if (!right) {
    return null;
  }

  const missing = 8 - (left.length + right.length);
  if (missing < 1) {
    return null;
  }

  return [...left, ...new Array(missing).fill(0), ...right];
}

export function isBlockedIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') {
    return true;
  }

  const ip = rawIp.split('%')[0].trim();
  const ipVersion = net.isIP(ip);

  if (ipVersion === 4) {
    return isBlockedIpv4Int(ipv4ToInt(ip));
  }

  if (ipVersion === 6) {
    const g = parseIpv6Groups(ip);
    if (!g) {
      return true;
    }

    const isAllZero = g.every((part) => part === 0);
    if (isAllZero) {
      return true; // :: unspecified
    }

    const isLoopback = g.slice(0, 7).every((part) => part === 0) && g[7] === 1;
    if (isLoopback) {
      return true; // ::1
    }

    // IPv4-mapped IPv6 (::ffff:0:0/96)
    if (g.slice(0, 5).every((part) => part === 0) && g[5] === 0xffff) {
      const embeddedV4 = ((g[6] << 16) | g[7]) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    // IPv4-compatible IPv6 (::/96)
    if (g.slice(0, 6).every((part) => part === 0)) {
      const embeddedV4 = ((g[6] << 16) | g[7]) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    // NAT64 (64:ff9b::/96)
    if (
      g[0] === 0x0064 &&
      g[1] === 0xff9b &&
      g[2] === 0 &&
      g[3] === 0 &&
      g[4] === 0 &&
      g[5] === 0
    ) {
      const embeddedV4 = ((g[6] << 16) | g[7]) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    // 6to4 (2002::/16)
    if (g[0] === 0x2002) {
      const embeddedV4 = ((g[1] << 16) | g[2]) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    // fc00::/7 unique-local (covers fd00:ec2::254 AWS metadata)
    if ((g[0] & 0xfe00) === 0xfc00) {
      return true;
    }

    // fe80::/10 link-local
    if ((g[0] & 0xffc0) === 0xfe80) {
      return true;
    }

    // ff00::/8 multicast
    if ((g[0] & 0xff00) === 0xff00) {
      return true;
    }

    return false;
  }

  return true;
}

export function validatePort(port = 443) {
  const num = Number(port);
  if (!Number.isInteger(num) || !ALLOWED_SSL_PORTS.has(num)) {
    throw new AppError(
      400,
      'SSRF_BLOCKED',
      'Port must be one of the allowed TLS ports (443, 8443)'
    );
  }
  return num;
}

export function validateHostnameSyntax(hostname) {
  if (!hostname || typeof hostname !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Hostname is required');
  }

  // "example.com." and "example.com" are the same host; "localhost." must not dodge the blocklist.
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!normalized || normalized.length > 253 || /[\s/\\:@]/.test(normalized)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid hostname format');
  }

  if (
    BLOCKED_HOSTNAMES.has(normalized) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  ) {
    throw new AppError(400, 'SSRF_BLOCKED', `Target hostname "${normalized}" is not allowed`);
  }

  if (net.isIP(normalized) !== 0) {
    if (isBlockedIp(normalized)) {
      throw new AppError(400, 'SSRF_BLOCKED', `Target IP "${normalized}" is in a blocked range`);
    }
    return normalized;
  }

  // Not a canonical IP, so it must be a real, fully qualified domain name. This rejects the
  // alternative IP spellings (2130706433, 0x7f000001, 127.1, 0177.0.0.1) and single-label
  // names that would resolve through an internal DNS search domain.
  const labels = normalized.split('.');
  const labelOk = (label) =>
    /^[\p{L}\p{N}_]([\p{L}\p{N}_-]{0,61}[\p{L}\p{N}_])?$/u.test(label) && label.length <= 63;
  if (labels.length < 2 || !labels.every(labelOk) || !/\p{L}/u.test(labels[labels.length - 1])) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Hostname must be a fully qualified domain name (for example api.example.com) or an IPv4 address'
    );
  }

  return normalized;
}

export async function resolveAndValidateHost(
  hostname,
  port = 443,
  lookupFn = (host) => dns.promises.lookup(host, { all: true })
) {
  const normalizedHost = validateHostnameSyntax(hostname);
  const validPort = validatePort(port);

  if (net.isIP(normalizedHost) !== 0) {
    if (isBlockedIp(normalizedHost)) {
      throw new AppError(
        400,
        'SSRF_BLOCKED',
        `Target IP "${normalizedHost}" is in a blocked range`
      );
    }
    return { hostname: normalizedHost, port: validPort, resolvedIp: normalizedHost };
  }

  let addresses;
  try {
    addresses = await lookupFn(normalizedHost);
  } catch (err) {
    throw new Error(`DNS lookup failed for ${normalizedHost}: ${err.message}`);
  }

  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new Error(`DNS lookup returned no addresses for ${normalizedHost}`);
  }

  for (const entry of addresses) {
    if (isBlockedIp(entry.address)) {
      throw new AppError(
        400,
        'SSRF_BLOCKED',
        `Hostname "${normalizedHost}" resolves to a blocked IP address (${entry.address})`
      );
    }
  }

  return {
    hostname: normalizedHost,
    port: validPort,
    resolvedIp: addresses[0].address,
  };
}

export async function inspectTlsCertificate({
  hostname,
  port = 443,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  lookupFn,
  connectFn = tls.connect,
}) {
  const target = await resolveAndValidateHost(hostname, port, lookupFn);

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) {
        return;
      }
      settled = true;
      fn(value);
    };

    // Connect directly to validated IP while passing original hostname for TLS SNI.
    // rejectUnauthorized: false is used ONLY to inspect peer certificate metadata;
    // untrusted/self-signed/expired certs still fail inspection below via socket.authorized.
    const socket = connectFn(
      {
        host: target.resolvedIp,
        port: target.port,
        servername: target.hostname,
        rejectUnauthorized: false,
        timeout: timeoutMs,
      },
      () => {
        try {
          if (socket.authorized === false) {
            const authErr = socket.authorizationError || 'TLS certificate verification failed';
            socket.destroy();
            return finish(reject, new Error(`Certificate rejected: ${authErr}`));
          }

          const cert = socket.getPeerCertificate();
          socket.end();

          if (!cert || !cert.valid_to) {
            return finish(reject, new Error('No peer certificate returned by server'));
          }

          const expiresAt = new Date(cert.valid_to);
          if (Number.isNaN(expiresAt.getTime())) {
            return finish(reject, new Error(`Unparseable certificate valid_to: ${cert.valid_to}`));
          }

          return finish(resolve, {
            expiresAt,
            resolvedIp: target.resolvedIp,
            hostname: target.hostname,
            port: target.port,
            subject: cert.subject?.CN || '',
            issuer: cert.issuer?.O || cert.issuer?.CN || '',
          });
        } catch (err) {
          socket.destroy();
          return finish(reject, err);
        }
      }
    );

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      finish(reject, new Error(`TLS connection timed out after ${timeoutMs}ms`));
    });

    socket.on('error', (err) => {
      socket.destroy();
      finish(reject, new Error(`TLS connection failed: ${err.message}`));
    });
  });
}

export async function checkSslItem(
  item,
  { userId = null, now = new Date(), lookupFn, connectFn } = {}
) {
  if (item.type !== 'ssl') {
    throw new AppError(400, 'INVALID_ITEM_TYPE', 'SSL check is only supported for SSL items');
  }

  const previousStatus = item.status;

  try {
    const result = await inspectTlsCertificate({
      hostname: item.hostname,
      port: item.port || 443,
      lookupFn,
      connectFn,
    });

    const previousExpiresAt = item.expiresAt ? item.expiresAt.getTime() : null;
    item.expiresAt = result.expiresAt;
    // Provenance stays "api" for pipeline-managed items; only untagged items become "auto".
    if (item.source !== 'api') {
      item.source = 'auto';
    }
    item.lastCheckedAt = now;
    item.lastCheckError = null;
    if (previousExpiresAt === null || result.expiresAt.getTime() > previousExpiresAt) {
      item.lastNotifiedMilestone = null;
    }
    item.status = getStatus(item.expiresAt, item.criticality, now);
    await item.save();

    await logItemEvent({
      itemId: item._id,
      userId,
      eventType: 'checked',
      previousStatus,
      newStatus: item.status,
      metadata: {
        hostname: result.hostname,
        port: result.port,
        resolvedIp: result.resolvedIp,
        issuer: result.issuer,
        subject: result.subject,
        expiresAt: result.expiresAt.toISOString(),
      },
    });

    return { ok: true, item: item.toJSON(), result };
  } catch (err) {
    if (err instanceof AppError && err.code === 'SSRF_BLOCKED') {
      await logItemEvent({
        itemId: item._id,
        userId,
        eventType: 'check_failed',
        previousStatus,
        newStatus: item.status,
        metadata: { error: err.message, code: err.code },
      });
      throw err;
    }

    // First failed check leaves expiresAt = null -> Unknown; subsequent failures preserve last known expiresAt
    item.lastCheckedAt = now;
    item.lastCheckError = err.message;
    item.status = getStatus(item.expiresAt, item.criticality, now);
    await item.save();

    await logItemEvent({
      itemId: item._id,
      userId,
      eventType: 'check_failed',
      previousStatus,
      newStatus: item.status,
      metadata: { error: err.message },
    });

    return { ok: false, item: item.toJSON(), error: err.message };
  }
}
