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
    /** A Firebase token, `onesignal:<subscription id>`, or the browser's own push subscription as JSON. */
    token: z.string().min(20).max(4096),
    platform: z.enum(['web', 'android', 'ios']),
    /** Firebase address of the same phone, used when the company behind `token` does not answer. */
    fallback: z.string().min(20).max(4096).optional(),
    /**
     * The app on this device has planned its own medicine alarms: with the plan as it was `at` this moment, and
     * `until` this one. The server does not ring a second time for what that covers.
     */
    own_reminders: z.object({ at: TimestampSchema, until: TimestampSchema }).strict().optional(),
  })
  .strict();

/** How a device should link itself. Only public identifiers; both null means Firebase. */
export const PushConfigResponseSchema = z
  .object({
    onesignal: z.object({ app_id: UuidSchema, external_id: z.string() }).strict().nullable(),
    vapid_public_key: z.string().nullable(),
  })
  .strict();

export const PushChannelSchema = z.enum(['onesignal', 'webpush', 'fcm']);
export const NotificationDeliverySchema = z
  .object({
    id: UuidSchema,
    channel: z.enum(['push', 'sms', 'in_app']),
    title: LocalizedTextSchema,
    status: z.enum(['pending', 'sent', 'failed']),
    attempts: z.number().int().nonnegative(),
    created_at: TimestampSchema,
    sent_at: TimestampSchema.nullable(),
    delivery: z.array(z.object({ channel: PushChannelSchema, sent: z.number().int(), failed: z.number().int(), message_id: z.string().optional() }).strict()),
  })
  .strict();
/** Without the person the message was for. */
export const AdminNotificationsResponseSchema = z
  .object({
    channels: z.object({ onesignal: z.boolean(), webpush: z.boolean(), fcm: z.boolean(), sms: z.boolean() }).strict(),
    data: z.array(NotificationDeliverySchema),
  })
  .strict();

export const PushTokenIdSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const RegisterPushTokenResponseSchema = z.object({ id: PushTokenIdSchema }).strict();
export const PushTokenIdParamSchema = z.object({ tokenId: PushTokenIdSchema }).strict();
