import mongoose from 'mongoose';

// "ingest" = write items (POST /v1/ingest/items). "read" = list items and summary (GET /v1/items, /v1/summary).
export const API_KEY_SCOPES = ['ingest', 'read'];
// Keys created before scopes existed have no `scopes` field; they keep their original write-only power.
export const LEGACY_DEFAULT_SCOPES = ['ingest'];

export function effectiveScopes(apiKey) {
  return Array.isArray(apiKey?.scopes) && apiKey.scopes.length > 0
    ? apiKey.scopes
    : LEGACY_DEFAULT_SCOPES;
}

const statsSchema = new mongoose.Schema(
  {
    requests: { type: Number, default: 0 },
    items: { type: Number, default: 0 },
    created: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    unchanged: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
  },
  { _id: false }
);

const apiKeySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      default: 'Unnamed key',
    },
    // First 12 characters: "ew_live_" + 4 random characters, enough to tell keys apart in the UI
    // while revealing only 24 of the key's 256 random bits.
    keyPrefix: {
      type: String,
      required: true,
      default: '',
    },
    keyHash: {
      type: String,
      required: true,
      unique: true,
    },
    scopes: {
      type: [{ type: String, enum: API_KEY_SCOPES }],
      default: LEGACY_DEFAULT_SCOPES,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    stats: {
      type: statsSchema,
      default: () => ({}),
    },
    // Most recent problem seen on this key (failed items, rejected batch), so CI failures are visible in the UI
    lastError: {
      type: new mongoose.Schema(
        {
          message: { type: String, default: '' },
          at: { type: Date, default: null },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.key;
        delete ret.keyHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Serves active-key count and owner-scoped listing queries (keyHash field already defines unique index)
apiKeySchema.index({ user: 1, revokedAt: 1 });

export const ApiKey = mongoose.model('ApiKey', apiKeySchema);
