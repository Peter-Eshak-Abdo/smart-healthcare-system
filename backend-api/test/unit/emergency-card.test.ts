import { EmergencyCardResponseSchema } from '@smarthealth/contracts';
import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { offlineText, type CardSnapshot } from '../../src/modules/patients/emergency-card.js';
import { aad } from '../../src/security/crypto/field-cipher.js';
import { World } from '../helpers/world.js';

const ID = '29005200112345';

describe('the emergency card', () => {
  it('brings everything a helper needs in one answer, and keeps private contacts out', async () => {
    const w = new World();
    const patient = w.user('patient');
    const seal = (text: string, table: string, field: string, id: string) => w.deps.fieldCipher.encrypt(text, aad(table as never, field as never, id));
    w.db.seed(COLLECTIONS.users, patient, { full_name: 'منى حسن', role: 'patient', status: 'active' });
    w.db.seed(COLLECTIONS.patients, patient, {
      mrn: 'SH-1', mrn_last4: '0001', id_document_type: 'national_id', blood_type: 'O+',
      id_document_number_enc: seal(ID, 'patients', 'id_document_number_enc', patient),
    });
    for (const [id, share, priority] of [['c1', true, 2], ['c2', false, 1], ['c3', true, 1]] as const) {
      w.db.seed(COLLECTIONS.emergencyContacts, id, {
        patient_id: patient, priority, share_with_emergency: share,
        full_name_enc: seal(`name ${id}`, 'emergency_contacts', 'full_name_enc', id), phone_enc: seal('01000000000', 'emergency_contacts', 'phone_enc', id),
      });
    }
    await w.call('post', '/patients/me/allergies', patient, { allergen_type: 'other', allergen_code: null, free_text: 'Bee stings', severity: 'anaphylaxis' });
    const res = await w.call('get', '/patients/me/emergency-card', patient);
    expect(res.status).toBe(200);
    const body = EmergencyCardResponseSchema.parse(res.body);
    expect(body.snapshot).toMatchObject({ full_name: 'منى حسن', national_id: ID, blood_type: 'O+', allergies: [{ severity: 'anaphylaxis' }] });
    expect(body.snapshot.contacts.map((c) => c.name)).toEqual(['name c3', 'name c1']);
    expect(body.offline_text).toContain('Bee stings (!)');
    expect(body.offline_text).not.toContain(ID);
  });

  it('keeps the offline code small enough for a phone, and drops the least important part first', () => {
    const long = Array.from({ length: 40 }, (_, i) => `Medicine number ${i} 500 mg`);
    const card: CardSnapshot = {
      full_name: 'منى محمد حسن', national_id: ID, mrn: 'SH-1', blood_type: 'A-', allergies: [{ name: { ar: 'بنسلين', en: 'Penicillins' }, severity: 'severe' }],
      conditions: [{ ar: 'سكر', en: 'Diabetes' }], medications: long, contacts: [{ name: 'أحمد', phone: '01012345678' }], updated_at: '2027-01-02T00:00:00.000Z',
    };
    const text = offlineText(card);
    expect(Buffer.byteLength(text)).toBeLessThanOrEqual(624);
    for (const part of ['A-', 'Penicillins (!)', '01012345678', 'Diabetes', 'Medicine number 0']) expect(text).toContain(part);
    expect(text).not.toContain('number 39');
  });
});
