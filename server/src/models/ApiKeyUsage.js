import mongoose from 'mongoose';

// One document per (key, UTC day). Gives real per-key analytics without logging every request,
// and expires on its own after USAGE_RETENTION_DAYS.
export const USAGE_RETENTION_DAYS = 90;

const apiKeyUsageSchema = new mongoose.Schema({
  key: { type: mongoose.Schema.Types.ObjectId, ref: 'ApiKey', required: true },
  day: { type: Date, required: true },
  requests: { type: Number, default: 0 },
  items: { type: Number, default: 0 },
  created: { type: Number, default: 0 },
  updated: { type: Number, default: 0 },
  unchanged: { type: Number, default: 0 },
  failed: { type: Number, default: 0 },
  reads: { type: Number, default: 0 },
  expireAt: { type: Date, required: true },
});

apiKeyUsageSchema.index({ key: 1, day: 1 }, { unique: true });
apiKeyUsageSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const ApiKeyUsage = mongoose.model('ApiKeyUsage', apiKeyUsageSchema);
