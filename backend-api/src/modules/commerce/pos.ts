import {
  CreatePosKeyRequestSchema,
  OrderIdParamSchema,
  PosKeyIdParamSchema,
  PosOrdersQuerySchema,
  PosOrderStatusRequestSchema,
  PosSettingsInputSchema,
  PosSimulateRequestSchema,
  PosStockQuerySchema,
  PosStockSyncRequestSchema,
  type OrderStatus,
  type PosScope,
} from '@smarthealth/contracts';
import { Router, type RequestHandler } from 'express';
import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import {
  COLLECTIONS,
  type DispensationDoc,
  type FacilityDoc,
  type OrderDoc,
  type PosConnectionDoc,
  type PosDeliveryDoc,
  type PosKeyDoc,
  type PrescriptionItemDoc,
  type StockDoc,
} from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { AppError } from '../../shared/errors.js';
import { toEgp, toPt, type PaymentDoc } from '../payments/engine.js';
import { paymentService } from '../payments/service.js';
import { displayName } from '../ref/medicines.js';
import { createOrderService, type OrderService } from './orders.js';
import { managerOf } from './pharmacy.js';
import { availableOf, drugOf, priceOfStock, stockId } from './stock.js';

/** Another till may use its own batches; packs that come from it without a date count as good for a year. */
const NO_DATE_DAYS = 365;
const RETRY_MINUTES = [1, 5, 30, 120, 720];
/** A key has 240 random bits; use a strong KDF cost so leaked hashes remain expensive to crack offline. */
const hashKey = (key: string, id: string): Promise<string> =>
  new Promise((done, fail) =>
    scrypt(key, id, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, out) =>
      err ? fail(err) : done(out.toString('hex')),
    ),
  );
const KEY_RE = /^shpos_([0-9a-f]{12})_([A-Za-z0-9_-]{32,64})$/;

export type PosEvent = 'order.created' | 'order.status_changed' | 'payment.updated' | 'rx.dispensed' | 'ping';
const SCOPE_OF: Record<PosEvent, PosScope | null> = {
  'order.created': 'SYNC_ONLINE_ORDERS',
  'order.status_changed': 'SYNC_ONLINE_ORDERS',
  'payment.updated': 'SYNC_ONLINE_ORDERS',
  'rx.dispensed': 'SYNC_RX_DISPENSE',
  ping: null,
};

export function signWebhook(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

/** Addresses inside our own network must not be reachable through a webhook address that somebody typed in. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a = 0, b = 0] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v6 = ip.toLowerCase();
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith('ff') || v6.startsWith('64:ff9b:');
}

export interface PosHttp {
  send(url: string, body: string, headers: Record<string, string>): Promise<number>;
}
const realHttp: PosHttp = {
  async send(url, body, headers) {
    const { hostname } = new URL(url);
    const found = await lookup(hostname.replace(/^\[|\]$/g, ''), { all: true });
    if (found.length === 0 || found.some((f) => isPrivateAddress(f.address))) throw new Error('address_not_allowed');
    const res = await fetch(url, { method: 'POST', body, headers, redirect: 'manual', signal: AbortSignal.timeout(8_000) });
    await res.body?.cancel();
    return res.status;
  },
};

export type PosBridge = ReturnType<typeof createPosBridge>;
const bridges = new WeakMap<object, PosBridge>();
export function posBridge(deps: AppDeps): PosBridge {
  const known = bridges.get(deps);
  if (known) return known;
  const made = createPosBridge(deps);
  bridges.set(deps, made);
  paymentService(deps).onChange((p) => made.paymentChanged(p));
  return made;
}

/** Messages to the outside till. An order never waits for it: messages are saved first and sent by a worker. */
export function createPosBridge(deps: AppDeps, http: PosHttp = realHttp) {
  const db = () => requireDb(deps);
  const secretAad = (id: string) => aad('pos_connections', 'secret_enc', id);

  async function connection(pharmacyId: string): Promise<PosConnectionDoc> {
    const doc = (await db().collection(COLLECTIONS.posConnections).doc(pharmacyId).get()).data() as PosConnectionDoc | undefined;
    return doc ?? { id: pharmacyId, enabled: false, scopes: [], webhook_url: null, secret_enc: null, last_seen_at: null, updated_at: '' };
  }

  async function toPosOrder(o: OrderDoc) {
    const p = o.payment_id ? ((await paymentService(deps).ref(o.payment_id).get()).data() as PaymentDoc | undefined) : undefined;
    // No name, address, telephone number or prescription: the till needs to know what to pack, not for whom.
    return {
      id: o.id, number: o.number, status: o.status, fulfilment: o.fulfilment, items: o.items.map((i) => ({ drug_id: i.drug_id, name: i.name, quantity: i.packed ?? i.quantity, unit_price_egp: toEgp(i.unit_price_pt) })),
      total_egp: toEgp(o.subtotal_pt + o.delivery_fee_pt), payment_status: p?.status ?? o.payment_status, payment_method: p?.method ?? null, created_at: o.created_at, updated_at: o.updated_at,
    };
  }

  const envelope = (event: string, data: unknown) => JSON.stringify({ id: randomUUID(), event, created_at: new Date().toISOString(), data });
  function headersFor(secret: string, event: string, id: string, body: string): Record<string, string> {
    const at = String(Math.floor(Date.now() / 1000));
    return {
      'Content-Type': 'application/json', 'User-Agent': 'SmartHealth-Webhook/1', 'X-SmartHealth-Event': event, 'X-SmartHealth-Delivery': id, 'X-SmartHealth-Timestamp': at, 'X-SmartHealth-Signature': signWebhook(secret, at, body),
    };
  }

  async function emit(pharmacyId: string, event: PosEvent, data: () => Promise<unknown>): Promise<void> {
    const c = await connection(pharmacyId);
    const scope = SCOPE_OF[event];
    if (!c.enabled || !c.webhook_url || !c.secret_enc || (scope && !c.scopes.includes(scope))) return;
    const at = new Date().toISOString();
    const doc: PosDeliveryDoc = { id: randomUUID(), pharmacy_id: pharmacyId, event, body: envelope(event, await data()), status: 'pending', attempts: 0, http_status: null, next_at: at, at };
    await db().collection(COLLECTIONS.posDeliveries).doc(doc.id).set(doc);
  }
  const quietly = (work: Promise<void>): Promise<void> =>
    work.catch((err: unknown) => deps.logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'Could not queue a message for the till'));

  async function send(c: PosConnectionDoc, event: string, id: string, body: string) {
    const headers = headersFor(deps.fieldCipher.decrypt(c.secret_enc!, secretAad(c.id)), event, id, body);
    try {
      const status = await http.send(c.webhook_url!, body, headers);
      return { headers, ok: status >= 200 && status < 300, http_status: status, error: null };
    } catch (err) {
      const reason = err instanceof Error && err.message === 'address_not_allowed' ? 'address_not_allowed' : 'no_answer';
      return { headers, ok: false, http_status: null, error: reason };
    }
  }

  async function dispatchPending(limit = 20): Promise<number> {
    const now = new Date();
    const waiting = (await db().collection(COLLECTIONS.posDeliveries).where('status', '==', 'pending').limit(200).get()).docs.map((d) => d.data() as PosDeliveryDoc);
    const due = waiting.filter((d) => d.next_at <= now.toISOString()).slice(0, limit);
    for (const d of due) {
      const c = await connection(d.pharmacy_id);
      const r = c.enabled && c.webhook_url && c.secret_enc ? await send(c, d.event, d.id, d.body) : { ok: false, http_status: null };
      const attempts = d.attempts + 1;
      const wait = RETRY_MINUTES[attempts - 1];
      await db().collection(COLLECTIONS.posDeliveries).doc(d.id).update({
        attempts, http_status: r.http_status, status: r.ok ? 'sent' : wait === undefined || !c.enabled ? 'failed' : 'pending', next_at: new Date(now.getTime() + (wait ?? 0) * 60_000).toISOString(),
      });
    }
    return due.length;
  }

  async function dispenseRow(d: DispensationDoc) {
    const items = await Promise.all(
      d.items.map(async (i) => {
        const r = (await db().collection(COLLECTIONS.prescriptionItems).doc(i.prescription_item_id).get()).data() as PrescriptionItemDoc | undefined;
        return { drug_id: i.substituted_drug_id ?? r?.drug_id ?? 'unknown', quantity: i.quantity, batch: i.batch_number ?? null };
      }),
    );
    return { id: d.id, rx_number: d.rx_number, dispensed_at: d.dispensed_at, reversed: Boolean(d.reversed_at), items };
  }

  return {
    connection, toPosOrder, headersFor, envelope, send, dispatchPending, dispenseRow, secretAad,
    orderChanged: (event: 'order.created' | 'order.status_changed', o: OrderDoc) => quietly(emit(o.pharmacy_id, event, () => toPosOrder(o))),
    paymentChanged: (p: PaymentDoc) =>
      p.subject_type === 'pharmacy_order'
        ? quietly(emit(p.payee_id, 'payment.updated', async () => ({ order_id: p.subject_id, payment_reference: p.reference, status: p.status, method: p.method, paid_egp: toEgp(p.paid_pt), refunded_egp: toEgp(p.refunded_pt) })))
        : Promise.resolve(),
    dispensed: (d: DispensationDoc) => quietly(emit(d.pharmacy_id, 'rx.dispensed', () => dispenseRow(d))),
  };
}

const orderServices = new WeakMap<object, OrderService>();
export function orderService(deps: AppDeps): OrderService {
  const known = orderServices.get(deps);
  if (known) return known;
  const bridge = posBridge(deps);
  const made = createOrderService(deps, (event, order) => bridge.orderChanged(event, order));
  orderServices.set(deps, made);
  return made;
}

/** The manager's page for the connection: what the till may see, its keys, and a test message. */
export function posSettingsRoutes(deps: AppDeps): Router {
  const router = Router();
  const bridge = posBridge(deps);
  const manager = requirePermission('pharmacy:manage');

  async function answer(pharmacyId: string) {
    const db = requireDb(deps);
    const [c, keys, sent] = await Promise.all([
      bridge.connection(pharmacyId),
      db.collection(COLLECTIONS.posKeys).where('pharmacy_id', '==', pharmacyId).get(),
      db.collection(COLLECTIONS.posDeliveries).where('pharmacy_id', '==', pharmacyId).limit(200).get(),
    ]);
    return {
      enabled: c.enabled, scopes: c.scopes, webhook_url: c.webhook_url, has_webhook_secret: c.secret_enc !== null,
      keys: keys.docs.map((d) => d.data() as PosKeyDoc).sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((k) => ({ id: k.id, label: k.label, prefix: `shpos_${k.id.slice(0, 4)}…`, scopes: k.scopes, created_at: k.created_at, last_used_at: k.last_used_at, revoked_at: k.revoked_at })),
      deliveries: sent.docs.map((d) => d.data() as PosDeliveryDoc).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20)
        .map((d) => ({ id: d.id, event: d.event, status: d.status, attempts: d.attempts, http_status: d.http_status, at: d.at })),
    };
  }

  router.get('/pharmacy/pos', manager, async (_req, res, next) => {
    try {
      res.status(200).json(await answer(managerOf(res.locals.auth!)));
    } catch (err) {
      next(err);
    }
  });
  router.put('/pharmacy/pos', manager, validate({ body: PosSettingsInputSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = managerOf(auth);
      const body = res.locals.validated!.body as Pick<PosConnectionDoc, 'enabled' | 'scopes' | 'webhook_url'>;
      if (body.webhook_url) {
        const host = new URL(body.webhook_url).hostname.replace(/^\[|\]$/g, '');
        if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || (isIP(host) !== 0 && isPrivateAddress(host))) throw new AppError('VALIDATION_FAILED', { detail: 'address_not_allowed' });
      }
      const db = requireDb(deps);
      await db.collection(COLLECTIONS.posConnections).doc(id).set({ ...(await bridge.connection(id)), ...body, updated_at: new Date().toISOString() });
      await writeAuditLog(db, auth, { action: 'POS_SETTINGS_UPDATED', resourceType: 'pos_connection', resourceId: id, metadata: { enabled: body.enabled, scopes: body.scopes } });
      res.status(200).json(await answer(id));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/pos/keys', manager, validate({ body: CreatePosKeyRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const pharmacyId = managerOf(auth);
      const body = res.locals.validated!.body as { label: string; scopes: PosScope[] };
      const db = requireDb(deps);
      const id = randomBytes(6).toString('hex');
      const key = `shpos_${id}_${randomBytes(30).toString('base64url')}`;
      await db.collection(COLLECTIONS.posKeys).doc(id).set({
        id, pharmacy_id: pharmacyId, label: body.label, hash: await hashKey(key, id), scopes: body.scopes, created_by: auth.userId, created_at: new Date().toISOString(), last_used_at: null, revoked_at: null,
      } satisfies PosKeyDoc);
      await writeAuditLog(db, auth, { action: 'POS_KEY_CREATED', resourceType: 'pos_key', resourceId: id, metadata: { scopes: body.scopes } });
      res.status(201).json({ id, api_key: key });
    } catch (err) {
      next(err);
    }
  });
  router.delete('/pharmacy/pos/keys/:keyId', manager, validate({ params: PosKeyIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const pharmacyId = managerOf(auth);
      const { keyId } = res.locals.validated!.params as { keyId: string };
      const db = requireDb(deps);
      const ref = db.collection(COLLECTIONS.posKeys).doc(keyId);
      const key = (await ref.get()).data() as PosKeyDoc | undefined;
      if (!key || key.pharmacy_id !== pharmacyId) throw new AppError('RESOURCE_NOT_FOUND');
      if (!key.revoked_at) await ref.update({ revoked_at: new Date().toISOString() });
      await writeAuditLog(db, auth, { action: 'POS_KEY_REVOKED', resourceType: 'pos_key', resourceId: keyId });
      res.status(200).json(await answer(pharmacyId));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/pos/secret', manager, async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = managerOf(auth);
      const db = requireDb(deps);
      const secret = `shwh_${randomBytes(32).toString('base64url')}`;
      await db.collection(COLLECTIONS.posConnections).doc(id).set({ ...(await bridge.connection(id)), secret_enc: deps.fieldCipher.encrypt(secret, bridge.secretAad(id)), updated_at: new Date().toISOString() });
      await writeAuditLog(db, auth, { action: 'POS_SECRET_CHANGED', resourceType: 'pos_connection', resourceId: id });
      res.status(201).json({ webhook_secret: secret });
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/pos/simulate', manager, validate({ body: PosSimulateRequestSchema }), async (_req, res, next) => {
    try {
      const id = managerOf(res.locals.auth!);
      const { event } = res.locals.validated!.body as { event: PosEvent };
      const c = await bridge.connection(id);
      const at = new Date().toISOString();
      const order = { id: 'test-order', number: 'SH-ORD-000000', status: 'placed', fulfilment: 'pickup', items: [{ drug_id: 'drug-aspirin-81', name: 'Jusprin 81mg Tab', quantity: 1, unit_price_egp: 81 }], total_egp: 81, payment_status: 'PENDING_AT_DESK', payment_method: 'CASH', created_at: at, updated_at: at };
      const samples: Record<PosEvent, unknown> = {
        ping: { message: 'SmartHealth test message' }, 'order.created': order, 'order.status_changed': { ...order, status: 'preparing' },
        'payment.updated': { order_id: 'test-order', payment_reference: 'SH-PAY-000000', status: 'CONFIRMED', method: 'CASH', paid_egp: 81, refunded_egp: 0 },
        'rx.dispensed': { id: 'test-dispense', rx_number: 'RX-TEST', dispensed_at: at, reversed: false, items: [{ drug_id: 'drug-aspirin-81', quantity: 30, batch: 'TEST' }] },
      };
      const body = bridge.envelope(event, { ...(samples[event] as object), test: true });
      if (c.webhook_url && c.secret_enc) {
        const { headers, ...sent } = await bridge.send(c, event, randomUUID(), body);
        res.status(200).json({ event, body, headers, sent });
        return;
      }
      const secret = c.secret_enc ? deps.fieldCipher.decrypt(c.secret_enc, bridge.secretAad(id)) : 'no-secret-yet';
      res.status(200).json({ event, body, headers: bridge.headersFor(secret, event, randomUUID(), body), sent: null });
    } catch (err) {
      next(err);
    }
  });
  return router;
}

/** What the outside till calls, with its own key instead of a signed-in person. Mounted at /api/integrations/pharmacy/v1. */
export function posApiRoutes(deps: AppDeps): Router {
  const router = Router();
  const bridge = posBridge(deps);
  const orders = orderService(deps);

  const withKey: RequestHandler = async (req, res, next) => {
    try {
      const given = (req.header('authorization') ?? '').replace(/^Bearer\s+/i, '') || (req.header('x-api-key') ?? '');
      const id = KEY_RE.exec(given)?.[1];
      const db = requireDb(deps);
      const key = id ? ((await db.collection(COLLECTIONS.posKeys).doc(id).get()).data() as PosKeyDoc | undefined) : undefined;
      if (!key || key.revoked_at || !timingSafeEqual(Buffer.from(key.hash), Buffer.from(await hashKey(given, key.id)))) throw new AppError('POS_KEY_INVALID');
      const c = await bridge.connection(key.pharmacy_id);
      if (!c.enabled) throw new AppError('POS_SCOPE_FORBIDDEN', { detail: 'connection_off' });
      await deps.rateLimit.consume('pos_key', key.id);
      // A right counts only while both the key and the pharmacy's switch have it.
      res.locals.pos = { pharmacyId: key.pharmacy_id, scopes: key.scopes.filter((s) => c.scopes.includes(s)) };
      const now = new Date();
      if (!key.last_used_at || now.getTime() - Date.parse(key.last_used_at) > 10 * 60_000) {
        await db.collection(COLLECTIONS.posKeys).doc(key.id).update({ last_used_at: now.toISOString() });
        await db.collection(COLLECTIONS.posConnections).doc(key.pharmacy_id).update({ last_seen_at: now.toISOString() });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
  const scope = (need: PosScope): RequestHandler => (_req, res, next) => next(res.locals.pos!.scopes.includes(need) ? undefined : new AppError('POS_SCOPE_FORBIDDEN', { detail: need }));
  router.use(withKey);

  router.get('/status', async (_req, res, next) => {
    try {
      const { pharmacyId, scopes } = res.locals.pos!;
      const f = (await requireDb(deps).collection(COLLECTIONS.facilities).doc(pharmacyId).get()).data() as FacilityDoc | undefined;
      res.status(200).json({ pharmacy_id: pharmacyId, name: f?.name ?? '', scopes, server_time: new Date().toISOString() });
    } catch (err) {
      next(err);
    }
  });

  router.get('/stock', validate({ query: PosStockQuerySchema }), async (_req, res, next) => {
    try {
      const { pharmacyId, scopes } = res.locals.pos!;
      const [stock, prices] = [scopes.includes('READ_STOCK_AVAILABILITY'), scopes.includes('READ_PRICES')];
      if (!stock && !prices) throw new AppError('POS_SCOPE_FORBIDDEN', { detail: 'READ_STOCK_AVAILABILITY' });
      const q = res.locals.validated!.query as { updated_since?: string; limit: number };
      const rows = (await requireDb(deps).collection(COLLECTIONS.pharmacyStock).where('pharmacy_id', '==', pharmacyId).get()).docs.map((d) => d.data() as StockDoc);
      const data = rows
        .filter((s) => !q.updated_since || s.updated_at > new Date(q.updated_since).toISOString())
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
        .slice(0, q.limit)
        .flatMap((s) => {
          const d = drugOf(s.drug_id);
          if (!d) return [];
          const price = priceOfStock(s, d);
          return [{ drug_id: s.drug_id, name: displayName(d.brandNameEn), available: stock ? availableOf(s) : null, price_egp: prices && price !== null ? toEgp(price) : null, updated_at: s.updated_at }];
        });
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  });

  router.post('/stock', scope('READ_STOCK_AVAILABILITY'), validate({ body: PosStockSyncRequestSchema }), async (_req, res, next) => {
    try {
      const { pharmacyId } = res.locals.pos!;
      const { items } = res.locals.validated!.body as { items: Array<{ drug_id: string; quantity: number; price_egp?: number; batch?: string; expires?: string }> };
      const db = requireDb(deps);
      const known = new Map((await db.collection(COLLECTIONS.pharmacyStock).where('pharmacy_id', '==', pharmacyId).get()).docs.map((d) => [(d.data() as StockDoc).drug_id, d.data() as StockDoc]));
      const at = new Date().toISOString();
      const rejected: Array<{ line: number; reason: string }> = [];
      const good = items.flatMap((item, i) => {
        if (drugOf(item.drug_id)) return [item];
        rejected.push({ line: i + 1, reason: 'unknown_drug' });
        return [];
      });
      for (let i = 0; i < good.length; i += 400) {
        const batch = db.batch();
        for (const item of good.slice(i, i + 400)) {
          const id = stockId(pharmacyId, item.drug_id);
          // `merge` leaves the packs that are promised to open orders alone.
          batch.set(
            db.collection(COLLECTIONS.pharmacyStock).doc(id),
            {
              id, pharmacy_id: pharmacyId, drug_id: item.drug_id, updated_at: at,
              batches: item.quantity > 0 ? [{ batch: item.batch ?? 'POS', expires: item.expires ?? new Date(Date.now() + NO_DATE_DAYS * 86_400_000).toISOString().slice(0, 10), quantity: item.quantity }] : [],
              ...(item.price_egp === undefined ? {} : { sell_price_pt: toPt(item.price_egp) }),
              ...(known.has(item.drug_id) ? {} : { reserved: 0, low_at: 5, cost_price_pt: null, sell_price_pt: item.price_egp === undefined ? null : toPt(item.price_egp) }),
            },
            { merge: true },
          );
        }
        await batch.commit();
      }
      res.status(200).json({ updated: good.length, rejected });
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders', scope('SYNC_ONLINE_ORDERS'), validate({ query: PosOrdersQuerySchema }), async (_req, res, next) => {
    try {
      const q = res.locals.validated!.query as { status?: OrderStatus; limit: number };
      const rows = (await requireDb(deps).collection(COLLECTIONS.pharmacyOrders).where('pharmacy_id', '==', res.locals.pos!.pharmacyId).where('open', '==', true).get()).docs
        .map((d) => d.data() as OrderDoc)
        .filter((o) => !q.status || o.status === q.status)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      res.status(200).json({ data: await Promise.all(rows.slice(0, q.limit).map((o) => bridge.toPosOrder(o))) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/:orderId/status', scope('SYNC_ONLINE_ORDERS'), validate({ params: OrderIdParamSchema, body: PosOrderStatusRequestSchema }), async (_req, res, next) => {
    try {
      const { orderId } = res.locals.validated!.params as { orderId: string };
      const body = res.locals.validated!.body as { status: 'preparing' | 'ready_for_pickup'; version?: number };
      res.status(200).json(await bridge.toPosOrder(await orders.setByPos(res.locals.pos!.pharmacyId, orderId, body.status, body.version)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/dispenses', scope('SYNC_RX_DISPENSE'), async (_req, res, next) => {
    try {
      const rows = (await requireDb(deps).collection(COLLECTIONS.dispensations).where('pharmacy_id', '==', res.locals.pos!.pharmacyId).orderBy('dispensed_at', 'desc').limit(50).get()).docs;
      res.status(200).json({ data: await Promise.all(rows.map((d) => bridge.dispenseRow(d.data() as DispensationDoc))) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
