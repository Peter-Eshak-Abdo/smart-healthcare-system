import { z } from 'zod';
import { LocalizedTextSchema, TimestampSchema, UuidSchema } from './common.js';

/** Where a notification leads. The two apps have different addresses for the same page. */
export const NotificationRouteSchema = z.object({ web: z.string(), mobile: z.string() }).strict();

/** Never holds a name, a medicine or a diagnosis: the same text shows on a locked screen. */
export const NotificationDtoSchema = z
  .object({
    id: UuidSchema,
    template: z.string(),
    title: LocalizedTextSchema,
    body: LocalizedTextSchema,
    route: NotificationRouteSchema,
    urgent: z.boolean(),
    read_at: TimestampSchema.nullable(),
    created_at: TimestampSchema,
  })
  .strict();
export type NotificationDto = z.infer<typeof NotificationDtoSchema>;

export const NotificationsQuerySchema = z
  .object({ limit: z.coerce.number().int().min(1).max(50).default(30) })
  .strict();

export const NotificationsResponseSchema = z
  .object({ data: z.array(NotificationDtoSchema), unread_count: z.number().int().nonnegative() })
  .strict();

export const NotificationsUnreadResponseSchema = z
  .object({ unread_count: z.number().int().nonnegative() })
  .strict();

/** Without `ids`, everything is marked as read. */
export const MarkNotificationsReadRequestSchema = z
  .object({ ids: z.array(UuidSchema).min(1).max(50).optional() })
  .strict();

export const RegisterPushTokenRequestSchema = z
  .object({
    token: z.string().min(20).max(4096),
    platform: z.enum(['web', 'android', 'ios']),
    /**
     * The app on this device has planned its own medicine alarms: with the plan as it was `at` this moment, and
     * `until` this one. The server does not ring a second time for what that covers.
     */
    own_reminders: z.object({ at: TimestampSchema, until: TimestampSchema }).strict().optional(),
  })
  .strict();

export const PushTokenIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const RegisterPushTokenResponseSchema = z.object({ id: PushTokenIdSchema }).strict();
export const PushTokenIdParamSchema = z.object({ tokenId: PushTokenIdSchema }).strict();
