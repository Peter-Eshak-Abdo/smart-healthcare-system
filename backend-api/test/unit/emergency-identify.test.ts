import { describe, expect, it } from 'vitest';
import { normalizeNationalId, parseEgyptianNationalId } from '@smarthealth/contracts';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

const ID = '29001010100018'; // 1990-01-01, Cairo, serial 0001 -> odd 13th digit

describe('Egyptian National ID', () => {
  it('reads date of birth, sex and governorate', () => {
    expect(parseEgyptianNationalId(ID)).toEqual({
      ok: true,
      value: ID,
      date_of_birth: '1990-01-01',
      sex: 'male',
      governorate_code: '01',
    });
    expect(parseEgyptianNationalId('30502290100025')).toMatchObject({ ok: false, error: 'invalid_national_id_date' });
    expect(parseEgyptianNationalId('30402290100025')).toMatchObject({ ok: true, date_of_birth: '2004-02-29', sex: 'female' });
  });

  it('accepts Arabic and Persian digits, spaces and dashes', () => {
    expect(normalizeNationalId('٢٩٠٠١٠١٠١٠٠٠١٨')).toBe(ID);
    expect(normalizeNationalId('۲۹۰۰۱۰۱۰۱۰۰۰۱۸')).toBe(ID);
    expect(normalizeNationalId(' 2 900101-01 00018 ')).toBe(ID);
  });

  it.each([
    ['2900101010001', 'invalid_national_id'],
    ['290010101000181', 'invalid_national_id'],
    ['2900101010001a', 'invalid_national_id'],
    ['19001010100018', 'invalid_national_id_century'],
    ['29013010100018', 'invalid_national_id_date'],
    ['29002310100018', 'invalid_national_id_date'],
    ['39901010100018', 'invalid_national_id_date'],
    ['29001019900018', 'invalid_national_id_governorate'],
  ])('rejects %s (%s)', (id, error) => {
    expect(parseEgyptianNationalId(id)).toEqual({ ok: false, error });
  });
});

describe('emergency identification by National ID', () => {
  function er() {
    const w = new World();
    const paramedic = w.user('paramedic');
    const bidx = w.deps.fieldCipher.blindIndex(`national_id:${ID}`, 'id_document').toString('hex');
    const patient = w.patient({ id_document_blind_index: bidx, blood_type: 'B-', blood_type_source: 'clinician_confirmed' });
    const search = (id_document_number: string, as = paramedic) =>
      w.call('post', '/emergency/identify/manual', as, { id_document_type: 'national_id', id_document_number, reason_code: 'unconscious' });
    return { w, paramedic, patient, search };
  }

  it('opens an audited session and returns the critical profile', async () => {
    const { w, paramedic, patient, search } = er();
    w.db.seed(COLLECTIONS.medicalRecords, 'a', { patient_id: patient, kind: 'allergy', allergen_code: 'CLS-PENICILLINS', status: 'active', severity: 'anaphylaxis', source: 'clinician_confirmed', recorded_at: 'x' });
    const found = await search('٢٩٠٠١٠١٠١٠٠٠١٨');
    expect(found.body.result).toBe('match');

    const id = found.body.session.id as string;
    const profile = await w.call('get', `/emergency/sessions/${id}/profile`, paramedic);
    expect(profile.body.blood_type).toEqual({ value: 'B-', verified: true });
    expect(profile.body.allergies).toEqual([{ name: 'Penicillins', severity: 'anaphylaxis', verified: true }]);

    const arabic = await w.call('get', `/emergency/sessions/${id}/profile`, paramedic, undefined, { 'accept-language': 'ar' });
    expect(arabic.body.allergies[0].name).toBe('البنسلين ومشتقاته');

    const intruder = await w.call('get', `/emergency/sessions/${id}/profile`, w.user('paramedic'));
    expect(intruder.status).toBe(404);

    expect((await w.call('post', `/emergency/sessions/${id}/close`, paramedic)).status).toBe(204);
    expect((await w.call('get', `/emergency/sessions/${id}/profile`, paramedic)).body.code).toBe('EMERG_SESSION_EXPIRED');
    expect(w.auditActions()).toEqual(
      expect.arrayContaining(['EMERGENCY_SESSION_OPENED', 'EMERGENCY_PROFILE_READ', 'EMERGENCY_SESSION_CLOSED']),
    );
    expect(w.db.rows<{ template: string }>(COLLECTIONS.outboxEvents)[0]?.template).toBe('emergency_break_glass');
  });

  it('tells a mistyped number apart from an unregistered patient', async () => {
    const { search } = er();
    const typo = await search('29013010100018');
    expect([typo.status, typo.body.detail]).toEqual([422, 'invalid_national_id_date']);
    expect((await search('28505050100022')).body.result).toBe('no_match');
  });

  it('audits a miss without storing the number that was searched', async () => {
    const { w, search } = er();
    await search('28505050100022');
    const [row] = w.db.rows<{ action: string; outcome: string }>(COLLECTIONS.systemLogs);
    expect(row).toMatchObject({ action: 'EMERGENCY_IDENTIFY_FAILED', outcome: 'denied' });
    expect(JSON.stringify(row)).not.toContain('28505050100022');
  });

  it('extends a session once, even when two requests race', async () => {
    const { w, paramedic, search } = er();
    const id = (await search(ID)).body.session.id as string;
    const body = { reason: 'Still transporting the patient' };
    const extend = () => w.call('post', `/emergency/sessions/${id}/extend`, paramedic, body);
    const statuses = (await Promise.all([extend(), extend()])).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 409]);
  });

  it('is closed to every other role', async () => {
    const { w, search } = er();
    for (const role of ['doctor', 'pharmacist', 'admin', 'patient'] as const) {
      expect((await search(ID, w.user(role))).status).toBe(403);
    }
  });
});
