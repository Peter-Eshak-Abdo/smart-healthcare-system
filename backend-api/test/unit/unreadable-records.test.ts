import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

/** Text encrypted with a key this server does not have: it looks valid and cannot be opened. */
async function sealedElsewhere(w: World, patient: string): Promise<string> {
  await w.call('post', '/patients/me/allergies', patient, {
    allergen_type: 'other', allergen_code: null, free_text: 'something', severity: 'severe',
  });
  const row = w.db.rows<{ allergen_free_text_enc: string }>(COLLECTIONS.medicalRecords)[0]!;
  return row.allergen_free_text_enc;
}

describe('a record that cannot be decrypted', () => {
  it('warns the prescriber instead of failing or passing the safety check', async () => {
    const w = new World();
    const patient = w.patient();
    const doctor = w.user('doctor');
    w.grant(patient, doctor);
    // The ciphertext is bound to its own record, so under another id it is unreadable.
    w.db.seed(COLLECTIONS.medicalRecords, 'broken', {
      patient_id: patient, kind: 'allergy', status: 'active', allergen_type: 'other', allergen_code: null,
      allergen_free_text_enc: await sealedElsewhere(w, w.patient()), severity: 'severe', source: 'patient_reported',
      recorded_at: '2026-01-01T00:00:00.000Z',
    });
    const res = await w.call('post', '/prescriptions/check', doctor, {
      patient_id: patient, items: [{ client_key: 'i1', drug_id: randomUUID() }],
    });
    expect(res.status).toBe(200);
    expect(res.body.checks_status).toBe('partial');
    expect(res.body.alerts.map((a: { alert_key: string }) => a.alert_key)).toContain('DA:UNMATCHED');
  });
});
