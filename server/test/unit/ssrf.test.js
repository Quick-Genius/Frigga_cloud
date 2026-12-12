import { describe, expect, it } from 'vitest';
import {
  isBlockedIp,
  resolveAndValidateHost,
  validateHostnameSyntax,
  validatePort,
} from '../../src/services/sslChecker.js';
import { isValidWebhookUrl } from '../../src/utils/urlValidation.js';

describe('SSRF protection & URL validation', () => {
  it('blocks IPv4 loopback, private, link-local, 0.0.0.0, and cloud metadata IPs', () => {
    expect(isBlockedIp('127.0.0.1')).toBe(true);
    expect(isBlockedIp('127.255.0.1')).toBe(true);
    expect(isBlockedIp('10.0.0.1')).toBe(true);
    expect(isBlockedIp('172.16.0.1')).toBe(true);
    expect(isBlockedIp('172.31.255.254')).toBe(true);
    expect(isBlockedIp('192.168.1.1')).toBe(true);
    expect(isBlockedIp('169.254.169.254')).toBe(true);
    expect(isBlockedIp('0.0.0.0')).toBe(true);
    expect(isBlockedIp('100.64.0.1')).toBe(true);
  });

  it('blocks IPv6 loopback, link-local, unique-local, IPv4-mapped, and metadata IPs', () => {
    expect(isBlockedIp('::1')).toBe(true);
    expect(isBlockedIp('::')).toBe(true);
    expect(isBlockedIp('fe80::1')).toBe(true);
    expect(isBlockedIp('fe80::1%eth0')).toBe(true);
    expect(isBlockedIp('fc00::1')).toBe(true);
    expect(isBlockedIp('fd00:ec2::254')).toBe(true);
    expect(isBlockedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedIp('::ffff:169.254.169.254')).toBe(true);
    expect(isBlockedIp('::ffff:10.0.0.5')).toBe(true);
    expect(isBlockedIp('::ffff:7f00:1')).toBe(true);
  });

  it('allows public IPv4 and IPv6 addresses', () => {
    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('8.8.8.8')).toBe(false);
    expect(isBlockedIp('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
  });

  it('rejects localhost, internal hostnames, and non-allowed ports', () => {
    expect(() => validateHostnameSyntax('localhost')).toThrow(/not allowed/i);
    expect(() => validateHostnameSyntax('sub.localhost')).toThrow(/not allowed/i);
    expect(() => validateHostnameSyntax('db.internal')).toThrow(/not allowed/i);

    expect(validatePort(443)).toBe(443);
    expect(validatePort(8443)).toBe(8443);
    expect(() => validatePort(80)).toThrow(/allowed TLS ports/i);
    expect(() => validatePort(22)).toThrow(/allowed TLS ports/i);
  });

  it('resolves DNS first and rejects if any returned IP is private/metadata', async () => {
    await expect(
      resolveAndValidateHost('rebind.example.com', 443, async () => [
        { address: '93.184.216.34', family: 4 },
        { address: '169.254.169.254', family: 4 },
      ])
    ).rejects.toThrow(/blocked IP/i);

    const valid = await resolveAndValidateHost('example.com', 443, async () => [
      { address: '93.184.216.34', family: 4 },
    ]);
    expect(valid).toEqual({
      hostname: 'example.com',
      port: 443,
      resolvedIp: '93.184.216.34',
    });
  });

  it('restricts webhookUrl strictly to HTTPS Slack or Discord webhooks', () => {
    expect(isValidWebhookUrl('')).toBe(true);
    expect(isValidWebhookUrl('https://hooks.slack.com/services/T123/B456/XYZ')).toBe(true);
    expect(isValidWebhookUrl('https://discord.com/api/webhooks/12345/abcdef')).toBe(true);
    expect(isValidWebhookUrl('https://discordapp.com/api/webhooks/12345/abcdef')).toBe(true);

    expect(isValidWebhookUrl('http://hooks.slack.com/services/T123/B456/XYZ')).toBe(false);
    expect(isValidWebhookUrl('https://evil.com/services/T123')).toBe(false);
    expect(isValidWebhookUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isValidWebhookUrl('https://hooks.slack.com:8443/services/T123')).toBe(false);
    expect(isValidWebhookUrl('https://hooks.slack.com/other/path')).toBe(false);
  });
});
