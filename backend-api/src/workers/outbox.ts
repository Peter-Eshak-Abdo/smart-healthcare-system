import { EventEmitter } from 'node:events';
import type { Firestore } from 'firebase-admin/firestore';
import type { Logger } from 'pino';
import { COLLECTIONS } from '../firebase/firestore-types.js';
import type { NotifierPort, NotificationDispatchItem } from '../integrations/notifier.js';

const urgent = new EventEmitter();
/** Sends what waits at once instead of with the next round. For a file that was opened in an emergency. */
export const sendNow = (): boolean => urgent.emit('send');

export async function processOutboxBatch(
  db: Firestore,
  notifier: NotifierPort,
  logger: Logger,
): Promise<number> {
  const snap = await db
    .collection(COLLECTIONS.outboxEvents)
    .where('status', '==', 'pending')
    .orderBy('created_at', 'asc')
    .limit(25)
    .get();

  for (const doc of snap.docs) {
    const data = doc.data() as NotificationDispatchItem & { attempts: number };
    try {
      const delivery = await notifier.send({
        id: doc.id,
        user_id: data.user_id,
        channel: data.channel,
        template: data.template,
        payload: data.payload,
      });
      await doc.ref.update({
        status: 'sent',
        attempts: (data.attempts ?? 0) + 1,
        sent_at: new Date().toISOString(),
        // Empty: the person has no linked device, or switched this kind off. It is in the inbox either way.
        ...(data.channel === 'push' ? { delivery: delivery ?? [] } : {}),
      });
    } catch (err) {
      const nextAttempts = (data.attempts ?? 0) + 1;
      logger.warn(
        {
          notification_id: doc.id,
          attempts: nextAttempts,
          err: err instanceof Error ? err.message : 'failed',
        },
        'Outbox delivery attempt failed',
      );
      await doc.ref.update({
        status: nextAttempts >= 5 ? 'failed' : 'pending',
        attempts: nextAttempts,
      });
    }
  }

  return snap.size;
}

export function startOutboxWorker(
  db: Firestore,
  notifier: NotifierPort,
  logger: Logger,
  // Each question costs a read even when nothing waits: every 10 s used a sixth of the free daily reads.
  intervalMs = 30_000,
): { stop: () => void } {
  let running = false;
  // One round at a time: a second one would send the same messages again.
  const tick = () => {
    if (running) return;
    running = true;
    void processOutboxBatch(db, notifier, logger)
      .catch((err) => logger.error({ err: err instanceof Error ? err.message : 'unknown' }, 'Outbox loop failed'))
      .finally(() => {
        running = false;
      });
  };
  const timer = setInterval(tick, intervalMs);

  timer.unref();
  const now = () => setImmediate(tick);
  urgent.on('send', now);
  return {
    stop: () => {
      clearInterval(timer);
      urgent.off('send', now);
    },
  };
}
