import type { ConsentType } from '@smarthealth/contracts';
import type { Firestore } from 'firebase-admin/firestore';
import { fresh } from '../firebase/cached-firestore.js';
import { COLLECTIONS, type ConsentDoc, type PatientDoc } from '../firebase/firestore-types.js';
import { AppError } from '../shared/errors.js';
import { isMinorPatient } from '../shared/egyptian-id.js';

type AiConsent = Extract<ConsentType, 'ai_assistant' | 'ai_vision'>;

/**
 * Health data leaves the server for an outside AI provider only after the patient agreed to exactly
 * that, and never for a minor. Chat and photos are separate consents: identifying details are removed
 * from chat text, but a photo is sent as it is.
 */
export async function requireAiConsent(db: Firestore, patientId: string, type: AiConsent): Promise<void> {
  const patient = (await db.collection(COLLECTIONS.patients).doc(patientId).get()).data() as PatientDoc | undefined;
  if (!patient) throw new AppError('RESOURCE_NOT_FOUND');
  if (isMinorPatient(patient.date_of_birth)) throw new AppError('RBAC_FORBIDDEN', { detail: 'minor_account' });
  const consents = await fresh(db)
    .collection(COLLECTIONS.consents)
    .where('patient_id', '==', patientId)
    .where('type', '==', type)
    .get();
  if (!consents.docs.some((d) => (d.data() as ConsentDoc).granted)) {
    throw new AppError('RBAC_FORBIDDEN', { detail: 'consent_required' });
  }
}

/**
 * For features that also work without a provider (a doctor's summary, a prescription explained):
 * false means "answer from the record on this server and send nothing out".
 */
export async function mayUseAiProvider(db: Firestore, patientId: string): Promise<boolean> {
  try {
    await requireAiConsent(db, patientId, 'ai_assistant');
    return true;
  } catch (err) {
    if (err instanceof AppError) return false;
    throw err;
  }
}
