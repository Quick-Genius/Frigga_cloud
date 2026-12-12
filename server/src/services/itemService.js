import { Item } from '../models/Item.js';
import { ItemEvent } from '../models/ItemEvent.js';
import { AppError } from '../utils/AppError.js';
import { getStatus } from './statusEngine.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildOwnerScope(user, baseFilter = {}) {
  if (user.role === 'admin') {
    return { ...baseFilter };
  }
  return { ...baseFilter, owner: user.id };
}

export async function logItemEvent({
  itemId,
  userId = null,
  eventType,
  previousStatus = null,
  newStatus = null,
  metadata = {},
}) {
  return ItemEvent.create({
    item: itemId,
    user: userId,
    eventType,
    previousStatus,
    newStatus,
    metadata,
  });
}

export async function createItem(data, user) {
  const source = data.source || (data.type === 'ssl' ? 'auto' : 'manual');
  const status = getStatus(data.expiresAt, data.criticality);

  const item = await Item.create({
    name: data.name,
    type: data.type,
    expiresAt: data.expiresAt,
    source,
    criticality: data.criticality,
    owner: user.id,
    notes: data.notes,
    renewalUrl: data.renewalUrl,
    hostname: data.type === 'ssl' ? data.hostname : data.hostname || '',
    port: data.port ?? 443,
    status,
  });

  await logItemEvent({
    itemId: item._id,
    userId: user.id,
    eventType: 'created',
    previousStatus: null,
    newStatus: item.status,
    metadata: { type: item.type, source: item.source },
  });

  return item.toJSON();
}

export async function listItems(query, user) {
  const filter = buildOwnerScope(user);

  if (query.status) {
    filter.status = query.status;
  }
  if (query.type) {
    filter.type = query.type;
  }
  if (query.criticality) {
    filter.criticality = query.criticality;
  }
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: pattern }, { hostname: pattern }];
  }

  const sortMap = {
    expiresAt: { expiresAt: 1, createdAt: -1 },
    '-expiresAt': { expiresAt: -1, createdAt: -1 },
    createdAt: { createdAt: 1 },
    '-createdAt': { createdAt: -1 },
  };
  const sort = sortMap[query.sort] || sortMap.expiresAt;

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    Item.find(filter).sort(sort).skip(skip).limit(query.limit).lean(),
    Item.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getItemById(id, user) {
  const item = await Item.findOne(buildOwnerScope(user, { _id: id }));
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  const events = await ItemEvent.find({ item: item._id }).sort({ createdAt: -1 }).limit(50).lean();

  return { item: item.toJSON(), events };
}

export async function updateItem(id, updates, user) {
  const item = await Item.findOne(buildOwnerScope(user, { _id: id }));
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  const nextType = updates.type ?? item.type;
  const nextHostname = updates.hostname ?? item.hostname;
  const nextExpiresAt = updates.expiresAt !== undefined ? updates.expiresAt : item.expiresAt;

  if (nextType === 'ssl' && !nextHostname) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Validation failed', [
      { path: 'hostname', message: 'Hostname is required for SSL certificate items' },
    ]);
  }
  if (nextType !== 'ssl' && nextExpiresAt === null) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Validation failed', [
      { path: 'expiresAt', message: 'Expiry date is required for non-SSL items' },
    ]);
  }

  const previousStatus = item.status;
  const previousExpiresAt = item.expiresAt ? item.expiresAt.getTime() : null;

  const updatableFields = [
    'name',
    'type',
    'expiresAt',
    'source',
    'criticality',
    'notes',
    'renewalUrl',
    'hostname',
    'port',
  ];

  for (const field of updatableFields) {
    if (updates[field] !== undefined) {
      item[field] = updates[field];
    }
  }

  const newExpiresAtMs = item.expiresAt ? item.expiresAt.getTime() : null;
  const isRenewal =
    updates.expiresAt !== undefined &&
    newExpiresAtMs !== null &&
    previousExpiresAt !== null &&
    newExpiresAtMs > previousExpiresAt;

  if (isRenewal) {
    item.lastNotifiedMilestone = null;
    item.lastCheckError = null;
  }

  item.status = getStatus(item.expiresAt, item.criticality);
  await item.save();

  await logItemEvent({
    itemId: item._id,
    userId: user.id,
    eventType: isRenewal ? 'renewed' : 'updated',
    previousStatus,
    newStatus: item.status,
    metadata: {
      updatedFields: Object.keys(updates),
      ...(isRenewal
        ? {
            previousExpiresAt: previousExpiresAt ? new Date(previousExpiresAt).toISOString() : null,
            newExpiresAt: item.expiresAt.toISOString(),
          }
        : {}),
    },
  });

  return item.toJSON();
}

export async function deleteItem(id, user) {
  const item = await Item.findOne(buildOwnerScope(user, { _id: id }));
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  await Promise.all([ItemEvent.deleteMany({ item: item._id }), item.deleteOne()]);

  return { deleted: true, id: item._id.toString() };
}
