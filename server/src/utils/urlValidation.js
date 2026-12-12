const ALLOWED_WEBHOOK_HOSTS = new Set(['hooks.slack.com', 'discord.com', 'discordapp.com']);

export function isValidWebhookUrl(rawUrl) {
  if (!rawUrl) {
    return true;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  if (parsed.username || parsed.password || parsed.port) {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_WEBHOOK_HOSTS.has(host)) {
    return false;
  }

  if (host === 'hooks.slack.com') {
    return parsed.pathname.startsWith('/services/');
  }

  return parsed.pathname.startsWith('/api/webhooks/');
}

export function isValidOptionalHttpUrl(rawUrl) {
  if (!rawUrl) {
    return true;
  }

  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
