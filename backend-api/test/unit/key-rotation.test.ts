import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { aad, createFieldCipher } from '../../src/security/crypto/field-cipher.js';
import { createKeyring, exportPublicJwk } from '../../src/security/crypto/keyring.js';
import { rewrapDocument } from '../../src/security/crypto/rewrap.js';
import { createSigner } from '../../src/security/crypto/signer.js';
import { createTestEnv } from '../helpers/keys.js';
import { World } from '../helpers/world.js';

describe('changing the field-encryption key', () => {
  it('moves everything the API wrote, and the API can still read it', async () => {
    const env = createTestEnv();
    const w = new World({ env });
    const patient = w.patient();
    const doctor = w.user('doctor');
    w.grant(patient, doctor);
    const enc = randomUUID();
    w.db.seed(COLLECTIONS.encounters, enc, {
      patient_id: patient, doctor_id: doctor, doctor_name: 'D', facility_id: 'f', facility_name: 'F',
      encounter_type: 'outpatient', status: 'open', started_at: new Date().toISOString(), ended_at: null,
      visibility: 'normal', version: 1, diagnoses: [], addenda: [], chief_complaint_enc: null, notes_internal_enc: null, patient_summary_enc: null,
    });
    const ok = async (res: Promise<{ status: number }>) => expect((await res).status).toBeLessThan(300);
    await ok(w.call('post', '/patients/me/allergies', patient, {
      allergen_type: 'other', allergen_code: null, free_text: 'latex', severity: 'severe', reaction: 'rash',
    }));
    await ok(w.call('post', `/doctor/encounters/${enc}/diagnoses`, doctor, { icd10_code: 'E11.9', clinical_notes: 'long story' }));
    await ok(w.call('post', `/doctor/encounters/${enc}/addenda`, doctor, { text: 'a correction' }));

    const next = createKeyring({ ...env, KEK_CURRENT_ID: 'k2' });
    let moved = 0;
    for (const [table, rows] of w.db.data) {
      for (const [id, row] of rows) {
        const out = rewrapDocument(createFieldCipher(next), 'k2', table, id, row as Record<string, unknown>);
        expect(out.failed).toEqual([]);
        Object.assign(row, out.updates);
        moved += out.rewrapped;
      }
    }

    expect(moved).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify([...w.db.data.values()].map((rows) => [...rows.values()]))).not.toContain('v1.k1.');
    const info = await w.call('get', '/patients/me/critical-info', patient);
    expect(info.body.allergies[0]).toMatchObject({ free_text: 'latex', reaction: 'rash' });
    const visit = await w.call('get', `/patients/me/encounters/${enc}`, patient);
    expect(visit.body.addenda.map((a: { text: string }) => a.text)).toEqual(['a correction']);
  });

  it('knows the name of each nested value, and reports what it cannot read', () => {
    const env = createTestEnv();
    const old = createFieldCipher(createKeyring(env));
    const cipher = createFieldCipher(createKeyring({ ...env, KEK_CURRENT_ID: 'k2' }));
    // The names on the left are the ones the assistant and prescription routes write with.
    const chat = { messages: [{ id: 'm1', content_enc: old.encrypt('hi', aad('assistant_messages', 'content_enc', 'm1')) }] };
    const rx = { alerts: [{ alert_key: 'DA:1', justification_enc: old.encrypt('why', aad('prescriptions', 'alert_just_DA:1', 'rx1')) }] };
    expect(rewrapDocument(cipher, 'k2', COLLECTIONS.assistantSessions, 's1', chat)).toMatchObject({ rewrapped: 1, failed: [] });
    expect(rewrapDocument(cipher, 'k2', COLLECTIONS.prescriptions, 'rx1', rx)).toMatchObject({ rewrapped: 1, failed: [] });

    const moved = { phone_enc: old.encrypt('+20', aad('users', 'phone_enc', 'someone-else')) };
    expect(rewrapDocument(cipher, 'k2', COLLECTIONS.users, 'u1', moved)).toEqual({ updates: {}, rewrapped: 0, failed: ['phone_enc'] });
  });
});

describe('changing the prescription signing key', () => {
  it('keeps old signatures valid while the old public key is listed, and only then', () => {
    const before = createKeyring(createTestEnv({ RX_SIGNING_KEY_ID: 'rx-old' }));
    const payload = { rx_number: 'RX-1' };
    const signed = createSigner(before).signRx(payload);

    const env = createTestEnv({ RX_SIGNING_KEY_ID: 'rx-new' });
    const verify = (previous?: string) =>
      createSigner(createKeyring({ ...env, RX_SIGNING_PREVIOUS_PUBLIC_KEYS: previous })).verifyRx(payload, signed.signature, signed.kid);
    expect(verify()).toBe(false);
    expect(verify(JSON.stringify({ 'rx-old': exportPublicJwk(before.rxKey).x }))).toBe(true);
    expect(() => verify('not json')).toThrow('RX_SIGNING_PREVIOUS_PUBLIC_KEYS');
  });
});
