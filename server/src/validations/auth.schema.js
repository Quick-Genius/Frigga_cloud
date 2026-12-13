import { z } from 'zod';
import { NOTIFICATION_FREQUENCIES } from '../models/User.js';
import { isValidWebhookUrl } from '../utils/urlValidation.js';

const webhookUrlSchema = z
  .string()
  .trim()
  .refine(isValidWebhookUrl, {
    message: 'Webhook URL must be a valid HTTPS Slack or Discord webhook URL',
  })
  .optional()
  .default('');

const optionalNotificationEmailSchema = z
  .string()
  .trim()
  .max(254, 'Notification email must be at most 254 characters')
  .transform((val) => val.toLowerCase())
  .refine((val) => val === '' || z.string().email().safeParse(val).success, {
    message: 'Enter a valid notification email address',
  });

const notificationsSchema = z
  .object({
    email: z.boolean().optional(),
    emailAddress: optionalNotificationEmailSchema.optional(),
    webhook: z.boolean().optional(),
    frequency: z.enum(NOTIFICATION_FREQUENCIES).optional(),
  })
  .optional();

export const testEmailSchema = z.object({
  email: optionalNotificationEmailSchema.optional(),
});

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  webhookUrl: webhookUrlSchema,
  notifications: notificationsSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  webhookUrl: webhookUrlSchema.optional(),
  notifications: notificationsSchema,
});

export const clerkExchangeSchema = z.object({
  token: z.string().trim().min(1, 'Clerk session token is required'),
});
