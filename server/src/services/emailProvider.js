import { Resend } from 'resend';
import { getEnv } from '../config/env.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildDigestEmail({ owner, items, dateKey }) {
  const subject = `[ExpiryWatch] ${items.length} item(s) require attention (${dateKey})`;

  const lines = items.map((entry) => {
    const expiry = entry.expiresAt
      ? new Date(entry.expiresAt).toISOString().slice(0, 10)
      : 'Unknown';
    return `- ${entry.name} (${entry.type}) | Status: ${entry.status} | Expires: ${expiry}`;
  });

  const text = [
    `Hello ${owner.email},`,
    '',
    `Here is your ExpiryWatch daily digest for ${dateKey}:`,
    ...lines,
    '',
    'Log in to ExpiryWatch to review and renew these items.',
  ].join('\n');

  const rowsHtml = items
    .map((entry) => {
      const expiry = entry.expiresAt
        ? new Date(entry.expiresAt).toISOString().slice(0, 10)
        : 'Unknown';
      return `<tr>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(entry.name)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(entry.type)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(entry.status)}</td>
        <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(expiry)}</td>
      </tr>`;
    })
    .join('');

  const html = `
    <div style="font-family:sans-serif;color:#0f172a;">
      <h2>ExpiryWatch Daily Digest (${escapeHtml(dateKey)})</h2>
      <p>The following tracked items reached an expiry notification milestone:</p>
      <table style="border-collapse:collapse;width:100%;max-width:640px;">
        <thead>
          <tr style="background:#f1f5f9;text-align:left;">
            <th style="padding:6px 10px;">Item</th>
            <th style="padding:6px 10px;">Type</th>
            <th style="padding:6px 10px;">Status</th>
            <th style="padding:6px 10px;">Expires</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  return { subject, text, html };
}

export function buildTestEmail({ to, accountEmail, frequency = 'daily' }) {
  const subject = '[ExpiryWatch] Test notification email';
  const text = [
    `Hello ${accountEmail},`,
    '',
    `This is a test notification from ExpiryWatch confirming email delivery to ${to}.`,
    `Current digest frequency: ${frequency}.`,
    '',
    'No action is needed.',
  ].join('\n');

  const html = `
    <div style="font-family:sans-serif;color:#0f172a;max-width:560px;">
      <h2 style="margin-bottom:8px;">ExpiryWatch Test Notification</h2>
      <p style="color:#475569;">
        This confirms that your expiry digest alerts are configured to deliver to
        <strong>${escapeHtml(to)}</strong>.
      </p>
      <p style="color:#475569;font-size:14px;">
        Account: ${escapeHtml(accountEmail)} &bull; Digest cadence: <strong>${escapeHtml(frequency)}</strong>
      </p>
    </div>
  `;

  return { subject, text, html };
}

function resolveResendClient(resendClient) {
  const { resendApiKey, resendFrom } = getEnv();
  const client =
    resendClient ||
    (resendApiKey && !resendApiKey.includes('placeholder') ? new Resend(resendApiKey) : null);
  return { client, resendFrom };
}

async function deliverEmail({ resendClient, to, subject, text, html }) {
  const { client, resendFrom } = resolveResendClient(resendClient);

  if (!client) {
    return { skipped: true, reason: 'missing_resend_api_key', to };
  }

  const response = await client.emails.send({
    from: resendFrom,
    to,
    subject,
    text,
    html,
  });

  if (response?.error) {
    throw new Error(`Resend error: ${response.error.message || 'Unknown error'}`);
  }

  return { sent: true, id: response?.data?.id || null, to };
}

export function createEmailProvider(resendClient = null) {
  return {
    async send({ owner, items, dateKey }) {
      const to = owner.notifications?.emailAddress?.trim() || owner.email;
      const { subject, text, html } = buildDigestEmail({ owner, items, dateKey });
      return deliverEmail({ resendClient, to, subject, text, html });
    },
    async sendTest({ to, accountEmail, frequency = 'daily' }) {
      const { subject, text, html } = buildTestEmail({ to, accountEmail, frequency });
      return deliverEmail({ resendClient, to, subject, text, html });
    },
  };
}

export const emailProvider = createEmailProvider();
