/* eslint-disable no-console */
import { summarizePatientHistory } from '../src/ai/clinical/summarizer.js';
import { explainPrescription } from '../src/ai/clinical/prescription-explainer.js';
import { loadEnv } from '../src/config/env.js';
import { createFirebaseBundle } from '../src/firebase/firebase-admin.js';
import {
  COLLECTIONS,
  type DrugInteractionDoc,
  type DrugReferenceDoc,
  type FacilityDoc,
  type MedicalRecordDoc,
  type PatientDoc,
  type PractitionerDoc,
  type UserDoc,
} from '../src/firebase/firestore-types.js';
import { writeAuditLog } from '../src/security/audit.js';
import { aad, createFieldCipher } from '../src/security/crypto/field-cipher.js';
import { createKeyring } from '../src/security/crypto/keyring.js';
import { demoClinicHours } from './seed/clinic-hours.js';
import { assertSeedAllowed, keyFingerprint } from '../src/shared/seed-guard.js';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'SmartHealth@2026!';

async function ensureAuthUser(
  auth: NonNullable<ReturnType<typeof createFirebaseBundle>['auth']>,
  input: {
    email: string;
    fullName: string;
    role: UserDoc['role'];
    licenseStatus?: string;
    facilityId?: string | null;
  },
): Promise<string> {
  let uid: string;
  try {
    const existing = await auth.getUserByEmail(input.email);
    uid = existing.uid;
  } catch {
    const created = await auth.createUser({
      email: input.email,
      password: DEMO_PASSWORD,
      displayName: input.fullName,
      emailVerified: true,
    });
    uid = created.uid;
  }
  await auth.setCustomUserClaims(uid, {
    role: input.role,
    status: 'active',
    ...(input.licenseStatus ? { licenseStatus: input.licenseStatus } : {}),
    ...(input.facilityId ? { facilityId: input.facilityId } : {}),
    session_epoch: 0,
  });
  return uid;
}

async function seed() {
  const env = loadEnv();
  // Issue #31: never seed a real project with the wrong keys/environment by accident.
  const fingerprint = keyFingerprint(env);
  assertSeedAllowed({
    appEnv: env.APP_ENV,
    projectId: env.FIREBASE_PROJECT_ID,
    emulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    targetEnv: process.env.SEED_TARGET_ENV,
    confirmProject: process.env.SEED_CONFIRM_PROJECT,
    expectFingerprint: process.env.SEED_EXPECT_KEY_FINGERPRINT,
    fingerprint,
  });
  console.log(`Seeding project ${env.FIREBASE_PROJECT_ID} (APP_ENV=${env.APP_ENV}, key fingerprint ${fingerprint})`);
  const fb = createFirebaseBundle(env);
  if (!fb.db || !fb.auth) {
    throw new Error('Firebase credentials required to run seed:firebase.');
  }
  const db = fb.db;
  const auth = fb.auth;
  const cipher = createFieldCipher(createKeyring(env));
  const nowIso = new Date().toISOString();

  // 1. Facilities
  const clinicId = 'fac-cairo-clinic-01';
  const pharmId = 'fac-cairo-pharm-01';
  const erId = 'fac-kasr-er-01';

  const facilities: FacilityDoc[] = [
    {
      id: clinicId,
      name: 'عيادة المعادي التخصصية',
      type: 'clinic',
      address: '14 Street 9, Maadi, Cairo',
      phone: '+20223581234',
      license_number: 'EG-FAC-CL-001',
      is_active: true,
      created_at: nowIso,
    },
    {
      id: pharmId,
      name: 'صيدلية الأمل المركزي',
      type: 'pharmacy',
      address: '22 Tahrir Square, Cairo',
      phone: '+20225794321',
      license_number: 'EG-FAC-PH-002',
      is_active: true,
      created_at: nowIso,
    },
    {
      id: erId,
      name: 'وحدة طوارئ القصر العيني',
      type: 'ambulance_service',
      address: 'Al Kasr Al Aini St, Cairo',
      phone: '+20223654100',
      license_number: 'EG-FAC-ER-003',
      is_active: true,
      created_at: nowIso,
    },
  ];
  for (const f of facilities) {
    await db.collection(COLLECTIONS.facilities).doc(f.id).set(f, { merge: true });
  }

  // 2. Reference Specialties, ICD-10, Allergens, Drugs & Interactions
  const specialties = [
    { code: 'general_practice', name_en: 'General Practice', name_ar: 'طب عام' },
    { code: 'internal_medicine', name_en: 'Internal Medicine', name_ar: 'باطنة' },
    { code: 'cardiology', name_en: 'Cardiology', name_ar: 'قلب وأوعية دموية' },
    { code: 'emergency_medicine', name_en: 'Emergency Medicine', name_ar: 'طب الطوارئ' },
  ];
  for (const sp of specialties) {
    await db.collection(COLLECTIONS.specialtiesReference).doc(sp.code).set(sp, { merge: true });
  }

  const icd10 = [
    { code: 'E11.9', title_en: 'Type 2 diabetes mellitus without complications', title_ar: 'مرض السكري من النوع الثاني', is_chronic_default: true },
    { code: 'I10', title_en: 'Essential (primary) hypertension', title_ar: 'ارتفاع ضغط الدم الأولي', is_chronic_default: true },
    { code: 'J06.9', title_en: 'Acute upper respiratory infection', title_ar: 'التهاب حاد في الجهاز التنفسي العلوي', is_chronic_default: false },
  ];
  for (const code of icd10) {
    await db.collection(COLLECTIONS.icd10Reference).doc(code.code).set(code, { merge: true });
  }

  const drugs: DrugReferenceDoc[] = [
    {
      id: 'drug-amoxil-500',
      brand_name: 'Amoxil 500mg',
      generic_name: 'Amoxicillin',
      active_ingredient: 'Amoxicillin',
      strength: '500mg',
      dosage_form: 'capsule',
      base_unit: 'capsule',
      atc_code: 'J01CA04',
      is_controlled: false,
      is_active: true,
    },
    {
      id: 'drug-warfarin-5',
      brand_name: 'Marevan 5mg',
      generic_name: 'Warfarin',
      active_ingredient: 'Warfarin',
      strength: '5mg',
      dosage_form: 'tablet',
      base_unit: 'tablet',
      atc_code: 'B01AA03',
      is_controlled: false,
      is_active: true,
    },
    {
      id: 'drug-aspirin-81',
      brand_name: 'Aspocid 75mg',
      generic_name: 'Aspirin',
      active_ingredient: 'Aspirin',
      strength: '75mg',
      dosage_form: 'tablet',
      base_unit: 'tablet',
      atc_code: 'B01AC06',
      is_controlled: false,
      is_active: true,
    },
  ];
  // Common Egyptian-market drugs, using the SAME ids as the zero-token safety engine dataset
  // (src/ai/datasets/drugs-dataset.json) so every catalogue drug is also interaction/allergy checked.
  // [id, brand, generic, strength, dosage_form, base_unit, ATC]
  const catalogue: Array<[string, string, string, string, string, string, string]> = [
    ['drug-amox-clav-1000', 'Augmentin 1g', 'Amoxicillin / Clavulanic acid', '875/125mg', 'tablet', 'tablet', 'J01CR02'],
    ['drug-paracetamol-500', 'Panadol 500mg', 'Paracetamol', '500mg', 'tablet', 'tablet', 'N02BE01'],
    ['drug-ibuprofen-400', 'Brufen 400mg', 'Ibuprofen', '400mg', 'tablet', 'tablet', 'M01AE01'],
    ['drug-diclofenac-50', 'Cataflam 50mg', 'Diclofenac potassium', '50mg', 'tablet', 'tablet', 'M01AB05'],
    ['drug-aspirin-100', 'Aspocid 75mg', 'Acetylsalicylic acid', '75mg', 'tablet', 'tablet', 'B01AC06'],
    ['drug-clopidogrel-75', 'Plavix 75mg', 'Clopidogrel', '75mg', 'tablet', 'tablet', 'B01AC04'],
    ['drug-omeprazole-20', 'Gasec 20mg', 'Omeprazole', '20mg', 'capsule', 'capsule', 'A02BC01'],
    ['drug-pantoprazole-40', 'Controloc 40mg', 'Pantoprazole', '40mg', 'tablet', 'tablet', 'A02BC02'],
    ['drug-metformin-1000', 'Glucophage 1000mg', 'Metformin', '1000mg', 'tablet', 'tablet', 'A10BA02'],
    ['drug-atorvastatin-20', 'Lipitor 20mg', 'Atorvastatin', '20mg', 'tablet', 'tablet', 'C10AA05'],
    ['drug-bisoprolol-5', 'Concor 5mg', 'Bisoprolol', '5mg', 'tablet', 'tablet', 'C07AB07'],
    ['drug-azithromycin-500', 'Zithromax 500mg', 'Azithromycin', '500mg', 'tablet', 'tablet', 'J01FA10'],
    ['drug-ciprofloxacin-500', 'Ciprofar 500mg', 'Ciprofloxacin', '500mg', 'tablet', 'tablet', 'J01MA02'],
    ['drug-metronidazole-500', 'Flagyl 500mg', 'Metronidazole', '500mg', 'tablet', 'tablet', 'P01AB01'],
    ['drug-salbutamol-inh', 'Ventolin Inhaler', 'Salbutamol', '100mcg/dose', 'inhaler', 'inhaler', 'R03AC02'],
    ['drug-amlodipine-5', 'Norvasc 5mg', 'Amlodipine', '5mg', 'tablet', 'tablet', 'C08CA01'],
    ['drug-captopril-25', 'Capoten 25mg', 'Captopril', '25mg', 'tablet', 'tablet', 'C09AA01'],
    ['drug-cetirizine-10', 'Zyrtec 10mg', 'Cetirizine', '10mg', 'tablet', 'tablet', 'R06AE07'],
    ['drug-cefuroxime-500', 'Zinnat 500mg', 'Cefuroxime axetil', '500mg', 'tablet', 'tablet', 'J01DC02'],
    ['drug-furosemide-40', 'Lasix 40mg', 'Furosemide', '40mg', 'tablet', 'tablet', 'C03CA01'],
    ['drug-levothyroxine-50', 'Eltroxin 50mcg', 'Levothyroxine', '50mcg', 'tablet', 'tablet', 'H03AA01'],
  ];
  for (const [id, brand, generic, strength, form, unit, atc] of catalogue) {
    drugs.push({
      id,
      brand_name: brand,
      generic_name: generic,
      active_ingredient: generic,
      strength,
      dosage_form: form,
      base_unit: unit,
      atc_code: atc,
      is_controlled: false,
      is_active: true,
    });
  }
  for (const d of drugs) {
    await db.collection(COLLECTIONS.drugReference).doc(d.id).set(d, { merge: true });
  }

  const ddi: DrugInteractionDoc = {
    id: 'ddi-warfarin-aspirin',
    ingredient_a: 'Warfarin',
    ingredient_b: 'Aspirin',
    severity: 'major',
    summary_en: 'Increased bleeding risk when co-administering Warfarin and Aspirin.',
    summary_ar: 'زيادة خطورة النزيف عند جمع الوارفارين مع الأسبرين.',
    management_en: 'Monitor INR closely or use an alternative.',
    management_ar: 'راقب سيولة الدم INR عن قرب أو اختر بديلاً.',
    source: 'ddinter',
  };
  await db.collection(COLLECTIONS.drugInteractions).doc(ddi.id).set(ddi, { merge: true });

  // 3. Seed 5 roles
  const usersToSeed: Array<{
    email: string;
    fullName: string;
    role: UserDoc['role'];
    licenseNumber?: string;
    facilityId?: string;
    specialtyCode?: string;
  }> = [
    { email: 'mona.patient@smarthealth.eg', fullName: 'منى محمد حسن', role: 'patient' },
    {
      email: 'karim.doctor@smarthealth.eg',
      fullName: 'د. كريم أحمد سامي',
      role: 'doctor',
      licenseNumber: 'EG-MED-90421',
      facilityId: clinicId,
      specialtyCode: 'internal_medicine',
    },
    {
      email: 'salma.pharmacist@smarthealth.eg',
      fullName: 'د. سلمى إبراهيم',
      role: 'pharmacist',
      licenseNumber: 'EG-PHM-44210',
      facilityId: pharmId,
    },
    {
      email: 'tarek.paramedic@smarthealth.eg',
      fullName: 'أ. طارق محمود (إسعاف)',
      role: 'paramedic',
      licenseNumber: 'EG-EMS-11045',
      facilityId: erId,
    },
    { email: 'admin@smarthealth.eg', fullName: 'مسؤول النظام', role: 'admin' },
  ];

  let patientUid = '';
  for (const u of usersToSeed) {
    const uid = await ensureAuthUser(auth, {
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      ...(u.role !== 'patient' && u.role !== 'admin' ? { licenseStatus: 'verified' } : {}),
      ...(u.facilityId ? { facilityId: u.facilityId } : {}),
    });
    if (u.role === 'patient') patientUid = uid;

    await db.collection(COLLECTIONS.users).doc(uid).set(
      {
        id: uid,
        role: u.role,
        status: 'active',
        session_epoch: 0,
        full_name: u.fullName,
        email: u.email,
        phone: null,
        preferred_locale: 'ar',
        created_at: nowIso,
        updated_at: nowIso,
      } satisfies UserDoc,
      { merge: true },
    );

    if (u.role === 'doctor' || u.role === 'pharmacist' || u.role === 'paramedic') {
      await db.collection(COLLECTIONS.practitioners).doc(uid).set(
        {
          id: uid,
          practitioner_type: u.role,
          license_number: u.licenseNumber ?? 'EG-0000',
          license_authority: 'Egyptian Medical Syndicate',
          license_status: 'verified',
          license_expires_at: '2029-12-31',
          license_status_changed_at: nowIso,
          specialty_code: u.specialtyCode ?? null,
          facility_ids: u.facilityId ? [u.facilityId] : [],
          active_facility_id: u.facilityId ?? null,
          created_at: nowIso,
        } satisfies PractitionerDoc,
        { merge: true },
      );
    }
    if (u.role === 'doctor') {
      const clinic = facilities.find((f) => f.id === u.facilityId)!;
      await db
        .collection(COLLECTIONS.doctorSchedules)
        .doc(uid)
        .set(
          demoClinicHours(
            { id: uid, doctor_name: u.fullName, specialty_code: u.specialtyCode ?? null, fee_egp: 400 },
            { id: clinic.id, name: clinic.name, address: clinic.address, governorate: 'القاهرة' },
            nowIso,
          ),
        );
    }
  }

  // 4. Seed Sample Patient Encrypted Record + Allergy
  if (patientUid) {
    const nationalId = '29605121234567';
    const bidx = cipher.blindIndex(`national_id:${nationalId}`, 'id_document').toString('hex');
    await db.collection(COLLECTIONS.patients).doc(patientUid).set(
      {
        id: patientUid,
        // Canonical MRN format (docs/00-INDEX §10): `SH-` + 8 Crockford base32. The old
        // `SH-EG-000102` failed MrnSchema, so doctors could never redeem a share code for the demo patient.
        mrn: 'SH-EG000102',
        mrn_last4: '0102',
        id_document_type: 'national_id',
        id_document_blind_index: bidx,
        id_document_number_enc: cipher.encrypt(
          nationalId,
          aad('patients', 'id_document_number_enc', patientUid),
        ),
        date_of_birth: '1996-05-12',
        sex: 'female',
        blood_type: 'O+',
        blood_type_source: 'clinician_confirmed',
        blood_type_confirmed_at: nowIso,
        created_at: nowIso,
      } satisfies PatientDoc,
      { merge: true },
    );

    // Stable id: re-running the seed must not add a duplicate allergy every time.
    const allergyId = '0b7c1e8a-5f0e-4d6a-9a51-6d7e2a0c0102';
    await db.collection(COLLECTIONS.medicalRecords).doc(allergyId).set({
      id: allergyId,
      patient_id: patientUid,
      kind: 'allergy',
      // Codes must match the safety engine dataset (CLS-*/ING-*), otherwise no allergy alert fires.
      allergen_type: 'drug_class',
      allergen_code: 'CLS-PENICILLINS',
      allergen_free_text_enc: null,
      severity: 'severe',
      reaction_enc: cipher.encrypt('Urticaria and bronchospasm', aad('medical_records', 'reaction_enc', allergyId)),
      status: 'active',
      source: 'clinician_confirmed',
      recorded_at: nowIso,
      updated_at: nowIso,
    } satisfies MedicalRecordDoc);

    await writeAuditLog(db, null, {
      action: 'SYSTEM_SEED_COMPLETED',
      resourceType: 'patient',
      resourceId: patientUid,
      patientId: patientUid,
      patientMrnLast4: '0102',
    });

    // Pre-warm AI cache for demo patient (0-token <50ms response during graduation defense)
    await summarizePatientHistory(env, {
      patientId: patientUid,
      locale: 'ar',
      ageBand: '18-34',
      sex: 'female',
      bloodType: 'O+',
      allergies: [{ name: 'PENICILLIN', severity: 'severe' }],
      conditions: [],
      medications: [],
      recentEncounters: [],
      db,
      role: 'system_seed',
    });
    await explainPrescription(env, {
      prescriptionId: 'demo-rx-001',
      locale: 'ar',
      items: [
        {
          drug_id: 'drug-paracetamol-500',
          drug_name: 'Panadol 500mg',
          dose: '1 قرص',
          frequency: 'كل 8 ساعات عند اللزوم',
          duration_days: 5,
        },
      ],
      db,
      role: 'system_seed',
    });
  }

  console.log('Firebase Firestore + Auth seed complete across all 5 roles.');
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
