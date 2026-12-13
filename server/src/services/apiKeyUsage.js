import { ApiKey } from '../models/ApiKey.js';
import { ApiKeyUsage, USAGE_RETENTION_DAYS } from '../models/ApiKeyUsage.js';

const MS_PER_DAY = 86_400_000;

export function utcDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function truncate(message, max = 300) {
  const text = String(message || '');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Records one authenticated API request against a key: lifetime totals, today's bucket, lastUsedAt,
 * and (when something went wrong) the latest error. Never throws; telemetry must not fail a request.
 */
export async function recordKeyUsage(
  apiKeyId,
  { kind = 'ingest', summary = null, error = null } = {}
) {
  const now = new Date();
  const day = utcDay(now);
  const inc = { requests: 1 };
  if (kind === 'read') {
    inc.reads = 1;
  } else if (summary) {
    inc.items = summary.received;
    inc.created = summary.created;
    inc.updated = summary.updated;
    inc.unchanged = summary.unchanged;
    inc.failed = summary.failed;
  }

  const keyInc = Object.fromEntries(
    Object.entries(inc)
      .filter(([field]) => field !== 'reads')
      .map(([field, value]) => [`stats.${field}`, value])
  );
  const keySet = { lastUsedAt: now };
  if (error) {
    keySet.lastError = { message: truncate(error), at: now };
  }

  const bucket = () =>
    ApiKeyUsage.updateOne(
      { key: apiKeyId, day },
      {
        $inc: inc,
        $setOnInsert: { expireAt: new Date(day.getTime() + USAGE_RETENTION_DAYS * MS_PER_DAY) },
      },
      { upsert: true }
    );

  try {
    await Promise.all([
      ApiKey.updateOne({ _id: apiKeyId }, { $inc: keyInc, $set: keySet }),
      bucket().catch(async (err) => {
        // Two first-requests of the day can race on the upsert; the loser simply retries once.
        if (err?.code === 11000) await bucket();
        else throw err;
      }),
    ]);
  } catch {
    // Telemetry only.
  }
}

/** Zero-filled daily series for the last `days` UTC days, oldest first. */
export async function getKeyUsageSeries(apiKeyId, days = 14, now = new Date()) {
  const today = utcDay(now);
  const start = new Date(today.getTime() - (days - 1) * MS_PER_DAY);
  const rows = await ApiKeyUsage.find({ key: apiKeyId, day: { $gte: start } }).lean();
  const byDay = new Map(rows.map((row) => [row.day.toISOString().slice(0, 10), row]));

  const series = [];
  for (let i = 0; i < days; i += 1) {
    const dayDate = new Date(start.getTime() + i * MS_PER_DAY);
    const key = dayDate.toISOString().slice(0, 10);
    const row = byDay.get(key);
    series.push({
      day: key,
      requests: row?.requests || 0,
      reads: row?.reads || 0,
      items: row?.items || 0,
      created: row?.created || 0,
      updated: row?.updated || 0,
      unchanged: row?.unchanged || 0,
      failed: row?.failed || 0,
    });
  }
  return series;
}
