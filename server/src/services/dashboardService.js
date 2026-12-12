import mongoose from 'mongoose';
import { Item, ITEM_STATUSES } from '../models/Item.js';
import { getDaysRemaining } from './statusEngine.js';

export async function getDashboardStats(user, now = new Date()) {
  const matchStage = user.role === 'admin' ? {} : { owner: new mongoose.Types.ObjectId(user.id) };

  const [statusAgg, items] = await Promise.all([
    Item.aggregate([{ $match: matchStage }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Item.find(matchStage)
      .sort({ expiresAt: 1, createdAt: -1 })
      .select('name type status criticality expiresAt hostname port lastCheckError')
      .lean(),
  ]);

  const counts = { total: 0 };
  for (const status of ITEM_STATUSES) {
    counts[status] = 0;
  }
  for (const row of statusAgg) {
    if (row._id in counts) {
      counts[row._id] = row.count;
    }
    counts.total += row.count;
  }

  const needsAttention = items.filter((item) => item.status !== 'OK').slice(0, 10);

  const upcomingGroups = {
    overdue: [],
    thisWeek: [],
    next30Days: [],
    later: [],
    unknown: [],
  };

  for (const item of items) {
    if (!item.expiresAt) {
      upcomingGroups.unknown.push(item);
      continue;
    }
    const days = getDaysRemaining(item.expiresAt, now);
    if (days <= 0) {
      upcomingGroups.overdue.push(item);
    } else if (days <= 7) {
      upcomingGroups.thisWeek.push(item);
    } else if (days <= 30) {
      upcomingGroups.next30Days.push(item);
    } else {
      upcomingGroups.later.push(item);
    }
  }

  return {
    counts,
    needsAttention,
    upcomingGroups,
  };
}
