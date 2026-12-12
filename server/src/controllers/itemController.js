import {
  createItem,
  deleteItem,
  getItemById,
  listItems,
  updateItem,
} from '../services/itemService.js';
import { Item } from '../models/Item.js';
import { buildOwnerScope } from '../services/itemService.js';
import { checkSslItem } from '../services/sslChecker.js';
import { AppError } from '../utils/AppError.js';

export async function list(req, res) {
  const result = await listItems(req.validatedQuery || req.query, req.user);
  res.status(200).json(result);
}

export async function create(req, res) {
  const item = await createItem(req.body, req.user);
  res.status(201).json({ item });
}

export async function getOne(req, res) {
  const result = await getItemById(req.params.id, req.user);
  res.status(200).json(result);
}

export async function update(req, res) {
  const item = await updateItem(req.params.id, req.body, req.user);
  res.status(200).json({ item });
}

export async function remove(req, res) {
  const result = await deleteItem(req.params.id, req.user);
  res.status(200).json(result);
}

export async function checkNow(req, res) {
  const item = await Item.findOne(buildOwnerScope(req.user, { _id: req.params.id }));
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  const outcome = await checkSslItem(item, { userId: req.user.id });
  res.status(200).json({
    item: outcome.item,
    check: {
      ok: outcome.ok,
      ...(outcome.error ? { error: outcome.error } : {}),
    },
  });
}
