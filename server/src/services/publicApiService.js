import { z } from 'zod';
import { Item, ITEM_CRITICALITIES, ITEM_STATUSES, ITEM_TYPES } from '../models/Item.js';
import { getDaysRemaining } from './statusEngine.js';

const MS_PER_DAY = 86_400_000;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const publicItemsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
  status: z.enum(ITEM_STATUSES).optional(),
  type: z.enum(ITEM_TYPES).optional(),
  criticality: z.enum(ITEM_CRITICALITIES).optional(),
  externalId: z.string().trim().max(200).optional(),
  search: z.string().trim().max(120).optional(),
  // Everything that expires within N days, INCLUDING already-expired items (they need action most).
  expiringWithinDays: z.coerce.number().int().min(0).max(3650).optional(),
  sort: z
    .enum(['expiresAt', '-expiresAt', 'createdAt', '-createdAt'])
    .optional()
    .default('expiresAt'),
});

const SORTS = {
  expiresAt: { expiresAt: 1, createdAt: -1 },
  '-expiresAt': { expiresAt: -1, createdAt: -1 },
  createdAt: { createdAt: 1 },
  '-createdAt': { createdAt: -1 },
};

/** Stable, documented shape for external consumers (not the internal Mongo document). */
export function serializeItem(item, now = new Date()) {
  return {
    id: item._id.toString(),
    externalId: item.externalId || null,
    name: item.name,
    type: item.type,
    status: item.status,
    criticality: item.criticality,
    expiresAt: item.expiresAt ? new Date(item.expiresAt).toISOString() : null,
    daysRemaining: getDaysRemaining(item.expiresAt, now),
    hostname: item.hostname || null,
    port: item.type === 'ssl' ? item.port : null,
    source: item.source,
    renewalUrl: item.renewalUrl || null,
    lastCheckedAt: item.lastCheckedAt ? new Date(item.lastCheckedAt).toISOString() : null,
    lastCheckError: item.lastCheckError || null,
    createdAt: new Date(item.createdAt).toISOString(),
    updatedAt: new Date(item.updatedAt).toISOString(),
  };
}

// The API key always acts as its owner only. Role is deliberately ignored: an admin's key must not read other tenants.
export async function listItemsForKey(query, ownerId, now = new Date()) {
  const filter = { owner: ownerId };
  if (query.status) filter.status = query.status;
  if (query.type) filter.type = query.type;
  if (query.criticality) filter.criticality = query.criticality;
  if (query.externalId) filter.externalId = query.externalId;
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: pattern }, { hostname: pattern }];
  }
  if (query.expiringWithinDays !== undefined) {
    filter.expiresAt = {
      $ne: null,
      $lte: new Date(now.getTime() + query.expiringWithinDays * MS_PER_DAY),
    };
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    Item.find(filter).sort(SORTS[query.sort]).skip(skip).limit(query.limit).lean(),
    Item.countDocuments(filter),
  ]);

  return {
    items: items.map((item) => serializeItem(item, now)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/** Small, cheap payload for dashboards and uptime-style monitors: counts by status plus the next deadline. */
export async function summaryForKey(ownerId, now = new Date()) {
  const [grouped, next] = await Promise.all([
    Item.aggregate([
      { $match: { owner: ownerId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Item.findOne({ owner: ownerId, expiresAt: { $ne: null } })
      .sort({ expiresAt: 1 })
      .lean(),
  ]);

  const counts = { total: 0 };
  for (const status of ITEM_STATUSES) counts[status] = 0;
  for (const row of grouped) {
    if (row._id in counts) counts[row._id] = row.count;
    counts.total += row.count;
  }

  return {
    counts,
    // true when nothing is Expired or Critical, handy as a single boolean health check
    ok: counts.Expired === 0 && counts.Critical === 0,
    nextExpiry: next ? serializeItem(next, now) : null,
    generatedAt: now.toISOString(),
  };
}
