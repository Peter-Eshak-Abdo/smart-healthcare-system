import type { DoctorScheduleDoc } from '../../src/firebase/firestore-types.js';

/** Typical Egyptian clinic hours: evenings from Sunday to Thursday, plus Saturday morning. */
export function demoClinicHours(
  doctor: Pick<DoctorScheduleDoc, 'id' | 'doctor_name' | 'specialty_code' | 'fee_egp'>,
  facility: { id: string; name: string; address: string | null; governorate: string | null },
  now: string,
): DoctorScheduleDoc {
  return {
    ...doctor,
    facility_id: facility.id,
    facility_name: facility.name,
    facility_address: facility.address,
    governorate: facility.governorate,
    accepting_bookings: true,
    slot_minutes: 20,
    weekly: [
      ...[0, 1, 2, 3, 4].map((weekday) => ({ weekday, start: '17:00', end: '21:00' })),
      { weekday: 6, start: '10:00', end: '14:00' },
    ],
    closed_dates: [],
    updated_at: now,
  };
}
