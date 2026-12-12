import { emailProvider as defaultEmailProvider } from './emailProvider.js';
import { webhookProvider as defaultWebhookProvider } from './webhookProvider.js';

export function createNotifier({
  emailProvider = defaultEmailProvider,
  webhookProvider = defaultWebhookProvider,
} = {}) {
  return {
    async send({ owner, items, milestones, dateKey }) {
      const results = {};
      const emailEnabled = owner.notifications?.email ?? true;
      const webhookEnabled = Boolean(owner.notifications?.webhook && owner.webhookUrl);

      if (emailEnabled) {
        results.email = await emailProvider.send({ owner, items, milestones, dateKey });
      }

      if (webhookEnabled) {
        results.webhook = await webhookProvider.send({ owner, items, milestones, dateKey });
      }

      return results;
    },
  };
}

export const notifier = createNotifier();
