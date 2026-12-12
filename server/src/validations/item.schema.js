import { z } from 'zod';
import { ITEM_CRITICALITIES, ITEM_SOURCES, ITEM_STATUSES, ITEM_TYPES } from '../models/Item.js';
import { isValidOptionalHttpUrl } from '../utils/urlValidation.js';

export const ALLOWED_SSL_PORTS = new Set([443, 8443]);

const hostnameRegex =
  /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

const optionalDateSchema = z.preprocess((val) => {
  if (val === '' || val === undefined || val === null) {
    return null;
  }
  return val;
}, z.coerce.date().nullable());

const portSchema = z.coerce
  .number()
  .int('Port must be an integer')
  .refine((port) => ALLOWED_SSL_PORTS.has(port), {
    message: 'Port must be one of the allowed TLS ports: 443 or 8443',
  });

const renewalUrlSchema = z.string().trim().max(500).refine(isValidOptionalHttpUrl, {
  message: 'Renewal URL must be a valid HTTP or HTTPS URL',
});

const hostnameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .refine((val) => val === '' || hostnameRegex.test(val), {
    message: 'Hostname must be a valid domain or host without protocol or path',
  });

export const createItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120, 'Name is too long'),
    type: z.enum(ITEM_TYPES),
    expiresAt: optionalDateSchema.optional().default(null),
    source: z.enum(ITEM_SOURCES).optional(),
    criticality: z.enum(ITEM_CRITICALITIES).optional().default('medium'),
    notes: z.string().trim().max(2000).optional().default(''),
    renewalUrl: renewalUrlSchema.optional().default(''),
    hostname: hostnameSchema.optional().default(''),
    port: portSchema.optional().default(443),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'ssl' && !data.hostname) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hostname'],
        message: 'Hostname is required for SSL certificate items',
      });
    }
    if (data.type !== 'ssl' && data.expiresAt === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'Expiry date is required for non-SSL items',
      });
    }
  });

export const updateItemSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').max(120).optional(),
    type: z.enum(ITEM_TYPES).optional(),
    expiresAt: optionalDateSchema.optional(),
    source: z.enum(ITEM_SOURCES).optional(),
    criticality: z.enum(ITEM_CRITICALITIES).optional(),
    notes: z.string().trim().max(2000).optional(),
    renewalUrl: renewalUrlSchema.optional(),
    hostname: hostnameSchema.optional(),
    port: portSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listItemsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  status: z.enum(ITEM_STATUSES).optional(),
  type: z.enum(ITEM_TYPES).optional(),
  criticality: z.enum(ITEM_CRITICALITIES).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z
    .enum(['expiresAt', '-expiresAt', 'createdAt', '-createdAt'])
    .optional()
    .default('expiresAt'),
});
