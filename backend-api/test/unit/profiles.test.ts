import { EGYPT_GEO, distanceKm, nearestGovernorate } from '@smarthealth/contracts';
import type { AppRole } from '@smarthealth/contracts';
import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { address, openClinic, openPharmacy } from '../helpers/shop.js';
import { PHARMACY, World } from '../helpers/world.js';

const PIXEL = `data:image/png;base64,${Buffer.from('not a real picture, only bytes').toString('base64')}`;
const FULL = {
  full_name_ar: 'منى أحمد علي', full_name_en: 'Mona Ahmed Ali', phone: '٠١٠١٢٣٤٥٦٧٨', phone_secondary: '01212345678', backup_contact: { name: 'Backup Person', relationship: 'parent', phone: '01512345678' }, address: address(),
  refund_ipa: 'Mona@InstaPay',
};

describe('The profile of every role', () => {
  const people = (w: World): Array<[AppRole, string]> => [
    ['patient', w.patient()], ['doctor', w.user('doctor')], ['secretary', w.employee('secretary', w.user('doctor'))], ['pharmacist', w.user('pharmacist')], ['pharmacy_manager', w.user('pharmacy_manager')],
    ['pharmacy_staff', w.employee('pharmacy_staff', PHARMACY)], ['paramedic', w.user('paramedic')], ['admin', w.user('admin', { aal: 'aal2' })],
  ];

  it('saves names, telephones, backup contact, address and photo for all of them, encrypted', async () => {
    const w = new World();
    for (const [role, id] of people(w)) {
      const saved = await w.call('put', '/me/profile', id, FULL);
      expect(saved.status, `${role}: ${JSON.stringify(saved.body)}`).toBe(200);
      expect(saved.body).toMatchObject({ full_name_ar: FULL.full_name_ar, phone: '+201012345678', phone_secondary: '+201212345678', refund_ipa: 'mona@instapay', address: { district: '01-01', geo: { lat: 30.05 } } });
      expect((await w.call('put', '/me/photo', id, { image: PIXEL })).status, role).toBe(200);
      expect((await w.call('get', '/me/photo', id)).body.image).toBe(PIXEL);
      expect((await w.call('get', '/me/profile', id)).body.has_photo).toBe(true);
      expect((await w.call('delete', '/me/photo', id)).body.image).toBeNull();
    }
    const stored = JSON.stringify([...w.db.rows(COLLECTIONS.userProfiles), ...w.db.rows(COLLECTIONS.users), ...w.db.rows(COLLECTIONS.userPhotos)]);
    for (const secret of ['1012345678', '1212345678', 'Test street', 'mona@instapay', 'Backup Person']) expect(stored).not.toContain(secret);
  });

  it('checks the National ID, shows only its last digits, and never lets a patient change it', async () => {
    const w = new World();
    const doctor = w.user('doctor');
    expect((await w.call('put', '/me/profile', doctor, { national_id: '12345678901234' })).status).toBe(422);
    const ok = await w.call('put', '/me/profile', doctor, { national_id: '28501010101234' });
    expect(ok.body.national_id_masked).toBe('••••••••••1234');
    expect(JSON.stringify(ok.body)).not.toContain('28501010101234');
    expect((await w.call('put', '/me/profile', w.patient(), { national_id: '28501010101234' })).body.detail).toBe('national_id_fixed');
  });

  it('refuses numbers that are not Egyptian mobiles, districts of another governorate and files that are no pictures', async () => {
    const w = new World();
    const p = w.patient();
    for (const bad of [{ phone: '0221234567' }, { phone: '01312345678' }, { address: { ...address(), district: '02-01' } }, { refund_ipa: 'mona@bank' }, {}]) expect((await w.call('put', '/me/profile', p, bad)).status).toBe(422);
    for (const image of ['data:text/html;base64,PGI+', `data:image/png;base64,${'A'.repeat(430_000)}`]) expect((await w.call('put', '/me/photo', p, { image })).status).toBe(422);
  });

  it('shows the photo of a doctor who takes bookings, and of nobody else', async () => {
    const w = new World();
    const { doctor, secretary } = await openClinic(w);
    const { manager } = await openPharmacy(w);
    for (const id of [doctor, secretary, manager]) await w.call('put', '/me/photo', id, { image: PIXEL });
    const patient = w.patient();
    expect((await w.call('get', `/doctors/${doctor}/photo`, patient)).body.image).toBe(PIXEL);
    for (const id of [secretary, manager]) expect((await w.call('get', `/doctors/${id}/photo`, patient)).status).toBe(404);
  });
});

describe('Governorates and districts', () => {
  it('has all 27, each with districts, in both languages and inside Egypt', () => {
    expect(EGYPT_GEO).toHaveLength(27);
    const ids = new Set<string>();
    for (const g of EGYPT_GEO) {
      expect(g.districts.length, g.en).toBeGreaterThan(2);
      for (const d of g.districts) {
        expect(d.ar).toMatch(/[\u0600-\u06FF]/);
        expect(d.id.startsWith(g.code)).toBe(true);
        expect(ids.has(d.id)).toBe(false);
        ids.add(d.id);
      }
      expect(nearestGovernorate(g).code).toBe(g.code);
    }
    expect(ids.size).toBeGreaterThan(250);
    expect(distanceKm({ lat: 30.04, lng: 31.24 }, { lat: 31.2, lng: 29.92 })).toBeGreaterThan(150);
  });
});
