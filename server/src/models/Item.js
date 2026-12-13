import mongoose from 'mongoose';

export const ITEM_TYPES = ['ssl', 'domain', 'api_key', 'subscription', 'other'];
export const ITEM_SOURCES = ['manual', 'auto', 'api'];
export const ITEM_CRITICALITIES = ['low', 'medium', 'high'];
export const ITEM_STATUSES = ['OK', 'Expiring soon', 'Critical', 'Expired', 'Unknown'];

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    externalId: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      enum: ITEM_TYPES,
      required: true,
    },
    // Nullable because SSL items start with expiresAt = null until first successful TLS check
    expiresAt: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      enum: ITEM_SOURCES,
      default: 'manual',
    },
    criticality: {
      type: String,
      enum: ITEM_CRITICALITIES,
      default: 'medium',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    renewalUrl: {
      type: String,
      default: '',
      trim: true,
    },
    hostname: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    port: {
      type: Number,
      default: 443,
    },
    // Denormalised status refreshed on create, update, check-now, and daily job
    status: {
      type: String,
      enum: ITEM_STATUSES,
      default: 'Unknown',
    },
    lastCheckError: {
      type: String,
      default: null,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastNotifiedMilestone: {
      type: Number,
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

// Serves paginated item lists scoped by owner sorted by soonest expiry
itemSchema.index({ owner: 1, expiresAt: 1 });
// Serves dashboard status count aggregations scoped by owner
itemSchema.index({ owner: 1, status: 1 });
// Serves daily job scans for items approaching expiry across owners
itemSchema.index({ expiresAt: 1 });
// Serves daily job scans for auto-checked SSL items
itemSchema.index({ source: 1 });

// Serves ingest idempotency: upsert by (owner, externalId) prevents duplicate items on CI retry
itemSchema.index(
  { owner: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $exists: true, $ne: '' } } }
);

export const Item = mongoose.model('Item', itemSchema);
