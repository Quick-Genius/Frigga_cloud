import nodemailer from 'nodemailer';
import { getEnv } from '../config/env.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CADENCE_LABELS = {
  daily: 'Daily (once every 24h)',
  weekly: 'Weekly (every 7 days)',
  monthly: 'Monthly (every 30 days)',
};

const TYPE_LABELS = {
  ssl: 'SSL / TLS',
  domain: 'Domain',
  api_key: 'API Key',
  subscription: 'Subscription',
  other: 'Asset',
};

const STATUS_STYLES = {
  Expired: { bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
  Critical: { bg: '#fff1f2', fg: '#be123c', border: '#fecdd3' },
  'Expiring soon': { bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
  OK: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
  Unknown: { bg: '#f1f5f9', fg: '#475569', border: '#cbd5e1' },
};

function resolvePrimaryClientUrl() {
  const raw = getEnv().clientUrl || 'http://localhost:5173';
  const first = raw
    .split(',')
    .map((entry) => entry.trim())
    .find(Boolean);
  return (first || 'http://localhost:5173').replace(/\/+$/, '');
}

function renderStatusPill(status) {
  const tone = STATUS_STYLES[status] || STATUS_STYLES.Unknown;
  return `<span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;line-height:1.4;background:${tone.bg};color:${tone.fg};border:1px solid ${tone.border};white-space:nowrap;">${escapeHtml(status)}</span>`;
}

function wrapEmailLayout({
  preheader,
  eyebrow,
  heading,
  intro,
  bodyHtml,
  ctaLabel,
  ctaHref,
  footerNote,
}) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f5f7;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:24px 32px 18px;border-bottom:1px solid #f1f5f9;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block;width:10px;height:10px;border-radius:999px;background-color:#4f46e5;margin-right:8px;vertical-align:middle;"></span>
                      <span style="font-size:15px;font-weight:700;letter-spacing:-0.01em;color:#0f172a;vertical-align:middle;">ExpiryWatch</span>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#eef2ff;color:#4338ca;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(eyebrow)}</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px 12px;">
                <h1 style="margin:0 0 10px;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.02em;color:#0f172a;">${escapeHtml(heading)}</h1>
                <p style="margin:0;font-size:15px;line-height:1.6;color:#475569;">${intro}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px 8px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px 28px;">
                <a href="${escapeHtml(ctaHref)}" style="display:inline-block;padding:11px 20px;border-radius:10px;background-color:#0f172a;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">${escapeHtml(ctaLabel)}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#f8fafc;border-top:1px solid #f1f5f9;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                  ${escapeHtml(footerNote)}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildDigestEmail({ owner, items, dateKey }) {
  const cadence = owner.notifications?.frequency || 'daily';
  const count = items.length;
  const subject = `[ExpiryWatch] ${count} item(s) require attention (${dateKey})`;
  const appUrl = resolvePrimaryClientUrl();

  const lines = items.map((entry) => {
    const expiry = entry.expiresAt
      ? new Date(entry.expiresAt).toISOString().slice(0, 10)
      : 'Unknown';
    return `- ${entry.name} (${entry.type}) | Status: ${entry.status} | Expires: ${expiry}`;
  });

  const text = [
    `Hello ${owner.email},`,
    '',
    `Here is your ExpiryWatch ${cadence} digest for ${dateKey}:`,
    ...lines,
    '',
    `Review and renew these items in ExpiryWatch: ${appUrl}/dashboard`,
  ].join('\n');

  const rowsHtml = items
    .map((entry) => {
      const expiry = entry.expiresAt
        ? new Date(entry.expiresAt).toISOString().slice(0, 10)
        : 'Unknown';
      const typeLabel = TYPE_LABELS[entry.type] || entry.type;
      return `<tr>
        <td style="padding:12px 14px;border-bottom:1px solid #f1f5f9;font-size:14px;font-weight:600;color:#0f172a;">${escapeHtml(entry.name)}</td>
        <td style="padding:12px 14px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#64748b;">${escapeHtml(typeLabel)}</td>
        <td style="padding:12px 14px;border-bottom:1px solid #f1f5f9;">${renderStatusPill(entry.status)}</td>
        <td style="padding:12px 14px;border-bottom:1px solid #f1f5f9;font-size:13px;color:#334155;font-variant-numeric:tabular-nums;white-space:nowrap;">${escapeHtml(expiry)}</td>
      </tr>`;
    })
    .join('');

  const bodyHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;border-collapse:separate;">
      <thead>
        <tr style="background-color:#f8fafc;">
          <th align="left" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#64748b;">Asset</th>
          <th align="left" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#64748b;">Type</th>
          <th align="left" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#64748b;">Status</th>
          <th align="left" style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#64748b;">Expires</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  const html = wrapEmailLayout({
    preheader: `${count} tracked item(s) reached an expiry threshold as of ${dateKey}.`,
    eyebrow: `${cadence} digest · ${dateKey}`,
    heading: `${count} ${count === 1 ? 'asset requires' : 'assets require'} your attention`,
    intro: `Hi <strong>${escapeHtml(owner.email)}</strong>, the tracked certificates, domains, keys, or subscriptions below crossed an upcoming renewal window.`,
    bodyHtml,
    ctaLabel: 'Open Expiry Dashboard',
    ctaHref: `${appUrl}/dashboard`,
    footerNote: `Sent by ExpiryWatch automated monitoring. Update alert cadence anytime in Notification Settings.`,
  });

  return { subject, text, html };
}

export function buildTestEmail({ to, accountEmail, frequency = 'daily' }) {
  const cadenceLabel = CADENCE_LABELS[frequency] || frequency;
  const appUrl = resolvePrimaryClientUrl();
  const subject = '[ExpiryWatch] Test notification email';

  const text = [
    `Hello ${accountEmail},`,
    '',
    `This test email confirms that your ExpiryWatch alerts are ready to deliver to ${to} via Gmail SMTP.`,
    `Active digest cadence: ${cadenceLabel}.`,
    '',
    `You can review or update your alert preferences anytime at ${appUrl}/settings.`,
    'No action is needed.',
  ].join('\n');

  const bodyHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
      <tr>
        <td style="padding:18px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="padding:6px 0;font-size:13px;color:#64748b;width:140px;">Delivery inbox</td>
              <td style="padding:6px 0;font-size:14px;font-weight:600;color:#0f172a;">${escapeHtml(to)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;font-size:13px;color:#64748b;">Account owner</td>
              <td style="padding:6px 0;font-size:14px;color:#334155;">${escapeHtml(accountEmail)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;font-size:13px;color:#64748b;">Digest cadence</td>
              <td style="padding:6px 0;font-size:14px;color:#334155;">${escapeHtml(cadenceLabel)}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;font-size:13px;color:#64748b;">Status</td>
              <td style="padding:6px 0;">${renderStatusPill('OK')}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;

  const html = wrapEmailLayout({
    preheader: `Email alerts for ${accountEmail} are verified to deliver to ${to}.`,
    eyebrow: 'Test Notification',
    heading: 'Your email alerts are connected',
    intro: `This confirmation verifies that ExpiryWatch can reach <strong>${escapeHtml(to)}</strong> over Gmail SMTP. Whenever tracked SSL certificates, domains, API keys, or licenses enter a warning window, you will receive one grouped summary here.`,
    bodyHtml,
    ctaLabel: 'Manage Notification Settings',
    ctaHref: `${appUrl}/settings`,
    footerNote: `No action is needed — you requested this verification from ExpiryWatch Notification Settings.`,
  });

  return { subject, text, html };
}

function resolveSmtpTransport(transporterOverride) {
  const { smtpHost, smtpPort, smtpSecure, smtpUser, smtpPass, smtpFrom } = getEnv();

  if (transporterOverride) {
    return { transporter: transporterOverride, smtpFrom };
  }

  if (
    !smtpUser ||
    !smtpPass ||
    smtpUser.includes('placeholder') ||
    smtpPass.includes('placeholder')
  ) {
    return { transporter: null, smtpFrom };
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  return { transporter, smtpFrom };
}

async function deliverEmail({ transporterOverride, to, subject, text, html }) {
  const { transporter, smtpFrom } = resolveSmtpTransport(transporterOverride);

  if (!transporter) {
    return { skipped: true, reason: 'missing_smtp_credentials', to };
  }

  try {
    const info = await transporter.sendMail({
      from: smtpFrom,
      to,
      subject,
      text,
      html,
    });

    return { sent: true, id: info?.messageId || null, to };
  } catch (error) {
    throw new Error(`SMTP error: ${error?.message || 'Unknown error'}`);
  }
}

export function createEmailProvider(transporterOverride = null) {
  return {
    async send({ owner, items, dateKey }) {
      const to = owner.notifications?.emailAddress?.trim() || owner.email;
      const { subject, text, html } = buildDigestEmail({ owner, items, dateKey });
      return deliverEmail({ transporterOverride, to, subject, text, html });
    },
    async sendTest({ to, accountEmail, frequency = 'daily' }) {
      const { subject, text, html } = buildTestEmail({ to, accountEmail, frequency });
      return deliverEmail({ transporterOverride, to, subject, text, html });
    },
  };
}

export const emailProvider = createEmailProvider();
