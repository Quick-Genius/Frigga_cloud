import axios from 'axios';
import { isValidWebhookUrl } from '../utils/urlValidation.js';

// Item names can now come from automated pipelines, so they are treated as untrusted text.
const ZERO_WIDTH_SPACE = '\u200b';

// Slack: <, > and & are control characters (<!channel>, <https://x|label>). Entity-escape them.
function escapeSlack(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Discord: backslash-escape markdown (incl. masked links) and defuse @everyone / @here / <@id> mentions.
function escapeDiscord(text) {
  return String(text)
    .replace(/([\\*_~`|>[\]()])/g, '\\$1')
    .replace(/@/g, `@${ZERO_WIDTH_SPACE}`)
    .replace(/</g, `<${ZERO_WIDTH_SPACE}`);
}

function lineFor(item, escape) {
  const expiry = item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 10) : 'Unknown';
  return `• *${escape(item.name)}* (${item.type}) — *${item.status}* (expires ${expiry})`;
}

export function buildWebhookPayload({ owner, items, dateKey }) {
  const header = `ExpiryWatch Digest (${dateKey}) for ${owner.email}:\n`;
  const text = header + items.map((item) => lineFor(item, escapeSlack)).join('\n');
  const content = header + items.map((item) => lineFor(item, escapeDiscord)).join('\n');

  return {
    text,
    content,
    // Discord: never ping anyone from a digest, whatever the item names contain.
    allowed_mentions: { parse: [] },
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
