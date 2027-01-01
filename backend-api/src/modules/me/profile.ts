import { DoctorIdParamSchema, parseEgyptianNationalId, ProfileInputSchema, PutPhotoRequestSchema, type PostalAddress, type ProfileResponse } from '@smarthealth/contracts';
import { Router } from 'express';
import { createHash } from 'node:crypto';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type DoctorScheduleDoc, type PatientDoc, type UserDoc, type UserProfileDoc } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { AppError } from '../../shared/errors.js';

type Backup = NonNullable<ProfileResponse['backup_contact']>;
interface Input {
  full_name_ar?: string | null;
  full_name_en?: string | null;
  national_id?: string;
  phone?: string | null;
  phone_secondary?: string | null;
  backup_contact?: Backup | null;
  address?: PostalAddress | null;
  refund_ipa?: string | null;
}

const mask = (last4: string): string => `••••••••••${last4}`;

/** The same profile for every role. */
export function profileRoutes(deps: AppDeps): Router {
  const router = Router();
  const cipher = deps.fieldCipher;
  const at = (id: string, column: string) => aad('user_profiles', column, id);
  const open = (id: string, column: string, v: string | null | undefined) => (v ? cipher.decrypt(v, at(id, column)) : null);
  const seal = (id: string, column: string, v: string | null) => (v === null ? null : cipher.encrypt(v, at(id, column)));
  const empty = (id: string): UserProfileDoc => ({
    id, full_name_ar: null, full_name_en: null, national_id_enc: null, national_id_last4: null, phone_secondary_enc: null, backup_contact_enc: null, address_enc: null, refund_ipa_enc: null, photo_version: null, updated_at: '',
  });

  async function read(auth: AuthLocals): Promise<ProfileResponse> {
    const db = requireDb(deps);
    const id = auth.userId;
    const [u, p, patient] = await Promise.all([
      db.collection(COLLECTIONS.users).doc(id).get(),
      db.collection(COLLECTIONS.userProfiles).doc(id).get(),
      auth.role === 'patient' ? db.collection(COLLECTIONS.patients).doc(id).get() : null,
    ]);
    const user = u.data() as UserDoc | undefined;
    if (!user) throw new AppError('RESOURCE_NOT_FOUND', { detail: 'profile_not_found' });
    const doc = (p.data() as UserProfileDoc | undefined) ?? empty(id);
    const file = patient?.data() as PatientDoc | undefined;
    const last4 = file?.id_document_number_enc ? cipher.decrypt(file.id_document_number_enc, aad('patients', 'id_document_number_enc', id)).slice(-4) : doc.national_id_last4;
    const arabic = /[\u0600-\u06FF]/.test(user.full_name);
    const backup = open(id, 'backup_contact_enc', doc.backup_contact_enc);
    const address = open(id, 'address_enc', doc.address_enc);
    const out: Omit<ProfileResponse, 'completeness'> = {
      id, full_name: user.full_name, full_name_ar: doc.full_name_ar ?? (arabic ? user.full_name : null), full_name_en: doc.full_name_en ?? (arabic ? null : user.full_name), national_id_masked: last4 ? mask(last4) : null,
      phone: user.phone_enc ? cipher.decrypt(user.phone_enc, aad('users', 'phone_enc', id)) : user.phone, phone_secondary: open(id, 'phone_secondary_enc', doc.phone_secondary_enc),
      backup_contact: backup ? (JSON.parse(backup) as Backup) : null, address: address ? (JSON.parse(address) as NonNullable<ProfileResponse['address']>) : null, refund_ipa: open(id, 'refund_ipa_enc', doc.refund_ipa_enc),
      has_photo: doc.photo_version !== null, photo_version: doc.photo_version, updated_at: doc.updated_at || null,
    };
    const useful = [out.full_name_ar, out.full_name_en, out.national_id_masked, out.phone, out.backup_contact, out.address, out.has_photo || null, ...(auth.role === 'patient' ? [out.refund_ipa] : [])];
    return { ...out, completeness: Math.round((useful.filter(Boolean).length / useful.length) * 100) };
  }

  router.get('/me/profile', async (_req, res, next) => {
    try {
      res.status(200).json(await read(res.locals.auth!));
    } catch (err) {
      next(err);
    }
  });

  router.put('/me/profile', validate({ body: ProfileInputSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = auth.userId;
      const body = res.locals.validated!.body as Input;
      const db = requireDb(deps);
      const patch: Partial<UserProfileDoc> = { updated_at: new Date().toISOString() };
      if (body.full_name_ar !== undefined) patch.full_name_ar = body.full_name_ar;
      if (body.full_name_en !== undefined) patch.full_name_en = body.full_name_en;
      if (body.national_id !== undefined) {
        // It decides which medical file this is, so a patient cannot change it after registration.
        if (auth.role === 'patient') throw new AppError('VALIDATION_FAILED', { detail: 'national_id_fixed', errors: [{ path: 'national_id', code: 'custom', message: 'national_id_fixed' }] });
        const parsed = parseEgyptianNationalId(body.national_id);
        if (!parsed.ok) throw new AppError('VALIDATION_FAILED', { detail: 'invalid_national_id', errors: [{ path: 'national_id', code: 'custom', message: parsed.error }] });
        patch.national_id_enc = seal(id, 'national_id_enc', parsed.value);
        patch.national_id_last4 = parsed.value.slice(-4);
      }
      if (body.phone_secondary !== undefined) patch.phone_secondary_enc = seal(id, 'phone_secondary_enc', body.phone_secondary);
      if (body.backup_contact !== undefined) patch.backup_contact_enc = seal(id, 'backup_contact_enc', body.backup_contact ? JSON.stringify(body.backup_contact) : null);
      if (body.address !== undefined) patch.address_enc = seal(id, 'address_enc', body.address ? JSON.stringify(body.address) : null);
      if (body.refund_ipa !== undefined) patch.refund_ipa_enc = seal(id, 'refund_ipa_enc', body.refund_ipa);

      const ref = db.collection(COLLECTIONS.userProfiles).doc(id);
      await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data() as UserProfileDoc | undefined;
        tx.set(ref, { ...(old ?? empty(id)), ...patch });
        if (body.phone !== undefined) tx.update(db.collection(COLLECTIONS.users).doc(id), { phone: null, phone_enc: body.phone === null ? null : cipher.encrypt(body.phone, aad('users', 'phone_enc', id)) });
      });
      await writeAuditLog(db, auth, { action: 'PROFILE_UPDATED', resourceType: 'profile', resourceId: id, metadata: { fields: Object.keys(body) } });
      res.status(200).json(await read(auth));
    } catch (err) {
      next(err);
    }
  });

  const photoAad = (id: string) => aad('user_photos', 'image_enc', id);
  async function photoOf(id: string): Promise<string | null> {
    const doc = (await requireDb(deps).collection(COLLECTIONS.userPhotos).doc(id).get()).data() as { image_enc: string } | undefined;
    return doc ? cipher.decrypt(doc.image_enc, photoAad(id)) : null;
  }
  async function setPhoto(id: string, image: string | null): Promise<void> {
    const db = requireDb(deps);
    const version = image ? createHash('sha256').update(image).digest('hex').slice(0, 12) : null;
    await db.runTransaction(async (tx) => {
      const ref = db.collection(COLLECTIONS.userProfiles).doc(id);
      const old = (await tx.get(ref)).data() as UserProfileDoc | undefined;
      const photo = db.collection(COLLECTIONS.userPhotos).doc(id);
      if (image) tx.set(photo, { id, image_enc: cipher.encrypt(image, photoAad(id)) });
      else tx.delete(photo);
      tx.set(ref, { ...(old ?? empty(id)), photo_version: version, updated_at: new Date().toISOString() });
    });
  }

  router.get('/me/photo', async (_req, res, next) => {
    try {
      res.status(200).json({ image: await photoOf(res.locals.auth!.userId) });
    } catch (err) {
      next(err);
    }
  });
  router.put('/me/photo', validate({ body: PutPhotoRequestSchema }), async (_req, res, next) => {
    try {
      const { image } = res.locals.validated!.body as { image: string };
      await setPhoto(res.locals.auth!.userId, image);
      res.status(200).json({ image });
    } catch (err) {
      next(err);
    }
  });
  router.delete('/me/photo', async (_req, res, next) => {
    try {
      await setPhoto(res.locals.auth!.userId, null);
      res.status(200).json({ image: null });
    } catch (err) {
      next(err);
    }
  });
  /** Only doctors who take bookings: patients choose them here. Nobody else's photo can be asked for. */
  router.get('/doctors/:doctorId/photo', requirePermission('appointment:manage:self'), validate({ params: DoctorIdParamSchema }), async (_req, res, next) => {
    try {
      const { doctorId } = res.locals.validated!.params as { doctorId: string };
      const s = (await requireDb(deps).collection(COLLECTIONS.doctorSchedules).doc(doctorId).get()).data() as DoctorScheduleDoc | undefined;
      if (!s?.accepting_bookings) throw new AppError('RESOURCE_NOT_FOUND');
      res.status(200).json({ image: await photoOf(doctorId) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
