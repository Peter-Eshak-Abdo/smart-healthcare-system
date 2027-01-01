import {
  RefDrugsQuerySchema,
  RefSearchQuerySchema,
} from '@smarthealth/contracts';
import { Router } from 'express';
import { getEgyptDrugCatalog, getKnowledgeBase, type DrugDatasetEntry } from '../../ai/rag/retriever.js';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../shared/errors.js';
import { alternativesTo, displayName, isOnMarket, priceOf, PRICES_AS_OF } from './medicines.js';

function mapDrugToDto(d: DrugDatasetEntry) {
  const meta = getEgyptDrugCatalog().get(d.id);
  const form = meta?.dosageForm ?? 'tablet';
  const route =
    form === 'inhaler'
      ? 'inhalation'
      : form === 'cream'
        ? 'topical'
        : form === 'drops'
          ? 'ophthalmic'
          : form === 'injection'
            ? 'parenteral'
            : form === 'suppository'
              ? 'rectal'
              : 'oral';

  return {
    id: d.id,
    code: meta?.atcCode ?? d.code,
    brand_name: displayName(meta?.brandNameEn ?? d.brand_names_en[0] ?? d.generic_name),
    generic_name: meta?.genericNameEn ?? d.generic_name,
    strength: meta?.strength ?? 'Standard',
    dosage_form: form,
    route,
    base_unit: form === 'inhaler' ? 'inhaler' : form === 'capsule' ? 'capsule' : 'tablet',
    is_controlled: Boolean(meta?.isControlled),
    ingredients: d.active_ingredients.map((code) => ({
      code,
      name: code.replace(/^ING-/, '').toLowerCase().replace(/-/g, ' '),
      strength: meta?.strength ?? null,
    })),
    brand_name_ar: displayName(meta?.brandNameAr ?? meta?.brandNameEn ?? d.generic_name),
    // The dataset writes "1 Pack" when the source does not say what is in the box.
    pack_size: meta && meta.packSize !== '1 Pack' ? meta.packSize : null,
    manufacturer: meta?.manufacturer ?? null,
    requires_prescription: meta?.requiresPrescription ?? true,
    price_egp: meta ? priceOf(meta) : null,
    on_market: meta ? isOnMarket(meta) : true,
  };
}

export function refRoutes(deps: AppDeps): Router {
  const router = Router();

  // Zero-Firestore-read drug search backed by the in-memory real Egyptian drug dataset (1,550+ SKUs).
  router.get(
    '/ref/drugs',
    requirePermission('drug_catalog:read'),
    validate({ query: RefDrugsQuerySchema }),
    async (_req, res, next) => {
      try {
        const query = res.locals.validated!.query as {
          query?: string;
          equivalent_to?: string;
          id?: string;
          limit: number;
        };
        const kb = getKnowledgeBase();
        let matches: DrugDatasetEntry[] = [];

        if (query.id) {
          matches = kb.drugs.filter((d) => d.id === query.id);
        } else if (query.equivalent_to) {
          const catalog = getEgyptDrugCatalog();
          const target = catalog.get(query.equivalent_to);
          if (!target) throw new AppError('RESOURCE_NOT_FOUND');
          const byId = new Map(kb.drugs.map((d) => [d.id, d]));
          matches = alternativesTo(target, catalog.values()).flatMap((d) => byId.get(d.id) ?? []);
        } else if (query.query) {
          matches = kb.searchDrugs(query.query, query.limit);
        }

        const data = matches.slice(0, query.limit).map(mapDrugToDto);
        res.status(200).json({ data, prices_as_of: PRICES_AS_OF });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/ref/icd10',
    requirePermission('drug_catalog:read'),
    validate({ query: RefSearchQuerySchema }),
    async (_req, res, next) => {
      try {
        const query = res.locals.validated!.query as { query: string; limit: number };
        const db = requireDb(deps);
        const needle = query.query.trim().toLowerCase();
        const snap = await db.collection(COLLECTIONS.icd10Reference).limit(2000).get();

        const data = snap.docs
          .map((doc) => doc.data() as { code: string; title_en: string; title_ar?: string; is_chronic_default?: boolean })
          .filter(
            (r) =>
              r.code.toLowerCase().includes(needle) ||
              r.title_en.toLowerCase().includes(needle) ||
              (r.title_ar ?? '').toLowerCase().includes(needle),
          )
          .slice(0, query.limit)
          .map((r) => ({
            code: r.code,
            name: { en: r.title_en, ar: r.title_ar ?? r.title_en },
            is_chronic_default: Boolean(r.is_chronic_default),
          }));

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/ref/allergens',
    validate({ query: RefSearchQuerySchema }),
    async (_req, res, next) => {
      try {
        const query = res.locals.validated!.query as { query: string; limit: number };
        const db = requireDb(deps);
        const needle = query.query.trim().toLowerCase();
        const snap = await db.collection(COLLECTIONS.allergensReference).limit(2000).get();

        const data = snap.docs
          .map((doc) =>
            doc.data() as {
              allergen_type: 'ingredient' | 'drug_class';
              code: string;
              name_en: string;
              name_ar?: string;
            },
          )
          .filter(
            (r) =>
              r.code.toLowerCase().includes(needle) ||
              r.name_en.toLowerCase().includes(needle) ||
              (r.name_ar ?? '').toLowerCase().includes(needle),
          )
          .slice(0, query.limit)
          .map((r) => ({
            type: r.allergen_type,
            code: r.code,
            name: { en: r.name_en, ar: r.name_ar ?? r.name_en },
          }));

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/ref/specialties', async (_req, res, next) => {
    try {
      const db = requireDb(deps);
      const snap = await db.collection(COLLECTIONS.specialtiesReference).limit(100).get();
      const data = snap.docs
        .map((doc) => doc.data() as { code: string; name_en: string; name_ar?: string })
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((r) => ({
          code: r.code,
          name: { en: r.name_en, ar: r.name_ar ?? r.name_en },
        }));
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
