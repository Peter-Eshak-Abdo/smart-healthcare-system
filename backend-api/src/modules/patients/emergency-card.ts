import type { LocalizedText } from '@smarthealth/contracts';
import type { Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { COLLECTIONS, type EmergencyContactDoc, type PatientDoc, type UserDoc } from '../../firebase/firestore-types.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { AppError } from '../../shared/errors.js';
import { loadCriticalInfo, safeDecrypt } from './shared.js';

export interface CardSnapshot {
  full_name: string;
  national_id: string | null;
  mrn: string;
  blood_type: string;
  allergies: Array<{ name: LocalizedText; severity: string }>;
  conditions: LocalizedText[];
  medications: string[];
  contacts: Array<{ name: string; phone: string }>;
  updated_at: string;
}

/** Everything a helper needs on the patient's card. One unreadable record never hides the rest. */
export async function loadCardSnapshot(db: Firestore, deps: AppDeps, patientId: string): Promise<CardSnapshot> {
  const [patSnap, userSnap, contactSnap, crit] = await Promise.all([
    db.collection(COLLECTIONS.patients).doc(patientId).get(),
    db.collection(COLLECTIONS.users).doc(patientId).get(),
    db.collection(COLLECTIONS.emergencyContacts).where('patient_id', '==', patientId).get(),
    loadCriticalInfo(db, deps, patientId),
  ]);
  if (!patSnap.exists || !userSnap.exists) throw new AppError('RESOURCE_NOT_FOUND');
  const pat = patSnap.data() as PatientDoc;
  const contacts = contactSnap.docs
    .map((d) => d.data() as EmergencyContactDoc)
    .filter((c) => c.share_with_emergency)
    .sort((a, b) => a.priority - b.priority)
    .map((c) => ({
      name: safeDecrypt(deps, c.full_name_enc, aad('emergency_contacts', 'full_name_enc', c.id), c.id, 'full_name_enc') ?? '',
      phone: safeDecrypt(deps, c.phone_enc, aad('emergency_contacts', 'phone_enc', c.id), c.id, 'phone_enc') ?? '',
    }))
    .filter((c) => c.phone !== '');
  const number =
    pat.id_document_type === 'national_id' && pat.id_document_number_enc
      ? safeDecrypt(deps, pat.id_document_number_enc, aad('patients', 'id_document_number_enc', patientId), patientId, 'id_document_number_enc')
      : null;
  return {
    full_name: (userSnap.data() as UserDoc).full_name,
    national_id: number,
    mrn: pat.mrn,
    blood_type: crit.blood_type.value,
    allergies: crit.allergies.map((a) => ({
      name: a.allergen?.name ?? { ar: a.free_text ?? '', en: a.free_text ?? '' },
      severity: a.severity,
    })),
    conditions: crit.chronic_conditions.map((c) => c.name),
    medications: crit.current_medications.map((m) => m.drug.display),
    contacts,
    updated_at: new Date().toISOString(),
  };
}

/** More than this makes the dots of the QR code too small for an ordinary phone. */
const QR_BYTES = 620;
const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

/**
 * The card as plain text for a QR code: any phone camera shows it, without internet and without our app.
 * What can kill comes first, so that a long record loses its least important end. Anybody can read this code, so the
 * National ID stays out of it.
 */
export function offlineText(card: CardSnapshot): string {
  const list = (items: string[]) => (items.length === 0 ? '-' : items.join(', '));
  const lines = [
    'EMERGENCY MEDICAL CARD | كارت طوارئ',
    card.full_name,
    `BLOOD فصيلة: ${card.blood_type}`,
    `ALLERGIES حساسية: ${list(card.allergies.map((a) => (a.severity === 'severe' || a.severity === 'anaphylaxis' ? `${a.name.en} (!)` : a.name.en)))}`,
    ...(card.contacts[0] ? [`CALL اتصل: ${card.contacts[0].name} ${card.contacts[0].phone}`] : []),
    `CONDITIONS أمراض: ${list(card.conditions.map((c) => c.en))}`,
    `MEDICINES أدوية: ${list(card.medications)}`,
    `SmartHealth ${card.updated_at.slice(0, 10)}`,
  ];
  let text = '';
  for (const line of lines) {
    const room = QR_BYTES - bytes(text) - 1;
    if (bytes(line) <= room) {
      text += `${text ? '\n' : ''}${line}`;
      continue;
    }
    let cut = '';
    for (const ch of line) {
      if (bytes(cut) + bytes(ch) > room - 3) break;
      cut += ch;
    }
    if (cut.length > 20) text += `\n${cut}…`;
    break;
  }
  return text;
}
