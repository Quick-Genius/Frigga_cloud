import { Item } from '../models/Item.js';
import { JobRun } from '../models/JobRun.js';
import { User } from '../models/User.js';
import { logItemEvent } from './itemService.js';
import { notifier as defaultNotifier } from './notifier.js';
import { checkSslItem } from './sslChecker.js';
import { getDaysRemaining, getMilestoneForDays, getStatus, shouldNotify } from './statusEngine.js';

const STALE_RUNNING_MS = 10 * 60 * 1000;
const MS_PER_DAY = 86_400_000;
const FREQUENCY_DAYS = {
  daily: 1,
  weekly: 7,
  monthly: 30,
};

function startOfUtcDayMs(date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function isDueForDigest(owner, now = new Date()) {
  const frequency = owner?.notifications?.frequency || 'daily';
  if (frequency === 'daily' || !owner?.notifications?.lastDigestSentAt) {
    return true;
  }
  const requiredDays = FREQUENCY_DAYS[frequency] || 1;
  const lastSentDay = startOfUtcDayMs(new Date(owner.notifications.lastDigestSentAt));
  const today = startOfUtcDayMs(now);
  return today - lastSentDay >= requiredDays * MS_PER_DAY;
}

export function formatDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

async function acquireJobRunLock(dateKey, now) {
  await JobRun.init();
  try {
    const jobRun = await JobRun.create({
      dateKey,
      status: 'running',
      startedAt: now,
    });
    return { acquired: true, jobRun };
  } catch (err) {
    if (err?.code !== 11000) {
      throw err;
    }
  }

  const existing = await JobRun.findOne({ dateKey });
  if (!existing) {
    return { acquired: false, reason: 'lock_unavailable', jobRun: null };
  }

  if (existing.status === 'completed') {
    return { acquired: false, reason: 'already_completed', jobRun: existing };
  }

  if (existing.status === 'running') {
    const elapsedMs = now.getTime() - new Date(existing.startedAt).getTime();
    if (elapsedMs <= STALE_RUNNING_MS) {
      return { acquired: false, reason: 'already_running', jobRun: existing };
    }

    const takenOver = await JobRun.findOneAndUpdate(
      { _id: existing._id, status: 'running', startedAt: existing.startedAt },
      { $set: { startedAt: now, finishedAt: null, error: null } },
      { new: true }
    );

    if (!takenOver) {
      return { acquired: false, reason: 'already_running', jobRun: existing };
    }
    return { acquired: true, jobRun: takenOver };
  }

  // Failed run can be retried safely while preserving perOwnerDigests
  const retried = await JobRun.findOneAndUpdate(
    { _id: existing._id, status: 'failed' },
    { $set: { status: 'running', startedAt: now, finishedAt: null, error: null } },
    { new: true }
  );

  if (!retried) {
    return { acquired: false, reason: 'already_running', jobRun: existing };
  }
  return { acquired: true, jobRun: retried };
}

export async function runDaily({
  now = new Date(),
  notifier = defaultNotifier,
  lookupFn,
  connectFn,
} = {}) {
  const dateKey = formatDateKey(now);
  const lock = await acquireJobRunLock(dateKey, now);

  if (!lock.acquired) {
    return {
      skipped: true,
      reason: lock.reason,
      jobRun: lock.jobRun ? lock.jobRun.toJSON() : null,
    };
  }

  const jobRun = lock.jobRun;
  const stats = {
    itemsChecked: 0,
    statusChanges: 0,
    notificationsSent: jobRun.stats?.notificationsSent || 0,
    failures: 0,
  };

  try {
    const items = await Item.find({});
    const ownerDigests = new Map();

    for (const item of items) {
      stats.itemsChecked += 1;
      try {
        const previousStatus = item.status;

        // Every SSL item with a hostname is re-inspected daily, whoever created it. The live
        // certificate is the source of truth; a CI push must never freeze an item on a stale date.
        if (item.type === 'ssl' && (item.source === 'auto' || item.source === 'api')) {
          const sslOutcome = await checkSslItem(item, {
            userId: null,
            now,
            lookupFn,
            connectFn,
          });
          if (!sslOutcome.ok) {
            stats.failures += 1;
          }
          if (item.status !== previousStatus) {
            stats.statusChanges += 1;
            await logItemEvent({
              itemId: item._id,
              userId: null,
              eventType: 'status_changed',
              previousStatus,
              newStatus: item.status,
              metadata: { source: 'daily_job', dateKey },
            });
          }
        } else {
          const nextStatus = getStatus(item.expiresAt, item.criticality, now);
          if (item.status !== nextStatus) {
            item.status = nextStatus;
            await item.save();
            stats.statusChanges += 1;
            await logItemEvent({
              itemId: item._id,
              userId: null,
              eventType: 'status_changed',
              previousStatus,
              newStatus: nextStatus,
              metadata: { source: 'daily_job', dateKey },
            });
          }
        }

        const daysRemaining = getDaysRemaining(item.expiresAt, now);
        const milestone = getMilestoneForDays(daysRemaining);
        if (shouldNotify(item, milestone)) {
          const ownerId = item.owner.toString();
          if (!ownerDigests.has(ownerId)) {
            ownerDigests.set(ownerId, []);
          }
          ownerDigests.get(ownerId).push({ item, milestone });
        }
      } catch {
        stats.failures += 1;
      }
    }

    for (const [ownerId, entries] of ownerDigests.entries()) {
      if (jobRun.perOwnerDigests.get(ownerId)) {
        continue;
      }

      try {
        const owner = await User.findById(ownerId).select('-passwordHash').lean();
        if (!owner || !isDueForDigest(owner, now)) {
          continue;
        }

        await notifier.send({
          owner,
          items: entries.map((e) => e.item.toJSON()),
          milestones: entries.map((e) => e.milestone),
          dateKey,
        });

        await User.updateOne({ _id: ownerId }, { $set: { 'notifications.lastDigestSentAt': now } });

        jobRun.perOwnerDigests.set(ownerId, true);
        await jobRun.save();

        for (const { item, milestone } of entries) {
          item.lastNotifiedMilestone = milestone;
          await item.save();
        }

        stats.notificationsSent += 1;
      } catch {
        stats.failures += 1;
      }
    }

    jobRun.status = 'completed';
    jobRun.finishedAt = new Date();
    jobRun.stats = stats;
    await jobRun.save();

    return {
      skipped: false,
      jobRun: jobRun.toJSON(),
    };
  } catch (err) {
    jobRun.status = 'failed';
    jobRun.finishedAt = new Date();
    jobRun.stats = stats;
    jobRun.error = err.message;
    await jobRun.save();
    throw err;
  }
}
