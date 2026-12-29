import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

describe('AI summary for a doctor', () => {
  it('names every allergy and medicine as the chart does, newest visits first, and leaves hidden ones out', async () => {
    const w = new World();
    const patient = w.user('patient');
    const doctor = w.user('doctor');
    w.db
      .seed(COLLECTIONS.patients, patient, { mrn: 'SH-1', mrn_last4: '0001', date_of_birth: '1990-01-01', sex: 'female', blood_type: 'O+' })
      .seed(COLLECTIONS.accessGrants, 'g1', {
        patient_id: patient,
        doctor_id: doctor,
        scope: 'read_write',
        status: 'active',
        granted_at: '2026-01-01T00:00:00.000Z',
        expires_at: '2099-01-01T00:00:00.000Z',
      });
    await w.call('post', '/patients/me/allergies', patient, {
      allergen_type: 'other',
      allergen_code: null,
      free_text: 'Bee stings',
      severity: 'severe',
    });
    const med = { patient_id: patient, kind: 'medication', source: 'clinician_confirmed', recorded_at: 'x' };
    w.db
      .seed(COLLECTIONS.medicalRecords, 'm1', { ...med, drug_id: 'drug-1', drug_display: 'Concor 5 mg', status: 'active' })
      .seed(COLLECTIONS.medicalRecords, 'm2', { ...med, drug_id: 'drug-2', drug_display: 'Old antibiotic', status: 'active', until: '2020-01-01' });
    for (let day = 10; day < 20; day += 1) {
      w.db.seed(COLLECTIONS.encounters, `e${day}`, {
        patient_id: patient,
        encounter_type: 'outpatient',
        status: 'closed',
        visibility: day === 19 ? 'restricted' : 'normal',
        started_at: `2026-03-${day}T10:00:00.000Z`,
      });
    }

    const res = await w.call('get', `/patients/${patient}/ai-summary?locale=en`, doctor);
    expect(res.status).toBe(200);
    expect(res.body.allergies_summary).toContain('Bee stings');
    expect(res.body.active_medications.join()).toContain('Concor 5 mg');
    expect(res.body.active_medications.join()).not.toMatch(/drug-1|Old antibiotic/);
    expect(res.body.recent_visits_summary).toContain('2026-03-18');
    expect(JSON.stringify(res.body)).not.toMatch(/2026-03-(19|10)/);

    expect((await w.call('get', `/patients/${patient}/ai-summary?locale=en`, w.user('doctor'))).status).toBe(403);
  });
});
