import { beforeEach, describe, expect, it } from 'vitest';
import { COLLECTIONS, type AccessGrantDoc } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

describe('a doctor holding several grants from one patient', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  const status = (id: string) => w.db.row<AccessGrantDoc>(COLLECTIONS.accessGrants, id)?.status;
  const summary = () => w.call('get', `/doctor/patients/${patient}/summary`, doctor);

  beforeEach(() => {
    w = new World();
    patient = w.patient();
    doctor = w.user('doctor');
  });

  it('loses all access when the patient revokes any one of them', async () => {
    const first = w.grant(patient, doctor);
    const second = w.grant(patient, doctor, { scope: 'read_only' });
    const otherDoctor = w.grant(patient, w.user('doctor'));
    const otherPatient = w.grant(w.patient(), doctor);
    expect((await summary()).status).toBe(200);

    expect((await w.call('delete', `/patients/me/access-grants/${second}`, patient)).status).toBe(204);

    expect((await summary()).status).toBe(403);
    expect([first, second, otherDoctor, otherPatient].map(status)).toEqual(['revoked', 'revoked', 'active', 'active']);
  });

  it('cannot be revoked by another patient', async () => {
    const grant = w.grant(patient, doctor);
    expect((await w.call('delete', `/patients/me/access-grants/${grant}`, w.patient())).status).toBe(404);
    expect(status(grant)).toBe('active');
  });

  it('sees the patient once in the list, with the widest grant', async () => {
    w.grant(patient, doctor, { scope: 'read_only' });
    const wide = w.grant(patient, doctor);
    w.grant(patient, doctor, { expires_at: '2020-01-01T00:00:00.000Z' });
    const res = await w.call('get', '/doctor/patients', doctor);
    expect(res.body.data.map((p: { patient_id: string; grant: { id: string } }) => [p.patient_id, p.grant.id])).toEqual([[patient, wide]]);
  });
});
