import mongoose from 'mongoose';

export const ITEM_EVENT_TYPES = [
  'created',
  'updated',
  'renewed',
  'status_changed',
  'checked',
  'check_failed',
];

const itemEventSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    // Nullable so system/cron daily jobs can record status transitions without a user actor
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    eventType: {
      type: String,
      enum: ITEM_EVENT_TYPES,
      required: true,
    },
    previousStatus: {
      type: String,
      default: null,
    },
    newStatus: {
      type: String,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Serves item detail page audit log ordered newest-first; separate collection avoids unbounded Item doc growth
itemEventSchema.index({ item: 1, createdAt: -1 });

export const ItemEvent = mongoose.model('ItemEvent', itemEventSchema);
