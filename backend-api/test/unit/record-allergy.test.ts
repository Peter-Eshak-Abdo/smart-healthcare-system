import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS, type MedicalRecordDoc } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

const PENICILLIN = { allergen_type: 'drug_class', allergen_code: 'CLS-PENICILLINS', free_text: null };

describe('recording an allergy', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  const records = () => w.db.rows<MedicalRecordDoc>(COLLECTIONS.medicalRecords);
  const mine = (severity: string) => w.call('post', '/patients/me/allergies', patient, { ...PENICILLIN, severity });
  const byDoctor = (as = doctor) => w.call('post', `/doctor/patients/${patient}/allergies`, as, { ...PENICILLIN, severity: 'severe' });

  beforeEach(() => {
    w = new World();
    patient = w.patient();
    doctor = w.user('doctor');
  });

  it('a doctor with write access records a confirmed allergy; anyone else is refused', async () => {
    expect((await byDoctor()).status).toBe(403);
    w.grant(patient, doctor, { scope: 'read_only' });
    expect((await byDoctor()).status).toBe(403);
    const other = w.user('doctor');
    w.grant(patient, other);
    const res = await byDoctor(other);
    expect([res.status, res.body.source]).toEqual([201, 'clinician_confirmed']);
    expect(records()).toHaveLength(1);
  });

  it('keeps one entry per allergen, and a patient cannot weaken a confirmed one', async () => {
    w.grant(patient, doctor);
    await mine('mild');
    await byDoctor();
    const again = await mine('mild');
    expect([again.status, again.body.severity]).toEqual([201, 'severe']);
    expect(records().map((r) => [r.severity, r.source])).toEqual([['severe', 'clinician_confirmed']]);
  });

  it('lists a long-term illness once, however many visits record it', async () => {
    w.grant(patient, doctor);
    for (const chronic of [false, true]) {
      const id = randomUUID();
      w.db.seed(COLLECTIONS.encounters, id, { patient_id: patient, doctor_id: doctor, status: 'open', ended_at: null });
      const res = await w.call('post', `/doctor/encounters/${id}/diagnoses`, doctor, {
        icd10_code: 'E11.9', is_primary: true, add_to_problem_list: true, is_chronic: chronic,
      });
      expect(res.status).toBe(201);
    }
    expect(records().map((r) => r.is_chronic)).toEqual([true]);
  });
});
