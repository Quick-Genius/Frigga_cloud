import mongoose from 'mongoose';

const jobRunSchema = new mongoose.Schema(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true, // YYYY-MM-DD idempotency lock: prevents concurrent/duplicate daily runs
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed'],
      required: true,
      default: 'running',
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    stats: {
      itemsChecked: { type: Number, default: 0 },
      statusChanges: { type: Number, default: 0 },
      notificationsSent: { type: Number, default: 0 },
      failures: { type: Number, default: 0 },
    },
    // Tracks ownerId -> true so retrying a failed/stale run never double-sends daily digests
    perOwnerDigests: {
      type: Map,
      of: Boolean,
      default: () => new Map(),
    },
    error: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const JobRun = mongoose.model('JobRun', jobRunSchema);
