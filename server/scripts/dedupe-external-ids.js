#!/usr/bin/env node
// One-off cleanup for databases created before the unique (owner, externalId) index worked.
//
//   node scripts/dedupe-external-ids.js            dry run: report duplicate groups, change nothing
//   node scripts/dedupe-external-ids.js --apply    keep the OLDEST item of each group, merge nothing else,
//                                                  delete the extras (and their events), then build the index
//
// Reads MONGO_URI from the environment (or server/.env). Back up the database before using --apply.
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { Item } from '../src/models/Item.js';
import { ItemEvent } from '../src/models/ItemEvent.js';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../.env'), override: false });
dotenv.config({ path: path.resolve(here, '../../.env'), override: false });

const apply = process.argv.includes('--apply');

if (!process.env.MONGO_URI) {
  console.error('MONGO_URI is required');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);

const groups = await Item.aggregate([
  { $match: { externalId: { $gt: '' } } },
  {
    $group: {
      _id: { owner: '$owner', externalId: '$externalId' },
      ids: { $push: '$_id' },
      createdAts: { $push: '$createdAt' },
      count: { $sum: 1 },
    },
  },
  { $match: { count: { $gt: 1 } } },
]);

let surplus = 0;
const toDelete = [];
for (const group of groups) {
  const ordered = group.ids
    .map((id, i) => ({ id, createdAt: group.createdAts[i] }))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const extras = ordered.slice(1).map((entry) => entry.id);
  surplus += extras.length;
  toDelete.push(...extras);
  console.log(
    `owner=${group.owner ?? group._id.owner} externalId="${group._id.externalId}": ${group.count} copies, keeping ${ordered[0].id}`
  );
}

console.log(`\n${groups.length} duplicate group(s), ${surplus} surplus item(s).`);

if (!apply) {
  console.log('Dry run only. Re-run with --apply to delete the surplus items.');
} else if (toDelete.length > 0) {
  const events = await ItemEvent.deleteMany({ item: { $in: toDelete } });
  const items = await Item.deleteMany({ _id: { $in: toDelete } });
  console.log(`Deleted ${items.deletedCount} item(s) and ${events.deletedCount} event(s).`);
}

if (apply || groups.length === 0) {
  await Item.syncIndexes();
  const indexes = await Item.collection.indexes();
  const ok = indexes.some((i) => i.unique && i.key.owner === 1 && i.key.externalId === 1);
  console.log(
    ok ? 'Unique (owner, externalId) index is in place.' : 'WARNING: unique index is still missing.'
  );
}

await mongoose.disconnect();
