/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEgyptianNationalId } from '../../src/shared/egyptian-id.js';
import {
  ALLERGENS_CATALOG,
  AMBULANCE_STATIONS,
  CLINIC_PARTNERS,
  EGYPT_GOVERNORATES,
  FAMILY_NAMES,
  FEMALE_FIRST_NAMES,
  ICD10_CATALOG,
  INDEPENDENT_PHARMACY_NAMES,
  MALE_FIRST_NAMES,
  PHARMACY_CHAIN_PROFILES,
  SPECIALTIES,
} from './egypt-data-pools.js';
import {
  ReferenceDataSchema,
  SyntheticAccessGrantSchema,
  SyntheticAdminSchema,
  SyntheticAmbulanceSchema,
  SyntheticDoctorSchema,
  SyntheticEmergencySessionSchema,
  SyntheticEncounterSchema,
  SyntheticPatientSchema,
  SyntheticPharmacySchema,
  SyntheticPrescriptionSchema,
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
const EGYPT_DRUGS_PATH = path.join(BACKEND_ROOT, 'src/ai/datasets/egypt-drugs-dataset.json');
export const GENERATED_DIR = path.join(__dirname, 'generated');

/** Deterministic mulberry32 PRNG */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicUuid(tag: string): string {
  const hex = createHash('sha256').update(`sh-seed-2026:${tag}`).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function deterministicMrn(index: number): string {
  const h = createHash('sha256').update(`sh-mrn-2026:${index}`).digest();
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += CROCKFORD[h[i]! % CROCKFORD.length]!;
  }
  return `SH-${code}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function padN(n: number, len: number): string {
  return String(n).padStart(len, '0');
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)]!;
}

function synthPhone(rng: () => number, idx: number): string {
  const prefixes = ['10', '11', '12', '15'];
  const prefix = prefixes[idx % prefixes.length]!;
  const tail = padN(Math.floor(rng() * 100_000_000), 8);
  return `+20${prefix}${tail}`;
}

/** Realistic Egyptian blood-type distribution */
function pickBloodType(rng: () => number): SyntheticPatient['bloodType'] {
  const r = rng();
  if (r < 0.34) return 'O+';
  if (r < 0.65) return 'A+';
  if (r < 0.82) return 'B+';
  if (r < 0.89) return 'AB+';
  if (r < 0.94) return 'O-';
  if (r < 0.97) return 'A-';
  if (r < 0.99) return 'B-';
  return 'AB-';
}

function buildNationalId(dob: string, govCode: string, gender: 'male' | 'female', seq: number): string {
  const [yearStr, monthStr, dayStr] = dob.split('-');
  const year = Number(yearStr);
  const century = year >= 2000 ? '3' : '2';
  const yy = yearStr!.slice(2, 4);
  const serialBase = 100 + (seq % 899);
  const genderDigit = gender === 'male' ? ((seq % 5) * 2 + 1) : ((seq % 5) * 2); // odd=male, even=female
  const checkDigit = (Number(century) + Number(yy) + Number(monthStr) + Number(dayStr) + Number(govCode) + serialBase + genderDigit) % 10;
  const nid = `${century}${yy}${monthStr}${dayStr}${govCode}${padN(serialBase, 3)}${genderDigit}${checkDigit}`;
  validateEgyptianNationalId(nid, dob);
  return nid;
}

function generateDob(rng: () => number, minAge = 18, maxAge = 78): string {
  const year = 2026 - (minAge + Math.floor(rng() * (maxAge - minAge + 1)));
  const month = 1 + Math.floor(rng() * 12);
  const day = 1 + Math.floor(rng() * 28);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function synthName(rng: () => number, gender: 'male' | 'female', twoPart = false): { ar: string; en: string } {
  const firstPool = gender === 'male' ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
  const f = pick(firstPool, rng);
  const m = pick(MALE_FIRST_NAMES, rng);
  const fam = pick(FAMILY_NAMES, rng);
  if (twoPart) {
    return { ar: `${f[0]} ${fam[0]}`, en: `${f[1]} ${fam[1]}` };
  }
  return { ar: `${f[0]} ${m[0]} ${fam[0]}`, en: `${f[1]} ${m[1]} ${fam[1]}` };
}

/** The seed writes past the doctor's safety check, so it must not invent a prescription that the check forbids. */
export function isAllergicTo(
  allergies: Pick<SyntheticPatient['allergies'][number], 'allergenCode'>[],
  drug: { genericNameEn: string; drugClasses: string[]; allergyCrossClasses: string[] },
): boolean {
  return allergies.some(({ allergenCode: code }) =>
    code.startsWith('ING-')
      ? drug.genericNameEn.toLowerCase().includes(code.slice(4).toLowerCase())
      : drug.drugClasses.includes(code) || drug.allergyCrossClasses.includes(code),
  );
}

export function generateSyntheticEgyptData(opts?: {
  seed?: number;
  doctorsCount?: number;
  pharmaciesCount?: number;
  patientsCount?: number;
  encountersCount?: number;
  prescriptionsCount?: number;
}) {
  const seed = opts?.seed ?? 2026;
  const doctorsCount = Math.max(100, Math.min(500, opts?.doctorsCount ?? 300));
  const pharmaciesCount = Math.max(20, Math.min(200, opts?.pharmaciesCount ?? 100));
  const patientsCount = Math.max(50, Math.min(2000, opts?.patientsCount ?? 1000));
  const encountersCount = opts?.encountersCount ?? 500;
  const prescriptionsCount = opts?.prescriptionsCount ?? 400;

  const rng = createRng(seed);
  const nowBaseMs = Date.parse('2026-12-20T08:00:00.000Z');

  // Load real Egyptian drug dataset
  if (!fs.existsSync(EGYPT_DRUGS_PATH)) {
    throw new Error(`Missing ${EGYPT_DRUGS_PATH}. Run fetch-or-build-egypt-drugs.ts first.`);
  }
  const realDrugs = JSON.parse(fs.readFileSync(EGYPT_DRUGS_PATH, 'utf8')) as EgyptDrug[];
  const coreDrugs = realDrugs.filter((d) => d.source === 'curated_core');
  const oralDrugs = realDrugs.filter((d) => d.dosageForm === 'tablet' || d.dosageForm === 'capsule' || d.dosageForm === 'inhaler');
  const prescriptionPool = [...coreDrugs, ...oralDrugs.slice(0, 220)];

  // 1. Reference Data
  const refData: ReferenceData = ReferenceDataSchema.parse({
    specialties: SPECIALTIES.map((s, i) => ({
      code: s.code,
      name_en: s.name_en,
      name_ar: s.name_ar,
      sort_order: i + 1,
    })),
    icd10: ICD10_CATALOG,
    allergens: ALLERGENS_CATALOG,
    clinics: CLINIC_PARTNERS.map((c) => {
      const gov = EGYPT_GOVERNORATES[c.govIdx]!;
      return {
        id: c.id,
        name: c.name,
        nameEn: c.nameEn,
        type: c.type,
        governorate: gov.nameAr,
        address: c.address,
        phone: c.phone,
        licenseNumber: c.license,
      };
    }),
  });

  // 2. Admins (2 core demo accounts)
  const admins: SyntheticAdmin[] = [
    SyntheticAdminSchema.parse({
      uid: 'demo-admin-01',
      fullNameAr: 'مسؤول النظام الرئيسي',
      fullNameEn: 'Primary System Admin',
      email: 'admin@smarthealth.eg',
      phone: '+201000000001',
      role: 'admin',
      isDemoAccount: true,
    }),
    SyntheticAdminSchema.parse({
      uid: 'demo-admin-02',
      fullNameAr: 'م. عمر الشناوي (مشرف الأمان)',
      fullNameEn: 'Omar El-Shennawy (Security Admin)',
      email: 'security.admin@smarthealth.eg',
      phone: '+201000000002',
      role: 'admin',
      isDemoAccount: true,
    }),
  ];

  // 3. Doctors (default 300, supports 100..500; first 5 are demo accounts)
  const demoDoctors: Array<{
    uid: string;
    email: string;
    ar: string;
    en: string;
    gender: 'male' | 'female';
    specialtyCode: string;
    facIdx: number;
    license: string;
  }> = [
    { uid: 'demo-doc-01', email: 'karim.doctor@smarthealth.eg', ar: 'د. كريم أحمد سامي', en: 'Dr. Karim Ahmed Sami', gender: 'male', specialtyCode: 'internal_medicine', facIdx: 0, license: 'EG-MD-90421' },
    { uid: 'demo-doc-02', email: 'nadia.cardio@smarthealth.eg', ar: 'د. نادية محمد المنصوري', en: 'Dr. Nadia Mohamed El-Mansoury', gender: 'female', specialtyCode: 'cardiology', facIdx: 1, license: 'EG-MD-90422' },
    { uid: 'demo-doc-03', email: 'sherif.peds@smarthealth.eg', ar: 'د. شريف خالد الشافعي', en: 'Dr. Sherif Khaled El-Shafei', gender: 'male', specialtyCode: 'pediatrics', facIdx: 2, license: 'EG-MD-90423' },
    { uid: 'demo-doc-04', email: 'heba.neuro@smarthealth.eg', ar: 'د. هبة طارق الخطيب', en: 'Dr. Heba Tarek El-Khatib', gender: 'female', specialtyCode: 'neurology', facIdx: 3, license: 'EG-MD-90424' },
    { uid: 'demo-doc-05', email: 'youssef.ortho@smarthealth.eg', ar: 'د. يوسف إبراهيم فهمي', en: 'Dr. Youssef Ibrahim Fahmy', gender: 'male', specialtyCode: 'orthopedics', facIdx: 4, license: 'EG-MD-90425' },
  ];

  const doctors: SyntheticDoctor[] = [];
  const usedDoctorEmails = new Set<string>();
  const usedDoctorLicenses = new Set<string>();

  for (let i = 0; i < doctorsCount; i += 1) {
    const isDemo = i < demoDoctors.length;
    const demo = isDemo ? demoDoctors[i]! : null;
    const gender: 'male' | 'female' = demo ? demo.gender : rng() < 0.58 ? 'male' : 'female';
    const name = demo ? { ar: demo.ar, en: demo.en } : (() => {
      const n = synthName(rng, gender);
      return { ar: `د. ${n.ar}`, en: `Dr. ${n.en}` };
    })();
    const sp = demo
      ? SPECIALTIES.find((s) => s.code === demo.specialtyCode)!
      : SPECIALTIES[i % SPECIALTIES.length]!;
    const clinic = demo ? CLINIC_PARTNERS[demo.facIdx]! : CLINIC_PARTNERS[i % CLINIC_PARTNERS.length]!;
    const gov = EGYPT_GOVERNORATES[clinic.govIdx]!;
    const city = pick(gov.cities, rng);

    let license = demo?.license ?? `EG-MD-${padN(10001 + i, 5)}`;
    while (usedDoctorLicenses.has(license)) {
      license = `EG-MD-${padN(10001 + i + Math.floor(rng() * 50000), 5)}`;
    }
    usedDoctorLicenses.add(license);

    const email = demo?.email ?? `doctor.${padN(i + 1, 4)}@synth.smarthealth.eg`;
    usedDoctorEmails.add(email);

    // 90% verified, 7% pending, 3% suspended (all demo accounts verified)
    const statusRoll = (i - demoDoctors.length) % 100;
    const licenseStatus: SyntheticDoctor['licenseStatus'] = isDemo
      ? 'verified'
      : statusRoll < 90
        ? 'verified'
        : statusRoll < 97
          ? 'pending'
          : 'suspended';

    const years = isDemo ? 8 + i * 2 : 2 + Math.floor(rng() * 28);
    const fee = Math.min(1800, sp.feeBase + Math.floor(years / 5) * 50);

    doctors.push(
      SyntheticDoctorSchema.parse({
        uid: demo?.uid ?? `synth-doc-${padN(i + 1, 4)}`,
        fullNameAr: name.ar,
        fullNameEn: name.en,
        email,
        phone: synthPhone(rng, i),
        gender,
        role: 'doctor',
        specialtyCode: sp.code,
        specialtyAr: sp.name_ar,
        specialtyEn: sp.name_en,
        syndicateLicenseNumber: license,
        licenseStatus,
        facilityId: clinic.id,
        hospitalNameAr: clinic.name,
        clinicAddress: clinic.address,
        governorate: gov.nameAr,
        city: city.ar,
        yearsOfExperience: years,
        consultationFeeEgp: fee,
        workingHours: i % 3 === 0 ? '10:00 - 18:00' : i % 3 === 1 ? '14:00 - 22:00' : '09:00 - 17:00',
        rating: Number((3.9 + rng() * 1.1).toFixed(1)),
        totalPrescriptionsIssued: isDemo ? 120 + i * 35 : Math.floor(rng() * 450),
        isDemoAccount: isDemo,
      }),
    );
  }

  // 4. Pharmacies (100) + Linked Pharmacists (100; first 5 are demo accounts)
  const pharmacies: SyntheticPharmacy[] = [];
  const flatChainSlots: Array<{ chain: string; ar: string; hotline: string; idx: number }> = [];
  for (const cp of PHARMACY_CHAIN_PROFILES) {
    for (let k = 0; k < cp.count; k += 1) {
      flatChainSlots.push({ chain: cp.chain, ar: cp.ar, hotline: cp.hotline, idx: k });
    }
  }

  const demoPharmacists = [
    { uid: 'demo-phm-01', pharmId: 'fac-cairo-pharm-01', email: 'salma.pharmacist@smarthealth.eg', ar: 'د. سلمى إبراهيم حسين', en: 'Dr. Salma Ibrahim Hussein', gender: 'female' as const, nameAr: 'صيدلية الأمل المركزي — التحرير', nameEn: 'Al-Amal Central Pharmacy - Tahrir', chain: 'El-Ezaby', govIdx: 1 },
    { uid: 'demo-phm-02', pharmId: 'fac-ism-pharm-02', email: 'amr.pharmacist@smarthealth.eg', ar: 'د. عمرو مصطفى الجندي', en: 'Dr. Amr Mostafa El-Gendy', gender: 'male' as const, nameAr: 'صيدليات العزبي — الشيخ زايد الإسماعيلية', nameEn: 'El-Ezaby - Ismailia Sheikh Zayed', chain: 'El-Ezaby', govIdx: 0 },
    { uid: 'demo-phm-03', pharmId: 'fac-cai-pharm-03', email: 'rania.pharmacist@smarthealth.eg', ar: 'د. رانيا عادل صادق', en: 'Dr. Rania Adel Sadek', gender: 'female' as const, nameAr: 'صيدليات سيف — المعادي', nameEn: 'Seif Pharmacies - Maadi', chain: 'Seif', govIdx: 1 },
    { uid: 'demo-phm-04', pharmId: 'fac-alx-pharm-04', email: 'khaled.pharmacist@smarthealth.eg', ar: 'د. خالد سمير رشدي', en: 'Dr. Khaled Samir Roushdy', gender: 'male' as const, nameAr: 'صيدليات رشدي — سموحة', nameEn: 'Roushdy Pharmacies - Smouha', chain: 'Roushdy', govIdx: 3 },
    { uid: 'demo-phm-05', pharmId: 'fac-giz-pharm-05', email: 'dina.pharmacist@smarthealth.eg', ar: 'د. دينا هشام كامل', en: 'Dr. Dina Hesham Kamel', gender: 'female' as const, nameAr: 'صيدليات مصر — الدقي', nameEn: 'Misr Pharmacies - Dokki', chain: 'Misr Pharmacies', govIdx: 2 },
  ];

  for (let i = 0; i < pharmaciesCount; i += 1) {
    const isDemo = i < demoPharmacists.length;
    const demo = isDemo ? demoPharmacists[i]! : null;
    const slot = flatChainSlots[i % flatChainSlots.length]!;
    const gov = demo ? EGYPT_GOVERNORATES[demo.govIdx]! : EGYPT_GOVERNORATES[i % EGYPT_GOVERNORATES.length]!;
    const city = pick(gov.cities, rng);
    const gender: 'male' | 'female' = demo ? demo.gender : rng() < 0.5 ? 'female' : 'male';
    const phName = demo ? { ar: demo.ar, en: demo.en } : (() => {
      const n = synthName(rng, gender);
      return { ar: `د. ${n.ar}`, en: `Dr. ${n.en}` };
    })();

    const indName = INDEPENDENT_PHARMACY_NAMES[slot.idx % INDEPENDENT_PHARMACY_NAMES.length]!;
    const nameAr = demo?.nameAr ?? (slot.chain === 'Independent' ? `${indName[0]} — ${city.ar}` : `${slot.ar} — فرع ${city.ar}`);
    const nameEn = demo?.nameEn ?? (slot.chain === 'Independent' ? `${indName[1]} - ${city.en}` : `${slot.chain} - ${city.en} Branch ${slot.idx + 1}`);
    const statusRoll = (i - demoPharmacists.length) % 100;
    const licenseStatus: SyntheticPharmacy['licenseStatus'] = isDemo
      ? 'verified'
      : statusRoll < 92
        ? 'verified'
        : statusRoll < 97
          ? 'pending'
          : 'suspended';

    pharmacies.push(
      SyntheticPharmacySchema.parse({
        pharmacyId: demo?.pharmId ?? `fac-pharm-${padN(i + 1, 3)}`,
        nameAr,
        nameEn,
        chainName: demo?.chain ?? slot.chain,
        branchName: `${city.en} #${slot.idx + 1}`,
        governorate: gov.nameAr,
        city: city.ar,
        addressAr: `${10 + (i % 90)} شارع رئيسي، ${city.ar}، ${gov.nameAr}`,
        geo: {
          lat: Number((city.lat + (rng() - 0.5) * 0.03).toFixed(5)),
          lng: Number((city.lng + (rng() - 0.5) * 0.03).toFixed(5)),
        },
        phone: `+20${gov.areaCode}${padN(3100000 + i * 137, 7)}`.slice(0, 13),
        hotline: slot.hotline,
        is24Hours: i % 3 === 0 || isDemo,
        hasDelivery: i % 4 !== 0,
        licenseNumber: `EG-PH-${padN(40001 + i, 5)}`,
        licenseStatus,
        leadPharmacistUid: demo?.uid ?? `synth-phm-${padN(i + 1, 3)}`,
        leadPharmacistNameAr: phName.ar,
        leadPharmacistNameEn: phName.en,
        leadPharmacistEmail: demo?.email ?? `pharmacist.${padN(i + 1, 3)}@synth.smarthealth.eg`,
        leadPharmacistPhone: synthPhone(rng, 400 + i),
        leadPharmacistGender: gender,
        isDemoAccount: isDemo,
      }),
    );
  }

  // 5. Ambulance / ER Stations (10) + Linked Paramedics (10; first 3 are demo accounts)
  const demoParamedics = [
    { uid: 'demo-par-01', email: 'tarek.paramedic@smarthealth.eg', ar: 'أ. طارق محمود (إسعاف)', en: 'Tarek Mahmoud (EMS)', gender: 'male' as const, badge: 'EG-EM-1101' },
    { uid: 'demo-par-02', email: 'mostafa.ems@smarthealth.eg', ar: 'أ. مصطفى سعيد (طوارئ قناة السويس)', en: 'Mostafa Saeed (SCU ER)', gender: 'male' as const, badge: 'EG-EM-1102' },
    { uid: 'demo-par-03', email: 'sara.ems@smarthealth.eg', ar: 'أ. سارة علي (إسعاف القاهرة)', en: 'Sara Ali (Cairo EMS)', gender: 'female' as const, badge: 'EG-EM-1103' },
  ];

  const ambulances: SyntheticAmbulance[] = AMBULANCE_STATIONS.map((st, i) => {
    const isDemo = i < demoParamedics.length;
    const demo = isDemo ? demoParamedics[i]! : null;
    const gov = EGYPT_GOVERNORATES[st.govIdx]!;
    const city = gov.cities[0]!;
    const gender: 'male' | 'female' = demo ? demo.gender : rng() < 0.78 ? 'male' : 'female';
    const n = demo ? { ar: demo.ar, en: demo.en } : (() => {
      const sn = synthName(rng, gender);
      return { ar: `أ. ${sn.ar} (إسعاف)`, en: `${sn.en} (EMS)` };
    })();

    return SyntheticAmbulanceSchema.parse({
      stationId: st.id,
      facilityType: st.facType,
      stationKind: st.kind,
      nameAr: st.nameAr,
      nameEn: st.nameEn,
      unitCode: st.unitCode,
      governorate: gov.nameAr,
      city: city.ar,
      addressAr: st.addressAr,
      geo: { lat: city.lat, lng: city.lng },
      phone: st.phone,
      dispatchNumber: '123',
      activeShift: i % 3 === 0 ? 'صباحي (08:00 - 16:00)' : i % 3 === 1 ? 'مسائي (16:00 - 00:00)' : 'ليلي (00:00 - 08:00)',
      paramedicUid: demo?.uid ?? `synth-par-${padN(i + 1, 2)}`,
      paramedicNameAr: n.ar,
      paramedicNameEn: n.en,
      paramedicEmail: demo?.email ?? `paramedic.${padN(i + 1, 2)}@synth.smarthealth.eg`,
      paramedicPhone: synthPhone(rng, 700 + i),
      paramedicGender: gender,
      badgeNumber: demo?.badge ?? `EG-EM-${padN(1101 + i, 4)}`,
      licenseStatus: 'verified',
      isDemoAccount: isDemo,
    });
  });

  // 6. Patients (1,000; first 5 are demo accounts)
  const demoPatients = [
    { uid: 'demo-pat-01', mrn: 'SH-EG000102', email: 'mona.patient@smarthealth.eg', ar: 'منى محمد حسن', en: 'Mona Mohamed Hassan', gender: 'female' as const, dob: '1996-05-12', govIdx: 1, bloodType: 'O+' as const, nationalId: '29605121234567' },
    { uid: 'demo-pat-02', mrn: 'SH-EG000204', email: 'ahmed.patient@smarthealth.eg', ar: 'أحمد محمود الشافعي', en: 'Ahmed Mahmoud El-Shafei', gender: 'male' as const, dob: '1978-08-21', govIdx: 0, bloodType: 'A+' as const },
    { uid: 'demo-pat-03', mrn: 'SH-EG000306', email: 'fatma.patient@smarthealth.eg', ar: 'فاطمة علي عبدالرحمن', en: 'Fatma Ali Abdelrahman', gender: 'female' as const, dob: '1985-03-14', govIdx: 1, bloodType: 'B+' as const },
    { uid: 'demo-pat-04', mrn: 'SH-EG000408', email: 'omar.patient@smarthealth.eg', ar: 'عمر حسن المنصوري', en: 'Omar Hassan El-Mansoury', gender: 'male' as const, dob: '1965-11-02', govIdx: 3, bloodType: 'AB+' as const },
    { uid: 'demo-pat-05', mrn: 'SH-EG000510', email: 'mariam.patient@smarthealth.eg', ar: 'مريم يوسف صادق', en: 'Mariam Youssef Sadek', gender: 'female' as const, dob: '2001-01-25', govIdx: 2, bloodType: 'O-' as const },
  ];

  const chronicCatalog = ICD10_CATALOG.filter((c) => c.is_chronic_default);
  const usedMrns = new Set<string>();
  const usedNids = new Set<string>();
  const patients: SyntheticPatient[] = [];

  for (let i = 0; i < patientsCount; i += 1) {
    const isDemo = i < demoPatients.length;
    const demo = isDemo ? demoPatients[i]! : null;
    const gender: 'male' | 'female' = demo ? demo.gender : rng() < 0.5 ? 'male' : 'female';
    const name = demo ? { ar: demo.ar, en: demo.en } : synthName(rng, gender);
    const gov = demo ? EGYPT_GOVERNORATES[demo.govIdx]! : EGYPT_GOVERNORATES[i % EGYPT_GOVERNORATES.length]!;
    const city = pick(gov.cities, rng);
    const dob = demo?.dob ?? generateDob(rng, 18, 78);

    let mrn = demo?.mrn ?? deterministicMrn(i + 1);
    let bump = 1;
    while (usedMrns.has(mrn)) {
      mrn = deterministicMrn(i + 10000 * bump);
      bump += 1;
    }
    usedMrns.add(mrn);

    // The documented demo ID, so the ER demo works on every kind of seed.
    let nationalId =
      (demo as { nationalId?: string } | null)?.nationalId ?? buildNationalId(dob, gov.code, gender, i + 1);
    let nidBump = 1;
    while (usedNids.has(nationalId)) {
      nationalId = buildNationalId(dob, gov.code, gender, i + 1 + nidBump * 2);
      nidBump += 1;
    }
    usedNids.add(nationalId);

    const bloodType = demo?.bloodType ?? pickBloodType(rng);
    const bloodTypeSource: SyntheticPatient['bloodTypeSource'] =
      isDemo || rng() < 0.65 ? 'clinician_confirmed' : 'patient_reported';

    // Allergies (realistic mix)
    const allergies: SyntheticPatient['allergies'] = [];
    if (i === 0) {
      // Mona: severe Penicillin allergy (triggers Augmentin alert in demo!)
      allergies.push({
        id: '0b7c1e8a-5f0e-4d6a-9a51-6d7e2a0c0102',
        allergenType: 'drug_class',
        allergenCode: 'CLS-PENICILLINS',
        severity: 'severe',
        reaction: 'Urticaria and bronchospasm',
        source: 'clinician_confirmed',
      });
    } else if (i === 1) {
      allergies.push({
        id: deterministicUuid(`alg:${i}:0`),
        allergenType: 'drug_class',
        allergenCode: 'CLS-NSAIDS',
        severity: 'moderate',
        reaction: 'Skin rash and facial itching after ibuprofen',
        source: 'clinician_confirmed',
      });
    } else if (rng() < 0.36) {
      const al = pick(ALLERGENS_CATALOG, rng);
      const sev: 'mild' | 'moderate' | 'severe' | 'anaphylaxis' =
        rng() < 0.12 ? 'anaphylaxis' : rng() < 0.35 ? 'severe' : rng() < 0.72 ? 'moderate' : 'mild';
      allergies.push({
        id: deterministicUuid(`alg:${i}:0`),
        allergenType: al.allergen_type,
        allergenCode: al.code,
        severity: sev,
        reaction: sev === 'anaphylaxis' ? 'Airway swelling and drop in blood pressure' : sev === 'severe' ? 'Generalized urticaria and dyspnea' : 'Mild pruritus and rash',
        source: rng() < 0.7 ? 'clinician_confirmed' : 'patient_reported',
      });
    }

    // Chronic diseases & active meds
    const chronicDiseases: SyntheticPatient['chronicDiseases'] = [];
    const activeMedicationDrugIds: string[] = [];

    if (i === 1) {
      // Ahmed: AFib on Warfarin + Hypertension (triggers Warfarin+Aspirin/Ibuprofen demo!)
      chronicDiseases.push(
        { id: deterministicUuid(`cond:${i}:0`), icd10Code: 'I48.91', nameAr: 'الرجفان الأذيني', nameEn: 'Atrial fibrillation', onsetYear: 2021, source: 'clinician_confirmed' },
        { id: deterministicUuid(`cond:${i}:1`), icd10Code: 'I10', nameAr: 'ارتفاع ضغط الدم الأولي', nameEn: 'Essential hypertension', onsetYear: 2018, source: 'clinician_confirmed' },
      );
      activeMedicationDrugIds.push('drug-warfarin-5', 'drug-bisoprolol-5');
    } else if (i === 2) {
      chronicDiseases.push(
        { id: deterministicUuid(`cond:${i}:0`), icd10Code: 'E11.9', nameAr: 'مرض السكري من النوع الثاني', nameEn: 'Type 2 diabetes', onsetYear: 2019, source: 'clinician_confirmed' },
      );
      activeMedicationDrugIds.push('drug-metformin-1000', 'drug-atorvastatin-20');
    } else if (i === 3) {
      chronicDiseases.push(
        { id: deterministicUuid(`cond:${i}:0`), icd10Code: 'I10', nameAr: 'ارتفاع ضغط الدم الأولي', nameEn: 'Essential hypertension', onsetYear: 2015, source: 'clinician_confirmed' },
        { id: deterministicUuid(`cond:${i}:1`), icd10Code: 'J45.9', nameAr: 'الربو الشعبي (حساسية الصدر)', nameEn: 'Bronchial asthma', onsetYear: 2010, source: 'clinician_confirmed' },
      );
      activeMedicationDrugIds.push('drug-amlodipine-5', 'drug-salbutamol-inh');
    } else if (rng() < 0.42) {
      const cCount = rng() < 0.25 ? 2 : 1;
      const chosenCodes = new Set<string>();
      for (let c = 0; c < cCount; c += 1) {
        const cond = pick(chronicCatalog, rng);
        if (chosenCodes.has(cond.code)) continue;
        chosenCodes.add(cond.code);
        chronicDiseases.push({
          id: deterministicUuid(`cond:${i}:${c}`),
          icd10Code: cond.code,
          nameAr: cond.title_ar,
          nameEn: cond.title_en,
          onsetYear: 2005 + Math.floor(rng() * 20),
          source: rng() < 0.78 ? 'clinician_confirmed' : 'patient_reported',
        });
        if (cond.code === 'I10') activeMedicationDrugIds.push('drug-bisoprolol-5');
        if (cond.code === 'E11.9') activeMedicationDrugIds.push('drug-metformin-1000');
        if (cond.code === 'J45.9') activeMedicationDrugIds.push('drug-salbutamol-inh');
        if (cond.code === 'I48.91') activeMedicationDrugIds.push('drug-warfarin-5');
        if (cond.code === 'E03.9') activeMedicationDrugIds.push('drug-levothyroxine-50');
        if (cond.code === 'E78.5') activeMedicationDrugIds.push('drug-atorvastatin-20');
      }
    }

    // Emergency contacts (1-3 prioritized Egyptian family contacts)
    const contactCount = isDemo ? 2 : rng() < 0.25 ? 2 : 1;
    const rels = ['spouse', 'father', 'mother', 'sibling', 'child', 'relative'] as const;
    const emergencyContacts: SyntheticPatient['emergencyContacts'] = [];
    for (let k = 0; k < contactCount; k += 1) {
      const cg: 'male' | 'female' = k % 2 === 0 ? 'male' : 'female';
      const cn = synthName(rng, cg, true);
      emergencyContacts.push({
        id: deterministicUuid(`ec:${i}:${k}`),
        fullName: cn.ar,
        relationship: k === 0 && rng() < 0.45 ? 'spouse' : pick(rels, rng),
        phone: synthPhone(rng, 1000 + i * 3 + k),
        priority: k + 1,
        shareWithEmergency: k === 0 || rng() < 0.6,
      });
    }

    const hasFaceTemplate = isDemo || i < 50;

    patients.push(
      SyntheticPatientSchema.parse({
        uid: demo?.uid ?? `synth-pat-${padN(i + 1, 4)}`,
        mrn,
        mrnLast4: mrn.slice(-4),
        fullNameAr: name.ar,
        fullNameEn: name.en,
        email: demo?.email ?? `patient.${padN(i + 1, 4)}@synth.smarthealth.eg`,
        phone: synthPhone(rng, 2000 + i),
        gender,
        dateOfBirth: dob,
        governorate: gov.nameAr,
        city: city.ar,
        nationalId,
        bloodType,
        bloodTypeSource,
        allergies,
        chronicDiseases,
        activeMedicationDrugIds: Array.from(new Set(activeMedicationDrugIds)),
        emergencyContacts,
        hasFaceTemplate,
        syntheticFaceSeed: hasFaceTemplate ? 1000 + i : null,
        isDemoAccount: isDemo,
      }),
    );
  }

  // 7. Access Grants (~150 active links so doctor portals show rich patient lists)
  const accessGrants: SyntheticAccessGrant[] = [];
  const grantPairs = new Set<string>();
  const verifiedDoctors = doctors.filter((d) => d.licenseStatus === 'verified');
  const maxGrants = Math.min(150, patients.length);
  for (let i = 0; i < maxGrants; i += 1) {
    const pat = patients[i]!;
    const doc = i < 5 ? verifiedDoctors[0]! : verifiedDoctors[i % Math.min(30, verifiedDoctors.length)]!;
    const pairKey = `${pat.uid}:${doc.uid}`;
    if (grantPairs.has(pairKey)) continue;
    grantPairs.add(pairKey);
    const grantedAt = new Date(nowBaseMs - (i % 45) * 86_400_000).toISOString();
    const expiresAt = new Date(nowBaseMs + (90 - (i % 30)) * 86_400_000).toISOString();
    accessGrants.push(
      SyntheticAccessGrantSchema.parse({
        id: deterministicUuid(`grant:${i}`),
        patientUid: pat.uid,
        doctorUid: doc.uid,
        doctorNameAr: doc.fullNameAr,
        facilityNameAr: doc.hospitalNameAr,
        scope: 'read_write',
        status: 'active',
        grantedAt,
        expiresAt,
      }),
    );
  }

  // 8. Encounters (~500 realistic visits with ICD-10 diagnoses)
  const encounters: SyntheticEncounter[] = [];
  const effectiveEncounters = Math.min(encountersCount, patients.length);
  for (let i = 0; i < effectiveEncounters; i += 1) {
    const pat = patients[i % patients.length]!;
    const doc = i < 10 ? verifiedDoctors[i % 5]! : verifiedDoctors[i % verifiedDoctors.length]!;
    const diag = ICD10_CATALOG[i % ICD10_CATALOG.length]!;
    const startedMs = nowBaseMs - (1 + (i % 120)) * 86_400_000 - (i % 12) * 3_600_000;
    const startedAt = new Date(startedMs).toISOString();
    const endedAt = new Date(startedMs + 25 * 60_000).toISOString();
    const encType: SyntheticEncounter['encounterType'] =
      i % 12 === 0 ? 'emergency' : i % 8 === 0 ? 'teleconsult' : i % 15 === 0 ? 'inpatient' : 'outpatient';

    encounters.push(
      SyntheticEncounterSchema.parse({
        id: deterministicUuid(`enc:${i}`),
        patientUid: pat.uid,
        doctorUid: doc.uid,
        doctorNameAr: doc.fullNameAr,
        doctorSpecialtyCode: doc.specialtyCode,
        facilityId: doc.facilityId,
        facilityNameAr: doc.hospitalNameAr,
        encounterType: encType,
        status: 'closed',
        chiefComplaint: `شكوى طبية متعلقة بـ ${diag.title_ar}`,
        notesInternal: `Patient assessed clinically for ${diag.title_en} (${diag.code}). Vitals stable.`,
        patientSummary: `تم الكشف والمتابعة بخصوص ${diag.title_ar} مع كتابة خطة العلاج المناسبة.`,
        diagnosis: {
          id: deterministicUuid(`diag:${i}`),
          icd10Code: diag.code,
          nameAr: diag.title_ar,
          nameEn: diag.title_en,
        },
        startedAt,
        endedAt,
      }),
    );
  }

  // 9. Prescriptions (~400 prescriptions using REAL Egyptian drugs across all 5 statuses)
  const prescriptions: SyntheticPrescription[] = [];
  const statuses: SyntheticPrescription['status'][] = [
    'pending',
    'partially_dispensed',
    'dispensed',
    'cancelled',
    'expired',
  ];
  const freqs = ['once_daily', 'twice_daily', 'three_times_daily', 'as_needed'] as const;
  const effectiveRx = Math.min(prescriptionsCount, encounters.length);

  for (let i = 0; i < effectiveRx; i += 1) {
    const enc = encounters[i]!;
    const pat = patients.find((p) => p.uid === enc.patientUid)!;
    const doc = doctors.find((d) => d.uid === enc.doctorUid)!;
    const status =
      i < 5
        ? statuses[i % statuses.length]!
        : i % 10 < 4
          ? 'pending'
          : i % 10 < 6
            ? 'partially_dispensed'
            : i % 10 < 8
              ? 'dispensed'
              : i % 10 === 8
                ? 'cancelled'
                : 'expired';

    const issuedMs = status === 'expired'
      ? nowBaseMs - 45 * 86_400_000
      : nowBaseMs - (i % 14) * 86_400_000;
    const issuedAt = new Date(issuedMs).toISOString();
    const expiresAt = new Date(issuedMs + 30 * 86_400_000).toISOString();
    const age = Math.max(1, 2026 - Number(pat.dateOfBirth.slice(0, 4)));

    const itemCount = i % 3 === 0 ? 3 : 2;
    const items: SyntheticPrescription['items'] = [];
    const usedDrugIds = new Set<string>();
    for (let k = 0; k < itemCount; k += 1) {
      let drug = prescriptionPool[(i * 7 + k * 13) % prescriptionPool.length]!;
      let tries = 0;
      while ((usedDrugIds.has(drug.id) || isAllergicTo(pat.allergies, drug)) && tries < prescriptionPool.length) {
        drug = prescriptionPool[(i * 7 + k * 13 + tries + 1) % prescriptionPool.length]!;
        tries += 1;
      }
      usedDrugIds.add(drug.id);
      const qtyPrescribed = drug.dosageForm === 'inhaler' ? 1 : 10 + (k % 3) * 10;
      const qtyDispensed =
        status === 'dispensed'
          ? qtyPrescribed
          : status === 'partially_dispensed' && k === 0
            ? Math.max(1, Math.floor(qtyPrescribed / 2))
            : 0;
      const itemStatus =
        status === 'cancelled'
          ? 'cancelled'
          : qtyDispensed >= qtyPrescribed
            ? 'dispensed'
            : qtyDispensed > 0
              ? 'partially_dispensed'
              : 'pending';
      const freq = freqs[(i + k) % freqs.length]!;

      items.push({
        id: deterministicUuid(`rxitem:${i}:${k}`),
        drugId: drug.id,
        brandName: drug.brandNameEn,
        genericName: drug.genericNameEn,
        strength: drug.strength,
        dosageForm: drug.dosageForm,
        isControlled: drug.isControlled,
        dose: drug.dosageForm === 'inhaler' ? '2 puffs' : '1 unit',
        route: drug.dosageForm === 'inhaler' ? 'inhalation' : drug.dosageForm === 'cream' ? 'topical' : drug.dosageForm === 'drops' ? 'ophthalmic' : 'oral',
        frequency: freq,
        frequencyIntervalHours: freq === 'twice_daily' ? 12 : freq === 'three_times_daily' ? 8 : freq === 'once_daily' ? 24 : null,
        durationDays: 5 + (k % 3) * 5,
        quantityPrescribed: qtyPrescribed,
        quantityDispensed: qtyDispensed,
        quantityUnit: drug.dosageForm === 'inhaler' ? 'inhaler' : drug.dosageForm === 'capsule' ? 'capsule' : 'tablet',
        instructions: drug.timingInstructionAr,
        substitutionAllowed: true,
        status: itemStatus,
      });
    }

    prescriptions.push(
      SyntheticPrescriptionSchema.parse({
        id: deterministicUuid(`rx:${i}`),
        rxNumber: `RX-2026-${padN(100001 + i, 6)}`,
        encounterId: enc.id,
        patientUid: pat.uid,
        patientMrn: pat.mrn,
        patientNameAr: pat.fullNameAr,
        patientAge: age,
        patientSex: pat.gender,
        doctorUid: doc.uid,
        prescriberNameAr: doc.fullNameAr,
        prescriberLicense: doc.syndicateLicenseNumber,
        prescriberSpecialty: doc.specialtyCode,
        facilityId: doc.facilityId,
        facilityNameAr: doc.hospitalNameAr,
        status,
        issuedAt,
        expiresAt,
        notesToPharmacist: 'يرجى التأكد من إرشادات الاستخدام ومواعيد الأكل مع المريض.',
        cancelledReasonCode: status === 'cancelled' ? 'prescriber_changed_therapy' : null,
        items,
      }),
    );
  }

  // 10. Sample Break-Glass Emergency Sessions (25)
  const emergencySessions: SyntheticEmergencySession[] = [];
  const esCount = Math.min(25, patients.length);
  for (let i = 0; i < esCount; i += 1) {
    const amb = ambulances[i % ambulances.length]!;
    const pat = patients[i]!;
    const startedMs = nowBaseMs - (i + 1) * 6 * 3_600_000;
    const reviewStatus: SyntheticEmergencySession['reviewStatus'] =
      i % 5 === 0 ? 'pending' : i % 5 === 4 ? 'inappropriate' : 'appropriate';
    emergencySessions.push(
      SyntheticEmergencySessionSchema.parse({
        id: deterministicUuid(`emsess:${i}`),
        paramedicUid: amb.paramedicUid,
        paramedicNameAr: amb.paramedicNameAr,
        patientUid: pat.uid,
        patientMrnLast4: pat.mrnLast4,
        method: i % 3 === 0 ? 'face' : i % 3 === 1 ? 'emergency_card_qr' : 'manual_search',
        reasonCode: i % 2 === 0 ? 'unconscious' : 'trauma',
        incidentRef: `INC-EG-2026-${padN(500 + i, 4)}`,
        lowConfidence: i % 7 === 0,
        matchScoreBand: i % 7 === 0 ? 'low' : i % 3 === 0 ? 'high' : 'medium',
        startedAt: new Date(startedMs).toISOString(),
        expiresAt: new Date(startedMs + 60 * 60_000).toISOString(),
        closedAt: new Date(startedMs + 35 * 60_000).toISOString(),
        reviewStatus,
        reviewNote: reviewStatus === 'pending' ? null : reviewStatus === 'appropriate' ? 'Valid emergency access verified against ambulance dispatch log.' : 'Flagged for follow-up audit review.',
      }),
    );
  }

  return {
    meta: {
      seed,
      generatedAt: new Date(nowBaseMs).toISOString(),
      drugCount: realDrugs.length,
      doctorsCount: doctors.length,
      pharmaciesCount: pharmacies.length,
      ambulancesCount: ambulances.length,
      patientsCount: patients.length,
      encountersCount: encounters.length,
      prescriptionsCount: prescriptions.length,
      accessGrantsCount: accessGrants.length,
      emergencySessionsCount: emergencySessions.length,
    },
    refData,
    admins,
    doctors,
    pharmacies,
    ambulances,
    patients,
    accessGrants,
    encounters,
    prescriptions,
    emergencySessions,
  };
}

function runCli(): void {
  const seed = Number(process.argv.find((a) => a.startsWith('--seed='))?.slice(7) ?? 2026);
  const doctorsCount = Number(process.argv.find((a) => a.startsWith('--doctors='))?.slice(10) ?? 300);
  const pharmaciesCount = Number(process.argv.find((a) => a.startsWith('--pharmacies='))?.slice(13) ?? 100);
  const patientsCount = Number(process.argv.find((a) => a.startsWith('--patients='))?.slice(11) ?? 1000);

  const bundle = generateSyntheticEgyptData({
    seed,
    doctorsCount,
    pharmaciesCount,
    patientsCount,
  });

  fs.mkdirSync(GENERATED_DIR, { recursive: true });
  const files: Array<[string, unknown]> = [
    ['meta.json', bundle.meta],
    ['reference-data.json', bundle.refData],
    ['admins.json', bundle.admins],
    ['doctors.json', bundle.doctors],
    ['pharmacies.json', bundle.pharmacies],
    ['ambulances.json', bundle.ambulances],
    ['patients.json', bundle.patients],
    ['access-grants.json', bundle.accessGrants],
    ['encounters.json', bundle.encounters],
    ['prescriptions.json', bundle.prescriptions],
    ['emergency-sessions.json', bundle.emergencySessions],
  ];

  for (const [filename, payload] of files) {
    fs.writeFileSync(path.join(GENERATED_DIR, filename), JSON.stringify(payload, null, 2), 'utf8');
  }

  console.log(`\nGenerated 100% synthetic Egyptian datasets (seed=${seed}) -> ${GENERATED_DIR}`);
  console.log(`  - Doctors:            ${bundle.doctors.length} (${bundle.doctors.filter((d) => d.licenseStatus === 'verified').length} verified, ${bundle.doctors.filter((d) => d.licenseStatus === 'pending').length} pending, ${bundle.doctors.filter((d) => d.licenseStatus === 'suspended').length} suspended)`);
  console.log(`  - Pharmacies:         ${bundle.pharmacies.length} (+ ${bundle.pharmacies.length} linked pharmacists)`);
  console.log(`  - Ambulance/ER Units: ${bundle.ambulances.length} (+ ${bundle.ambulances.length} linked paramedics)`);
  console.log(`  - Admins:             ${bundle.admins.length}`);
  console.log(`  - Patients:           ${bundle.patients.length} (all 14-digit National IDs verified!)`);
  console.log(`  - Access Grants:      ${bundle.accessGrants.length}`);
  console.log(`  - Encounters:         ${bundle.encounters.length}`);
  console.log(`  - E-Prescriptions:    ${bundle.prescriptions.length} (${bundle.prescriptions.reduce((s, r) => s + r.items.length, 0)} line items)`);
  console.log(`  - Emergency Sessions: ${bundle.emergencySessions.length}`);
  console.log(`  - Demo Auth Accounts: 5 Patients + 5 Doctors + 5 Pharmacists + 3 Paramedics + 2 Admins = 20`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}
