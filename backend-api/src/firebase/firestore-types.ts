import type { z } from 'zod';
import type {
  ClinicSettings,
  DeliveryArea,
  OrderStatus,
  PaymentStatus,
  PosScope,
  QueueKind,
  StaffPermission,
  VisitType,
  AccountStatus,
  AppointmentStatus,
  DoctorScheduleInput,
  AlertSeverity,
  AllergenType,
  AllergySeverity,
  AppRole,
  BloodType,
  ConditionStatus,
  ConsentType,
  PreferencesDto,
  ContactRelationship,
  DataSource,
  EncounterStatus,
  EncounterType,
  EncounterVisibility,
  FacilityType,
  GrantStatus,
  GrantType,
  LicenseStatus,
  OverrideReasonCodeSchema,
  PrescriptionStatus,
  RxFrequencySchema,
  RxItemStatus,
  Sex,
  VitalKind,
} from '@smarthealth/contracts';

export type OverrideReasonCode = z.infer<typeof OverrideReasonCodeSchema>;
export type RxFrequency = z.infer<typeof RxFrequencySchema>;

export const COLLECTIONS = {
  users: 'users',
  patients: 'patients',
  doctors: 'doctors',
  pharmacists: 'pharmacists',
  paramedics: 'paramedics',
  practitioners: 'practitioners',
  facilities: 'facilities',
  practitionerFacilities: 'practitioner_facilities',
  medicalRecords: 'medical_records',
  encounters: 'encounters',
  prescriptions: 'prescriptions',
  prescriptionItems: 'prescription_items',
  dispensations: 'dispensations',
  biometricTemplates: 'biometric_templates',
  accessGrants: 'access_grants',
  shareCodes: 'share_codes',
  emergencySessions: 'emergency_sessions',
  emergencyContacts: 'emergency_contacts',
  drugReference: 'drug_reference',
  drugInteractions: 'drug_interactions',
  icd10Reference: 'icd10_reference',
  allergensReference: 'allergens_reference',
  specialtiesReference: 'specialties_reference',
  idempotencyKeys: 'idempotency_keys',
  outboxEvents: 'outbox_events',
  notifications: 'notifications',
  pushTokens: 'push_tokens',
  backups: 'backups',
  backupChunks: 'backup_chunks',
  securityFlags: 'security_flags',
  pendingApprovals: 'pending_approvals',
  verifySessions: 'verify_sessions',
  dispenseLeases: 'dispense_leases',
  assistantSessions: 'assistant_sessions',
  aiCache: 'ai_cache',
  aiUsageMetrics: 'ai_usage_metrics',
  devices: 'devices',
  passkeys: 'passkeys',
  consents: 'consents',
  doctorSchedules: 'doctor_schedules',
  appointments: 'appointments',
  bookingLocks: 'booking_locks',
  medicationSchedules: 'medication_schedules',
  doseLogs: 'dose_logs',
  systemLogs: 'system_logs',
  auditMeta: 'audit_meta',
  userProfiles: 'user_profiles',
  userPhotos: 'user_photos',
  staffMembers: 'staff_members',
  clinicSettings: 'clinic_settings',
  clinicLeaves: 'clinic_leaves',
  queueEntries: 'queue_entries',
  formularies: 'formularies',
  payments: 'payments',
  paymentLedger: 'payment_ledger',
  paymentRefs: 'payment_refs',
  paymentProofs: 'payment_proofs',
  paymentKeys: 'payment_keys',
  paymentCredits: 'payment_credits',
  paymentConfig: 'payment_config',
  pharmacySettings: 'pharmacy_settings',
  pharmacyStock: 'pharmacy_stock',
  pharmacyOrders: 'pharmacy_orders',
  pharmacyShifts: 'pharmacy_shifts',
  patientStanding: 'patient_standing',
  posConnections: 'pos_connections',
  posKeys: 'pos_keys',
  posDeliveries: 'pos_deliveries',
  vitals: 'vitals',
  labReports: 'lab_reports',
  labReportParts: 'lab_report_parts',
  signIns: 'sign_ins',
} as const;

export interface UserDoc {
  id: string;
  role: AppRole;
  status: AccountStatus;
  session_epoch: number;
  /** Sign-ins that were ended one by one, by the time of the sign-in (`auth_time`). */
  ended_sign_ins?: number[];
  full_name: string;
  email: string | null;
  /** Legacy plain-text value; new accounts store `phone_enc` only. */
  phone: string | null;
  phone_enc?: string | null;
  preferred_locale: 'ar' | 'en';
  preferences?: PreferencesDto;
  created_at: string;
  updated_at: string;
}

/** WebAuthn credential. The id is the credential id; only the public key is ever known here. */
export interface PasskeyDoc {
  id: string;
  user_id: string;
  public_key_b64: string;
  counter: number;
  transports: string[];
  label: string;
  created_at: string;
  last_used_at: string | null;
}

export interface PractitionerDoc {
  id: string;
  practitioner_type: 'doctor' | 'pharmacist' | 'paramedic';
  license_number: string;
  license_authority: string | null;
  license_status: LicenseStatus;
  license_expires_at: string;
  license_status_changed_at: string | null;
  specialty_code: string | null;
  facility_ids: string[];
  active_facility_id: string | null;
  created_at: string;
}

export interface PatientDoc {
  id: string;
  mrn: string;
  mrn_last4: string;
  id_document_type: 'national_id' | 'passport';
  id_document_blind_index: string;
  id_document_number_enc: string;
  date_of_birth: string;
  sex: Sex;
  blood_type: BloodType;
  blood_type_source: DataSource;
  blood_type_confirmed_at: string | null;
  created_at: string;
}

export interface MedicalRecordDoc {
  id: string;
  patient_id: string;
  kind: 'allergy' | 'condition' | 'medication';
  allergen_type?: AllergenType | null;
  allergen_code?: string | null;
  allergen_free_text_enc?: string | null;
  severity?: AllergySeverity | null;
  reaction_enc?: string | null;
  icd10_code?: string | null;
  condition_name_ar?: string | null;
  condition_name_en?: string | null;
  is_chronic?: boolean;
  status?: ConditionStatus | 'refuted' | 'active';
  onset_year?: number | null;
  source: DataSource;
  drug_id?: string | null;
  drug_display?: string | null;
  dose_text_enc?: string | null;
  since?: string | null;
  until?: string | null;
  visibility?: EncounterVisibility;
  recorded_at: string;
  updated_at: string;
}

export interface EncounterDiagnosisDoc {
  id: string;
  icd10_code: string;
  name_ar: string;
  name_en: string;
  is_primary: boolean;
  clinical_notes_enc: string | null;
  condition_id: string | null;
  created_at: string;
}

export interface EncounterAddendumDoc {
  id: string;
  author_id: string;
  author_name: string;
  text_enc: string;
  created_at: string;
}

export interface EncounterDoc {
  id: string;
  patient_id: string;
  doctor_id: string;
  doctor_name: string;
  doctor_specialty_code: string | null;
  facility_id: string;
  facility_name: string;
  encounter_type: EncounterType;
  status: EncounterStatus | 'entered_in_error';
  visibility: EncounterVisibility;
  chief_complaint_enc: string | null;
  notes_internal_enc: string | null;
  patient_summary_enc: string | null;
  diagnoses: EncounterDiagnosisDoc[];
  addenda: EncounterAddendumDoc[];
  prescription_ids: string[];
  started_at: string;
  ended_at: string | null;
  version: number;
}

export interface PrescriptionAlertSnapshot {
  alert_key: string;
  type: 'drug_drug' | 'drug_allergy' | 'duplicate_therapy' | 'drug_condition';
  severity: AlertSeverity;
  overridden: boolean;
  reason_code: OverrideReasonCode | null;
  justification_enc: string | null;
}

export interface PrescriptionDoc {
  id: string;
  rx_number: string;
  patient_id: string;
  patient_mrn: string;
  patient_name: string;
  patient_age: number;
  patient_sex: Sex;
  doctor_id: string;
  prescriber_name: string;
  prescriber_license: string;
  prescriber_specialty: string | null;
  facility_id: string;
  facility_name: string;
  encounter_id: string;
  status: PrescriptionStatus;
  issued_at: string;
  expires_at: string;
  paper_code_hash: string;
  signature_alg: 'EdDSA';
  signature_kid: string;
  signature_b64: string;
  safety_check_bypassed: boolean;
  alerts_summary: PrescriptionAlertSnapshot[];
  notes_to_pharmacist_enc: string | null;
  version: number;
  cancelled_reason_code: string | null;
  cancelled_at: string | null;
}

export interface PrescriptionItemDoc {
  id: string;
  prescription_id: string;
  patient_id: string;
  drug_id: string;
  drug_brand_name: string;
  drug_generic_name: string;
  drug_strength: string;
  drug_dosage_form: string;
  drug_is_controlled: boolean;
  dose: string;
  route: string;
  frequency: RxFrequency;
  frequency_interval_hours: number | null;
  duration_days: number;
  quantity_prescribed: number;
  quantity_dispensed: number;
  quantity_unit: string;
  instructions_enc: string | null;
  substitution_allowed: boolean;
  status: RxItemStatus;
}

export interface DispensationDoc {
  id: string;
  prescription_id: string;
  rx_number: string;
  patient_id: string;
  pharmacy_id: string;
  pharmacy_name: string;
  pharmacist_id: string;
  dispensed_at: string;
  counselling_given: boolean;
  notes_enc: string | null;
  items: Array<{
    prescription_item_id: string;
    quantity: number;
    substituted_drug_id: string | null;
    batch_number?: string | null;
    expiry_date?: string | null;
  }>;
  /** Set when this dispensing belongs to an order that is delivered or collected. */
  order_id?: string | null;
  /** The medicines came back (refused or cancelled order), so the patient can have them dispensed again. */
  reversed_at?: string | null;
  reversal_reason?: string | null;
}

export interface BiometricTemplateDoc {
  id: string;
  patient_id: string;
  status: 'active' | 'deleted';
  key_version: number;
  /** Absent on templates from before the real face model; those never match. */
  model_version?: string;
  quality_score?: number;
  transformed_vector: number[];
  enrolled_at: string;
  deleted_at: string | null;
}

export interface AccessGrantDoc {
  id: string;
  patient_id: string;
  doctor_id: string;
  doctor_name: string;
  facility_name: string | null;
  grant_type: GrantType;
  scope: 'read_only' | 'read_write';
  status: GrantStatus;
  granted_at: string;
  expires_at: string;
}

export interface ShareCodeDoc {
  id: string;
  patient_id: string;
  mrn: string;
  code_hmac: string;
  grant_duration_days: number;
  scope: 'read_only' | 'read_write';
  expires_at: string;
  redeemed_at: string | null;
  redeemed_by_doctor_id: string | null;
  created_at: string;
}

export interface EmergencySessionDoc {
  id: string;
  paramedic_id: string;
  paramedic_name: string;
  patient_id: string;
  patient_mrn_last4: string | null;
  method: 'face' | 'emergency_card_qr' | 'manual_search';
  reason_code: string;
  incident_ref: string | null;
  low_confidence: boolean;
  match_score_band: string;
  started_at: string;
  expires_at: string;
  closed_at: string | null;
  review_status: 'pending' | 'appropriate' | 'inappropriate';
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export interface EmergencyContactDoc {
  id: string;
  patient_id: string;
  full_name_enc: string;
  relationship: ContactRelationship;
  phone_enc: string;
  priority: number;
  share_with_emergency: boolean;
  updated_at: string;
}

export interface DrugReferenceDoc {
  id: string;
  brand_name: string;
  generic_name: string;
  active_ingredient: string;
  strength: string;
  dosage_form: string;
  base_unit: string;
  atc_code: string | null;
  is_controlled: boolean;
  is_active: boolean;
}

export interface DrugInteractionDoc {
  id: string;
  ingredient_a: string;
  ingredient_b: string;
  severity: AlertSeverity;
  summary_ar: string;
  summary_en: string;
  management_ar: string;
  management_en: string;
  source: string;
}

/** One line of a user's inbox. The text comes from the notification catalog, so nothing private is stored. */
export interface NotificationDoc {
  id: string;
  user_id: string;
  template: string;
  read_at: string | null;
  created_at: string;
}

/** The document id is the SHA-256 of the token, so one browser can belong to one user only. */
export interface PushTokenDoc {
  id: string;
  user_id: string;
  token: string;
  platform: 'web' | 'android' | 'ios';
  /** Firebase address of a phone linked through OneSignal, for when OneSignal does not answer. */
  fallback?: string | null;
  /** Medicine alarms the app planned on the device: see `RegisterPushTokenRequestSchema`. */
  own_reminders?: { at: string; until: string } | null;
  /** The sign-in this device was linked with, so that ending it also ends its messages. */
  auth_time?: number | null;
  /** The role whose campaign group this device is in; see `push-topics.ts`. */
  topic_role?: string | null;
  updated_at: string;
}

/** The numbers are encrypted; only the kind and the time are readable, for the query. */
export interface VitalDoc {
  id: string;
  patient_id: string;
  kind: VitalKind;
  at: string;
  data_enc: string;
}

/** A lab report. The file is cut into encrypted parts, because a document holds 1 MiB at most. */
export interface LabReportDoc {
  id: string;
  patient_id: string;
  date: string;
  type: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  size: number;
  parts: number;
  title_enc: string;
  explanation_enc: string | null;
  created_at: string;
}

export interface SignInDoc {
  id: string;
  user_id: string;
  auth_time: number;
  device: string;
  client: 'web' | 'app';
  last_seen_at: string;
}

export interface SystemLogDoc {
  id: string;
  seq: number;
  occurred_at: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  patient_id: string | null;
  patient_mrn_last4: string | null;
  outcome: 'success' | 'denied' | 'error';
  reason: string | null;
  request_id: string | null;
  ip: string | null;
  user_agent: string | null;
  metadata: Record<string, unknown>;
  prev_hash: string;
  /** Hash input version; absent on entries written before v2. */
  hash_v?: 2;
  entry_hash: string;
}

/** Document id = the doctor's user id. Name, specialty and facility are copied so search is one query. */
export interface DoctorScheduleDoc extends DoctorScheduleInput {
  id: string;
  doctor_name: string;
  specialty_code: string | null;
  facility_name: string;
  facility_address: string | null;
  governorate: string | null;
  updated_at: string;
}

export interface AppointmentDoc {
  id: string;
  patient_id: string;
  patient_name: string;
  doctor_id: string;
  doctor_name: string;
  specialty_code: string | null;
  facility_id: string;
  facility_name: string;
  facility_address: string | null;
  fee_egp: number;
  /** Cairo calendar day of `starts_at`. */
  date: string;
  starts_at: string;
  ends_at: string;
  /** When to send the reminder; null once it has been sent. */
  reminder_at: string | null;
  status: AppointmentStatus;
  reason_enc: string | null;
  share_record: boolean;
  /** Order of arrival, given at check-in. */
  queue_number: number | null;
  cancelled_by: 'patient' | 'doctor' | null;
  // Since 1.4.0; missing on older bookings.
  visit_type?: VisitType;
  /** The clinic made this a follow-up itself, so the rules for patients do not apply when it is moved. */
  follow_up_granted?: boolean;
  payment_id?: string | null;
  payment_status?: PaymentStatus | null;
  /** The clinic closed this day, and the patient has to choose another time. */
  must_move?: boolean;
  priority_reason?: string | null;
  /** Place among the people who wait; smaller is earlier. The queue number when nobody moved them. */
  queue_order?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

/** Somebody at the clinic without a booking in the app: a walk-in patient or a medical representative. */
export interface QueueEntryDoc {
  id: string;
  doctor_id: string;
  date: string;
  kind: QueueKind;
  name_enc: string;
  phone_enc: string | null;
  company: string | null;
  product: string | null;
  fee_egp: number;
  starts_at: string | null;
  ends_at: string | null;
  status: AppointmentStatus;
  queue_number: number;
  queue_order: number | null;
  priority_reason: string | null;
  payment_id: string | null;
  payment_status: PaymentStatus | null;
  started_at: string | null;
  completed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** Document id = the doctor's user id. Clinics without one use the defaults of `clinic/settings.ts`. */
export interface ClinicSettingsDoc extends ClinicSettings {
  id: string;
  updated_at: string;
}

export interface ClinicLeaveDoc {
  id: string;
  doctor_id: string;
  date_from: string;
  date_to: string;
  part: 'full' | 'morning' | 'evening' | 'emergency';
  /** Cairo time from which an emergency closure counts. */
  from_time: string | null;
  reason: string | null;
  active: boolean;
  created_by: string;
  created_by_role: string;
  created_at: string;
}

/** Document id = the user. Numbers, addresses and other people are encrypted. */
export interface UserProfileDoc {
  id: string;
  full_name_ar: string | null;
  full_name_en: string | null;
  /** Staff only; the number of a patient belongs to the medical file. */
  national_id_enc: string | null;
  national_id_last4: string | null;
  phone_secondary_enc: string | null;
  backup_contact_enc: string | null;
  address_enc: string | null;
  refund_ipa_enc: string | null;
  photo_version: string | null;
  updated_at: string;
}

/** Document id = the user id of the employee. The licence of the employer covers this person. */
export interface StaffMemberDoc {
  id: string;
  role: 'secretary' | 'pharmacy_staff';
  /** The doctor's user id, or the id of the pharmacy. */
  employer_id: string;
  facility_id: string | null;
  full_name: string;
  email: string | null;
  active: boolean;
  permissions: StaffPermission[];
  license_number: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** Document id = the pharmacy. */
export interface PharmacySettingsDoc {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  license_number: string | null;
  accepting_orders: boolean;
  delivery: boolean;
  pickup: boolean;
  instapay_ipa: string | null;
  instapay_phone: string | null;
  /** Since 1.5.0. */
  instapay_link?: string | null;
  always_open: boolean;
  hours: Array<{ weekday: number; start: string; end: string }>;
  governorate: string;
  district: string | null;
  geo: { lat: number; lng: number } | null;
  areas: DeliveryArea[];
  updated_at: string;
}

/** Document id = `{pharmacy}_{drug}`. Quantities are packs. */
export interface StockDoc {
  id: string;
  pharmacy_id: string;
  drug_id: string;
  batches: Array<{ batch: string; expires: string; quantity: number }>;
  /** Promised to orders that are not packed yet. */
  reserved: number;
  low_at: number;
  /** Null: the price of the catalogue. */
  sell_price_pt: number | null;
  cost_price_pt: number | null;
  updated_at: string;
}

export interface OrderItemDoc {
  key: string;
  drug_id: string;
  prescription_id: string | null;
  prescription_item_id: string | null;
  rx_number: string | null;
  name: string;
  name_ar: string;
  strength: string;
  quantity: number;
  packed: number | null;
  /** What was taken from the shelf, so that it can go back to the same batch. */
  taken: Array<{ batch: string; expires: string; quantity: number }>;
  unit_price_pt: number;
  requires_prescription: boolean;
  is_controlled: boolean;
  needs_approval: boolean;
  substitute: { drug_id: string; name: string; name_ar: string; unit_price_pt: number; approved: boolean | null } | null;
}

export interface OrderDoc {
  id: string;
  number: string;
  patient_id: string;
  patient_name: string;
  pharmacy_id: string;
  pharmacy_name: string;
  pharmacy_phone: string | null;
  status: OrderStatus;
  /** False as soon as nothing will happen with it any more. */
  open: boolean;
  fulfilment: 'delivery' | 'pickup';
  district: string | null;
  items: OrderItemDoc[];
  subtotal_pt: number;
  delivery_fee_pt: number;
  payment_id: string | null;
  payment_status: PaymentStatus | null;
  /** Address, phone numbers and note, encrypted. */
  delivery_enc: string | null;
  note_enc: string | null;
  courier: { name: string; phone: string | null } | null;
  eta: string | null;
  attempts: number;
  next_attempt_at: string | null;
  timeline: Array<{ status: string; at: string; by: string; note: string | null }>;
  signature_ok: boolean | null;
  partial_dispensed: boolean;
  dispensation_ids: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ShiftDoc {
  id: string;
  pharmacy_id: string;
  date: string;
  name: 'morning' | 'evening' | 'night';
  staff_id: string;
  staff_name: string;
  status: 'planned' | 'open' | 'closed';
  started_at: string | null;
  ended_at: string | null;
  opening_pt: number;
  cash_in_pt: number;
  instapay_in_pt: number;
  counted_pt: number | null;
  notes: string;
}

/** Document id = the pharmacy. */
export interface PosConnectionDoc {
  id: string;
  enabled: boolean;
  scopes: PosScope[];
  webhook_url: string | null;
  secret_enc: string | null;
  last_seen_at: string | null;
  updated_at: string;
}
/** Only a hash of the key is kept. Document id = the public part of the key. */
export interface PosKeyDoc {
  id: string;
  pharmacy_id: string;
  label: string;
  hash: string;
  scopes: PosScope[];
  created_by: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}
export interface PosDeliveryDoc {
  id: string;
  pharmacy_id: string;
  event: string;
  body: string;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  http_status: number | null;
  next_at: string;
  at: string;
}

/** Document id = the patient. Counts refused deliveries and locks the cart while an order is placed. */
export interface PatientStandingDoc {
  id: string;
  cod_refusals: number;
  updated_at: string;
}

export interface MedicationScheduleDoc {
  id: string;
  patient_id: string;
  name_enc: string;
  dose_enc: string;
  /** `HH:MM`, Cairo clock, sorted. */
  times: string[];
  every_days: 1 | 7;
  start_date: string;
  end_date: string | null;
  starts_at: string;
  /** Exact end of a prescribed course; null for schedules the patient made. */
  ends_at: string | null;
  active: boolean;
  /** Next reminder, null when none is left. */
  next_due_at: string | null;
  /** Missing on schedules from before 1.3.0, which all reminded. */
  remind?: boolean;
  snooze_minutes?: number;
  snoozed?: { due_at: string; until: string } | null;
  prescription_item_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DoseLogDoc {
  id: string;
  patient_id: string;
  schedule_id: string;
  date: string;
  due_at: string;
  status: 'taken' | 'skipped';
  recorded_at: string;
}

export interface ConsentDoc {
  id: string;
  patient_id: string;
  type: ConsentType;
  version: string;
  granted: boolean;
  recorded_at: string;
}

export interface FacilityDoc {
  id: string;
  name: string;
  governorate?: string | null;
  geo?: { lat: number; lng: number } | null;
  type: FacilityType;
  address: string | null;
  phone: string | null;
  license_number: string | null;
  is_active: boolean;
  created_at: string;
}
