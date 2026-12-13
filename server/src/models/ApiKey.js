import mongoose from 'mongoose';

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
    revokedAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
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
