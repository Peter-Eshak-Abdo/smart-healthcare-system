import { z } from 'zod';
import {
  AccessScopeSchema,
  AppRoleSchema,
  DocIdSchema,
  GrantStatusSchema,
  GrantTypeSchema,
  PaginationQuerySchema,
  TimestampSchema,
  UuidSchema,
  createPageResponseSchema,
} from './common.js';

export const CreateShareCodeRequestSchema = z
  .object({
    grant_duration_days: z.number().int().min(1).max(365).default(30),
    scope: AccessScopeSchema.default('read_write'),
  })
  .strict();

export const CreateShareCodeResponseSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/),
    expires_at: TimestampSchema,
    grant_duration_days: z.number().int().min(1).max(365),
    scope: AccessScopeSchema,
  })
  .strict();

export const AccessGrantDtoSchema = z
  .object({
    id: DocIdSchema,
    grant_type: GrantTypeSchema,
    practitioner: z
      .object({
        name: z.string(),
        type: AppRoleSchema,
        facility: z.string().nullable(),
      })
      .strict(),
    scope: AccessScopeSchema,
    status: GrantStatusSchema,
    granted_at: TimestampSchema,
    expires_at: TimestampSchema,
  })
  .strict();

export const AccessGrantsResponseSchema = z
  .object({
    data: z.array(AccessGrantDtoSchema),
  })
  .strict();

export const GrantIdParamSchema = z
  .object({
    grantId: UuidSchema,
  })
  .strict();

export const AccessLogQuerySchema = PaginationQuerySchema;

export const AccessLogItemSchema = z
  .object({
    id: z.string(),
    occurred_at: TimestampSchema,
    actor_name: z.string(),
    /** A role, or `system`. */
    actor_role: z.string(),
    /** Where this person works. */
    facility: z.string().nullable(),
    action: z.string(),
    resource_type: z.string(),
    /** Why an emergency crew opened the file. */
    reason: z.string().nullable(),
  })
  .strict();

export const AccessLogResponseSchema = createPageResponseSchema(AccessLogItemSchema);
