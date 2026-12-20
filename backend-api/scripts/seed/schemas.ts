import { z } from 'zod';

export const DosageFormSchema = z.enum([
  'tablet',
  'capsule',
  'syrup',
  'inhaler',
  'injection',
  'cream',
  'drops',
  'suppository',
]);

export type EgyptDosageForm = z.infer<typeof DosageFormSchema>;

export const EGYPT_PHARMACY_CHAINS = [
  'El-Ezaby',
  'Seif',
  '19011',
  'Roushdy',
  'Delmar & Attalla',
  'Misr Pharmacies',
  'Al-Tersawi',
  'Care Pharmacies',
  'Al-Fouad',
  'Al-Dawaa Egypt',
] as const;

export const EgyptDrugSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{3,128}$/),
    code: z.string().min(2).max(128),
    brandNameEn: z.string().min(2).max(200),
    brandNameAr: z.string().min(1).max(200),
    activeIngredients: z.array(z.string().min(2)).min(1),
    genericNameEn: z.string().min(2).max(300),
    genericNameAr: z.string().min(1).max(300),
    drugClass: z.string().min(2).max(100),
    drugClasses: z.array(z.string().min(2)).min(1),
    allergyCrossClasses: z.array(z.string().min(2)),
    dosageForm: DosageFormSchema,
    strength: z.string().min(1).max(100),
    packSize: z.string().min(1).max(100),
    priceEgp: z.number().positive().max(250_000),
    manufacturer: z.string().min(1).max(200),
    atcCode: z.string().max(16).nullable(),
    requiresPrescription: z.boolean(),
    isControlled: z.boolean(),
    pregnancyCategory: z.string().min(1).max(16),
    standardDosageAr: z.string().min(1).max(500),
    standardDosageEn: z.string().min(1).max(500),
    timingInstructionAr: z.string().min(1).max(500),
    timingInstructionEn: z.string().min(1).max(500),
    commonSideEffectsAr: z.array(z.string().min(1)),
    commonSideEffectsEn: z.array(z.string().min(1)),
    contraindicatedConditions: z.array(z.string().min(1)),
    availableAtChains: z.array(z.string().min(1)).min(1),
    source: z.enum(['curated_core', 'egypt_eda_cc0']),
  })
  .strict();

export type EgyptDrug = z.infer<typeof EgyptDrugSchema>;

export const SyntheticDoctorSchema = z
  .object({
    uid: z.string().min(3),
    fullNameAr: z.string().min(2),
    fullNameEn: z.string().min(2),
    email: z.string().email(),
    phone: z.string().regex(/^\+20(10|11|12|15)\d{8}$/),
    gender: z.enum(['male', 'female']),
    role: z.literal('doctor'),
    specialtyCode: z.string().min(2),
    specialtyAr: z.string().min(2),
    specialtyEn: z.string().min(2),
    syndicateLicenseNumber: z.string().regex(/^EG-MD-\d{5}$/),
    licenseStatus: z.enum(['verified', 'pending', 'suspended']),
    facilityId: z.string().min(3),
    hospitalNameAr: z.string().min(2),
    clinicAddress: z.string().min(2),
    governorate: z.string().min(2),
    city: z.string().min(2),
    yearsOfExperience: z.number().int().min(1).max(45),
    consultationFeeEgp: z.number().int().min(100).max(2500),
    workingHours: z.string().min(3),
    rating: z.number().min(3.0).max(5.0),
    totalPrescriptionsIssued: z.number().int().nonnegative(),
    isDemoAccount: z.boolean(),
    demoPasswordHint: z.string().optional(),
  })
  .strict();

export type SyntheticDoctor = z.infer<typeof SyntheticDoctorSchema>;

export const SyntheticPharmacySchema = z
  .object({
    pharmacyId: z.string().min(3),
    nameAr: z.string().min(2),
    nameEn: z.string().min(2),
    chainName: z.string().min(2),
    branchName: z.string().min(2),
    governorate: z.string().min(2),
    city: z.string().min(2),
    addressAr: z.string().min(3),
    geo: z.object({ lat: z.number(), lng: z.number() }).strict(),
    phone: z.string().regex(/^\+20(10|11|12|15|2|3|6|5|4|8|9)\d{7,9}$/),
    hotline: z.string().min(3),
    is24Hours: z.boolean(),
    hasDelivery: z.boolean(),
    licenseNumber: z.string().regex(/^EG-PH-\d{5}$/),
    licenseStatus: z.enum(['verified', 'pending', 'suspended']),
    leadPharmacistUid: z.string().min(3),
    leadPharmacistNameAr: z.string().min(2),
    leadPharmacistNameEn: z.string().min(2),
    leadPharmacistEmail: z.string().email(),
    leadPharmacistPhone: z.string().regex(/^\+20(10|11|12|15)\d{8}$/),
    leadPharmacistGender: z.enum(['male', 'female']),
    isDemoAccount: z.boolean(),
  })
  .strict();

export type SyntheticPharmacy = z.infer<typeof SyntheticPharmacySchema>;

export const SyntheticAmbulanceSchema = z
  .object({
    stationId: z.string().min(3),
    facilityType: z.enum(['ambulance_service', 'hospital']),
    stationKind: z.enum(['ambulance_station', 'er_hospital']),
    nameAr: z.string().min(2),
    nameEn: z.string().min(2),
    unitCode: z.string().regex(/^AMB-[A-Z]{3}-\d{2}$/),
    governorate: z.string().min(2),
    city: z.string().min(2),
    addressAr: z.string().min(3),
    geo: z.object({ lat: z.number(), lng: z.number() }).strict(),
    phone: z.string().min(7),
    dispatchNumber: z.literal('123'),
    activeShift: z.string().min(3),
    paramedicUid: z.string().min(3),
    paramedicNameAr: z.string().min(2),
    paramedicNameEn: z.string().min(2),
    paramedicEmail: z.string().email(),
    paramedicPhone: z.string().regex(/^\+20(10|11|12|15)\d{8}$/),
    paramedicGender: z.enum(['male', 'female']),
    badgeNumber: z.string().regex(/^EG-EM-\d{4}$/),
    licenseStatus: z.literal('verified'),
    isDemoAccount: z.boolean(),
  })
  .strict();

export type SyntheticAmbulance = z.infer<typeof SyntheticAmbulanceSchema>;

export const SyntheticPatientSchema = z
  .object({
    uid: z.string().min(3),
    mrn: z.string().regex(/^SH-[0-9A-HJKMNP-TV-Z]{8}$/),
    mrnLast4: z.string().length(4),
    fullNameAr: z.string().min(2),
    fullNameEn: z.string().min(2),
    email: z.string().email(),
    phone: z.string().regex(/^\+20(10|11|12|15)\d{8}$/),
    gender: z.enum(['male', 'female']),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    governorate: z.string().min(2),
    city: z.string().min(2),
    nationalId: z.string().regex(/^\d{14}$/),
    bloodType: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
    bloodTypeSource: z.enum(['clinician_confirmed', 'patient_reported']),
    allergies: z.array(
      z
        .object({
          id: z.string().uuid(),
          allergenType: z.enum(['drug_class', 'ingredient', 'food', 'environmental']),
          allergenCode: z.string().min(2),
          severity: z.enum(['mild', 'moderate', 'severe', 'anaphylaxis']),
          reaction: z.string().min(2),
          source: z.enum(['clinician_confirmed', 'patient_reported']),
        })
        .strict(),
    ),
    chronicDiseases: z.array(
      z
        .object({
          id: z.string().uuid(),
          icd10Code: z.string().min(2),
          nameAr: z.string().min(2),
          nameEn: z.string().min(2),
          onsetYear: z.number().int().min(1960).max(2026),
          source: z.enum(['clinician_confirmed', 'patient_reported']),
        })
        .strict(),
    ),
    activeMedicationDrugIds: z.array(z.string()),
    emergencyContacts: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            fullName: z.string().min(2),
            relationship: z.enum([
              'parent',
              'father',
              'mother',
              'spouse',
              'sibling',
              'child',
              'relative',
              'friend',
            ]),
            phone: z.string().regex(/^\+20(10|11|12|15)\d{8}$/),
            priority: z.number().int().min(1).max(3),
            shareWithEmergency: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(3),
    hasFaceTemplate: z.boolean(),
    syntheticFaceSeed: z.number().int().nullable(),
    isDemoAccount: z.boolean(),
  })
  .strict();

export type SyntheticPatient = z.infer<typeof SyntheticPatientSchema>;

export const SyntheticEncounterSchema = z
  .object({
    id: z.string().uuid(),
    patientUid: z.string().min(3),
    doctorUid: z.string().min(3),
    doctorNameAr: z.string().min(2),
    doctorSpecialtyCode: z.string().min(2),
    facilityId: z.string().min(3),
    facilityNameAr: z.string().min(2),
    encounterType: z.enum(['outpatient', 'inpatient', 'emergency', 'teleconsult']),
    status: z.enum(['open', 'closed']),
    chiefComplaint: z.string().min(2),
    notesInternal: z.string().min(2),
    patientSummary: z.string().min(2),
    diagnosis: z
      .object({
        id: z.string().uuid(),
        icd10Code: z.string().min(2),
        nameAr: z.string().min(2),
        nameEn: z.string().min(2),
      })
      .strict(),
    startedAt: z.string(),
    endedAt: z.string().nullable(),
  })
  .strict();

export type SyntheticEncounter = z.infer<typeof SyntheticEncounterSchema>;

export const SyntheticPrescriptionSchema = z
  .object({
    id: z.string().uuid(),
    rxNumber: z.string().regex(/^RX-\d{4}-\d{6,}$/),
    encounterId: z.string().uuid(),
    patientUid: z.string().min(3),
    patientMrn: z.string().regex(/^SH-[0-9A-HJKMNP-TV-Z]{8}$/),
    patientNameAr: z.string().min(2),
    patientAge: z.number().int().min(1).max(120),
    patientSex: z.enum(['male', 'female']),
    doctorUid: z.string().min(3),
    prescriberNameAr: z.string().min(2),
    prescriberLicense: z.string().min(4),
    prescriberSpecialty: z.string().nullable(),
    facilityId: z.string().min(3),
    facilityNameAr: z.string().min(2),
    status: z.enum(['pending', 'partially_dispensed', 'dispensed', 'cancelled', 'expired']),
    issuedAt: z.string(),
    expiresAt: z.string(),
    notesToPharmacist: z.string(),
    cancelledReasonCode: z.string().nullable(),
    items: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            drugId: z.string().min(3),
            brandName: z.string().min(2),
            genericName: z.string().min(2),
            strength: z.string().min(1),
            dosageForm: DosageFormSchema,
            isControlled: z.boolean(),
            dose: z.string().min(1),
            route: z.string().min(1),
            frequency: z.enum([
              'once_daily',
              'twice_daily',
              'three_times_daily',
              'four_times_daily',
              'every_x_hours',
              'at_bedtime',
              'as_needed',
            ]),
            frequencyIntervalHours: z.number().int().nullable(),
            durationDays: z.number().int().min(1).max(90),
            quantityPrescribed: z.number().int().min(1).max(120),
            quantityDispensed: z.number().int().min(0).max(120),
            quantityUnit: z.string().min(1),
            instructions: z.string().min(1),
            substitutionAllowed: z.boolean(),
            status: z.enum(['pending', 'partially_dispensed', 'dispensed', 'cancelled']),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export type SyntheticPrescription = z.infer<typeof SyntheticPrescriptionSchema>;

export const SyntheticAccessGrantSchema = z
  .object({
    id: z.string().uuid(),
    patientUid: z.string().min(3),
    doctorUid: z.string().min(3),
    doctorNameAr: z.string().min(2),
    facilityNameAr: z.string().min(2),
    scope: z.enum(['read_only', 'read_write']),
    status: z.enum(['active', 'expired']),
    grantedAt: z.string(),
    expiresAt: z.string(),
  })
  .strict();

export type SyntheticAccessGrant = z.infer<typeof SyntheticAccessGrantSchema>;

export const SyntheticEmergencySessionSchema = z
  .object({
    id: z.string().uuid(),
    paramedicUid: z.string().min(3),
    paramedicNameAr: z.string().min(2),
    patientUid: z.string().min(3),
    patientMrnLast4: z.string().length(4),
    method: z.enum(['face', 'emergency_card_qr', 'manual_search']),
    reasonCode: z.string().min(2),
    incidentRef: z.string().min(2),
    lowConfidence: z.boolean(),
    matchScoreBand: z.enum(['high', 'medium', 'low']),
    startedAt: z.string(),
    expiresAt: z.string(),
    closedAt: z.string().nullable(),
    reviewStatus: z.enum(['pending', 'appropriate', 'inappropriate']),
    reviewNote: z.string().nullable(),
  })
  .strict();

export type SyntheticEmergencySession = z.infer<typeof SyntheticEmergencySessionSchema>;

export const SyntheticAdminSchema = z
  .object({
    uid: z.string().min(3),
    fullNameAr: z.string().min(2),
    fullNameEn: z.string().min(2),
    email: z.string().email(),
    phone: z.string().regex(/^\+20(10|11|12|15)\d{8}$/),
    role: z.literal('admin'),
    isDemoAccount: z.literal(true),
  })
  .strict();

export type SyntheticAdmin = z.infer<typeof SyntheticAdminSchema>;

export const SyntheticClinicSchema = z
  .object({
    id: z.string().min(3),
    name: z.string().min(2),
    nameEn: z.string().min(2),
    type: z.enum(['hospital', 'clinic']),
    governorate: z.string().min(2),
    address: z.string().min(3),
    phone: z.string().min(7),
    licenseNumber: z.string().min(4),
  })
  .strict();

export type SyntheticClinic = z.infer<typeof SyntheticClinicSchema>;

export const ReferenceDataSchema = z
  .object({
    specialties: z.array(
      z.object({ code: z.string(), name_en: z.string(), name_ar: z.string(), sort_order: z.number().int() }).strict(),
    ),
    icd10: z.array(
      z
        .object({
          code: z.string(),
          title_en: z.string(),
          title_ar: z.string(),
          is_chronic_default: z.boolean(),
        })
        .strict(),
    ),
    allergens: z.array(
      z
        .object({
          allergen_type: z.enum(['ingredient', 'drug_class', 'food', 'environmental']),
          code: z.string(),
          name_en: z.string(),
          name_ar: z.string(),
        })
        .strict(),
    ),
    clinics: z.array(SyntheticClinicSchema),
  })
  .strict();

export type ReferenceData = z.infer<typeof ReferenceDataSchema>;
