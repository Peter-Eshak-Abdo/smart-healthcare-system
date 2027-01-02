import type { ClinicSettings, FollowUpEligibility } from '@smarthealth/contracts';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { COLLECTIONS, type AppointmentDoc } from '../../firebase/firestore-types.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';

type Visit = Pick<AppointmentDoc, 'id' | 'visit_type' | 'status' | 'date' | 'starts_at'>;
type Rules = Pick<ClinicSettings, 'follow_up_days' | 'follow_up_limit'>;

const isExam = (v: Visit): boolean => (v.visit_type ?? 'new') === 'new';
const PENDING = new Set<AppointmentDoc['status']>(['booked', 'checked_in', 'in_consultation']);

/** Cancelled and missed follow-ups give the right back. So does one that was booked for a day that has passed. */
const usesRight = (v: Visit, today: string): boolean => v.status === 'completed' || (PENDING.has(v.status) && v.date >= today);

/**
 * A follow-up visit (استشارة) belongs to the last completed examination (كشف) with the same doctor. `visits` are all visits
 * of one patient to one doctor; the doctor's present settings count, also for older examinations.
 */
export function followUpRight(visits: readonly Visit[], rules: Rules, today: string): FollowUpEligibility {
  const exams = visits.filter((v) => isExam(v) && v.status === 'completed' && v.date <= today);
  const last = exams.reduce<Visit | null>((a, b) => (a && a.starts_at >= b.starts_at ? a : b), null);
  const none = { eligible: false, lastExamDate: null, validUntil: null, remainingDays: 0, alreadyUsed: false, windowDays: rules.follow_up_days };
  if (rules.follow_up_limit === 0) return { ...none, reason: 'not_offered', lastExamDate: last?.date ?? null };
  if (!last) return { ...none, reason: visits.some((v) => isExam(v) && PENDING.has(v.status)) ? 'exam_not_completed' : 'no_exam' };
  const validUntil = addDays(last.date, rules.follow_up_days);
  const used = visits.filter((v) => !isExam(v) && v.date >= last.date && usesRight(v, today)).length >= rules.follow_up_limit;
  const expired = today > validUntil;
  return {
    eligible: !expired && !used,
    reason: expired ? 'expired' : used ? 'already_used' : null,
    lastExamDate: last.date,
    validUntil,
    remainingDays: Math.max(0, Math.round((Date.parse(validUntil) - Date.parse(today)) / 86_400_000)),
    alreadyUsed: used,
    windowDays: rules.follow_up_days,
  };
}

export async function followUpOf(db: Firestore, who: { doctorId: string; patientId: string; ignoreId?: string | undefined }, rules: Rules, tx?: Transaction): Promise<FollowUpEligibility> {
  const q = db.collection(COLLECTIONS.appointments).where('patient_id', '==', who.patientId).where('doctor_id', '==', who.doctorId);
  const visits = (tx ? await tx.get(q) : await q.get()).docs.map((d) => d.data() as AppointmentDoc).filter((a) => a.id !== who.ignoreId);
  return followUpRight(visits, rules, cairoDate());
}

/** Refuses a follow-up visit on the day `on` unless the patient has the right to one today and on that day. */
export function assertFollowUp(right: FollowUpEligibility, on: string): void {
  const reason = right.eligible && on > right.validUntil! ? 'date_after_window' : right.reason;
  if (reason) throw new AppError('APPT_FOLLOW_UP_NOT_ALLOWED', { detail: reason });
}
