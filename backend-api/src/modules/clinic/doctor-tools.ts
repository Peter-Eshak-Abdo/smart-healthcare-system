import {
  DrugBrowseQuerySchema,
  FormularyIdParamSchema,
  FormularyItemInputSchema,
  PatientIdParamSchema,
  type FormularyItem,
  type FormularyItemInput,
  type TimelineVisit,
} from '@smarthealth/contracts';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { getEgyptDrugCatalog, normalizeText, type EgyptDrugCatalogItem } from '../../ai/rag/retriever.js';
import type { AppDeps } from '../../app-deps.js';
import { requireDb, requireDoctorGrant } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type EncounterDoc, type PrescriptionDoc, type PrescriptionItemDoc } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { AppError } from '../../shared/errors.js';
import { safeDecrypt } from '../patients/shared.js';
import { displayName, isOnMarket, priceOf } from '../ref/medicines.js';

const MAX_ITEMS = 300;
type Stored = Omit<FormularyItem, 'price_egp' | 'category'>;

type GroupBy = 'ingredient' | 'company' | 'category' | 'form';
function groupOf(d: EgyptDrugCatalogItem, by: GroupBy): string {
  switch (by) {
    case 'ingredient':
      return d.genericNameEn;
    case 'company':
      return d.manufacturer;
    case 'category':
      return d.drugClass;
    case 'form':
      return d.dosageForm;
  }
}

/** The doctor's own list of medicines, the catalogue by group, and the history of a patient in two views. */
export function doctorToolRoutes(deps: AppDeps): Router {
  const router = Router();
  const mine = requirePermission('formulary:manage');

  const withCatalog = (i: Stored): FormularyItem => {
    const d = i.drug_id ? getEgyptDrugCatalog().get(i.drug_id) : undefined;
    return { ...i, price_egp: d ? priceOf(d) : null, category: d?.drugClass ?? null };
  };
  const answer = (items: Stored[]) => ({ data: [...items].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.brand_name.localeCompare(b.brand_name)).map(withCatalog) });

  async function change(doctorId: string, edit: (items: Stored[]) => Stored[]): Promise<Stored[]> {
    const db = requireDb(deps);
    const ref = db.collection(COLLECTIONS.formularies).doc(doctorId);
    return db.runTransaction(async (tx) => {
      const items = edit(((await tx.get(ref)).data() as { items: Stored[] } | undefined)?.items ?? []);
      if (items.length > MAX_ITEMS) throw new AppError('VALIDATION_FAILED', { detail: 'formulary_is_full' });
      tx.set(ref, { id: doctorId, items, updated_at: new Date().toISOString() });
      return items;
    });
  }
  /** A medicine of the catalogue keeps its real name, company and strength whatever was typed. */
  const clean = (body: FormularyItemInput): FormularyItemInput => {
    if (!body.drug_id) return body;
    const d = getEgyptDrugCatalog().get(body.drug_id);
    if (!d) throw new AppError('VALIDATION_FAILED', { detail: 'unknown_drug' });
    return { ...body, brand_name: displayName(d.brandNameEn), active_ingredient: d.genericNameEn, company: d.manufacturer, form: d.dosageForm, strength: d.strength };
  };

  router.get('/doctor/formulary', mine, async (_req, res, next) => {
    try {
      const snap = await requireDb(deps).collection(COLLECTIONS.formularies).doc(res.locals.auth!.userId).get();
      res.status(200).json(answer((snap.data() as { items: Stored[] } | undefined)?.items ?? []));
    } catch (err) {
      next(err);
    }
  });
  router.post('/doctor/formulary', mine, validate({ body: FormularyItemInputSchema }), async (_req, res, next) => {
    try {
      const body = clean(res.locals.validated!.body as FormularyItemInput);
      const items = await change(res.locals.auth!.userId, (list) => {
        const same = body.drug_id ? list.find((i) => i.drug_id === body.drug_id) : undefined;
        if (same) return list.map((i) => (i === same ? { ...same, ...body } : i));
        return [...list, { ...body, id: randomUUID(), created_at: new Date().toISOString() }];
      });
      res.status(201).json(answer(items));
    } catch (err) {
      next(err);
    }
  });
  router.put('/doctor/formulary/:itemId', mine, validate({ params: FormularyIdParamSchema, body: FormularyItemInputSchema }), async (_req, res, next) => {
    try {
      const { itemId } = res.locals.validated!.params as { itemId: string };
      const body = clean(res.locals.validated!.body as FormularyItemInput);
      const items = await change(res.locals.auth!.userId, (list) => {
        if (!list.some((i) => i.id === itemId)) throw new AppError('RESOURCE_NOT_FOUND');
        return list.map((i) => (i.id === itemId ? { ...i, ...body } : i));
      });
      res.status(200).json(answer(items));
    } catch (err) {
      next(err);
    }
  });
  router.delete('/doctor/formulary/:itemId', mine, validate({ params: FormularyIdParamSchema }), async (_req, res, next) => {
    try {
      const { itemId } = res.locals.validated!.params as { itemId: string };
      res.status(200).json(answer(await change(res.locals.auth!.userId, (list) => list.filter((i) => i.id !== itemId))));
    } catch (err) {
      next(err);
    }
  });

  router.get('/ref/drugs/browse', requirePermission('drug_catalog:read'), validate({ query: DrugBrowseQuerySchema }), async (_req, res, next) => {
    try {
      const q = res.locals.validated!.query as { by: GroupBy; value?: string; query?: string; limit: number };
      const allowedGroupBy: ReadonlySet<GroupBy> = new Set<GroupBy>(['company', 'category', 'form', 'strength']);
      if (!allowedGroupBy.has(q.by)) throw new AppError('BAD_REQUEST', 'Invalid group by value');
      const group = (d: EgyptDrugCatalogItem) => groupOf(d, q.by);
      const words = q.query ? normalizeText(q.query).split(/\s+/).filter(Boolean) : [];
      const all = [...getEgyptDrugCatalog().values()].filter((d) => isOnMarket(d) && group(d));
      const found = all.filter((d) => {
        const text = normalizeText([d.brandNameEn, d.brandNameAr, d.genericNameEn, d.manufacturer, d.drugClass, d.dosageForm].join(' '));
        return words.every((w) => text.includes(w));
      });
      const counts = new Map<string, number>();
      for (const d of found) counts.set(group(d), (counts.get(group(d)) ?? 0) + 1);
      const rows = q.value ? found.filter((d) => group(d) === q.value).sort((a, b) => a.priceEgp - b.priceEgp) : words.length > 0 ? found : [];
      res.status(200).json({
        groups: [...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).slice(0, 200).map(([value, count]) => ({ value, count })),
        data: rows.slice(0, q.limit).map((d) => ({
          id: d.id, brand_name: displayName(d.brandNameEn), brand_name_ar: displayName(d.brandNameAr), active_ingredient: d.genericNameEn, company: d.manufacturer || null, category: d.drugClass || null,
          form: d.dosageForm, strength: d.strength, price_egp: priceOf(d),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/doctor/patients/:patientId/timeline', requirePermission('patient_record:read:granted'), validate({ params: PatientIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { patientId } = res.locals.validated!.params as { patientId: string };
      const db = requireDb(deps);
      await requireDoctorGrant(db, patientId, auth.userId);
      const [encounters, prescriptions, items] = await Promise.all([
        db.collection(COLLECTIONS.encounters).where('patient_id', '==', patientId).orderBy('started_at', 'desc').limit(60).get(),
        db.collection(COLLECTIONS.prescriptions).where('patient_id', '==', patientId).get(),
        db.collection(COLLECTIONS.prescriptionItems).where('patient_id', '==', patientId).get(),
      ]);
      const rx = new Map(prescriptions.docs.map((d) => [d.id, d.data() as PrescriptionDoc]));
      const medicines = new Map<string, PrescriptionItemDoc[]>();
      for (const d of items.docs) {
        const i = d.data() as PrescriptionItemDoc;
        medicines.set(i.prescription_id, [...(medicines.get(i.prescription_id) ?? []), i]);
      }
      const usable = (i: PrescriptionItemDoc) => i.status !== 'cancelled';
      const toVisit = (e: EncounterDoc): TimelineVisit => ({
        id: e.id, at: e.started_at, doctor_id: e.doctor_id, doctor_name: e.doctor_name, specialty_code: e.doctor_specialty_code, facility_name: e.facility_name, mine: e.doctor_id === auth.userId,
        summary: e.patient_summary_enc ? safeDecrypt(deps, e.patient_summary_enc, aad('encounters', 'patient_summary_enc', e.id), e.id, 'patient_summary_enc') : null,
        diagnoses: e.diagnoses.map((d) => (auth.preferredLocale === 'ar' ? d.name_ar : d.name_en)),
        medicines: (e.prescription_ids ?? []).flatMap((id) => (rx.get(id)?.status === 'cancelled' ? [] : (medicines.get(id) ?? []))).filter(usable)
          .map((i) => ({ name: `${i.drug_brand_name} ${i.drug_strength}`.trim(), dose: i.dose, days: i.duration_days })),
      });
      const all = encounters.docs
        .map((d) => d.data() as EncounterDoc)
        // A restricted visit of a colleague stays closed here, as it is in the history.
        .filter((e) => e.status !== 'entered_in_error' && (e.visibility !== 'restricted' || e.doctor_id === auth.userId))
        .map(toVisit);
      const own = all.filter((v) => v.mine);
      const [latest, previous] = own;
      const without = (a: string[], b: string[]) => [...new Set(a.filter((x) => !b.includes(x)))];
      const names = (v: TimelineVisit) => v.medicines.map((m) => m.name);
      const today = new Date().toISOString().slice(0, 10);
      const others = [...rx.values()]
        .filter((p) => p.doctor_id !== auth.userId && p.status !== 'cancelled')
        .flatMap((p) =>
          (medicines.get(p.id) ?? []).filter(usable).map((i) => ({
            name: `${i.drug_brand_name} ${i.drug_strength}`.trim(), doctor: p.prescriber_name, rx_number: p.rx_number,
            until: new Date(Date.parse(p.issued_at) + i.duration_days * 86_400_000).toISOString().slice(0, 10),
          })),
        )
        .filter((m) => m.until >= today);
      await writeAuditLog(db, auth, { action: 'PATIENT_TIMELINE_READ', resourceType: 'patient', resourceId: patientId, patientId });
      res.status(200).json({
        mine: own,
        all,
        comparison:
          latest && previous
            ? {
                previous_at: previous.at, latest_at: latest.at, days_between: Math.round((Date.parse(latest.at) - Date.parse(previous.at)) / 86_400_000),
                new_diagnoses: without(latest.diagnoses, previous.diagnoses), gone_diagnoses: without(previous.diagnoses, latest.diagnoses),
                started_medicines: without(names(latest), names(previous)), stopped_medicines: without(names(previous), names(latest)),
              }
            : null,
        other_doctors_medicines: others,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
