import { RxCodeParamSchema } from '@smarthealth/contracts';
import { Router } from 'express';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type PrescriptionDoc, type PrescriptionItemDoc } from '../../firebase/firestore-types.js';
import { validate } from '../../middleware/validate.js';
import { isSealIntact } from './seal.js';

type Cipher = Pick<AppDeps, 'fieldCipher'>;
const mac = (deps: Cipher, id: string): string => deps.fieldCipher.blindIndex(`rx:${id}`, 'rx_public_check').toString('hex').slice(0, 24);

/** The address in the QR code of a printed prescription. */
export const publicRxUrl = (deps: Cipher & Pick<AppDeps, 'env'>, id: string): string => `${deps.env.PORTAL_URL}/verify-rx/${id}_${mac(deps, id)}`;

/** For anybody who holds the paper: is it real, and may it still be dispensed? Nothing about the patient or the medicines. */
export function publicPrescriptionRoutes(deps: AppDeps): Router {
  const router = Router();
  router.get('/public/prescriptions/:code', validate({ params: RxCodeParamSchema }), async (_req, res, next) => {
    try {
      const { code } = res.locals.validated!.params as { code: string };
      const at = code.lastIndexOf('_');
      const id = code.slice(0, at);
      const db = requireDb(deps);
      const rx = mac(deps, id) === code.slice(at + 1) ? ((await db.collection(COLLECTIONS.prescriptions).doc(id).get()).data() as PrescriptionDoc | undefined) : undefined;
      if (!rx) {
        res.status(200).json({ valid: false, signature_intact: null, rx_number: null, doctor_name: null, specialty: null, licence_number: null, facility: null, issued_at: null, expires_at: null, status: null, medicines: null });
        return;
      }
      const items = (await db.collection(COLLECTIONS.prescriptionItems).where('prescription_id', '==', id).get()).docs.map((d) => d.data() as PrescriptionItemDoc);
      const open = rx.status === 'pending' || rx.status === 'partially_dispensed';
      res.status(200).json({
        valid: true, signature_intact: isSealIntact(deps, rx, items), rx_number: rx.rx_number, doctor_name: rx.prescriber_name, specialty: rx.prescriber_specialty, licence_number: rx.prescriber_license,
        facility: rx.facility_name, issued_at: rx.issued_at, expires_at: rx.expires_at, status: open && rx.expires_at < new Date().toISOString() ? 'expired' : rx.status, medicines: items.length,
      });
    } catch (err) {
      next(err);
    }
  });
  return router;
}
