import { randomUUID } from 'node:crypto';
import type { CreateAllergyRequestSchema, LocalizedText } from '@smarthealth/contracts';
import type { Firestore } from 'firebase-admin/firestore';
import type { z } from 'zod';
import type { AppDeps } from '../../app-deps.js';
import {
  COLLECTIONS,
  type MedicalRecordDoc,
  type PatientDoc,
} from '../../firebase/firestore-types.js';
import { allergenName } from '../../ai/clinical/allergen-names.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad, type FieldAad } from '../../security/crypto/field-cipher.js';

export interface CriticalInfoDto {
  blood_type: {
    value: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'unknown';
    source: 'patient_reported' | 'clinician_confirmed' | 'imported';
    confirmed_at: string | null;
  };
  allergies: Array<{
    id: string;
    allergen_type: 'ingredient' | 'drug_class' | 'food' | 'environmental' | 'other';
    allergen: { code: string; name: LocalizedText } | null;
    free_text: string | null;
    severity: 'mild' | 'moderate' | 'severe' | 'anaphylaxis';
    reaction: string | null;
    source: 'patient_reported' | 'clinician_confirmed' | 'imported';
    recorded_at: string;
  }>;
  chronic_conditions: Array<{
    id: string;
    icd10_code: string | null;
    name: LocalizedText;
    status: 'active' | 'resolved' | 'inactive';
    source: 'patient_reported' | 'clinician_confirmed' | 'imported';
  }>;
  current_medications: Array<{
    drug: { id: string; display: string };
    dose_text: string;
    since: string | null;
    until: string | null;
    source: 'prescription' | 'patient_reported';
  }>;
}

const SEVERITY_RANK: Record<string, number> = {
  anaphylaxis: 0,
  severe: 1,
  moderate: 2,
  mild: 3,
};

/**
 * Decrypt an OPTIONAL free-text field without letting one unreadable record take down the whole
 * critical-info / emergency-card response (both returned 500 when a record had been encrypted with a
 * different KEK, e.g. seeded from a machine whose KEK_K1 differs from the server's). Blood type,
 * allergen codes and severities are not encrypted and are still returned.
 */
export function safeDecrypt(
  deps: Pick<AppDeps, 'fieldCipher'> & Partial<Pick<AppDeps, 'logger'>>,
  ciphertext: string,
  aadValue: FieldAad,
  recordId: string,
  field: string,
): string | null {
  try {
    return deps.fieldCipher.decrypt(ciphertext, aadValue);
  } catch (err) {
    deps.logger?.error(
      { record_id: recordId, field, err: err instanceof Error ? err.message : 'decrypt_failed' },
      'field_decrypt_failed (KEK mismatch or corrupted ciphertext)',
    );
    return null;
  }
}

export async function loadCriticalInfo(
  db: Firestore,
  deps: Pick<AppDeps, 'fieldCipher'> & Partial<Pick<AppDeps, 'logger'>>,
  patientId: string,
): Promise<CriticalInfoDto> {
  const patSnap = await db.collection(COLLECTIONS.patients).doc(patientId).get();
  const pat = patSnap.exists ? (patSnap.data() as PatientDoc) : null;

  const recSnap = await db
    .collection(COLLECTIONS.medicalRecords)
    .where('patient_id', '==', patientId)
    .get();

  const records = recSnap.docs.map((d) => d.data() as MedicalRecordDoc);

  const allergies = records
    .filter((r) => r.kind === 'allergy' && r.status !== 'refuted' && r.status !== 'resolved')
    .sort(
      (a, b) =>
        (SEVERITY_RANK[a.severity ?? 'mild'] ?? 9) - (SEVERITY_RANK[b.severity ?? 'mild'] ?? 9),
    )
    .map((r) => {
      const freeText = r.allergen_free_text_enc
        ? safeDecrypt(
            deps,
            r.allergen_free_text_enc,
            aad('medical_records', 'allergen_free_text_enc', r.id),
            r.id,
            'allergen_free_text_enc',
          )
        : null;
      const reaction = r.reaction_enc
        ? safeDecrypt(
            deps,
            r.reaction_enc,
            aad('medical_records', 'reaction_enc', r.id),
            r.id,
            'reaction_enc',
          )
        : null;
      const code = r.allergen_code ?? null;
      return {
        id: r.id,
        allergen_type: r.allergen_type ?? 'other',
        allergen: code ? { code, name: allergenName(code) } : null,
        free_text: freeText,
        severity: r.severity ?? 'moderate',
        reaction,
        source: r.source,
        recorded_at: r.recorded_at,
      };
    });

  const chronic_conditions = records
    .filter((r) => r.kind === 'condition' && r.is_chronic && r.status === 'active')
    .map((r) => ({
      id: r.id,
      icd10_code: r.icd10_code ?? null,
      name: {
        en: r.condition_name_en ?? r.icd10_code ?? '',
        ar: r.condition_name_ar ?? r.condition_name_en ?? r.icd10_code ?? '',
      },
      status: (r.status === 'resolved' || r.status === 'inactive' ? r.status : 'active') as
        | 'active'
        | 'resolved'
        | 'inactive',
      source: r.source,
    }));

  const today = new Date().toISOString().slice(0, 10);
  const current_medications = records
    .filter(
      (r) =>
        r.kind === 'medication' &&
        r.status === 'active' &&
        (!r.until || r.until >= today) &&
        Boolean(r.drug_id),
    )
    .map((r) => ({
      drug: { id: r.drug_id!, display: r.drug_display ?? 'Medication' },
      dose_text: r.dose_text_enc
        ? (safeDecrypt(
            deps,
            r.dose_text_enc,
            aad('medical_records', 'dose_text_enc', r.id),
            r.id,
            'dose_text_enc',
          ) ?? '')
        : '',
      since: r.since ?? null,
      until: r.until ?? null,
      source: (r.source === 'clinician_confirmed' ? 'prescription' : 'patient_reported') as
        | 'prescription'
        | 'patient_reported',
    }));

  return {
    blood_type: {
      value: pat?.blood_type ?? 'unknown',
      source: pat?.blood_type_source ?? 'patient_reported',
      confirmed_at: pat?.blood_type_confirmed_at ?? null,
    },
    allergies,
    chronic_conditions,
    current_medications,
  };
}

/** The entry a patient already has for this code, if it still counts. */
export async function findActiveRecord(
  db: Firestore,
  patientId: string,
  kind: 'allergy' | 'condition',
  field: 'allergen_code' | 'icd10_code',
  code: string,
): Promise<MedicalRecordDoc | undefined> {
  const snap = await db.collection(COLLECTIONS.medicalRecords).where('patient_id', '==', patientId).get();
  return snap.docs
    .map((d) => d.data() as MedicalRecordDoc)
    .find((r) => r.kind === kind && r[field] === code && r.status === 'active');
}

export type NewAllergy = z.infer<typeof CreateAllergyRequestSchema>;

/** Records an allergy for a patient. Who recorded it decides whether it counts as confirmed. */
export async function recordAllergy(
  deps: AppDeps,
  auth: Parameters<typeof writeAuditLog>[1],
  patientId: string,
  body: NewAllergy,
  source: 'patient_reported' | 'clinician_confirmed',
): Promise<CriticalInfoDto['allergies'][number]> {
  const db = requireDb(deps);
  // The same allergy again updates the entry instead of listing it twice; a patient cannot weaken one
  // that a doctor confirmed.
  const existing = body.allergen_code
    ? await findActiveRecord(db, patientId, 'allergy', 'allergen_code', body.allergen_code)
    : undefined;
  if (existing?.source === 'clinician_confirmed' && source === 'patient_reported') {
    const known = (await loadCriticalInfo(db, deps, patientId)).allergies.find((a) => a.id === existing.id);
    if (known) return known;
  }
  const id = existing?.id ?? randomUUID();
  const nowIso = new Date().toISOString();
  const encrypt = (text: string | null | undefined, column: 'allergen_free_text_enc' | 'reaction_enc') =>
    text ? deps.fieldCipher.encrypt(text, aad('medical_records', column, id)) : null;
  await db.collection(COLLECTIONS.medicalRecords).doc(id).set({
    id,
    patient_id: patientId,
    kind: 'allergy',
    allergen_type: body.allergen_type,
    allergen_code: body.allergen_code,
    allergen_free_text_enc: encrypt(body.free_text, 'allergen_free_text_enc'),
    severity: body.severity,
    reaction_enc: encrypt(body.reaction, 'reaction_enc'),
    status: 'active',
    source,
    recorded_at: nowIso,
    updated_at: nowIso,
  } satisfies MedicalRecordDoc);
  await writeAuditLog(db, auth, {
    action: 'ALLERGY_ADDED',
    resourceType: 'medical_record',
    resourceId: id,
    patientId,
    metadata: { allergen_type: body.allergen_type, severity: body.severity },
  });
  return {
    id,
    allergen_type: body.allergen_type,
    allergen: body.allergen_code ? { code: body.allergen_code, name: allergenName(body.allergen_code) } : null,
    free_text: body.free_text,
    severity: body.severity,
    reaction: body.reaction ?? null,
    source,
    recorded_at: nowIso,
  };
}
