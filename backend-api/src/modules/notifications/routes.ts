import {
  MarkNotificationsReadRequestSchema,
  NotificationsQuerySchema,
  PushTokenIdParamSchema,
  RegisterPushTokenRequestSchema,
} from '@smarthealth/contracts';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type NotificationDoc, type PushTokenDoc } from '../../firebase/firestore-types.js';
import { describe } from '../../integrations/notification-catalog.js';
import { acceptsToken, oneSignalReady, webPushReady } from '../../integrations/push-channels.js';
import { firebaseAddress, leaveTopics, type PushTopics } from '../../integrations/push-topics.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../shared/errors.js';

async function unreadCount(db: Firestore, userId: string): Promise<number> {
  const snap = await db
    .collection(COLLECTIONS.notifications)
    .where('user_id', '==', userId)
    .where('read_at', '==', null)
    .count()
    .get();
  return snap.data().count;
}

/**
 * Forgets every browser and phone of a user. Called when their sessions end, so a shared computer
 * stops showing the notifications of the person who signed out.
 */
export async function removePushTokens(db: Firestore, userId: string, topics: PushTopics): Promise<void> {
  const [tokens, devices] = await Promise.all([
    db.collection(COLLECTIONS.pushTokens).where('user_id', '==', userId).get(),
    db.collection(COLLECTIONS.devices).where('user_id', '==', userId).get(),
  ]);
  const batch = db.batch();
  for (const d of tokens.docs) batch.delete(d.ref);
  for (const d of devices.docs) if (d.data().fcm_token) batch.update(d.ref, { fcm_token: null });
  await batch.commit();
  await leaveTopics(topics, tokens.docs.map((d) => d.data() as PushTokenDoc));
}

export function notificationRoutes(deps: AppDeps): Router {
  const router = Router();
  const signedIn = requirePermission('profile:read:self');

  router.get(
    '/notifications',
    signedIn,
    validate({ query: NotificationsQuerySchema }),
    async (_req, res, next) => {
      try {
        const { userId } = res.locals.auth!;
        const { limit } = res.locals.validated!.query as { limit: number };
        const db = requireDb(deps);
        const [snap, unread_count] = await Promise.all([
          db
            .collection(COLLECTIONS.notifications)
            .where('user_id', '==', userId)
            .orderBy('created_at', 'desc')
            .limit(limit)
            .get(),
          unreadCount(db, userId),
        ]);
        const data = snap.docs.map((d) => {
          const { id, template, read_at, created_at } = d.data() as NotificationDoc;
          return { id, template, ...describe(template), read_at, created_at };
        });
        res.status(200).json({ data, unread_count });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/notifications/unread-count', signedIn, async (_req, res, next) => {
    try {
      res.status(200).json({ unread_count: await unreadCount(requireDb(deps), res.locals.auth!.userId) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/notifications/read',
    signedIn,
    validate({ body: MarkNotificationsReadRequestSchema }),
    async (_req, res, next) => {
      try {
        const { userId } = res.locals.auth!;
        const { ids } = res.locals.validated!.body as { ids?: string[] };
        const db = requireDb(deps);
        const unread = await db
          .collection(COLLECTIONS.notifications)
          .where('user_id', '==', userId)
          .where('read_at', '==', null)
          .limit(400)
          .get();
        const wanted = ids ? new Set(ids) : null;
        const batch = db.batch();
        const read_at = new Date().toISOString();
        for (const d of unread.docs) if (!wanted || wanted.has(d.id)) batch.update(d.ref, { read_at });
        await batch.commit();
        res.status(200).json({ unread_count: await unreadCount(db, userId) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/notifications/push-config', signedIn, (_req, res) => {
    const { env } = deps;
    res.status(200).json({
      // OneSignal knows people by a code that means nothing outside this system.
      onesignal: oneSignalReady(env)
        ? { app_id: env.ONESIGNAL_APP_ID, external_id: deps.fieldCipher.blindIndex(res.locals.auth!.userId, 'push_alias').toString('hex').slice(0, 32) }
        : null,
      vapid_public_key: webPushReady(env) ? env.VAPID_PUBLIC_KEY : null,
    });
  });

  router.put(
    '/notifications/push-tokens',
    signedIn,
    validate({ body: RegisterPushTokenRequestSchema }),
    async (_req, res, next) => {
      try {
        const body = res.locals.validated!.body as Pick<PushTokenDoc, 'token' | 'platform' | 'own_reminders' | 'fallback'>;
        if (!acceptsToken(deps.env, body.token)) throw new AppError('VALIDATION_FAILED', { detail: 'push_token' });
        const id = createHash('sha256').update(body.token).digest('hex');
        const { userId, role, claims } = res.locals.auth!;
        const ref = requireDb(deps).collection(COLLECTIONS.pushTokens).doc(id);
        const before = (await ref.get()).data() as PushTokenDoc | undefined;
        const device: PushTokenDoc = {
          id,
          user_id: userId,
          token: body.token,
          platform: body.platform,
          fallback: body.fallback ?? null,
          own_reminders: body.own_reminders ?? null,
          auth_time: claims.auth_time ?? null,
          topic_role: before?.topic_role ?? null,
          updated_at: new Date().toISOString(),
        };
        const address = firebaseAddress(device);
        const moved = before !== undefined && firebaseAddress(before) !== address;
        if (address && (device.topic_role !== role || moved)) {
          // A shared browser: the last person may have had another role.
          if (before) await leaveTopics(deps.pushTopics, [before]);
          device.topic_role = (await deps.pushTopics.join(address, role)) ? role : null;
        }
        await ref.set(device);
        res.status(200).json({ id });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/notifications/push-tokens/:tokenId',
    signedIn,
    validate({ params: PushTokenIdParamSchema }),
    async (_req, res, next) => {
      try {
        const { tokenId } = res.locals.validated!.params as { tokenId: string };
        const ref = requireDb(deps).collection(COLLECTIONS.pushTokens).doc(tokenId);
        // The same answer for "not linked" and "someone else's", so ids cannot be probed.
        const device = (await ref.get()).data() as PushTokenDoc | undefined;
        if (device?.user_id === res.locals.auth!.userId) {
          await ref.delete();
          await leaveTopics(deps.pushTopics, [device]);
        }
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
