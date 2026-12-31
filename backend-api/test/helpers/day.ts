import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import type { AppDeps } from '../../src/app-deps.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { writeAuditLog } from '../../src/security/audit.js';
import { addDays, cairoDate } from '../../src/shared/cairo-time.js';
import { processOutboxBatch } from '../../src/workers/outbox.js';
import { processReminders } from '../../src/workers/reminders.js';
import { World } from './world.js';

/** A page: what it asks for when it opens, what it asks again while it stays open, and for how long that is. */
interface Visit {
  seconds: number;
  open: string[];
  poll?: { path: string; every: number };
}

export interface Client {
  /** An answer this new (in seconds) is shown again without asking the server. */
  staleSeconds: number;
  /** How often the open system page asks again. */
  healthSeconds: number;
}

const BELL = { path: '/notifications/unread-count', every: 45 };

/** A database of the size of the demo one, and one user of each role with a normal amount of data. */
export class Day {
  readonly world: World;
  readonly people: { patient: string; doctor: string; pharmacist: string; admin: string };

  constructor(cache: boolean) {
    // The real sign-in check reads the user too, so the shortcut of the other tests is not used here.
    this.world = new World({ env: { FIRESTORE_CACHE: cache }, deps: { authContext: undefined as unknown as AppDeps['authContext'] } });
    const { db } = this.world;
    const now = Date.now();
    const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
    const range = (n: number) => Array.from({ length: n }, (_, i) => i);

    for (const i of range(22)) db.seed(COLLECTIONS.specialtiesReference, `sp-${i}`, { code: `sp-${i}`, name_en: `S${i}`, name_ar: `ت${i}` });
    for (const i of range(30)) db.seed(COLLECTIONS.icd10Reference, `I${i}`, { code: `I${i}`, title_en: `Condition ${i}` });
    for (const i of range(17)) db.seed(COLLECTIONS.allergensReference, `A${i}`, { code: `A${i}`, allergen_type: 'ingredient', name_en: `Allergen ${i}` });
    for (const i of range(118)) db.seed(COLLECTIONS.facilities, `fac-${i}`, { name: `F${i}`, type: 'clinic', is_active: true, address: null, phone: null, license_number: null, created_at: ago(90) });

    const doctors = range(300).map((i) => {
      const id = this.world.user('doctor');
      Object.assign(db.row(COLLECTIONS.users, id)!, { full_name: `Doctor ${i}`, created_at: ago(60) });
      db.seed(COLLECTIONS.doctorSchedules, id, {
        doctor_name: `Doctor ${i}`, specialty_code: `sp-${i % 22}`, facility_id: `fac-${i % 118}`, facility_name: 'F', facility_address: null,
        governorate: 'Cairo', accepting_bookings: true, slot_minutes: 30, fee_egp: 300, closed_dates: [], updated_at: ago(9),
        weekly: range(7).map((weekday) => ({ weekday, start: '09:00', end: '17:00' })),
      });
      return id;
    });
    const patients = range(1000).map(() => this.world.patient());
    this.people = { patient: patients[0]!, doctor: doctors[0]!, pharmacist: this.world.user('pharmacist'), admin: this.world.user('admin') };
    const { patient, doctor } = this.people;

    const prescription = (patientId: string, doctorId: string, days: number) => {
      const id = randomUUID();
      db.seed(COLLECTIONS.prescriptions, id, {
        rx_number: `RX-${id.slice(0, 8)}`, patient_id: patientId, patient_mrn: 'SH-1', patient_name: 'P', patient_age: 30, patient_sex: 'female', doctor_id: doctorId,
        prescriber_name: 'Doctor', prescriber_license: 'EG-1', prescriber_specialty: null, facility_id: 'fac-1', facility_name: 'F', encounter_id: randomUUID(),
        status: days % 2 ? 'dispensed' : 'active', issued_at: ago(days), expires_at: ago(days - 30), signature_kid: 'k', signature_b64: 's', alerts_summary: [],
        notes_to_pharmacist_enc: null, version: 1, cancelled_reason_code: null, cancelled_at: null,
      });
      for (const n of range(3)) {
        const item = `${id}-${n}`;
        db.seed(COLLECTIONS.prescriptionItems, item, {
          prescription_id: id, patient_id: patientId, drug_id: 'drug-paracetamol-500', drug_brand_name: 'Panadol', drug_generic_name: 'Paracetamol', drug_strength: '500 mg',
          drug_dosage_form: 'tablet', drug_is_controlled: false, dose: '1', route: 'oral', frequency: 'twice_daily', frequency_interval_hours: null, duration_days: 5,
          quantity_prescribed: 10, quantity_dispensed: 0, quantity_unit: 'tablet', instructions_enc: null, substitution_allowed: true, status: 'pending',
        });
      }
    };
    for (const i of range(10)) prescription(patient, doctors[i]!, i * 3 + 1);
    for (const i of range(30)) prescription(patients[i + 1]!, doctor, i + 1);
    for (const i of range(360)) prescription(patients[(i % 900) + 50]!, doctors[(i % 290) + 5]!, (i % 80) + 1);

    for (const i of range(12)) {
      db.seed(COLLECTIONS.medicalRecords, `rec-${i}`, {
        patient_id: patient, kind: i < 2 ? 'allergy' : i < 5 ? 'condition' : 'medication', allergen_type: 'ingredient', allergen_code: `A${i}`, severity: 'mild',
        icd10_code: `I${i}`, condition_name_en: 'C', condition_name_ar: 'ح', status: 'active', drug_id: 'drug-paracetamol-500', drug_display: 'Panadol',
        source: 'patient_reported', recorded_at: ago(i + 1), updated_at: ago(i + 1),
      });
    }
    for (const i of range(3)) this.world.grant(patient, doctors[i]!);
    for (const i of range(40)) this.world.grant(patients[i + 1]!, doctor);

    const visit = (patientId: string, doctorId: string, date: string, hour: number) => {
      const starts = new Date(Date.parse(`${date}T00:00:00.000Z`) + hour * 3_600_000);
      db.seed(COLLECTIONS.appointments, randomUUID(), {
        patient_id: patientId, patient_name: 'P', doctor_id: doctorId, doctor_name: 'Doctor', specialty_code: 'sp-1', facility_id: 'fac-1', facility_name: 'F',
        facility_address: null, fee_egp: 300, date, starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + 1_800_000).toISOString(),
        reminder_at: starts.getTime() > now + 3 * 86_400_000 ? new Date(starts.getTime() - 86_400_000).toISOString() : null,
        status: 'booked', reason_enc: null, share_record: false, queue_number: null, cancelled_by: null, created_at: ago(5), updated_at: ago(5),
      });
    };
    for (const i of range(8)) visit(patient, doctors[i + 1]!, addDays(cairoDate(), i * 4 - 14), 9);
    for (const i of range(10)) visit(patients[i + 60]!, doctor, cairoDate(), 8 + i / 2);

    for (const i of range(20)) db.seed(COLLECTIONS.notifications, `n-${i}`, { user_id: patient, template: 'rx_issued', read_at: i < 3 ? null : ago(1), created_at: ago(i) });
    for (const i of range(25)) {
      db.seed(COLLECTIONS.emergencySessions, `es-${i}`, {
        paramedic_id: 'pm', paramedic_name: 'PM', patient_id: patients[i]!, patient_mrn_last4: '0001', method: 'manual_search', reason_code: 'unconscious', incident_ref: null,
        low_confidence: false, match_score_band: 'n/a', started_at: ago(i), expires_at: ago(i - 0.1), closed_at: null, review_status: 'pending', review_note: null, reviewed_by: null, reviewed_at: null,
      });
    }
  }

  /** The audit log, two emergency contacts and three medicines, saved through the API because their text is encrypted. */
  async prepare(): Promise<this> {
    const { patient, doctor } = this.people;
    // A real chain of 500 entries: a broken one is checked again on every visit and would spoil the comparison.
    const others = this.world.db.rows<{ id: string }>(COLLECTIONS.patients).slice(0, 20);
    for (let i = 0; i < 500; i += 1) {
      await writeAuditLog(this.world.db.asFirestore(), null, {
        action: 'PATIENT_RECORD_VIEWED', resourceType: 'patient', resourceId: doctor, patientId: others[i % 20]!.id,
      });
    }
    for (const n of [1, 2]) {
      await this.ask(patient, '/patients/me/emergency-contacts', { full_name: `Contact ${n}`, relationship: 'sibling', phone: `+20100000000${n}`, priority: n, share_with_emergency: true });
    }
    for (const n of [1, 2, 3]) {
      await this.ask(patient, '/patients/me/medication-schedules', { name: `Medicine ${n}`, dose: '1', times: ['09:00', '21:00'], every_days: 1, start_date: cairoDate(), end_date: null });
    }
    return this;
  }


  async cost(run: () => Promise<void>): Promise<number> {
    // Not the total of the meter: that starts at zero again when the simulated clock passes midnight.
    const counted = vi.spyOn(this.world.deps.readMeter, 'add');
    await run();
    const reads = counted.mock.calls.reduce((sum, [n]) => sum + n, 0);
    counted.mockRestore();
    return reads;
  }

  async ask(as: string, path: string, body?: object): Promise<void> {
    const res = await this.world.call(body ? 'post' : 'get', path, as, body, body ? { 'Idempotency-Key': randomUUID() } : {});
    if (res.status >= 400) throw new Error(`${path} answered ${res.status}: ${JSON.stringify(res.body)}`);
  }

  /** Goes through the pages like the web client does; the clock moves, nothing waits. */
  async session(as: string, client: Client, visits: Visit[]): Promise<void> {
    const seen = new Map<string, number>();
    const get = async (path: string, isPoll = false) => {
      const age = (Date.now() - (seen.get(path) ?? -Infinity)) / 1000;
      if (!isPoll && age < client.staleSeconds) return;
      seen.set(path, Date.now());
      await this.ask(as, path);
    };
    await Promise.all([get('/me'), get(BELL.path)]);
    let bell = 0;
    for (const visit of visits) {
      await Promise.all(visit.open.map((p) => get(p)));
      let page = 0;
      for (let second = 1; second <= visit.seconds; second += 1) {
        vi.setSystemTime(Date.now() + 1000);
        if (++bell >= BELL.every) {
          bell = 0;
          await get(BELL.path, true);
        }
        if (visit.poll && ++page >= visit.poll.every) {
          page = 0;
          await get(visit.poll.path, true);
        }
      }
    }
  }

  readonly sessions: Record<'patient' | 'doctor' | 'pharmacist' | 'admin', (client: Client) => Promise<void>> = {
    patient: (client) => {
      const home = ['/me', '/patients/me/critical-info', '/patients/me/prescriptions?limit=50', '/patients/me/access-grants', '/patients/me/access-log'];
      const { doctor } = this.people;
      const slots = `/doctors/${doctor}/slots?from=${cairoDate()}&days=7`;
      return this.session(this.people.patient, client, [
        { seconds: 45, open: home },
        { seconds: 60, open: ['/patients/me/prescriptions?limit=50'] },
        { seconds: 20, open: home },
        { seconds: 120, open: ['/patients/me/doses', '/patients/me/medication-schedules'], poll: { path: '/patients/me/doses', every: 60 } },
        { seconds: 30, open: ['/appointments'] },
        { seconds: 45, open: ['/doctors?limit=20'] },
        { seconds: 60, open: [slots], poll: { path: slots, every: 30 } },
        { seconds: 30, open: ['/appointments'] },
        { seconds: 30, open: ['/patients/me/medical-history?type=all'] },
        { seconds: 30, open: ['/patients/me/access-grants', '/patients/me/access-log'] },
        { seconds: 20, open: ['/patients/me/emergency-contacts'] },
        { seconds: 30, open: home },
      ]);
    },
    doctor: (client) => {
      const home = ['/doctor/patients', '/doctor/prescriptions?limit=50'];
      const day = `/doctor/appointments?date=${cairoDate()}`;
      const patient = `/doctor/patients/${this.people.patient}`;
      return this.session(this.people.doctor, client, [
        { seconds: 30, open: home },
        { seconds: 300, open: [day, '/doctor/schedule'], poll: { path: day, every: 30 } },
        { seconds: 30, open: ['/doctor/patients'] },
        { seconds: 90, open: [`${patient}/summary`, '/me'] },
        { seconds: 60, open: [`${patient}/history?type=all`, `${patient}/summary`] },
        { seconds: 90, open: [`${patient}/summary`, '/me'] },
        { seconds: 30, open: ['/doctor/prescriptions'] },
        { seconds: 30, open: home },
        { seconds: 120, open: [day, '/doctor/schedule'], poll: { path: day, every: 30 } },
      ]);
    },
    pharmacist: (client) =>
      this.session(this.people.pharmacist, client, [
        { seconds: 180, open: ['/me'] },
        { seconds: 60, open: ['/pharmacy/dispensations?limit=50'] },
        { seconds: 180, open: ['/me'] },
      ]),
    admin: (client) => {
      const home = ['/admin/metrics', '/admin/ai-metrics', '/admin/audit-integrity', '/admin/system-health', '/admin/users?license_status=pending&status=active&limit=100'];
      return this.session(this.people.admin, client, [
        { seconds: 300, open: home, poll: { path: '/admin/system-health', every: client.healthSeconds } },
        { seconds: 60, open: ['/admin/users', '/admin/facilities'] },
        { seconds: 60, open: ['/admin/audit-events', '/admin/audit-integrity'] },
        { seconds: 30, open: ['/admin/emergency-sessions'] },
        { seconds: 30, open: ['/admin/facilities'] },
        { seconds: 30, open: ['/admin/security-flags'] },
        { seconds: 120, open: home, poll: { path: '/admin/system-health', every: client.healthSeconds } },
      ]);
    },
  };

  /** A day on which the server never sleeps: twelve visits of patients and doctors, four of pharmacists and admins. */
  async whole(client: Client): Promise<void> {
    for (let hour = 0; hour < 24; hour += 1) {
      await this.idleHour();
      if (hour >= 12) continue;
      await this.sessions.patient(client);
      await this.sessions.doctor(client);
      if (hour % 3 === 0) {
        await this.sessions.pharmacist(client);
        await this.sessions.admin(client);
      }
    }
  }

  /** One hour in which nobody uses the app: only the background workers ask. */
  async idleHour(): Promise<void> {
    const db = this.world.deps.db!;
    const notifier = { send: async () => undefined } as unknown as Parameters<typeof processOutboxBatch>[1];
    for (let s = 0; s < 3600; s += 30) {
      vi.setSystemTime(Date.now() + 30_000);
      await processOutboxBatch(db, notifier, this.world.deps.logger);
      if (s % 60 === 0) await processReminders(db);
    }
  }
}
