import type { ConsentType } from '@smarthealth/contracts';
import type { Firestore } from 'firebase-admin/firestore';
import { COLLECTIONS, type ConsentDoc, type PatientDoc } from '../firebase/firestore-types.js';
import { AppError } from '../shared/errors.js';
import { isMinorPatient } from '../shared/egyptian-id.js';

/**
 * Health data leaves the server for an outside AI provider only after the patient agreed to exactly
 * that, and never for a minor. Chat and photos are separate consents: identifying details are removed
 * from chat text, but a photo is sent as it is.
 */
export async function requireAiConsent(
  db: Firestore,
  patientId: string,
  type: Extract<ConsentType, 'ai_assistant' | 'ai_vision'>,
): Promise<void> {
  const patient = (await db.collection(COLLECTIONS.patients).doc(patientId).get()).data() as PatientDoc | undefined;
  if (!patient) throw new AppError('RESOURCE_NOT_FOUND');
  if (isMinorPatient(patient.date_of_birth)) throw new AppError('RBAC_FORBIDDEN', { detail: 'minor_account' });
  const consents = await db
    .collection(COLLECTIONS.consents)
    .where('patient_id', '==', patientId)
    .where('type', '==', type)
    .get();
  if (!consents.docs.some((d) => (d.data() as ConsentDoc).granted)) {
    throw new AppError('RBAC_FORBIDDEN', { detail: 'consent_required' });
  }
}
