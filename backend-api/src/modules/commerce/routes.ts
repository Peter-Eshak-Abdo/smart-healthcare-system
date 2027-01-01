import {
  CancelOrderRequestSchema,
  CatalogQuerySchema,
  DeliveryResultRequestSchema,
  DispatchOrderRequestSchema,
  EditOrderRequestSchema,
  OrderIdParamSchema,
  PackOrderRequestSchema,
  PharmacyIdParamSchema,
  PharmacyOrdersQuerySchema,
  PharmacySearchQuerySchema,
  PharmacySettingsInputSchema,
  PlaceOrderRequestSchema,
  QuoteRequestSchema,
  StockDrugParamSchema,
  StockImportRequestSchema,
  StockItemInputSchema,
  StockQuerySchema,
  SubstituteAnswerRequestSchema,
  SubstituteRequestSchema,
  VerifyOrderRequestSchema,
  distanceKm,
  type GatewayChannel,
  type PaymentMethod,
  type PharmacyListing,
  type PharmacySettingsInput,
  type StockItem,
} from '@smarthealth/contracts';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { getEgyptDrugCatalog, normalizeText } from '../../ai/rag/retriever.js';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type OrderDoc, type PharmacySettingsDoc, type StockDoc } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { toPt } from '../payments/engine.js';
import { isOpenAt, type Cart, type CartItem, type Delivery } from './orders.js';
import { areaOf, managerOf, pharmacyOf, pharmacySettings, placeOf, toSettings } from './pharmacy.js';
import { orderService } from './pos.js';
import { alertsOf, availableOf, drugOf, stockId, toCatalogItem, toStockItem } from './stock.js';

const DONE_SHOWN = 60;

/** One line of a CSV or of cells copied from Excel. Quoted cells may contain the separator. */
function splitRow(line: string, separator: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) {
      out.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  return [...out, cell.trim()];
}

interface ImportRow {
  drug_id: string;
  quantity: number;
  batch: string;
  expires: string;
  price: number | null;
  cost: number | null;
  low_at: number | null;
}
/** Columns: drug (id, code or English trade name), quantity, batch, expires (YYYY-MM-DD), price, cost, low_at. */
export function parseStockCsv(text: string): { rows: ImportRow[]; rejected: Array<{ line: number; reason: string }> } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const head = lines[0] ?? '';
  const separator = ['\t', ';', ','].sort((a, b) => head.split(b).length - head.split(a).length)[0]!;
  const names = splitRow(head, separator).map((h) => h.toLowerCase());
  const at = (name: string) => names.indexOf(name);
  if (at('drug') < 0 || at('quantity') < 0) throw new AppError('VALIDATION_FAILED', { detail: 'csv_header_missing' });
  const byName = new Map<string, string>();
  for (const d of getEgyptDrugCatalog().values()) for (const k of [d.id, d.code, d.brandNameEn]) byName.set(k.toLowerCase(), d.id);
  const rows: ImportRow[] = [];
  const rejected: Array<{ line: number; reason: string }> = [];
  const number = (v: string | undefined): number | null => (v === undefined || v === '' ? null : Number(v));
  lines.slice(1).forEach((line, i) => {
    if (!line.trim()) return;
    const cells = splitRow(line, separator);
    const cell = (name: string) => (at(name) < 0 ? undefined : cells[at(name)]);
    const drug_id = byName.get((cell('drug') ?? '').toLowerCase());
    const quantity = Number(cell('quantity'));
    const expires = cell('expires') || addDays(cairoDate(), 365);
    const [price, cost, low] = [number(cell('price')), number(cell('cost')), number(cell('low_at'))];
    const reason = !drug_id
      ? 'unknown_drug'
      : !Number.isFinite(quantity) || quantity < 0 || quantity > 100_000
        ? 'bad_quantity'
        : !/^\d{4}-\d{2}-\d{2}$/.test(expires) || Number.isNaN(Date.parse(expires))
          ? 'bad_date'
          : [price, cost, low].some((n) => n !== null && (!Number.isFinite(n) || n < 0 || n > 200_000))
            ? 'bad_number'
            : null;
    if (reason) rejected.push({ line: i + 2, reason });
    else rows.push({ drug_id: drug_id!, quantity, batch: (cell('batch') || 'CSV').slice(0, 40), expires, price, cost, low_at: low === null ? null : Math.round(low) });
  });
  return { rows, rejected };
}

export function commerceRoutes(deps: AppDeps): Router {
  const router = Router();
  const orders = orderService(deps);
  const patient = requirePermission('order:manage:self');
  const staff = requirePermission('pharmacy:orders');
  const shelf = requirePermission('pharmacy:inventory');
  const manager = requirePermission('pharmacy:manage');
  const once = idempotencyMiddleware(deps.redis, { required: true });

  // ── Choosing a pharmacy ────────────────────────────────────────────────────────────────────

  router.get('/pharmacies', patient, validate({ query: PharmacySearchQuerySchema }), async (_req, res, next) => {
    try {
      const q = res.locals.validated!.query as { governorate?: string; district?: string; lat?: number; lng?: number; delivers?: 'true' | 'false'; limit: number };
      const db = requireDb(deps);
      const [snap, cart] = await Promise.all([db.collection(COLLECTIONS.pharmacySettings).where('accepting_orders', '==', true).limit(500).get(), orders.prefill(res.locals.auth!.userId, null)]);
      const wanted = [...new Set(cart.items.map((i) => i.drug_id))].slice(0, 30);
      const shelves = new Map<string, Set<string>>();
      if (wanted.length > 0) {
        const stock = await db.collection(COLLECTIONS.pharmacyStock).where('drug_id', 'in', wanted).get();
        for (const d of stock.docs) {
          const s = d.data() as StockDoc;
          if (availableOf(s) > 0) shelves.set(s.pharmacy_id, (shelves.get(s.pharmacy_id) ?? new Set()).add(s.drug_id));
        }
      }
      const now = new Date();
      const here = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : null;
      const rows = snap.docs
        .map((d) => d.data() as PharmacySettingsDoc)
        .map((s): PharmacyListing => {
          const area = areaOf(s, q.district);
          const place = placeOf(s);
          return {
            id: s.id, name: s.name, address: s.address, phone: s.phone, governorate: s.governorate, district: s.district, geo: s.geo, distance_km: here && place ? Math.round(distanceKm(here, place) * 10) / 10 : null,
            open_now: isOpenAt(s, now), always_open: s.always_open, delivery: s.delivery, pickup: s.pickup, delivery_fee_egp: area?.fee_egp ?? null, eta_minutes: area?.eta_minutes ?? null,
            stock_match: { available: shelves.get(s.id)?.size ?? 0, wanted: wanted.length },
          };
        })
        .filter((p) => (!q.governorate || p.governorate === q.governorate || p.delivery_fee_egp !== null) && (q.delivers !== 'true' || p.delivery_fee_egp !== null))
        .sort(
          (a, b) =>
            Number(b.open_now) - Number(a.open_now) || b.stock_match.available - a.stock_match.available || (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9) ||
            Number(b.delivery_fee_egp !== null) - Number(a.delivery_fee_egp !== null) || a.name.localeCompare(b.name, 'ar'),
        );
      res.status(200).json({ data: rows.slice(0, q.limit) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/pharmacies/:pharmacyId/catalog', patient, validate({ params: PharmacyIdParamSchema, query: CatalogQuerySchema }), async (_req, res, next) => {
    try {
      const { pharmacyId } = res.locals.validated!.params as { pharmacyId: string };
      const q = res.locals.validated!.query as { query?: string; otc: 'true' | 'false'; limit: number };
      const rows = (await requireDb(deps).collection(COLLECTIONS.pharmacyStock).where('pharmacy_id', '==', pharmacyId).get()).docs.map((d) => d.data() as StockDoc);
      const words = q.query ? normalizeText(q.query).split(/\s+/).filter(Boolean) : [];
      const data = rows
        .flatMap((s) => toCatalogItem(s) ?? [])
        .filter((i) => i.available > 0 && (q.otc === 'false' || !i.requires_prescription))
        .filter((i) => {
          const d = drugOf(i.drug_id)!;
          const text = normalizeText([i.name, i.name_ar, d.genericNameEn, d.genericNameAr, d.drugClass].join(' '));
          return words.every((w) => text.includes(w));
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      res.status(200).json({ data: data.slice(0, q.limit) });
    } catch (err) {
      next(err);
    }
  });

  // ── The patient's cart and orders ──────────────────────────────────────────────────────────

  router.get('/orders/prefill', patient, async (req, res, next) => {
    try {
      const pharmacy = typeof req.query.pharmacy_id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(req.query.pharmacy_id) ? req.query.pharmacy_id : null;
      res.status(200).json(await orders.prefill(res.locals.auth!.userId, pharmacy));
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/quote', patient, validate({ body: QuoteRequestSchema }), async (_req, res, next) => {
    try {
      res.status(200).json(await orders.quote(res.locals.auth!.userId, res.locals.validated!.body as Cart));
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders', patient, async (_req, res, next) => {
    try {
      const rows = (await requireDb(deps).collection(COLLECTIONS.pharmacyOrders).where('patient_id', '==', res.locals.auth!.userId).limit(200).get()).docs.map((d) => d.data() as OrderDoc);
      rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
      res.status(200).json({ data: await Promise.all(rows.slice(0, 50).map((o) => orders.toDto(o))) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders', patient, once, validate({ body: PlaceOrderRequestSchema }), async (_req, res, next) => {
    try {
      const body = res.locals.validated!.body as Cart & { delivery: Delivery | null; method: PaymentMethod; channel?: GatewayChannel; use_credit: boolean; expected_total_egp?: number; note: string };
      const { order, payment } = await orders.place(
        res.locals.auth!,
        {
          pharmacy_id: body.pharmacy_id, fulfilment: body.fulfilment, district: body.district, items: body.items, delivery: body.delivery, method: body.method, channel: body.channel ?? null, use_credit: body.use_credit,
          expected_pt: body.expected_total_egp === undefined ? undefined : toPt(body.expected_total_egp), note: body.note,
        },
        res.locals.idempotencyKey ?? null,
      );
      res.status(201).json({ order: await orders.toDto(order), payment: await orders.payments.toDto(payment) });
    } catch (err) {
      next(err);
    }
  });

  const load = async (db: Firestore, id: string, mine: (o: OrderDoc) => boolean): Promise<OrderDoc> => {
    const o = (await db.collection(COLLECTIONS.pharmacyOrders).doc(id).get()).data() as OrderDoc | undefined;
    if (!o || !mine(o)) throw new AppError('RESOURCE_NOT_FOUND');
    return o;
  };

  router.get('/orders/:orderId', patient, validate({ params: OrderIdParamSchema }), async (_req, res, next) => {
    try {
      const { orderId } = res.locals.validated!.params as { orderId: string };
      res.status(200).json(await orders.toDto(await load(requireDb(deps), orderId, (o) => o.patient_id === res.locals.auth!.userId)));
    } catch (err) {
      next(err);
    }
  });

  router.put('/orders/:orderId', patient, once, validate({ params: OrderIdParamSchema, body: EditOrderRequestSchema }), async (_req, res, next) => {
    try {
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { version: number; items: CartItem[]; delivery?: Delivery };
      res.status(200).json(await orders.toDto(await orders.edit(res.locals.auth!, orderId, body, res.locals.idempotencyKey ?? null)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:orderId/cancel', patient, once, validate({ params: OrderIdParamSchema, body: CancelOrderRequestSchema }), async (_req, res, next) => {
    try {
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const { reason } = res.locals.validated!.body as { reason: string };
      res.status(200).json(await orders.toDto(await orders.cancel(res.locals.auth!, orderId, { kind: 'patient' }, reason, res.locals.idempotencyKey ?? null)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:orderId/substitute', patient, once, validate({ params: OrderIdParamSchema, body: SubstituteAnswerRequestSchema }), async (_req, res, next) => {
    try {
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { key: string; approve: boolean };
      res.status(200).json(await orders.toDto(await orders.answerSubstitute(res.locals.auth!, orderId, body, res.locals.idempotencyKey ?? null)));
    } catch (err) {
      next(err);
    }
  });

  // ── The pharmacy's side of an order ────────────────────────────────────────────────────────

  router.get('/pharmacy/orders', staff, validate({ query: PharmacyOrdersQuerySchema }), async (_req, res, next) => {
    try {
      const { view } = res.locals.validated!.query as { view: 'active' | 'done' | 'all' };
      const base = requireDb(deps).collection(COLLECTIONS.pharmacyOrders).where('pharmacy_id', '==', pharmacyOf(res.locals.auth!));
      const q = view === 'all' ? base : base.where('open', '==', view === 'active');
      const rows = (await q.limit(400).get()).docs.map((d) => d.data() as OrderDoc).sort((a, b) => b.created_at.localeCompare(a.created_at));
      res.status(200).json({ data: await Promise.all(rows.slice(0, view === 'active' ? 200 : DONE_SHOWN).map((o) => orders.toDto(o))) });
    } catch (err) {
      next(err);
    }
  });
  router.get('/pharmacy/orders/:orderId', staff, validate({ params: OrderIdParamSchema }), async (_req, res, next) => {
    try {
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const pharmacy = pharmacyOf(res.locals.auth!);
      res.status(200).json(await orders.toDto(await load(requireDb(deps), orderId, (o) => o.pharmacy_id === pharmacy)));
    } catch (err) {
      next(err);
    }
  });
  // Looking at a prescription and taking it off the shelf are the work of a pharmacist.
  router.post('/pharmacy/orders/:orderId/verify', requirePermission('pharmacy:orders', 'prescription:verify'), validate({ params: OrderIdParamSchema, body: VerifyOrderRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { version: number; approved_keys: string[] };
      res.status(200).json(await orders.toDto(await orders.verify(auth, pharmacyOf(auth), orderId, body)));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/orders/:orderId/substitute', requirePermission('pharmacy:orders', 'prescription:verify'), validate({ params: OrderIdParamSchema, body: SubstituteRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { orderId } = res.locals.validated!.params as { orderId: string };
      res.status(200).json(await orders.toDto(await orders.offerSubstitute(auth, pharmacyOf(auth), orderId, res.locals.validated!.body as { key: string; drug_id: string })));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/orders/:orderId/pack', requirePermission('pharmacy:orders', 'prescription:dispense'), once, validate({ params: OrderIdParamSchema, body: PackOrderRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { version: number; packed: Array<{ key: string; quantity: number }> };
      res.status(200).json(await orders.toDto(await orders.pack(auth, pharmacyOf(auth), orderId, body, res.locals.idempotencyKey ?? null)));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/orders/:orderId/dispatch', staff, validate({ params: OrderIdParamSchema, body: DispatchOrderRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { courier_name: string; courier_phone?: string };
      res.status(200).json(await orders.toDto(await orders.dispatch(auth, pharmacyOf(auth), orderId, { name: body.courier_name, phone: body.courier_phone ?? null })));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/orders/:orderId/result', staff, once, validate({ params: OrderIdParamSchema, body: DeliveryResultRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { result: 'delivered' | 'cod_refused' | 'unreachable' | 'returned'; cash_egp?: number; note?: string; retry_at?: string };
      const out = await orders.finishDelivery(
        auth, pharmacyOf(auth), orderId, { result: body.result, cash_pt: body.cash_egp === undefined ? undefined : toPt(body.cash_egp), note: body.note, retry_at: body.retry_at }, res.locals.idempotencyKey ?? null,
      );
      res.status(200).json(await orders.toDto(out));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/orders/:orderId/cancel', staff, once, validate({ params: OrderIdParamSchema, body: CancelOrderRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const { reason } = res.locals.validated!.body as { reason: string };
      if (reason.length < 3) throw new AppError('VALIDATION_FAILED', { detail: 'reason_required' });
      res.status(200).json(await orders.toDto(await orders.cancel(auth, orderId, { kind: 'pharmacy', id: pharmacyOf(auth) }, reason, res.locals.idempotencyKey ?? null)));
    } catch (err) {
      next(err);
    }
  });

  // ── Settings and stock ─────────────────────────────────────────────────────────────────────

  router.get('/pharmacy/settings', requirePermission('pharmacy:shift'), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      res.status(200).json(toSettings(await pharmacySettings(requireDb(deps), pharmacyOf(auth)), auth.permissions.has('pharmacy:manage')));
    } catch (err) {
      next(err);
    }
  });
  router.put('/pharmacy/settings', manager, validate({ body: PharmacySettingsInputSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = managerOf(auth);
      const db = requireDb(deps);
      const doc: PharmacySettingsDoc = { ...(await pharmacySettings(db, id)), ...(res.locals.validated!.body as PharmacySettingsInput), updated_at: new Date().toISOString() };
      await db.collection(COLLECTIONS.pharmacySettings).doc(id).set(doc);
      await writeAuditLog(db, auth, { action: 'PHARMACY_SETTINGS_UPDATED', resourceType: 'pharmacy', resourceId: id, metadata: { accepting_orders: doc.accepting_orders, areas: doc.areas.length } });
      res.status(200).json(toSettings(doc, true));
    } catch (err) {
      next(err);
    }
  });

  router.get('/pharmacy/stock', requirePermission('pharmacy:orders'), validate({ query: StockQuerySchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const q = res.locals.validated!.query as { view: 'all' | 'low' | 'expiring'; query?: string };
      const rows = (await requireDb(deps).collection(COLLECTIONS.pharmacyStock).where('pharmacy_id', '==', pharmacyOf(auth)).get()).docs.map((d) => d.data() as StockDoc);
      const items = rows.flatMap((s) => toStockItem(s, auth.permissions.has('pharmacy:manage')) ?? []).sort((a, b) => a.name.localeCompare(b.name));
      const has = (i: StockItem, ...a: StockItem['alerts']) => a.some((x) => i.alerts.includes(x));
      const words = q.query ? normalizeText(q.query).split(/\s+/).filter(Boolean) : [];
      const data = items
        .filter((i) => (q.view === 'low' ? has(i, 'low', 'out') : q.view === 'expiring' ? has(i, 'expired', 'expires_30', 'expires_60', 'expires_90') : true))
        .filter((i) => words.every((w) => normalizeText(`${i.name} ${i.name_ar} ${i.active_ingredient}`).includes(w)));
      res.status(200).json({
        data,
        summary: { items: items.length, low: items.filter((i) => has(i, 'low', 'out')).length, expiring: items.filter((i) => has(i, 'expires_30', 'expires_60', 'expires_90')).length, expired: items.filter((i) => has(i, 'expired')).length },
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/pharmacy/stock/:drugId', shelf, validate({ params: StockDrugParamSchema, body: StockItemInputSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { drugId } = res.locals.validated!.params as { drugId: string };
      const body = res.locals.validated!.body as { drug_id: string; batches: StockDoc['batches']; low_at: number; sell_price_egp: number | null; cost_price_egp: number | null };
      if (body.drug_id !== drugId || !drugOf(drugId)) throw new AppError('VALIDATION_FAILED', { detail: 'unknown_drug' });
      const pharmacyId = pharmacyOf(auth);
      const prices = auth.permissions.has('pharmacy:manage');
      const db = requireDb(deps);
      const ref = db.collection(COLLECTIONS.pharmacyStock).doc(stockId(pharmacyId, drugId));
      const doc = await db.runTransaction(async (tx) => {
        const old = (await tx.get(ref)).data() as StockDoc | undefined;
        const next: StockDoc = {
          id: stockId(pharmacyId, drugId), pharmacy_id: pharmacyId, drug_id: drugId, batches: body.batches.filter((b) => b.quantity > 0), reserved: old?.reserved ?? 0, low_at: body.low_at,
          // Only the manager decides about prices; an employee who counts the shelf keeps them as they are.
          sell_price_pt: prices ? (body.sell_price_egp === null ? null : toPt(body.sell_price_egp)) : (old?.sell_price_pt ?? null),
          cost_price_pt: prices ? (body.cost_price_egp === null ? null : toPt(body.cost_price_egp)) : (old?.cost_price_pt ?? null), updated_at: new Date().toISOString(),
        };
        tx.set(ref, next);
        return next;
      });
      await writeAuditLog(db, auth, { action: 'STOCK_UPDATED', resourceType: 'pharmacy_stock', resourceId: doc.id, metadata: { alerts: alertsOf(doc) } });
      res.status(200).json(toStockItem(doc, prices));
    } catch (err) {
      next(err);
    }
  });

  router.post('/pharmacy/stock/import', manager, validate({ body: StockImportRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { csv } = res.locals.validated!.body as { csv: string };
      const pharmacyId = managerOf(auth);
      const db = requireDb(deps);
      const { rows, rejected } = parseStockCsv(csv);
      if (rows.length > 2000) throw new AppError('VALIDATION_FAILED', { detail: 'too_many_rows' });
      const known = new Map((await db.collection(COLLECTIONS.pharmacyStock).where('pharmacy_id', '==', pharmacyId).get()).docs.map((d) => [(d.data() as StockDoc).drug_id, d.data() as StockDoc]));
      const at = new Date().toISOString();
      const next = new Map<string, StockDoc>();
      for (const r of rows) {
        const old = known.get(r.drug_id);
        // Several lines of one medicine are several batches of it.
        const doc = next.get(r.drug_id) ?? {
          id: stockId(pharmacyId, r.drug_id), pharmacy_id: pharmacyId, drug_id: r.drug_id, batches: [], reserved: old?.reserved ?? 0, low_at: old?.low_at ?? 5, sell_price_pt: old?.sell_price_pt ?? null, cost_price_pt: old?.cost_price_pt ?? null, updated_at: at,
        };
        if (r.quantity > 0) doc.batches.push({ batch: r.batch, expires: r.expires, quantity: r.quantity });
        if (r.price) doc.sell_price_pt = toPt(r.price);
        if (r.cost !== null) doc.cost_price_pt = toPt(r.cost);
        if (r.low_at !== null) doc.low_at = r.low_at;
        next.set(r.drug_id, doc);
      }
      const docs = [...next.values()];
      for (let i = 0; i < docs.length; i += 400) {
        const batch = db.batch();
        for (const { reserved, ...d } of docs.slice(i, i + 400)) {
          const ref = db.collection(COLLECTIONS.pharmacyStock).doc(d.id);
          // An order may have reserved packs since the list was read, so an existing number is left alone.
          if (known.has(d.drug_id)) batch.update(ref, d);
          else batch.set(ref, { ...d, reserved });
        }
        await batch.commit();
      }
      await writeAuditLog(db, auth, { action: 'STOCK_IMPORTED', resourceType: 'pharmacy_stock', resourceId: pharmacyId, metadata: { updated: docs.length, rejected: rejected.length } });
      res.status(200).json({ updated: docs.length, rejected: rejected.slice(0, 200) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
