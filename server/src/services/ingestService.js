import { Item, ITEM_CRITICALITIES, ITEM_TYPES } from '../models/Item.js';
import { ItemEvent } from '../models/ItemEvent.js';
import { getStatus } from './statusEngine.js';
import { validateHostnameSyntax, validatePort } from './sslChecker.js';
import { isValidOptionalHttpUrl } from '../utils/urlValidation.js';
import { parseStrictIsoDate } from '../utils/isoDate.js';
import { AppError } from '../utils/AppError.js';

export const MAX_BATCH = 50;
// Items inside one batch are independent (grouped by externalId), so they are processed in parallel.
const CONCURRENCY = 8;
const MAX_WARNINGS_PER_ITEM = 5;

export const KNOWN_FIELDS = new Set([
  'externalId',
  'name',
  'type',
  'expiresAt',
  'criticality',
  'notes',
  'renewalUrl',
  'hostname',
  'port',
]);

const DATE_HELP =
  'expiresAt must be an ISO-8601 date (YYYY-MM-DD) or a timestamp with a timezone (e.g. 2027-09-01T00:00:00Z)';

function reject(path, message) {
  throw new AppError(400, 'VALIDATION_ERROR', message, [{ path, message }]);
}

function shortName(name) {
  const text = String(name);
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}

/**
 * Validates one ingest entry and returns a normalized copy.
 * `expiresAt`: Date when provided, otherwise undefined (meaning "leave the stored value alone").
 * `warnings` lists non-fatal problems such as ignored (probably misspelled) fields.
 */
export function validateIngestEntry(entry) {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    reject('entry', 'Each ingest entry must be an object');
  }

  if (typeof entry.externalId !== 'string' || !entry.externalId.trim()) {
    reject('externalId', 'externalId is required and must be a string');
  }
  if (entry.externalId.trim().length > 200) {
    reject('externalId', 'externalId must be 200 characters or fewer');
  }
  if (typeof entry.name !== 'string' || !entry.name.trim()) {
    reject('name', 'name is required');
  }
  if (entry.name.trim().length > 120) {
    reject('name', 'name must be 120 characters or fewer');
  }
  if (!ITEM_TYPES.includes(entry.type)) {
    reject('type', 'type must be ssl, domain, api_key, subscription, or other');
  }
  if (entry.criticality !== undefined && !ITEM_CRITICALITIES.includes(entry.criticality)) {
    reject('criticality', 'criticality must be low, medium, or high');
  }
  if (entry.notes !== undefined && (typeof entry.notes !== 'string' || entry.notes.length > 2000)) {
    reject('notes', 'notes must be a string up to 2000 characters');
  }
  if (
    entry.renewalUrl !== undefined &&
    (typeof entry.renewalUrl !== 'string' ||
      entry.renewalUrl.length > 500 ||
      !isValidOptionalHttpUrl(entry.renewalUrl.trim()))
  ) {
    reject('renewalUrl', 'renewalUrl must be a valid HTTP or HTTPS URL');
  }

  const warnings = [];
  const isSsl = entry.type === 'ssl';
  const rawExpiry = entry.expiresAt;
  const expiryProvided = rawExpiry !== undefined && rawExpiry !== null && rawExpiry !== '';

  let expiresAt;
  if (!isSsl) {
    if (!expiryProvided) {
      reject('expiresAt', 'expiresAt is required for non-SSL items');
    }
    expiresAt = parseStrictIsoDate(rawExpiry);
    if (!expiresAt) reject('expiresAt', DATE_HELP);
  } else if (expiryProvided) {
    expiresAt = parseStrictIsoDate(rawExpiry);
    if (!expiresAt) reject('expiresAt', DATE_HELP);
  } else if (rawExpiry !== undefined) {
    // null / "" must never erase an expiry the daily TLS check already filled in.
    warnings.push('expiresAt was empty and ignored; SSL expiry is read from the live certificate');
  }

  let hostname = '';
  let port;
  if (isSsl) {
    if (typeof entry.hostname !== 'string' || !entry.hostname.trim()) {
      reject('hostname', 'hostname is required for SSL items');
    }
    hostname = validateHostnameSyntax(entry.hostname);
    if (entry.port !== undefined && entry.port !== null) {
      if (typeof entry.port === 'boolean' || entry.port === '') {
        validatePort(0);
      }
      port = validatePort(Number(entry.port));
    }
  } else if (entry.hostname !== undefined || entry.port !== undefined) {
    warnings.push('hostname and port only apply to ssl items and were ignored');
  }

  for (const field of Object.keys(entry)) {
    if (!KNOWN_FIELDS.has(field)) {
      warnings.push(`unknown field "${shortName(field)}" was ignored`);
    }
  }

  return {
    externalId: entry.externalId.trim(),
    name: entry.name.trim(),
    type: entry.type,
    criticality: entry.criticality,
    notes: entry.notes !== undefined ? entry.notes.trim() : undefined,
    renewalUrl: entry.renewalUrl !== undefined ? entry.renewalUrl.trim() : undefined,
    hostname,
    port,
    expiresAt,
    warnings,
  };
}

function failure(index, entry, message) {
  return {
    index,
    externalId: typeof entry?.externalId === 'string' ? entry.externalId.trim() || null : null,
    result: 'failed',
    error: message,
  };
}

function timeOf(date) {
  return date ? date.getTime() : null;
}

function dayKey(date) {
  return date ? date.toISOString().slice(0, 10) : 'none';
}

function planUpdate(existing, v) {
  const next = {
    name: v.name,
    type: v.type,
    criticality: v.criticality ?? existing.criticality,
    notes: v.notes ?? existing.notes,
    renewalUrl: v.renewalUrl ?? existing.renewalUrl,
    hostname: v.type === 'ssl' ? v.hostname : '',
    port: v.type === 'ssl' ? (v.port ?? existing.port) : existing.port,
    expiresAt: v.expiresAt !== undefined ? v.expiresAt : existing.expiresAt,
    source: 'api',
  };
  const changed = [
    'name',
    'type',
    'criticality',
    'notes',
    'renewalUrl',
    'hostname',
    'port',
    'source',
  ].filter((field) => existing[field] !== next[field]);
  if (timeOf(existing.expiresAt) !== timeOf(next.expiresAt)) {
    changed.push('expiresAt');
  }
  return { next, changed };
}

async function updateExisting(existing, v, ownerId, events, now) {
  const warnings = [...v.warnings];
  const { next, changed } = planUpdate(existing, v);

  if (changed.length === 0) {
    return { result: 'unchanged', id: existing._id.toString(), warnings, doc: existing };
  }

  const previousStatus = existing.status;
  const previousExpiresAt = existing.expiresAt;
  if (changed.includes('type')) {
    warnings.push(`type changed from ${existing.type} to ${next.type}`);
  }

  for (const field of changed) {
    existing[field] = next[field];
  }

  const isRenewal =
    previousExpiresAt !== null &&
    next.expiresAt !== null &&
    next.expiresAt.getTime() > previousExpiresAt.getTime();
  const movedEarlier =
    previousExpiresAt !== null &&
    next.expiresAt !== null &&
    next.expiresAt.getTime() < previousExpiresAt.getTime();

  if (isRenewal) {
    existing.lastNotifiedMilestone = null;
    existing.lastCheckError = null;
  }
  if (movedEarlier) {
    warnings.push(
      `expiresAt moved earlier (${dayKey(previousExpiresAt)} → ${dayKey(next.expiresAt)}); check the pipeline is not pushing stale data`
    );
  }

  existing.status = existing.expiresAt
    ? getStatus(existing.expiresAt, existing.criticality, now)
    : 'Unknown';
  await existing.save();

  events.push({
    item: existing._id,
    user: ownerId,
    eventType: isRenewal ? 'renewed' : 'updated',
    previousStatus,
    newStatus: existing.status,
    metadata: {
      source: 'ingest',
      changedFields: changed,
      ...(isRenewal || movedEarlier
        ? {
            previousExpiresAt: previousExpiresAt ? previousExpiresAt.toISOString() : null,
            newExpiresAt: next.expiresAt ? next.expiresAt.toISOString() : null,
          }
        : {}),
    },
  });

  return { result: 'updated', id: existing._id.toString(), warnings, doc: existing };
}

async function createNew(v, ownerId, events, now) {
  const expiresAt = v.expiresAt ?? null;
  const criticality = v.criticality || 'medium';
  const status = expiresAt ? getStatus(expiresAt, criticality, now) : 'Unknown';

  const item = await Item.create({
    name: v.name,
    type: v.type,
    externalId: v.externalId,
    expiresAt,
    source: 'api',
    criticality,
    owner: ownerId,
    notes: v.notes ?? '',
    renewalUrl: v.renewalUrl ?? '',
    hostname: v.hostname,
    port: v.port ?? 443,
    status,
  });

  events.push({
    item: item._id,
    user: ownerId,
    eventType: 'created',
    previousStatus: null,
    newStatus: status,
    metadata: { source: 'ingest' },
  });

  return { result: 'created', id: item._id.toString(), warnings: [...v.warnings], doc: item };
}

/** Upserts one validated entry. A concurrent writer winning the create race is handled by retrying as an update. */
async function upsertEntry(v, ownerId, current, events, now) {
  let doc = current;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return doc
        ? await updateExisting(doc, v, ownerId, events, now)
        : await createNew(v, ownerId, events, now);
    } catch (err) {
      if (err?.code === 11000 && !doc) {
        doc = await Item.findOne({ owner: ownerId, externalId: v.externalId });
        if (doc) continue;
      }
      throw err;
    }
  }
  throw new AppError(
    409,
    'CONFLICT',
    'Could not save this item because of a concurrent update; retry'
  );
}

function publicError(err) {
  if (err instanceof AppError) return err.message;
  if (err?.name === 'ValidationError') return 'Item failed database validation';
  // Anything else is ours to debug, not the client's to read (no driver/collection/index details).
  if (process.env.NODE_ENV !== 'test') {
    console.error('Ingest item failed:', err);
  }
  return 'Internal error while saving this item';
}

async function runPool(tasks, limit) {
  let cursor = 0;
  async function worker() {
    while (cursor < tasks.length) {
      const mine = cursor;
      cursor += 1;
      await tasks[mine]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
}

export function summarize(results) {
  const summary = { received: results.length, created: 0, updated: 0, unchanged: 0, failed: 0 };
  for (const r of results) {
    summary[r.result] += 1;
  }
  return summary;
}

/**
 * Processes a batch. One bad entry never fails the others. Entries sharing an externalId run in order
 * (create, then update); different externalIds run in parallel. Results keep the input order and carry `index`.
 */
export async function ingestItems(entries, ownerId, { maxItems, now = new Date() } = {}) {
  const results = new Array(entries.length);
  const valid = [];

  entries.forEach((entry, index) => {
    try {
      valid.push({ index, v: validateIngestEntry(entry) });
    } catch (err) {
      results[index] = failure(index, entry, err.message);
    }
  });

  if (valid.length > 0) {
    const ids = [...new Set(valid.map(({ v }) => v.externalId))];
    const existingDocs = await Item.find({ owner: ownerId, externalId: { $in: ids } });
    const byExternalId = new Map(existingDocs.map((doc) => [doc.externalId, doc]));

    // Account-wide item quota: decided up front so parallel workers cannot overshoot it.
    const quotaDenied = new Set();
    const toCreate = ids.filter((id) => !byExternalId.has(id));
    if (maxItems && toCreate.length > 0) {
      const used = await Item.countDocuments({ owner: ownerId });
      let remaining = Math.max(0, maxItems - used);
      for (const id of toCreate) {
        if (remaining > 0) remaining -= 1;
        else quotaDenied.add(id);
      }
    }

    const groups = new Map();
    for (const item of valid) {
      if (!groups.has(item.v.externalId)) groups.set(item.v.externalId, []);
      groups.get(item.v.externalId).push(item);
    }

    const events = [];
    const tasks = [...groups.entries()].map(([externalId, group]) => async () => {
      let current = byExternalId.get(externalId) || null;
      for (const { index, v } of group) {
        if (!current && quotaDenied.has(externalId)) {
          results[index] = failure(
            index,
            { externalId },
            `Item quota reached (${maxItems} items per account). Delete unused items or contact support.`
          );
          continue;
        }
        try {
          const outcome = await upsertEntry(v, ownerId, current, events, now);
          current = outcome.doc;
          const { warnings, doc: _doc, ...rest } = outcome;
          results[index] = {
            index,
            externalId,
            ...rest,
            ...(warnings.length > 0 ? { warnings: warnings.slice(0, MAX_WARNINGS_PER_ITEM) } : {}),
          };
        } catch (err) {
          results[index] = failure(index, { externalId }, publicError(err));
        }
      }
    });

    await runPool(tasks, CONCURRENCY);

    if (events.length > 0) {
      try {
        await ItemEvent.insertMany(events, { ordered: false });
      } catch (err) {
        if (process.env.NODE_ENV !== 'test') {
          console.error('Failed to record ingest events:', err);
        }
      }
    }
  }

  return { results, summary: summarize(results) };
}
