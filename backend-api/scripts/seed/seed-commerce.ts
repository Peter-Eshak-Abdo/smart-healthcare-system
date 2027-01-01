/* eslint-disable no-console */
/**
 * Demo data for clinics and pharmacies: a secretary, a pharmacy manager and a pharmacy employee, fees and queue rules,
 * delivery areas and stock. It only ADDS what is missing and never changes a document or a password that exists.
 *
 *   npm run seed:commerce -w backend-api                    # shows what is missing
 *   npm run seed:commerce -w backend-api -- --apply         # a real project also needs SEED_CONFIRM_PROJECT=<id>
 *
 * The InstaPay address is not a real one on purpose: nobody can send money to it by mistake.
 */
import { EGYPT_GEO, governorateByName } from '@smarthealth/contracts';
import { getEgyptDrugCatalog } from '../../src/ai/rag/retriever.js';
import { loadEnv } from '../../src/config/env.js';
import { createFirebaseBundle } from '../../src/firebase/firebase-admin.js';
import {
  COLLECTIONS, type ClinicSettingsDoc, type DoctorScheduleDoc, type FacilityDoc, type PharmacySettingsDoc, type PractitionerDoc, type StaffMemberDoc, type StockDoc, type UserDoc,
} from '../../src/firebase/firestore-types.js';
import { isOnMarket, priceOf } from '../../src/modules/ref/medicines.js';
import { addDays, cairoDate } from '../../src/shared/cairo-time.js';
import { assertSeedAllowed, keyFingerprint } from '../../src/shared/seed-guard.js';
import { demoClinicHours } from './clinic-hours.js';

const PASSWORD = process.env.SEED_DEMO_PASSWORD || 'SmartHealth@2026!';
const IPA = 'demo.not.real@instapay';
const DOCTORS = ['karim.doctor@smarthealth.eg', 'sherif.peds@smarthealth.eg'];
const PHARMACISTS = ['salma.pharmacist@smarthealth.eg', 'khaled.pharmacist@smarthealth.eg', 'amr.pharmacist@smarthealth.eg', 'rania.pharmacist@smarthealth.eg', 'dina.pharmacist@smarthealth.eg'];
const PEOPLE = {
  secretary: { email: 'noha.secretary@smarthealth.eg', name: 'نهى محمود عبد الله', worksFor: DOCTORS[0]! },
  /** For the browser tests, next to the doctor that only they use. */
  testSecretary: { email: 'heba.secretary@smarthealth.eg', name: 'هبة سعيد فؤاد', worksFor: DOCTORS[1]! },
  manager: { email: 'hany.manager@smarthealth.eg', name: 'د. هاني فتحي جرجس', worksFor: PHARMACISTS[0]! },
  staff: { email: 'mai.staff@smarthealth.eg', name: 'مي أشرف السيد', worksFor: PHARMACISTS[0]! },
};

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const env = loadEnv();
  if (apply) {
    assertSeedAllowed({
      appEnv: env.APP_ENV, projectId: env.FIREBASE_PROJECT_ID, emulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST, targetEnv: process.env.SEED_TARGET_ENV, confirmProject: process.env.SEED_CONFIRM_PROJECT,
      expectFingerprint: process.env.SEED_EXPECT_KEY_FINGERPRINT, fingerprint: keyFingerprint(env),
    });
  }
  const { auth, db } = createFirebaseBundle(env);
  if (!auth || !db) throw new Error('Firebase credentials are required');
  const now = new Date().toISOString();
  const today = cairoDate();
  const wanted: Array<{ collection: string; id: string; data: object }> = [];
  const want = (collection: string, id: string, data: object) => wanted.push({ collection, id, data });
  const uidOf = async (email: string) => (await auth.getUserByEmail(email).catch(() => null))?.uid ?? null;
  const facilityOf = async (uid: string) => ((await db.collection(COLLECTIONS.practitioners).doc(uid).get()).data() as PractitionerDoc | undefined)?.facility_ids[0] ?? null;

  const account = async (role: 'secretary' | 'pharmacy_manager' | 'pharmacy_staff', p: { email: string; name: string }, facilityId: string | null): Promise<string> => {
    const existing = await uidOf(p.email);
    if (existing) return existing;
    if (!apply) return `new:${p.email}`;
    const { uid } = await auth.createUser({ email: p.email, password: PASSWORD, displayName: p.name, emailVerified: true });
    await auth.setCustomUserClaims(uid, { role, status: 'active', ...(role === 'pharmacy_manager' ? { licenseStatus: 'verified' } : {}), ...(facilityId ? { facilityId } : {}), session_epoch: 0 });
    return uid;
  };
  const user = (id: string, role: UserDoc['role'], p: { email: string; name: string }) =>
    want(COLLECTIONS.users, id, { id, role, status: 'active', session_epoch: 0, full_name: p.name, email: p.email, phone: null, preferred_locale: 'ar', created_at: now, updated_at: now } satisfies UserDoc);
  const employee = (id: string, role: StaffMemberDoc['role'], p: { email: string; name: string }, employer: string, facility: string | null, permissions: StaffMemberDoc['permissions'], createdBy: string) => {
    user(id, role, p);
    want(COLLECTIONS.staffMembers, id, {
      id, role, employer_id: employer, facility_id: facility, full_name: p.name, email: p.email, active: true, permissions, license_number: role === 'pharmacy_staff' ? 'EG-PH-DEMO-02' : null, created_by: createdBy, created_at: now, updated_at: now,
    } satisfies StaffMemberDoc);
  };

  // ── Clinics ──
  for (const p of [PEOPLE.secretary, PEOPLE.testSecretary]) {
    const doctor = await uidOf(p.worksFor);
    if (!doctor) continue;
    const facility = await facilityOf(doctor);
    employee(await account('secretary', p, facility), 'secretary', p, doctor, facility, ['queue', 'leave', 'payments'], doctor);
    if (facility) {
      const [f, d, pr] = await Promise.all([db.collection(COLLECTIONS.facilities).doc(facility).get(), db.collection(COLLECTIONS.users).doc(doctor).get(), db.collection(COLLECTIONS.practitioners).doc(doctor).get()]);
      const place = f.data() as FacilityDoc | undefined;
      const specialty = (pr.data() as PractitionerDoc | undefined)?.specialty_code ?? 'general_practice';
      if (place) {
        want(COLLECTIONS.doctorSchedules, doctor, demoClinicHours({ id: doctor, doctor_name: (d.data() as UserDoc).full_name, specialty_code: specialty, fee_egp: 400 }, { id: facility, name: place.name, address: place.address ?? null, governorate: place.governorate ?? null }, now) satisfies DoctorScheduleDoc);
      }
    }
    want(COLLECTIONS.clinicSettings, doctor, {
      id: doctor, queue_mode: 'fcfs', minutes: { new: 20, follow_up: 10, rep: 5 }, rep_every: 4, follow_up_fee_egp: 150, follow_up_days: 14, instapay_ipa: IPA, instapay_phone: null, prepay_required: false, clinic_name: null, clinic_address: null, updated_at: now,
    } as ClinicSettingsDoc);
  }

  // ── Pharmacies ──
  const catalogue = [...getEgyptDrugCatalog().values()].filter((d) => isOnMarket(d) && priceOf(d) !== null);
  // The short list that the demo prescriptions use, and medicines that are sold without a prescription.
  const shelf = [...catalogue.filter((d) => !d.id.startsWith('drug-eg-')), ...catalogue.filter((d) => d.id.startsWith('drug-eg-') && !d.requiresPrescription && !d.isControlled).slice(0, 36)];
  for (const [i, email] of PHARMACISTS.entries()) {
    const lead = await uidOf(email);
    const id = lead ? await facilityOf(lead) : null;
    const f = id ? ((await db.collection(COLLECTIONS.facilities).doc(id).get()).data() as FacilityDoc | undefined) : undefined;
    if (!lead || !id || !f) continue;
    if (i === 0) {
      const m = await account('pharmacy_manager', PEOPLE.manager, id);
      user(m, 'pharmacy_manager', PEOPLE.manager);
      want(COLLECTIONS.practitioners, m, {
        id: m, practitioner_type: 'pharmacist', license_number: 'EG-PH-DEMO-01', license_authority: 'Egyptian Pharmacists Syndicate', license_status: 'verified', license_expires_at: '2029-12-31', license_status_changed_at: now, specialty_code: null, facility_ids: [id],
        active_facility_id: id, created_at: now,
      } satisfies PractitionerDoc);
      employee(await account('pharmacy_staff', PEOPLE.staff, id), 'pharmacy_staff', PEOPLE.staff, id, id, ['dispense', 'orders', 'inventory', 'payments', 'cash'], m);
    }
    const gov = (f.governorate ? governorateByName(f.governorate) : undefined) ?? EGYPT_GEO[0]!;
    want(COLLECTIONS.pharmacySettings, id, {
      id, name: f.name, address: f.address ?? null, phone: f.phone ?? null, license_number: f.license_number ?? null, accepting_orders: true, delivery: true, pickup: true, instapay_ipa: IPA, instapay_phone: null, always_open: true, hours: [], governorate: gov.code,
      district: gov.districts[0]!.id, geo: f.geo ?? null, areas: gov.districts.map((d, n) => ({ district: d.id, fee_egp: 20 + (n % 5) * 5, eta_minutes: 30 + (n % 4) * 15 })), updated_at: now,
    } satisfies PharmacySettingsDoc);
    shelf.forEach((d, n) => {
      // The other branches miss some medicines, one batch ends soon and two are nearly sold out, so every warning has an example.
      if (i > 0 && n % (i + 2) === 0) return;
      const quantity = n % 17 === 5 ? 2 : n % 23 === 7 ? 0 : 20 + (n % 5) * 10;
      const expires = addDays(today, n % 19 === 3 ? 25 : n % 19 === 9 ? 55 : 400 + n);
      want(COLLECTIONS.pharmacyStock, `${id}_${d.id}`, {
        id: `${id}_${d.id}`, pharmacy_id: id, drug_id: d.id, batches: quantity > 0 ? [{ batch: `D${String(n + 1).padStart(3, '0')}`, expires, quantity }] : [], reserved: 0, low_at: 5, sell_price_pt: null, cost_price_pt: Math.round(priceOf(d)! * 80), updated_at: now,
      } satisfies StockDoc);
    });
  }

  let added = 0;
  const missing = new Map<string, number>();
  for (let i = 0; i < wanted.length; i += 300) {
    const part = wanted.slice(i, i + 300);
    const snaps = await db.getAll(...part.map((w) => db.collection(w.collection).doc(w.id.replace(/^new:/, 'new-'))));
    const batch = db.batch();
    part.forEach((w, n) => {
      if (snaps[n]!.exists) return;
      missing.set(w.collection, (missing.get(w.collection) ?? 0) + 1);
      if (apply) batch.create(db.collection(w.collection).doc(w.id), w.data);
      added += 1;
    });
    if (apply) await batch.commit();
  }
  console.log(`${env.FIREBASE_PROJECT_ID}: ${wanted.length} documents checked, ${added} ${apply ? 'added' : 'missing'}`, Object.fromEntries(missing));
  if (!apply) console.log('Nothing changed. Add --apply to add them.');
}

main().then(() => process.exit(0)).catch((err) => {
  console.error('seed-commerce failed:', err);
  process.exit(1);
});
