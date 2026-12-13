import mongoose from 'mongoose';

export const NOTIFICATION_FREQUENCIES = ['daily', 'weekly', 'monthly'];

const userSchema = new mongoose.Schema(
  {
    clerkId: {
      type: String,
      unique: true,
      sparse: true, // Maps Clerk users 1:1 while allowing local/seeded users without clerkId
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true, // Login key; guarantees one account per email address
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: false,
      default: null,
    },
    role: {
      type: String,
      enum: ['admin', 'member'],
      default: 'member',
    },
    webhookUrl: {
      type: String,
      default: '',
      trim: true,
    },
    notifications: {
      email: {
        type: Boolean,
        default: true,
      },
      emailAddress: {
        type: String,
        trim: true,
        lowercase: true,
        default: '',
      },
      webhook: {
        type: Boolean,
        default: false,
      },
      frequency: {
        type: String,
        enum: NOTIFICATION_FREQUENCIES,
        default: 'daily',
      },
      lastDigestSentAt: {
        type: Date,
        default: null,
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
