import { randomUUID } from 'node:crypto';
import type { DocumentData, DocumentReference, Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../app-deps.js';
import { fresh } from './cached-firestore.js';
import { COLLECTIONS, type AccessGrantDoc, type NotificationDoc } from './firestore-types.js';
import { AppError } from '../shared/errors.js';

export function requireDb(deps: Pick<AppDeps, 'db'>): Firestore {
  if (!deps.db) {
    throw new AppError('INTERNAL_ERROR', { detail: 'firestore_not_configured' });
  }
  return deps.db;
}

export async function getActiveDoctorGrant(
  db: Firestore,
  patientId: string,
  doctorId: string,
): Promise<AccessGrantDoc | null> {
  const snap = await db
    .collection(COLLECTIONS.accessGrants)
    .where('patient_id', '==', patientId)
    .where('doctor_id', '==', doctorId)
    .where('status', '==', 'active')
    .get();

  return pickBestGrant(snap.docs.map((d) => d.data() as AccessGrantDoc));
}

/**
 * Chooses among a doctor's grants for one patient: unexpired only, `read_write` before `read_only`,
 * then the one that lasts longest. Expired grants keep `status: active` in Firestore, so looking at
 * just the first few rows could hide a valid grant or let a read-only one shadow a read-write one.
 */
export function pickBestGrant(
  grants: AccessGrantDoc[],
  nowIso: string = new Date().toISOString(),
): AccessGrantDoc | null {
  const rank = (g: AccessGrantDoc): number => (g.scope === 'read_write' ? 1 : 0);
  return (
    grants
      .filter((g) => g.status === 'active' && g.expires_at > nowIso)
      .sort((a, b) => rank(b) - rank(a) || b.expires_at.localeCompare(a.expires_at))[0] ?? null
  );
}

export async function requireDoctorGrant(
  db: Firestore,
  patientId: string,
  doctorId: string,
  requiredScope?: 'read_write',
): Promise<AccessGrantDoc> {
  // A patient who has just ended the access must be obeyed at once.
  const grant = await getActiveDoctorGrant(fresh(db), patientId, doctorId);
  if (!grant) {
    throw new AppError('ACCESS_GRANT_REQUIRED');
  }
  if (requiredScope === 'read_write' && grant.scope !== 'read_write') {
    throw new AppError('RBAC_FORBIDDEN', { detail: 'grant_scope_read_only' });
  }
  return grant;
}

export interface OutboxNotificationInput {
  user_id: string;
  channel: 'push' | 'sms' | 'in_app';
  template: string;
  payload: Record<string, unknown>;
}

/**
 * Writes an outbox event and, unless it is an SMS (which can carry a code), the matching inbox entry.
 * Pass a batch's or a transaction's `create` so that both are saved together with the change itself.
 */
export function writeNotification(
  db: Firestore,
  create: (ref: DocumentReference, data: DocumentData) => unknown,
  input: OutboxNotificationInput,
  createdAt = new Date().toISOString(),
): void {
  const id = randomUUID();
  create(db.collection(COLLECTIONS.outboxEvents).doc(id), {
    id,
    ...input,
    status: 'pending',
    attempts: 0,
    created_at: createdAt,
  });
  if (input.channel === 'sms') return;
  create(db.collection(COLLECTIONS.notifications).doc(id), {
    id,
    user_id: input.user_id,
    template: input.template,
    read_at: null,
    created_at: createdAt,
  } satisfies NotificationDoc);
}

export async function enqueueOutboxNotification(
  db: Firestore,
  ...inputs: OutboxNotificationInput[]
): Promise<void> {
  const batch = db.batch();
  for (const input of inputs) writeNotification(db, (ref, data) => batch.create(ref, data), input);
  await batch.commit();
}
