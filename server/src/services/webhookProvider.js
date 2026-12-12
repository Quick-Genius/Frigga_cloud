import axios from 'axios';
import { isValidWebhookUrl } from '../utils/urlValidation.js';

export function buildWebhookPayload({ owner, items, dateKey }) {
  const lines = items.map((item) => {
    const expiry = item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 10) : 'Unknown';
    return `• *${item.name}* (${item.type}) — *${item.status}* (expires ${expiry})`;
  });

  const summary = `ExpiryWatch Digest (${dateKey}) for ${owner.email}:\n${lines.join('\n')}`;

  return {
    text: summary,
    content: summary,
    dateKey,
    items: items.map((item) => ({
      id: item._id?.toString(),
      name: item.name,
      type: item.type,
      status: item.status,
      expiresAt: item.expiresAt,
    })),
  };
}

export function createWebhookProvider(httpClient = axios) {
  return {
    async send({ owner, items, dateKey }) {
      if (!owner.webhookUrl) {
        return { skipped: true, reason: 'no_webhook_url' };
      }

      if (!isValidWebhookUrl(owner.webhookUrl)) {
        throw new Error('Invalid webhook URL: only HTTPS Slack or Discord webhooks are permitted');
      }

      const payload = buildWebhookPayload({ owner, items, dateKey });

      const response = await httpClient.post(owner.webhookUrl, payload, {
        timeout: 5000,
        maxRedirects: 0,
        validateStatus: (status) => status >= 200 && status < 300,
      });

      return { sent: true, status: response.status };
    },
  };
}

export const webhookProvider = createWebhookProvider();
