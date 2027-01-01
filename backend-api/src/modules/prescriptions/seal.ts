import type { AppDeps } from '../../app-deps.js';
import type { PrescriptionDoc, PrescriptionItemDoc } from '../../firebase/firestore-types.js';
import { buildCanonicalRxPayload } from './signing.js';

/** True when the prescription is exactly what the doctor signed (Ed25519). `items` must be all of its lines. */
export function isSealIntact(deps: Pick<AppDeps, 'signer'>, rx: PrescriptionDoc, items: readonly PrescriptionItemDoc[]): boolean {
  const canonical = buildCanonicalRxPayload(
    { id: rx.id, rx_number: rx.rx_number, patient_id: rx.patient_id, doctor_id: rx.doctor_id, facility_id: rx.facility_id, issued_at: rx.issued_at, expires_at: rx.expires_at },
    items.map((i) => ({
      id: i.id,
      drug_id: i.drug_id,
      dose: i.dose,
      route: i.route,
      frequency: i.frequency,
      frequency_interval_hours: i.frequency_interval_hours,
      duration_days: i.duration_days,
      quantity: i.quantity_prescribed,
      quantity_unit: i.quantity_unit,
      substitution_allowed: i.substitution_allowed,
    })),
    rx.prescriber_license,
  );
  return deps.signer.verifyRx(canonical, Buffer.from(rx.signature_b64, 'base64'), rx.signature_kid);
}
