/* eslint-disable no-console */
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import type { Firestore } from 'firebase-admin/firestore';
import { demoClinicHours } from './clinic-hours.js';
import { transformEmbedding } from '../../src/ai/biometrics/face-engine.js';
import type {
  CrossReactivityDatasetRule,
  DdiDatasetRule,
} from '../../src/ai/rag/retriever.js';
import { loadEnv, type AppEnv } from '../../src/config/env.js';
import { createFirebaseBundle } from '../../src/firebase/firebase-admin.js';
import {
  COLLECTIONS,
  type AccessGrantDoc,
  type BiometricTemplateDoc,
  type DrugInteractionDoc,
  type DrugReferenceDoc,
  type EmergencyContactDoc,
  type EmergencySessionDoc,
  type EncounterDoc,
  type FacilityDoc,
  type MedicalRecordDoc,
  type PatientDoc,
  type PractitionerDoc,
  type PrescriptionDoc,
  type PrescriptionItemDoc,
  type SystemLogDoc,
  type UserDoc,
} from '../../src/firebase/firestore-types.js';
import { buildCanonicalRxPayload, generatePaperCode } from '../../src/modules/prescriptions/signing.js';
import { computeAuditHash } from '../../src/security/audit.js';
import { aad, createFieldCipher } from '../../src/security/crypto/field-cipher.js';
import { createKeyring } from '../../src/security/crypto/keyring.js';
import { createSigner } from '../../src/security/crypto/signer.js';
import { validateEgyptianNationalId } from '../../src/shared/egyptian-id.js';
import { assertSeedAllowed, keyFingerprint } from '../../src/shared/seed-guard.js';
import {
  EgyptDrugSchema,
  type EgyptDrug,
  type ReferenceData,
  type SyntheticAccessGrant,
  type SyntheticAdmin,
  type SyntheticAmbulance,
  type SyntheticDoctor,
  type SyntheticEmergencySession,
  type SyntheticEncounter,
  type SyntheticPatient,
  type SyntheticPharmacy,
  type SyntheticPrescription,
} from './schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, '../..');
const GENERATED_DIR = path.join(__dirname, 'generated');
const EGYPT_DRUGS_PATH = path.join(BACKEND_ROOT, 'src/ai/datasets/egypt-drugs-dataset.json');
const DDI_PATH = path.join(BACKEND_ROOT, 'src/ai/datasets/drug-interactions-dataset.json');

const SPARK_DAILY_WRITE_LIMIT = 20_000;
const BATCH_CHUNK_SIZE = 400;
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'SmartHealth@2026!';
const GENESIS_HASH = '0'.repeat(64);

type Section = 'ref' | 'drugs' | 'doctors' | 'pharmacies' | 'ambulances' | 'patients' | 'clinical' | 'auth';
const ALL_SECTIONS: Section[] = ['ref', 'drugs', 'doctors', 'pharmacies', 'ambulances', 'patients', 'clinical', 'auth'];

interface WriteOp {
  collection: string;
  id: string;
  data: Record<string, unknown>;
}

function readJson<T>(filePath: string): T {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing fixture ${filePath}. Run "npm run seed:generate -w backend-api" first.`);
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function parseCliFlags() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const preset = args.find((a) => a.startsWith('--preset='))?.slice(9) === 'lite' ? 'lite' : 'full';
  const onlyArg = args.find((a) => a.startsWith('--only='))?.slice(7);
  const selected = new Set<Section>(
    onlyArg
      ? onlyArg
          .split(',')
          .map((s) => s.trim().toLowerCase() as Section)
          .filter((s) => ALL_SECTIONS.includes(s))
      : ALL_SECTIONS,
  );
  if (selected.size === 0) {
    throw new Error(`Invalid --only value. Expected comma-separated list of: ${ALL_SECTIONS.join(', ')}`);
  }
  return { dryRun, preset, selected };
}

function syntheticRawFaceVector(seed: number, dim = 128): number[] {
  const raw = Array.from({ length: dim }, (_, i) => Math.sin((seed + 1) * 0.73 + (i + 1) * 1.19));
  const norm = Math.sqrt(raw.reduce((s, v) => s + v * v, 0));
  return raw.map((v) => v / (norm || 1));
}

function getSafeEnvForDryRun(): AppEnv {
  try {
    return loadEnv();
  } catch {
    return loadEnv({
      APP_ENV: 'test',
      KEK_CURRENT_ID: 'k1',
      KEK_K1: Buffer.alloc(32, 7).toString('base64'),
      BLIND_INDEX_KEY: Buffer.alloc(32, 9).toString('base64'),
    });
  }
}

async function ensureDemoAuthUser(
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

async function commitInChunks(db: Firestore, ops: WriteOp[]): Promise<void> {
  let committed = 0;
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = db.batch();
    for (const op of chunk) {
      batch.set(db.collection(op.collection).doc(op.id), op.data, { merge: true });
    }
    await batch.commit();
    committed += chunk.length;
    console.log(`  committed ${committed}/${ops.length} docs (${Math.round((committed / ops.length) * 100)}%)`);
  }
}

async function main(): Promise<void> {
  const { dryRun, preset, selected } = parseCliFlags();
  const env = dryRun ? getSafeEnvForDryRun() : loadEnv();
  const fingerprint = keyFingerprint(env);

  if (!dryRun) {
    assertSeedAllowed({
      appEnv: env.APP_ENV,
      projectId: env.FIREBASE_PROJECT_ID,
      emulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
      targetEnv: process.env.SEED_TARGET_ENV,
      confirmProject: process.env.SEED_CONFIRM_PROJECT,
      expectFingerprint: process.env.SEED_EXPECT_KEY_FINGERPRINT,
      fingerprint,
    });
  }

  console.log(
    `SmartHealth Seeder — mode=${dryRun ? 'DRY-RUN' : 'LIVE'}, preset=${preset}, sections=[${Array.from(selected).join(',')}], key_fp=${fingerprint}`,
  );

  // Load validated datasets
  const rawDrugs = readJson<EgyptDrug[]>(EGYPT_DRUGS_PATH);
  const ddiBundle = readJson<{
    ddi_rules: DdiDatasetRule[];
    cross_reactivity_rules: CrossReactivityDatasetRule[];
  }>(DDI_PATH);
  const refData = readJson<ReferenceData>(path.join(GENERATED_DIR, 'reference-data.json'));
  const admins = readJson<SyntheticAdmin[]>(path.join(GENERATED_DIR, 'admins.json'));
  const allDoctors = readJson<SyntheticDoctor[]>(path.join(GENERATED_DIR, 'doctors.json'));
  const allPharmacies = readJson<SyntheticPharmacy[]>(path.join(GENERATED_DIR, 'pharmacies.json'));
  const allAmbulances = readJson<SyntheticAmbulance[]>(path.join(GENERATED_DIR, 'ambulances.json'));
  const allPatients = readJson<SyntheticPatient[]>(path.join(GENERATED_DIR, 'patients.json'));
  const allGrants = readJson<SyntheticAccessGrant[]>(path.join(GENERATED_DIR, 'access-grants.json'));
  const allEncounters = readJson<SyntheticEncounter[]>(path.join(GENERATED_DIR, 'encounters.json'));
  const allPrescriptions = readJson<SyntheticPrescription[]>(path.join(GENERATED_DIR, 'prescriptions.json'));
  const allEmergencySessions = readJson<SyntheticEmergencySession[]>(
    path.join(GENERATED_DIR, 'emergency-sessions.json'),
  );

  // Preset slicing (Spark-safe!)
  const doctors = preset === 'lite' ? allDoctors.slice(0, 30) : allDoctors;
  const pharmacies = preset === 'lite' ? allPharmacies.slice(0, 20) : allPharmacies;
  const ambulances = allAmbulances;
  const patients = preset === 'lite' ? allPatients.slice(0, 50) : allPatients;
  const patientUidSet = new Set(patients.map((p) => p.uid));
  const doctorUidSet = new Set(doctors.map((d) => d.uid));
  const grants = allGrants.filter((g) => patientUidSet.has(g.patientUid) && doctorUidSet.has(g.doctorUid)).slice(0, preset === 'lite' ? 20 : 150);
  const encounters = allEncounters.filter((e) => patientUidSet.has(e.patientUid) && doctorUidSet.has(e.doctorUid)).slice(0, preset === 'lite' ? 30 : 500);
  const encounterIdSet = new Set(encounters.map((e) => e.id));
  const prescriptions = allPrescriptions.filter((r) => encounterIdSet.has(r.encounterId)).slice(0, preset === 'lite' ? 20 : 400);
  const emergencySessions = allEmergencySessions.filter((s) => patientUidSet.has(s.patientUid)).slice(0, preset === 'lite' ? 5 : 25);
  const drugsToUpload = preset === 'lite' ? rawDrugs.slice(0, 120) : rawDrugs;

  // Validate Egyptian drugs strictly against Zod
  const drugIds = new Set<string>();
  for (const d of rawDrugs) {
    EgyptDrugSchema.parse(d);
    if (drugIds.has(d.id)) throw new Error(`Duplicate drug ID: ${d.id}`);
    drugIds.add(d.id);
  }

  // Initialize crypto (real keyring in live mode, ephemeral fallback allowed only in dry-run)
  const keyring = createKeyring(env);
  const cipher = createFieldCipher(keyring);
  const signer = createSigner(keyring);
  const nowIso = new Date().toISOString();

  // Optional live Firebase connection
  let db: Firestore | null = null;
  let fbAuth: NonNullable<ReturnType<typeof createFirebaseBundle>['auth']> | null = null;
  const uidMap = new Map<string, string>();
  const resolveUid = (synthUid: string) => uidMap.get(synthUid) ?? synthUid;

  if (!dryRun) {
    const fb = createFirebaseBundle(env);
    if (!fb.db || !fb.auth) {
      throw new Error('Firebase Admin credentials required for live seeding.');
    }
    db = fb.db;
    fbAuth = fb.auth;

    // Create/resolve real Firebase Auth accounts ONLY for core 20 demo accounts
    if (selected.has('auth')) {
      console.log('Ensuring 20 core demo Firebase Auth users + Custom Claims...');
      for (const adm of admins) {
        uidMap.set(
          adm.uid,
          await ensureDemoAuthUser(fbAuth, { email: adm.email, fullName: adm.fullNameAr, role: 'admin' }),
        );
      }
      for (const doc of doctors.filter((d) => d.isDemoAccount)) {
        uidMap.set(
          doc.uid,
          await ensureDemoAuthUser(fbAuth, {
            email: doc.email,
            fullName: doc.fullNameAr,
            role: 'doctor',
            licenseStatus: 'verified',
            facilityId: doc.facilityId,
          }),
        );
      }
      for (const ph of pharmacies.filter((p) => p.isDemoAccount)) {
        uidMap.set(
          ph.leadPharmacistUid,
          await ensureDemoAuthUser(fbAuth, {
            email: ph.leadPharmacistEmail,
            fullName: ph.leadPharmacistNameAr,
            role: 'pharmacist',
            licenseStatus: 'verified',
            facilityId: ph.pharmacyId,
          }),
        );
      }
      for (const amb of ambulances.filter((a) => a.isDemoAccount)) {
        uidMap.set(
          amb.paramedicUid,
          await ensureDemoAuthUser(fbAuth, {
            email: amb.paramedicEmail,
            fullName: amb.paramedicNameAr,
            role: 'paramedic',
            licenseStatus: 'verified',
            facilityId: amb.stationId,
          }),
        );
      }
      for (const pat of patients.filter((p) => p.isDemoAccount)) {
        uidMap.set(
          pat.uid,
          await ensureDemoAuthUser(fbAuth, {
            email: pat.email,
            fullName: pat.fullNameAr,
            role: 'patient',
          }),
        );
      }
      console.log(`  Auth accounts ready: ${uidMap.size} demo users`);
    }
  }

  // Build idempotent write operations
  const ops: WriteOp[] = [];
  let encryptionVerified = 0;
  let signaturesVerified = 0;

  if (selected.has('ref')) {
    for (const sp of refData.specialties) {
      ops.push({ collection: COLLECTIONS.specialtiesReference, id: sp.code, data: { ...sp } });
    }
    for (const code of refData.icd10) {
      ops.push({ collection: COLLECTIONS.icd10Reference, id: code.code, data: { ...code } });
    }
    for (const al of refData.allergens) {
      ops.push({ collection: COLLECTIONS.allergensReference, id: al.code, data: { ...al } });
    }
    for (const cl of refData.clinics) {
      const fac: FacilityDoc = {
        id: cl.id,
        name: cl.name,
        type: cl.type,
        address: cl.address,
        phone: cl.phone,
        license_number: cl.licenseNumber,
        is_active: true,
        created_at: nowIso,
      };
      ops.push({ collection: COLLECTIONS.facilities, id: cl.id, data: { ...fac, name_en: cl.nameEn, governorate: cl.governorate } });
    }
  }

  if (selected.has('drugs')) {
    for (const d of drugsToUpload) {
      const doc: DrugReferenceDoc & Record<string, unknown> = {
        id: d.id,
        brand_name: d.brandNameEn,
        brand_name_ar: d.brandNameAr,
        generic_name: d.genericNameEn,
        generic_name_ar: d.genericNameAr,
        active_ingredient: d.activeIngredients.join(', '),
        active_ingredients: d.activeIngredients,
        drug_class: d.drugClass,
        allergy_cross_classes: d.allergyCrossClasses,
        strength: d.strength,
        pack_size: d.packSize,
        price_egp: d.priceEgp,
        manufacturer: d.manufacturer,
        dosage_form: d.dosageForm,
        base_unit: d.dosageForm === 'inhaler' ? 'inhaler' : d.dosageForm === 'capsule' ? 'capsule' : 'tablet',
        atc_code: d.atcCode,
        requires_prescription: d.requiresPrescription,
        is_controlled: d.isControlled,
        pregnancy_category: d.pregnancyCategory,
        standard_dosage_ar: d.standardDosageAr,
        timing_instruction_ar: d.timingInstructionAr,
        is_active: true,
      };
      ops.push({ collection: COLLECTIONS.drugReference, id: d.id, data: doc });
    }
    for (const r of ddiBundle.ddi_rules) {
      const ddi: DrugInteractionDoc = {
        id: r.rule_id.toLowerCase(),
        ingredient_a: r.ingredient_a,
        ingredient_b: r.ingredient_b,
        severity: r.severity,
        summary_ar: r.mechanism_ar,
        summary_en: r.mechanism_en,
        management_ar: r.management_ar,
        management_en: r.management_en,
        source: 'smarthealth_ddi_v2',
      };
      ops.push({ collection: COLLECTIONS.drugInteractions, id: ddi.id, data: { ...ddi } });
    }
  }

  if (selected.has('auth') || selected.has('doctors')) {
    for (const adm of admins) {
      const uid = resolveUid(adm.uid);
      const u: UserDoc = {
        id: uid,
        role: 'admin',
        status: 'active',
        session_epoch: 0,
        full_name: adm.fullNameAr,
        email: adm.email,
        phone: adm.phone,
        preferred_locale: 'ar',
        created_at: nowIso,
        updated_at: nowIso,
      };
      ops.push({ collection: COLLECTIONS.users, id: uid, data: { ...u } });
    }
  }

  if (selected.has('doctors')) {
    for (const doc of doctors) {
      const uid = resolveUid(doc.uid);
      const u: UserDoc = {
        id: uid,
        role: 'doctor',
        status: doc.licenseStatus === 'suspended' ? 'suspended' : 'active',
        session_epoch: 0,
        full_name: doc.fullNameAr,
        email: doc.email,
        phone: doc.phone,
        preferred_locale: 'ar',
        created_at: nowIso,
        updated_at: nowIso,
      };
      const pr: PractitionerDoc = {
        id: uid,
        practitioner_type: 'doctor',
        license_number: doc.syndicateLicenseNumber,
        license_authority: 'Egyptian Medical Syndicate',
        license_status: doc.licenseStatus,
        license_expires_at: '2029-12-31',
        license_status_changed_at: nowIso,
        specialty_code: doc.specialtyCode,
        facility_ids: [doc.facilityId],
        active_facility_id: doc.facilityId,
        created_at: nowIso,
      };
      ops.push({ collection: COLLECTIONS.users, id: uid, data: { ...u } });
      ops.push({ collection: COLLECTIONS.practitioners, id: uid, data: { ...pr } });
      ops.push({ collection: COLLECTIONS.doctors, id: uid, data: { ...doc, uid } });
      if (doc.licenseStatus === 'verified') {
        const clinic = refData.clinics.find((c) => c.id === doc.facilityId);
        const hours = demoClinicHours(
          { id: uid, doctor_name: doc.fullNameAr, specialty_code: doc.specialtyCode, fee_egp: doc.consultationFeeEgp },
          {
            id: doc.facilityId,
            name: clinic?.name ?? doc.hospitalNameAr,
            address: clinic?.address ?? doc.clinicAddress,
            governorate: clinic?.governorate ?? doc.governorate,
          },
          nowIso,
        );
        ops.push({ collection: COLLECTIONS.doctorSchedules, id: uid, data: { ...hours } });
      }
    }
  }

  if (selected.has('pharmacies')) {
    for (const ph of pharmacies) {
      const uid = resolveUid(ph.leadPharmacistUid);
      const fac: FacilityDoc & Record<string, unknown> = {
        id: ph.pharmacyId,
        name: ph.nameAr,
        name_en: ph.nameEn,
        chain_name: ph.chainName,
        branch_name: ph.branchName,
        governorate: ph.governorate,
        city: ph.city,
        type: 'pharmacy',
        address: ph.addressAr,
        geo: ph.geo,
        phone: ph.phone,
        hotline: ph.hotline,
        is_24_hours: ph.is24Hours,
        has_delivery: ph.hasDelivery,
        license_number: ph.licenseNumber,
        license_status: ph.licenseStatus,
        lead_pharmacist_uid: uid,
        lead_pharmacist_name_ar: ph.leadPharmacistNameAr,
        is_active: ph.licenseStatus !== 'suspended',
        created_at: nowIso,
      };
      const u: UserDoc = {
        id: uid,
        role: 'pharmacist',
        status: ph.licenseStatus === 'suspended' ? 'suspended' : 'active',
        session_epoch: 0,
        full_name: ph.leadPharmacistNameAr,
        email: ph.leadPharmacistEmail,
        phone: ph.leadPharmacistPhone,
        preferred_locale: 'ar',
        created_at: nowIso,
        updated_at: nowIso,
      };
      const pr: PractitionerDoc = {
        id: uid,
        practitioner_type: 'pharmacist',
        license_number: ph.licenseNumber,
        license_authority: 'Egyptian Pharmacists Syndicate',
        license_status: ph.licenseStatus,
        license_expires_at: '2029-12-31',
        license_status_changed_at: nowIso,
        specialty_code: null,
        facility_ids: [ph.pharmacyId],
        active_facility_id: ph.pharmacyId,
        created_at: nowIso,
      };
      ops.push({ collection: COLLECTIONS.facilities, id: ph.pharmacyId, data: fac });
      ops.push({ collection: COLLECTIONS.users, id: uid, data: { ...u } });
      ops.push({ collection: COLLECTIONS.practitioners, id: uid, data: { ...pr } });
      ops.push({ collection: COLLECTIONS.pharmacists, id: uid, data: { uid, pharmacyId: ph.pharmacyId, chainName: ph.chainName, licenseNumber: ph.licenseNumber, licenseStatus: ph.licenseStatus, fullNameAr: ph.leadPharmacistNameAr, fullNameEn: ph.leadPharmacistNameEn, email: ph.leadPharmacistEmail, phone: ph.leadPharmacistPhone, governorate: ph.governorate } });
    }
  }

  if (selected.has('ambulances')) {
    for (const amb of ambulances) {
      const uid = resolveUid(amb.paramedicUid);
      const fac: FacilityDoc & Record<string, unknown> = {
        id: amb.stationId,
        name: amb.nameAr,
        name_en: amb.nameEn,
        unit_code: amb.unitCode,
        station_kind: amb.stationKind,
        governorate: amb.governorate,
        city: amb.city,
        type: amb.facilityType,
        address: amb.addressAr,
        geo: amb.geo,
        phone: amb.phone,
        dispatch_number: amb.dispatchNumber,
        active_shift: amb.activeShift,
        license_number: amb.badgeNumber,
        is_active: true,
        created_at: nowIso,
      };
      const u: UserDoc = {
        id: uid,
        role: 'paramedic',
        status: 'active',
        session_epoch: 0,
        full_name: amb.paramedicNameAr,
        email: amb.paramedicEmail,
        phone: amb.paramedicPhone,
        preferred_locale: 'ar',
        created_at: nowIso,
        updated_at: nowIso,
      };
      const pr: PractitionerDoc = {
        id: uid,
        practitioner_type: 'paramedic',
        license_number: amb.badgeNumber,
        license_authority: 'Egyptian Ambulance Organization',
        license_status: 'verified',
        license_expires_at: '2029-12-31',
        license_status_changed_at: nowIso,
        specialty_code: 'emergency_medicine',
        facility_ids: [amb.stationId],
        active_facility_id: amb.stationId,
        created_at: nowIso,
      };
      ops.push({ collection: COLLECTIONS.facilities, id: amb.stationId, data: fac });
      ops.push({ collection: COLLECTIONS.users, id: uid, data: { ...u } });
      ops.push({ collection: COLLECTIONS.practitioners, id: uid, data: { ...pr } });
      ops.push({ collection: COLLECTIONS.paramedics, id: uid, data: { uid, stationId: amb.stationId, unitCode: amb.unitCode, badgeNumber: amb.badgeNumber, activeShift: amb.activeShift, dispatchNumber: '123', fullNameAr: amb.paramedicNameAr, fullNameEn: amb.paramedicNameEn, email: amb.paramedicEmail, phone: amb.paramedicPhone, governorate: amb.governorate } });
    }
  }

  if (selected.has('patients')) {
    const bioSecret = env.BIOMETRIC_TRANSFORM_SECRET ?? 'smarthealth-dev-biometric-secret-v1';
    const bioVersion = env.BIOMETRIC_TRANSFORM_KEY_VERSION ?? 1;

    for (const pat of patients) {
      // Always validate Egyptian National ID format + DOB match
      validateEgyptianNationalId(pat.nationalId, pat.dateOfBirth);

      const uid = resolveUid(pat.uid);
      const nidAad = aad('patients', 'id_document_number_enc', uid);
      const nidEnc = cipher.encrypt(pat.nationalId, nidAad);
      const decrypted = cipher.decrypt(nidEnc, nidAad);
      if (decrypted !== pat.nationalId) throw new Error(`AES-256-GCM roundtrip failed for ${pat.mrn}`);
      encryptionVerified += 1;

      const u: UserDoc = {
        id: uid,
        role: 'patient',
        status: 'active',
        session_epoch: 0,
        full_name: pat.fullNameAr,
        email: pat.email,
        phone: pat.phone,
        preferred_locale: 'ar',
        created_at: nowIso,
        updated_at: nowIso,
      };
      const pDoc: PatientDoc & Record<string, unknown> = {
        id: uid,
        mrn: pat.mrn,
        mrn_last4: pat.mrnLast4,
        id_document_type: 'national_id',
        id_document_blind_index: cipher.blindIndex(`national_id:${pat.nationalId}`, 'id_document').toString('hex'),
        id_document_number_enc: nidEnc,
        date_of_birth: pat.dateOfBirth,
        sex: pat.gender,
        governorate: pat.governorate,
        city: pat.city,
        blood_type: pat.bloodType,
        blood_type_source: pat.bloodTypeSource,
        blood_type_confirmed_at: pat.bloodTypeSource === 'clinician_confirmed' ? nowIso : null,
        has_face_template: pat.hasFaceTemplate,
        created_at: nowIso,
      };
      ops.push({ collection: COLLECTIONS.users, id: uid, data: { ...u } });
      ops.push({ collection: COLLECTIONS.patients, id: uid, data: pDoc });

      for (const al of pat.allergies) {
        const mr: MedicalRecordDoc = {
          id: al.id,
          patient_id: uid,
          kind: 'allergy',
          allergen_type: al.allergenType,
          allergen_code: al.allergenCode,
          allergen_free_text_enc: null,
          severity: al.severity,
          reaction_enc: cipher.encrypt(al.reaction, aad('medical_records', 'reaction_enc', al.id)),
          status: 'active',
          source: al.source,
          recorded_at: nowIso,
          updated_at: nowIso,
        };
        ops.push({ collection: COLLECTIONS.medicalRecords, id: al.id, data: { ...mr } });
      }
      for (const cd of pat.chronicDiseases) {
        const mr: MedicalRecordDoc = {
          id: cd.id,
          patient_id: uid,
          kind: 'condition',
          icd10_code: cd.icd10Code,
          condition_name_ar: cd.nameAr,
          condition_name_en: cd.nameEn,
          is_chronic: true,
          status: 'active',
          onset_year: cd.onsetYear,
          source: cd.source,
          recorded_at: nowIso,
          updated_at: nowIso,
        };
        ops.push({ collection: COLLECTIONS.medicalRecords, id: cd.id, data: { ...mr } });
      }
      for (const drugId of pat.activeMedicationDrugIds) {
        const medId = createHash('sha256').update(`med:${pat.uid}:${drugId}`).digest('hex').slice(0, 32);
        const drug = rawDrugs.find((d) => d.id === drugId);
        const mr: MedicalRecordDoc = {
          id: medId,
          patient_id: uid,
          kind: 'medication',
          drug_id: drugId,
          drug_display: drug ? `${drug.brandNameEn} (${drug.strength})` : drugId,
          dose_text_enc: cipher.encrypt('As prescribed daily', aad('medical_records', 'dose_text_enc', medId)),
          status: 'active',
          source: 'clinician_confirmed',
          recorded_at: nowIso,
          updated_at: nowIso,
        };
        ops.push({ collection: COLLECTIONS.medicalRecords, id: medId, data: { ...mr } });
      }
      for (const ec of pat.emergencyContacts) {
        const eDoc: EmergencyContactDoc = {
          id: ec.id,
          patient_id: uid,
          full_name_enc: cipher.encrypt(ec.fullName, aad('emergency_contacts', 'full_name_enc', ec.id)),
          relationship: ec.relationship,
          phone_enc: cipher.encrypt(ec.phone, aad('emergency_contacts', 'phone_enc', ec.id)),
          priority: ec.priority,
          share_with_emergency: ec.shareWithEmergency,
          updated_at: nowIso,
        };
        ops.push({ collection: COLLECTIONS.emergencyContacts, id: ec.id, data: { ...eDoc } });
      }
      if (pat.hasFaceTemplate && pat.syntheticFaceSeed !== null) {
        const btId = `bio-${pat.uid}`;
        const rawVec = syntheticRawFaceVector(pat.syntheticFaceSeed);
        const transformed = transformEmbedding(rawVec, bioSecret, bioVersion);
        const btDoc: BiometricTemplateDoc = {
          id: btId,
          patient_id: uid,
          status: 'active',
          key_version: bioVersion,
          model_version: 'synthetic-seed',
          transformed_vector: transformed,
          enrolled_at: nowIso,
          deleted_at: null,
        };
        ops.push({ collection: COLLECTIONS.biometricTemplates, id: btId, data: { ...btDoc } });
      }
    }
  }

  if (selected.has('clinical')) {
    const paperCodeHash = await argon2.hash(generatePaperCode());

    for (const g of grants) {
      const gDoc: AccessGrantDoc = {
        id: g.id,
        patient_id: resolveUid(g.patientUid),
        doctor_id: resolveUid(g.doctorUid),
        doctor_name: g.doctorNameAr,
        facility_name: g.facilityNameAr,
        grant_type: 'patient_share',
        scope: g.scope,
        status: g.status,
        granted_at: g.grantedAt,
        expires_at: g.expiresAt,
      };
      ops.push({ collection: COLLECTIONS.accessGrants, id: g.id, data: { ...gDoc } });
    }

    const rxByEncounter = new Map<string, string[]>();
    for (const rx of prescriptions) {
      const list = rxByEncounter.get(rx.encounterId) ?? [];
      list.push(rx.id);
      rxByEncounter.set(rx.encounterId, list);
    }

    for (const enc of encounters) {
      const eDoc: EncounterDoc = {
        id: enc.id,
        patient_id: resolveUid(enc.patientUid),
        doctor_id: resolveUid(enc.doctorUid),
        doctor_name: enc.doctorNameAr,
        doctor_specialty_code: enc.doctorSpecialtyCode,
        facility_id: enc.facilityId,
        facility_name: enc.facilityNameAr,
        encounter_type: enc.encounterType,
        status: enc.status,
        visibility: 'normal',
        chief_complaint_enc: cipher.encrypt(enc.chiefComplaint, aad('encounters', 'chief_complaint_enc', enc.id)),
        notes_internal_enc: cipher.encrypt(enc.notesInternal, aad('encounters', 'notes_internal_enc', enc.id)),
        patient_summary_enc: cipher.encrypt(enc.patientSummary, aad('encounters', 'patient_summary_enc', enc.id)),
        diagnoses: [
          {
            id: enc.diagnosis.id,
            icd10_code: enc.diagnosis.icd10Code,
            name_ar: enc.diagnosis.nameAr,
            name_en: enc.diagnosis.nameEn,
            is_primary: true,
            clinical_notes_enc: null,
            condition_id: null,
            created_at: enc.startedAt,
          },
        ],
        addenda: [],
        prescription_ids: rxByEncounter.get(enc.id) ?? [],
        started_at: enc.startedAt,
        ended_at: enc.endedAt,
        version: 1,
      };
      ops.push({ collection: COLLECTIONS.encounters, id: enc.id, data: { ...eDoc } });
    }

    for (const rx of prescriptions) {
      const pUid = resolveUid(rx.patientUid);
      const dUid = resolveUid(rx.doctorUid);
      const canonicalItems = rx.items.map((it) => ({
        id: it.id,
        drug_id: it.drugId,
        dose: it.dose,
        route: it.route,
        frequency: it.frequency,
        frequency_interval_hours: it.frequencyIntervalHours,
        duration_days: it.durationDays,
        quantity: it.quantityPrescribed,
        quantity_unit: it.quantityUnit,
        substitution_allowed: it.substitutionAllowed,
      }));
      const canonicalPayload = buildCanonicalRxPayload(
        {
          id: rx.id,
          rx_number: rx.rxNumber,
          patient_id: pUid,
          doctor_id: dUid,
          facility_id: rx.facilityId,
          issued_at: rx.issuedAt,
          expires_at: rx.expiresAt,
        },
        canonicalItems,
        rx.prescriberLicense,
      );
      const signed = signer.signRx(canonicalPayload);
      if (!signer.verifyRx(canonicalPayload, signed.signature, signed.kid)) {
        throw new Error(`Ed25519 signature verification failed for ${rx.rxNumber}`);
      }
      signaturesVerified += 1;

      const rxDoc: PrescriptionDoc = {
        id: rx.id,
        rx_number: rx.rxNumber,
        patient_id: pUid,
        patient_mrn: rx.patientMrn,
        patient_name: rx.patientNameAr,
        patient_age: rx.patientAge,
        patient_sex: rx.patientSex,
        doctor_id: dUid,
        prescriber_name: rx.prescriberNameAr,
        prescriber_license: rx.prescriberLicense,
        prescriber_specialty: rx.prescriberSpecialty,
        facility_id: rx.facilityId,
        facility_name: rx.facilityNameAr,
        encounter_id: rx.encounterId,
        status: rx.status,
        issued_at: rx.issuedAt,
        expires_at: rx.expiresAt,
        paper_code_hash: paperCodeHash,
        signature_alg: 'EdDSA',
        signature_kid: signed.kid,
        signature_b64: signed.signature.toString('base64'),
        safety_check_bypassed: false,
        alerts_summary: [],
        notes_to_pharmacist_enc: cipher.encrypt(
          rx.notesToPharmacist,
          aad('prescriptions', 'notes_to_pharmacist_enc', rx.id),
        ),
        version: 1,
        cancelled_reason_code: rx.cancelledReasonCode,
        cancelled_at: rx.status === 'cancelled' ? rx.issuedAt : null,
      };
      ops.push({ collection: COLLECTIONS.prescriptions, id: rx.id, data: { ...rxDoc } });

      for (const it of rx.items) {
        const itDoc: PrescriptionItemDoc = {
          id: it.id,
          prescription_id: rx.id,
          patient_id: pUid,
          drug_id: it.drugId,
          drug_brand_name: it.brandName,
          drug_generic_name: it.genericName,
          drug_strength: it.strength,
          drug_dosage_form: it.dosageForm,
          drug_is_controlled: it.isControlled,
          dose: it.dose,
          route: it.route,
          frequency: it.frequency,
          frequency_interval_hours: it.frequencyIntervalHours,
          duration_days: it.durationDays,
          quantity_prescribed: it.quantityPrescribed,
          quantity_dispensed: it.quantityDispensed,
          quantity_unit: it.quantityUnit,
          instructions_enc: cipher.encrypt(it.instructions, aad('prescription_items', 'instructions_enc', it.id)),
          substitution_allowed: it.substitutionAllowed,
          status: it.status,
        };
        ops.push({ collection: COLLECTIONS.prescriptionItems, id: it.id, data: { ...itDoc } });
      }
    }

    for (const es of emergencySessions) {
      const esDoc: EmergencySessionDoc = {
        id: es.id,
        paramedic_id: resolveUid(es.paramedicUid),
        paramedic_name: es.paramedicNameAr,
        patient_id: resolveUid(es.patientUid),
        patient_mrn_last4: es.patientMrnLast4,
        method: es.method,
        reason_code: es.reasonCode,
        incident_ref: es.incidentRef,
        low_confidence: es.lowConfidence,
        match_score_band: es.matchScoreBand,
        started_at: es.startedAt,
        expires_at: es.expiresAt,
        closed_at: es.closedAt,
        review_status: es.reviewStatus,
        review_note: es.reviewNote,
        reviewed_by: es.reviewStatus === 'pending' ? null : resolveUid('demo-admin-01'),
        reviewed_at: es.reviewStatus === 'pending' ? null : nowIso,
      };
      ops.push({ collection: COLLECTIONS.emergencySessions, id: es.id, data: { ...esDoc } });
    }

    // Seed hash-chained immutable system_logs summary events (only when running fresh)
    if (dryRun || (db && !(await db.collection(COLLECTIONS.auditMeta).doc('chain_head').get()).exists)) {
      let prevHash = GENESIS_HASH;
      const seedActions: Array<[string, string, string]> = [
        ['SYSTEM_SEED_STARTED', 'system', `preset:${preset}`],
        ['DRUG_DATASET_LOADED', 'drug_reference', `count:${drugsToUpload.length}`],
        ['DOCTORS_SEEDED', 'doctors', `count:${doctors.length}`],
        ['PHARMACIES_SEEDED', 'facilities', `count:${pharmacies.length}`],
        ['AMBULANCES_SEEDED', 'facilities', `count:${ambulances.length}`],
        ['PATIENTS_SEEDED', 'patients', `count:${patients.length}`],
        ['SYSTEM_SEED_COMPLETED', 'system', `total_ops:${ops.length}`],
      ];
      let lastId = '';
      let seq = 0;
      for (const [action, resourceType, metaNote] of seedActions) {
        seq += 1;
        const id = randomUUID();
        lastId = id;
        const base: Omit<SystemLogDoc, 'entry_hash'> = {
          id,
          seq,
          occurred_at: nowIso,
          actor_id: resolveUid('demo-admin-01'),
          actor_name: 'Primary System Admin',
          actor_role: 'admin',
          action,
          resource_type: resourceType,
          resource_id: null,
          patient_id: null,
          patient_mrn_last4: null,
          outcome: 'success',
          reason: null,
          request_id: null,
          ip: '127.0.0.1',
          user_agent: 'smarthealth-seeder/2.0',
          metadata: { note: metaNote, preset },
          prev_hash: prevHash,
        };
        const entryHash = computeAuditHash(base);
        prevHash = entryHash;
        ops.push({ collection: COLLECTIONS.systemLogs, id, data: { ...base, entry_hash: entryHash } });
      }
      ops.push({
        collection: COLLECTIONS.auditMeta,
        id: 'chain_head',
        data: { seq, last_hash: prevHash, last_event_id: lastId, updated_at: nowIso },
      });
    }
  }

  // Print per-collection write count summary & Spark safety check
  const counts = new Map<string, number>();
  for (const op of ops) {
    counts.set(op.collection, (counts.get(op.collection) ?? 0) + 1);
  }
  console.log('\nWrite Plan Summary:');
  for (const [col, count] of Array.from(counts.entries()).sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${col.padEnd(24)} ${count}`);
  }
  console.log(`  TOTAL FIRESTORE WRITES:  ${ops.length} / ${SPARK_DAILY_WRITE_LIMIT} Spark daily limit (${((ops.length / SPARK_DAILY_WRITE_LIMIT) * 100).toFixed(1)}%)`);
  console.log(`  AES-256-GCM verified:    ${encryptionVerified} patient National IDs round-tripped`);
  console.log(`  Ed25519 Rx verified:     ${signaturesVerified} prescription signatures verified`);

  if (ops.length >= SPARK_DAILY_WRITE_LIMIT) {
    throw new Error(`ABORTING: write count ${ops.length} exceeds Firebase Spark daily quota (${SPARK_DAILY_WRITE_LIMIT})!`);
  }

  if (dryRun) {
    console.log('\nDRY-RUN PASSED — no Firestore writes performed.');
    return;
  }

  console.log(`\nUploading ${ops.length} documents in batches of ${BATCH_CHUNK_SIZE}...`);
  await commitInChunks(db!, ops);
  console.log('\nLIVE FIRESTORE SEED COMPLETE!');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('seed-firestore failed:', err);
    process.exit(1);
  });
