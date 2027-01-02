import {
  AddLabReportFormSchema, AddVitalRequestSchema, DoctorLabFileParamSchema, ExplainLabReportRequestSchema, LabReportIdParamSchema, PatientIdParamSchema, VitalIdParamSchema, VitalsQuerySchema,
  type AddVitalRequest, type LabReportDto, type VitalDto,
} from '@smarthealth/contracts';
import { Router, type RequestHandler } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { requireAiConsent } from '../../ai/consent.js';
import { consumeAiQuota } from '../../ai/quota-guard.js';
import { analyzeLabReportImage, sniffImageMime } from '../../ai/vision/vision-engines.js';
import type { AppDeps } from '../../app-deps.js';
import { requireDb, requireDoctorGrant } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type LabReportDoc, type PatientDoc, type VitalDoc } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { levelOf } from './levels.js';

const MAX_FILE = 3 * 1024 * 1024;
/** One part of a file as it is before encryption. Encrypted and in base64 twice it stays under 1 MiB. */
const PART = 400 * 1024;
const MOST_REPORTS = 40;
const MOST_VITALS_A_DAY = 60;
const DAY_MS = 86_400_000;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE, files: 1, fields: 4, fieldSize: 400 } }).single('file');
const oneFile: RequestHandler = (req, res, next) =>
  upload(req, res, (err: unknown) => next(err ? new AppError('VALIDATION_FAILED', { statusOverride: 413, detail: 'file_exceeds_3mb_limit', cause: err }) : undefined));

/** From the first bytes of the file; what the browser says about it is not believed. */
function typeOf(buf: Buffer): LabReportDoc['type'] {
  const type = buf.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : sniffImageMime(buf);
  if (!type) throw new AppError('VALIDATION_FAILED', { detail: 'unsupported_file_type' });
  return type;
}

/** Measurements at home and lab reports: the patient writes them, and a doctor with access reads them. */
export function recordRoutes(deps: AppDeps): Router {
  const router = Router();
  const { encrypt, decrypt } = deps.fieldCipher;
  const mine = requirePermission('patient_record:read:self');
  const granted = requirePermission('patient_record:read:granted');

  async function isAdult(db: Firestore, patientId: string): Promise<boolean> {
    const dob = ((await db.collection(COLLECTIONS.patients).doc(patientId).get()).data() as PatientDoc | undefined)?.date_of_birth;
    return !dob || Number(cairoDate().replaceAll('-', '')) - Number(dob.slice(0, 10).replaceAll('-', '')) >= 180_000;
  }
  const vitalDto = (v: VitalDoc, adult: boolean): VitalDto => {
    const saved = JSON.parse(decrypt(v.data_enc, aad('vitals', 'data_enc', v.id))) as Pick<VitalDto, 'value' | 'value2' | 'sugar_time' | 'note'>;
    return { id: v.id, kind: v.kind, at: v.at, ...saved, level: levelOf({ kind: v.kind, ...saved }, adult) };
  };
  async function vitalsOf(patientId: string, days: number) {
    const db = requireDb(deps);
    const since = new Date(Date.now() - days * DAY_MS).toISOString();
    const [adult, snap] = await Promise.all([
      isAdult(db, patientId),
      db.collection(COLLECTIONS.vitals).where('patient_id', '==', patientId).where('at', '>=', since).orderBy('at', 'desc').limit(500).get(),
    ]);
    return { data: snap.docs.map((d) => vitalDto(d.data() as VitalDoc, adult)) };
  }

  const reportDto = (r: LabReportDoc): LabReportDto => ({
    id: r.id, date: r.date, type: r.type, size: r.size, created_at: r.created_at,
    title: decrypt(r.title_enc, aad('lab_reports', 'title_enc', r.id)),
    explanation: r.explanation_enc ? (JSON.parse(decrypt(r.explanation_enc, aad('lab_reports', 'explanation_enc', r.id))) as LabReportDto['explanation']) : null,
  });
  async function reportsOf(patientId: string) {
    const snap = await requireDb(deps).collection(COLLECTIONS.labReports).where('patient_id', '==', patientId).limit(MOST_REPORTS).get();
    return { data: snap.docs.map((d) => reportDto(d.data() as LabReportDoc)).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)) };
  }
  /** The same answer for "does not exist" and "somebody else's". */
  async function report(reportId: string, patientId: string): Promise<LabReportDoc> {
    const r = (await requireDb(deps).collection(COLLECTIONS.labReports).doc(reportId).get()).data() as LabReportDoc | undefined;
    if (r?.patient_id !== patientId) throw new AppError('RESOURCE_NOT_FOUND');
    return r;
  }
  const part = (id: string, n: number) => requireDb(deps).collection(COLLECTIONS.labReportParts).doc(`${id}_${n}`);
  const partAad = (id: string, n: number) => aad('lab_report_parts', 'data_enc', `${id}_${n}`);
  async function fileOf(r: LabReportDoc): Promise<Buffer> {
    const docs = await Promise.all(Array.from({ length: r.parts }, (_, n) => part(r.id, n).get()));
    return Buffer.concat(
      docs.map((d, n) => {
        if (!d.exists) throw new AppError('RESOURCE_NOT_FOUND');
        return Buffer.from(decrypt(String(d.data()!.data_enc), partAad(r.id, n)), 'base64');
      }),
    );
  }
  const log = (auth: AuthLocals, action: string, patientId: string, resourceType: string, resourceId: string) =>
    writeAuditLog(deps.db, auth, { action, resourceType, resourceId, patientId });

  router.get('/patients/me/vitals', mine, validate({ query: VitalsQuerySchema }), async (_req, res, next) => {
    try {
      res.status(200).json(await vitalsOf(res.locals.auth!.userId, (res.locals.validated!.query as { days: number }).days));
    } catch (err) {
      next(err);
    }
  });

  router.post('/patients/me/vitals', mine, validate({ body: AddVitalRequestSchema }), async (_req, res, next) => {
    try {
      const { userId } = res.locals.auth!;
      const { kind, at, value, value2, sugar_time, note } = res.locals.validated!.body as AddVitalRequest;
      const now = Date.now();
      const time = at ? Date.parse(at) : now;
      if (time > now + 5 * 60_000 || time < now - 365 * DAY_MS) throw new AppError('VALIDATION_FAILED', { detail: 'time_out_of_range' });
      const db = requireDb(deps);
      const all = db.collection(COLLECTIONS.vitals);
      const today = await all.where('patient_id', '==', userId).where('at', '>=', new Date(now - DAY_MS).toISOString()).orderBy('at', 'desc').limit(MOST_VITALS_A_DAY).get();
      if (today.size >= MOST_VITALS_A_DAY) throw new AppError('RATE_LIMITED', { detail: 'vitals_per_day' });
      const id = randomUUID();
      const doc: VitalDoc = { id, patient_id: userId, kind, at: new Date(time).toISOString(), data_enc: encrypt(JSON.stringify({ value, value2, sugar_time, note }), aad('vitals', 'data_enc', id)) };
      await all.doc(id).set(doc);
      res.status(201).json(vitalDto(doc, await isAdult(db, userId)));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/patients/me/vitals/:vitalId', mine, validate({ params: VitalIdParamSchema }), async (_req, res, next) => {
    try {
      const ref = requireDb(deps).collection(COLLECTIONS.vitals).doc((res.locals.validated!.params as { vitalId: string }).vitalId);
      if ((await ref.get()).data()?.patient_id !== res.locals.auth!.userId) throw new AppError('RESOURCE_NOT_FOUND');
      await ref.delete();
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/patients/me/lab-reports', mine, async (_req, res, next) => {
    try {
      res.status(200).json(await reportsOf(res.locals.auth!.userId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/patients/me/lab-reports', mine, oneFile, async (req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { title, date } = AddLabReportFormSchema.parse(req.body);
      const file = req.file?.buffer;
      if (!file?.length) throw new AppError('VALIDATION_FAILED', { detail: 'file_required' });
      if (date > cairoDate()) throw new AppError('VALIDATION_FAILED', { detail: 'date_in_future' });
      const type = typeOf(file);
      const db = requireDb(deps);
      const have = await db.collection(COLLECTIONS.labReports).where('patient_id', '==', auth.userId).count().get();
      if (have.data().count >= MOST_REPORTS) throw new AppError('VALIDATION_FAILED', { detail: 'too_many_lab_reports' });
      const id = randomUUID();
      const parts = Math.ceil(file.length / PART);
      // The parts first: a report in the list always has its whole file.
      for (let n = 0; n < parts; n += 1) {
        await part(id, n).set({ id: `${id}_${n}`, report_id: id, patient_id: auth.userId, data_enc: encrypt(file.subarray(n * PART, (n + 1) * PART).toString('base64'), partAad(id, n)) });
      }
      const doc: LabReportDoc = { id, patient_id: auth.userId, date, type, size: file.length, parts, title_enc: encrypt(title, aad('lab_reports', 'title_enc', id)), explanation_enc: null, created_at: new Date().toISOString() };
      await db.collection(COLLECTIONS.labReports).doc(id).set(doc);
      await log(auth, 'LAB_REPORT_ADDED', auth.userId, 'lab_report', id);
      res.status(201).json(reportDto(doc));
    } catch (err) {
      next(err);
    } finally {
      req.file?.buffer.fill(0);
    }
  });

  const sendFile = async (res: Parameters<RequestHandler>[1], r: LabReportDoc) => {
    res.setHeader('Content-Type', r.type);
    res.setHeader('Content-Disposition', `inline; filename="lab-report-${r.date}.${r.type.split('/')[1]}"`);
    // The file came from a person: it may be looked at and not run.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.status(200).end(await fileOf(r));
  };

  router.get('/patients/me/lab-reports/:reportId/file', mine, validate({ params: LabReportIdParamSchema }), async (_req, res, next) => {
    try {
      await sendFile(res, await report((res.locals.validated!.params as { reportId: string }).reportId, res.locals.auth!.userId));
    } catch (err) {
      next(err);
    }
  });

  router.post('/patients/me/lab-reports/:reportId/explain', requirePermission('assistant:use'), deps.rateLimit.middleware('assistant_msg'), validate({ params: LabReportIdParamSchema, body: ExplainLabReportRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { locale } = res.locals.validated!.body as { locale: 'ar' | 'en' };
      const r = await report((res.locals.validated!.params as { reportId: string }).reportId, auth.userId);
      const db = requireDb(deps);
      await requireAiConsent(db, auth.userId, 'ai_vision');
      await consumeAiQuota({ db: deps.db, env: deps.env, userId: auth.userId, bucket: 'patient_vision', locale });
      const out = await analyzeLabReportImage(deps.env, { imageBuffer: await fileOf(r), mimeType: r.type, locale, db: deps.db, role: auth.role, maxBytes: MAX_FILE });
      const explanation: LabReportDto['explanation'] = {
        summary: out.summary, abnormal_values: out.abnormal_values, recommended_specialty_code: out.recommended_specialty_code, next_steps: out.next_steps,
        by_ai: out.provider !== 'deterministic_fallback', locale, at: new Date().toISOString(),
      };
      // General advice is not worth keeping: the next question may reach the AI service.
      if (explanation.by_ai) {
        r.explanation_enc = encrypt(JSON.stringify(explanation), aad('lab_reports', 'explanation_enc', r.id));
        await db.collection(COLLECTIONS.labReports).doc(r.id).update({ explanation_enc: r.explanation_enc });
      }
      await log(auth, 'LAB_REPORT_EXPLAINED', auth.userId, 'lab_report', r.id);
      res.status(200).json({ ...reportDto(r), explanation });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/patients/me/lab-reports/:reportId', mine, validate({ params: LabReportIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const r = await report((res.locals.validated!.params as { reportId: string }).reportId, auth.userId);
      const db = requireDb(deps);
      const batch = db.batch();
      batch.delete(db.collection(COLLECTIONS.labReports).doc(r.id));
      for (let n = 0; n < r.parts; n += 1) batch.delete(part(r.id, n));
      await batch.commit();
      await log(auth, 'LAB_REPORT_REMOVED', auth.userId, 'lab_report', r.id);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/doctor/patients/:patientId/vitals', granted, validate({ params: PatientIdParamSchema, query: VitalsQuerySchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { patientId } = res.locals.validated!.params as { patientId: string };
      await requireDoctorGrant(requireDb(deps), patientId, auth.userId);
      const out = await vitalsOf(patientId, (res.locals.validated!.query as { days: number }).days);
      await log(auth, 'VITALS_VIEWED', patientId, 'vitals', patientId);
      res.status(200).json(out);
    } catch (err) {
      next(err);
    }
  });

  router.get('/doctor/patients/:patientId/lab-reports', granted, validate({ params: PatientIdParamSchema }), async (_req, res, next) => {
    try {
      const { patientId } = res.locals.validated!.params as { patientId: string };
      await requireDoctorGrant(requireDb(deps), patientId, res.locals.auth!.userId);
      res.status(200).json(await reportsOf(patientId));
    } catch (err) {
      next(err);
    }
  });

  router.get('/doctor/patients/:patientId/lab-reports/:reportId/file', granted, validate({ params: DoctorLabFileParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { patientId, reportId } = res.locals.validated!.params as { patientId: string; reportId: string };
      await requireDoctorGrant(requireDb(deps), patientId, auth.userId);
      const r = await report(reportId, patientId);
      await log(auth, 'LAB_REPORT_VIEWED', patientId, 'lab_report', reportId);
      await sendFile(res, r);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
