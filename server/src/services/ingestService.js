import { Item, ITEM_CRITICALITIES, ITEM_TYPES } from '../models/Item.js';
import { ItemEvent } from '../models/ItemEvent.js';
import { getStatus } from './statusEngine.js';
import { validateHostnameSyntax, validatePort } from './sslChecker.js';
import { isValidOptionalHttpUrl } from '../utils/urlValidation.js';
import { AppError } from '../utils/AppError.js';

function isValidDateString(value) {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

export function validateIngestEntry(entry) {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Each ingest entry must be an object', [
      { path: 'entry', message: 'Each ingest entry must be an object' },
    ]);
  }
  if (typeof entry.externalId !== 'string' || !entry.externalId.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'externalId is required', [
      { path: 'externalId', message: 'externalId is required and must be a string' },
    ]);
  }
  if (entry.externalId.trim().length > 200) {
    throw new AppError(400, 'VALIDATION_ERROR', 'externalId must be 200 characters or fewer', [
      { path: 'externalId', message: 'externalId must be 200 characters or fewer' },
    ]);
  }
  if (typeof entry.name !== 'string' || !entry.name.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'name is required', [
      { path: 'name', message: 'name is required' },
    ]);
  }
  if (entry.name.trim().length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'name must be 120 characters or fewer', [
      { path: 'name', message: 'name must be 120 characters or fewer' },
    ]);
  }
  if (!ITEM_TYPES.includes(entry.type)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'type must be ssl|domain|api_key|subscription|other',
      [{ path: 'type', message: 'type must be ssl, domain, api_key, subscription, or other' }]
    );
  }
  if (entry.criticality !== undefined && !ITEM_CRITICALITIES.includes(entry.criticality)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'criticality must be low|medium|high', [
      { path: 'criticality', message: 'criticality must be low, medium, or high' },
    ]);
  }
  if (entry.notes !== undefined && (typeof entry.notes !== 'string' || entry.notes.length > 2000)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'notes must be a string up to 2000 characters', [
      { path: 'notes', message: 'notes must be a string up to 2000 characters' },
    ]);
  }
  if (
    entry.renewalUrl !== undefined &&
    (typeof entry.renewalUrl !== 'string' ||
      entry.renewalUrl.length > 500 ||
      !isValidOptionalHttpUrl(entry.renewalUrl.trim()))
  ) {
    throw new AppError(400, 'VALIDATION_ERROR', 'renewalUrl must be a valid HTTP or HTTPS URL', [
      { path: 'renewalUrl', message: 'renewalUrl must be a valid HTTP or HTTPS URL' },
    ]);
  }
  if (entry.type !== 'ssl') {
    if (!isValidDateString(entry.expiresAt)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'expiresAt is required for non-SSL items', [
        { path: 'expiresAt', message: 'expiresAt is required for non-SSL items' },
      ]);
    }
  } else {
    if (
      entry.expiresAt !== undefined &&
      entry.expiresAt !== null &&
      entry.expiresAt !== '' &&
      !isValidDateString(entry.expiresAt)
    ) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'expiresAt must be a valid ISO date string when provided',
        [{ path: 'expiresAt', message: 'expiresAt must be a valid ISO date string' }]
      );
    }
    if (typeof entry.hostname !== 'string' || !entry.hostname.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'hostname is required for SSL items', [
        { path: 'hostname', message: 'hostname is required for SSL items' },
      ]);
    }
    validateHostnameSyntax(entry.hostname);
    if (entry.port !== undefined && entry.port !== null) {
      if (typeof entry.port === 'boolean' || entry.port === '') {
        validatePort(0);
      }
      validatePort(Number(entry.port));
    }
  }
  return entry;
}

function failureResult(entry, message) {
  return {
    externalId: typeof entry?.externalId === 'string' ? entry.externalId.trim() || null : null,
    result: 'failed',
    error: message,
  };
}

async function upsertEntry(entry, ownerId) {
  const externalId = entry.externalId.trim();
  const name = entry.name.trim();

  // SSRF validation for ssl hostnames (reuse existing checker; no TLS connect during ingest)
  let normalizedHost = '';
  let normalizedPort = 443;
  if (entry.type === 'ssl') {
    normalizedHost = validateHostnameSyntax(entry.hostname);
    normalizedPort =
      entry.port !== undefined && entry.port !== null ? validatePort(Number(entry.port)) : 443;
  }

  // Upsert by (owner, externalId)
  const existing = await Item.findOne({ owner: ownerId, externalId });

  const now = new Date();
  const hasExpiresAt =
    entry.expiresAt !== undefined && entry.expiresAt !== null && entry.expiresAt !== '';
  const expiresAt = hasExpiresAt ? new Date(entry.expiresAt) : null;

  if (existing) {
    // Update existing item
    const prevExpiresAt = existing.expiresAt ? existing.expiresAt.getTime() : null;
    const prevStatus = existing.status;
    const isRenewal =
      prevExpiresAt !== null && expiresAt !== null && expiresAt.getTime() > prevExpiresAt;

    existing.name = name;
    existing.type = entry.type;
    existing.source = 'api';
    existing.criticality = entry.criticality || existing.criticality;
    if (entry.notes !== undefined) {
      existing.notes = entry.notes.trim();
    }
    if (entry.renewalUrl !== undefined) {
      existing.renewalUrl = entry.renewalUrl.trim();
    }
    existing.hostname = entry.type === 'ssl' ? normalizedHost : '';
    existing.port = entry.type === 'ssl' ? normalizedPort : existing.port;
    if (entry.expiresAt !== undefined) {
      existing.expiresAt = expiresAt;
    }
    if (isRenewal) {
      existing.lastNotifiedMilestone = null;
      existing.lastCheckError = null;
    }

    // Recompute status from current expiresAt/criticality
    existing.status = existing.expiresAt
      ? getStatus(existing.expiresAt, existing.criticality, now)
      : 'Unknown';
    await existing.save();

    // Log ItemEvent: 'renewed' if expiresAt moved forward, else 'updated'
    await ItemEvent.create({
      item: existing._id,
      user: ownerId,
      eventType: isRenewal ? 'renewed' : 'updated',
      previousStatus: prevStatus,
      newStatus: existing.status,
      metadata: { source: 'ingest', updatedFields: Object.keys(entry) },
    });

    return { externalId, result: 'updated', id: existing._id.toString() };
  }

  // Create new
  const status = expiresAt ? getStatus(expiresAt, entry.criticality || 'medium', now) : 'Unknown';

  const item = await Item.create({
    name,
    type: entry.type,
    externalId,
    expiresAt,
    source: 'api',
    criticality: entry.criticality || 'medium',
    owner: ownerId,
    notes: entry.notes !== undefined ? entry.notes.trim() : '',
    renewalUrl: entry.renewalUrl !== undefined ? entry.renewalUrl.trim() : '',
    hostname: entry.type === 'ssl' ? normalizedHost : '',
    port: entry.type === 'ssl' ? normalizedPort : 443,
    status,
  });

  await ItemEvent.create({
    item: item._id,
    user: ownerId,
    eventType: 'created',
    previousStatus: null,
    newStatus: status,
    metadata: { source: 'ingest' },
  });

  return { externalId, result: 'created', id: item._id.toString() };
}

export async function ingestItems(entries, ownerId) {
  // Validate every entry's shape first; collect failures per entry
  // Then process entries one by one; one bad entry does not fail the batch
  const results = [];

  for (const entry of entries) {
    try {
      // Strict validation first
      validateIngestEntry(entry);

      const result = await upsertEntry(entry, ownerId);
      results.push(result);
    } catch (err) {
      // Partial success: one bad entry doesn't fail the whole batch
      results.push(failureResult(entry, err.message));
    }
  }

  return results;
}
