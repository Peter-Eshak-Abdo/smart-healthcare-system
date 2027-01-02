import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { Logger } from 'pino';
import {
  COLLECTIONS,
  type AppointmentDoc,
  type MedicationScheduleDoc,
} from '../firebase/firestore-types.js';
import { writeNotification } from '../firebase/firestore-helpers.js';
import { nextReminder } from '../modules/medications/schedule.js';

const BATCH = 200;
/** After the server was down, a reminder this old would only confuse: skip it and move on. */
const TOO_LATE_MS = 60 * 60_000;

/**
 * When the next reminder is due. This question is the same every minute, so the cache answers it until somebody
 * books, cancels or changes a medicine; the question "what is due now" would be a new one each time.
 */
async function isAnythingDue(db: Firestore, nowIso: string): Promise<boolean> {
  const [dose, visit] = await Promise.all([
    db
      .collection(COLLECTIONS.medicationSchedules)
      .where('active', '==', true)
      .where('next_due_at', '>', '')
      .orderBy('next_due_at', 'asc')
      .limit(1)
      .get(),
    db
      .collection(COLLECTIONS.appointments)
      .where('status', '==', 'booked')
      .where('reminder_at', '>', '')
      .orderBy('reminder_at', 'asc')
      .limit(1)
      .get(),
  ]);
  const next = [dose.docs[0]?.data().next_due_at, visit.docs[0]?.data().reminder_at] as Array<string | undefined>;
  return next.some((at) => at !== undefined && at <= nowIso);
}

/**
 * Queues every reminder that has come due. Each one is claimed and queued in one transaction, so two
 * API instances running this at the same moment still send it once. The text never names the medicine
 * or the clinic, because it shows on a locked screen.
 */
export async function processReminders(db: Firestore, now: Date = new Date()): Promise<number> {
  const nowIso = now.toISOString();
  if (!(await isAnythingDue(db, nowIso))) return 0;
  const [doses, visits] = await Promise.all([
    db
      .collection(COLLECTIONS.medicationSchedules)
      .where('active', '==', true)
      .where('next_due_at', '<=', nowIso)
      .limit(BATCH)
      .get(),
    db
      .collection(COLLECTIONS.appointments)
      .where('status', '==', 'booked')
      .where('reminder_at', '<=', nowIso)
      .limit(BATCH)
      .get(),
  ]);

  const queue = (tx: Transaction, user_id: string, template: string, payload: Record<string, unknown>) =>
    writeNotification(db, (ref, data) => tx.create(ref, data), { user_id, channel: 'push', template, payload }, nowIso);
  let sent = 0;

  for (const { ref } of doses.docs) {
    sent += await db.runTransaction(async (tx) => {
      const s = (await tx.get(ref)).data() as MedicationScheduleDoc | undefined;
      if (!s?.active || !s.next_due_at || s.next_due_at > nowIso) return 0;
      const onTime = now.getTime() - Date.parse(s.next_due_at) <= TOO_LATE_MS;
      const again = s.snoozed && s.snoozed.until <= nowIso ? s.snoozed.due_at : null;
      tx.update(ref, { next_due_at: nextReminder(s, now), ...(again ? { snoozed: null } : {}) });
      if (!onTime) return 0;
      queue(tx, s.patient_id, 'medication_reminder', {
        schedule_id: s.id,
        due_at: again ?? s.next_due_at,
        // A snooze may come from another device, so a phone with its own alarms does not know about it.
        plan_changed_at: again ? nowIso : s.updated_at,
      });
      return 1;
    });
  }
  for (const { ref } of visits.docs) {
    sent += await db.runTransaction(async (tx) => {
      const a = (await tx.get(ref)).data() as AppointmentDoc | undefined;
      if (a?.status !== 'booked' || !a.reminder_at || a.reminder_at > nowIso) return 0;
      tx.update(ref, { reminder_at: null });
      if (a.starts_at <= nowIso) return 0;
      queue(tx, a.patient_id, a.visit_type === 'follow_up' ? 'follow_up_reminder' : 'appointment_reminder', { appointment_id: a.id });
      return 1;
    });
  }
  return sent;
}

export function startReminderWorker(db: Firestore, logger: Logger, intervalMs = 60_000): { stop: () => void } {
  const timer = setInterval(() => {
    void processReminders(db).catch((err) => {
      logger.error({ err: err instanceof Error ? err.message : 'unknown' }, 'Reminder loop failed');
    });
  }, intervalMs);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}
