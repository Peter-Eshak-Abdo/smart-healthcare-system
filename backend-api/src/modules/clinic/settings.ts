import type { ClinicSettings } from '@smarthealth/contracts';
import type { Firestore, Query, Transaction } from 'firebase-admin/firestore';
import { COLLECTIONS, type AppointmentDoc, type ClinicLeaveDoc, type ClinicSettingsDoc } from '../../firebase/firestore-types.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { addDays, cairoDate, cairoTime } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';

/** From this Cairo time a clinic day counts as the evening. */
const EVENING = '15:00';

export const DEFAULT_CLINIC: ClinicSettings = {
  queue_mode: 'fcfs',
  minutes: { new: 15, follow_up: 8, rep: 5 },
  rep_every: 3,
  follow_up_fee_egp: 0,
  follow_up_days: 14,
  instapay_ipa: null,
  instapay_phone: null,
  prepay_required: false,
  clinic_name: null,
  clinic_address: null,
};

export async function clinicSettings(db: Firestore, doctorId: string): Promise<ClinicSettings> {
  const doc = (await db.collection(COLLECTIONS.clinicSettings).doc(doctorId).get()).data() as ClinicSettingsDoc | undefined;
  if (!doc) return DEFAULT_CLINIC;
  const keys = Object.keys(DEFAULT_CLINIC) as Array<keyof ClinicSettings>;
  return { ...DEFAULT_CLINIC, ...Object.fromEntries(keys.filter((k) => doc[k] !== undefined).map((k) => [k, doc[k]])) };
}

/** The doctor whose clinic this person runs. */
export function clinicOf(auth: AuthLocals): string {
  if (auth.role === 'doctor') return auth.userId;
  if (auth.role === 'secretary' && auth.employerId) return auth.employerId;
  throw new AppError('RBAC_FORBIDDEN', { detail: 'no_clinic' });
}

export async function activeLeaves(db: Firestore, doctorId: string, tx?: Transaction): Promise<ClinicLeaveDoc[]> {
  const q: Query = db.collection(COLLECTIONS.clinicLeaves).where('doctor_id', '==', doctorId).where('active', '==', true);
  return (tx ? await tx.get(q) : await q.get()).docs.map((d) => d.data() as ClinicLeaveDoc);
}

export function leaveAt(leaves: readonly ClinicLeaveDoc[], at: Date): ClinicLeaveDoc | null {
  const date = cairoDate(at);
  const time = cairoTime(at);
  return (
    leaves.find((l) => {
      if (date < l.date_from || date > l.date_to) return false;
      if (l.part === 'morning') return time < EVENING;
      if (l.part === 'evening') return time >= EVENING;
      if (l.part === 'emergency') return date > l.date_from || time >= (l.from_time ?? '00:00');
      return true;
    }) ?? null
  );
}

/** A follow-up visit belongs to an examination by the same doctor some days ago. */
export async function mayFollowUp(db: Firestore, doctorId: string, patientId: string, on: string, days: number): Promise<boolean> {
  const snap = await db.collection(COLLECTIONS.appointments).where('patient_id', '==', patientId).where('status', '==', 'completed').get();
  const since = addDays(on, -days);
  return snap.docs
    .map((d) => d.data() as AppointmentDoc)
    .some((a) => a.doctor_id === doctorId && (a.visit_type ?? 'new') === 'new' && a.date >= since && a.date <= on);
}
