import { describe, expect, it, vi } from 'vitest';
import { createEmailProvider } from '../../src/services/emailProvider.js';
import { createNotifier } from '../../src/services/notifier.js';
import { createWebhookProvider } from '../../src/services/webhookProvider.js';

describe('Notifier, EmailProvider (Gmail SMTP), and WebhookProvider', () => {
  const owner = {
    email: 'owner@example.com',
    webhookUrl: 'https://hooks.slack.com/services/T123/B456/XYZ',
    notifications: { email: true, webhook: true },
  };
  const items = [
    {
      _id: 'i1',
      name: 'API TLS',
      type: 'ssl',
      status: 'Critical',
      expiresAt: new Date('2026-12-18T00:00:00Z'),
    },
    {
      _id: 'i2',
      name: 'Stripe Key',
      type: 'api_key',
      status: 'Expiring soon',
      expiresAt: new Date('2026-12-28T00:00:00Z'),
    },
  ];

  it('sends one grouped email per owner via Gmail SMTP transport', async () => {
    const mockTransport = {
      sendMail: vi.fn().mockResolvedValue({ messageId: 'smtp-msg-1' }),
    };
    const emailProv = createEmailProvider(mockTransport);
    const webhookProv = { send: vi.fn().mockResolvedValue({ sent: true }) };
    const notifier = createNotifier({ emailProvider: emailProv, webhookProvider: webhookProv });

    await notifier.send({ owner, items, milestones: [7, 14], dateKey: '2026-12-12' });

    expect(mockTransport.sendMail).toHaveBeenCalledTimes(1);
    const callArg = mockTransport.sendMail.mock.calls[0][0];
    expect(callArg.to).toBe('owner@example.com');
    expect(callArg.text).toContain('API TLS');
    expect(callArg.text).toContain('Stripe Key');
    expect(webhookProv.send).toHaveBeenCalledTimes(1);
  });

  it('sends webhook POST with maxRedirects: 0 and rejects non-Slack/Discord URLs', async () => {
    const mockHttp = {
      post: vi.fn().mockResolvedValue({ status: 200 }),
    };
    const webhookProv = createWebhookProvider(mockHttp);

    const res = await webhookProv.send({ owner, items, dateKey: '2026-12-12' });
    expect(res.sent).toBe(true);
    expect(mockHttp.post).toHaveBeenCalledWith(
      owner.webhookUrl,
      expect.objectContaining({
        dateKey: '2026-12-12',
        text: expect.stringContaining('API TLS'),
      }),
      expect.objectContaining({
        timeout: 5000,
        maxRedirects: 0,
      })
    );

    const evilOwner = { ...owner, webhookUrl: 'https://evil.example.com/hook' };
    await expect(
      webhookProv.send({ owner: evilOwner, items, dateKey: '2026-12-12' })
    ).rejects.toThrow(/Invalid webhook URL/i);
  });

  it('routes digest to notifications.emailAddress override and supports sendTest', async () => {
    const mockTransport = {
      sendMail: vi.fn().mockResolvedValue({ messageId: 'smtp-override-1' }),
    };
    const emailProv = createEmailProvider(mockTransport);
    const customOwner = {
      email: 'owner@example.com',
      notifications: { email: true, emailAddress: 'oncall@company.com', frequency: 'weekly' },
    };

    const digestResult = await emailProv.send({
      owner: customOwner,
      items,
      dateKey: '2026-12-12',
    });
    expect(digestResult).toEqual({
      sent: true,
      id: 'smtp-override-1',
      to: 'oncall@company.com',
    });
    expect(mockTransport.sendMail.mock.calls[0][0].to).toBe('oncall@company.com');
    expect(mockTransport.sendMail.mock.calls[0][0].html).toContain('Open Expiry Dashboard');

    const testResult = await emailProv.sendTest({
      to: 'alerts@company.com',
      accountEmail: 'owner@example.com',
      frequency: 'weekly',
    });
    expect(testResult).toEqual({ sent: true, id: 'smtp-override-1', to: 'alerts@company.com' });
    expect(mockTransport.sendMail.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        to: 'alerts@company.com',
        subject: '[ExpiryWatch] Test notification email',
      })
    );
    expect(mockTransport.sendMail.mock.calls[1][0].html).toContain(
      'Your email alerts are connected'
    );
    expect(mockTransport.sendMail.mock.calls[1][0].html).toContain('Weekly (every 7 days)');
  });

  it('rejects redirect responses when httpClient enforces validateStatus', async () => {
    const mockHttp = {
      post: vi.fn().mockImplementation((_url, _data, config) => {
        expect(config.maxRedirects).toBe(0);
        expect(config.validateStatus(302)).toBe(false);
        expect(config.validateStatus(200)).toBe(true);
        return Promise.reject(new Error('Request failed with status code 302'));
      }),
    };
    const webhookProv = createWebhookProvider(mockHttp);

    await expect(webhookProv.send({ owner, items, dateKey: '2026-12-12' })).rejects.toThrow(/302/);
  });
});
