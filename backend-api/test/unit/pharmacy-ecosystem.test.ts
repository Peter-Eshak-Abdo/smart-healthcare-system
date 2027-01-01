import { createHmac } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { getEgyptDrugCatalog } from '../../src/ai/rag/retriever.js';
import { COLLECTIONS, type PosDeliveryDoc } from '../../src/firebase/firestore-types.js';
import { createPosBridge, isPrivateAddress, signWebhook, type PosHttp } from '../../src/modules/commerce/pos.js';
import { parseStockCsv } from '../../src/modules/commerce/routes.js';
import { packsFor } from '../../src/modules/commerce/stock.js';
import { addDays, cairoDate } from '../../src/shared/cairo-time.js';
import { AREA, cart, FAR_AREA, GENERIC, key, openPharmacy, order, OTC, packOf, prescribe, RX, shelf, shelve } from '../helpers/shop.js';
import { PHARMACY, World } from '../helpers/world.js';

let w: World;
let patient: string;
let manager: string;
let staff: string;
const post = (path: string, as: string, body: object = {}) => w.call('post', path, as, body, key());

beforeEach(async () => {
  w = new World();
  patient = w.patient();
  ({ manager, staff } = await openPharmacy(w));
});

describe('From the prescription to the door', () => {
  it('fills the cart from the active prescription and finds pharmacies that have it', async () => {
    const doctor = w.user('doctor');
    const rx = await prescribe(w, doctor, patient, RX, packOf(RX) * 2);
    const filled = (await w.call('get', `/orders/prefill?pharmacy_id=${PHARMACY}`, patient)).body.items;
    expect(filled).toMatchObject([{ prescription_item_id: rx.item, drug_id: RX.id, packs: 2, price_egp: 50 }]);
    const near = (await w.call('get', `/pharmacies?governorate=01&district=${AREA}&lat=30.05&lng=31.24`, patient)).body.data;
    expect(near).toMatchObject([{ id: PHARMACY, open_now: true, delivery_fee_egp: 20, eta_minutes: 45, stock_match: { available: 1, wanted: 1 } }]);
    expect(near[0].distance_km).toBeLessThan(5);

    const line = { drug_id: RX.id, quantity: 2, prescription_item_id: rx.item };
    const q = (await post('/orders/quote', patient, { pharmacy_id: PHARMACY, fulfilment: 'delivery', district: AREA, items: [line, { drug_id: OTC.id, quantity: 1 }] })).body;
    expect(q).toMatchObject({ subtotal_egp: 150, delivery_fee_egp: 20, total_egp: 170, can_order: true });
    // More than the doctor wrote has to be allowed by the pharmacist.
    const more = (await post('/orders/quote', patient, { pharmacy_id: PHARMACY, fulfilment: 'pickup', items: [{ ...line, quantity: 3 }] })).body;
    expect(more).toMatchObject({ delivery_fee_egp: 0, lines: [{ needs_approval: true, prescribed_packs: 2 }] });
  });

  it('goes from placed to delivered, and the pharmacist answers for what is above the prescription', async () => {
    const rx = await prescribe(w, w.user('doctor'), patient);
    const o = await order(w, patient, cart([{ drug_id: RX.id, quantity: 2, prescription_item_id: rx.item }]));
    const path = `/pharmacy/orders/${o.order.id}`;
    expect((await post(`${path}/verify`, staff, { version: 1 })).body.detail).toBe('needs_approval');
    const ok = await post(`${path}/verify`, staff, { version: 1, approved_keys: [o.order.items[0]!.key] });
    expect(ok.body).toMatchObject({ status: 'pharmacist_verified', signature_ok: true });
    await post(`${path}/pack`, staff, { version: ok.body.version });
    await post(`${path}/dispatch`, staff, { courier_name: 'Ali', courier_phone: '01512345678' });
    expect((await post(`${path}/result`, staff, { result: 'delivered', cash_egp: 1 })).status).toBe(422);
    const end = await post(`${path}/result`, staff, { result: 'delivered', cash_egp: 120 });
    expect(end.body).toMatchObject({ status: 'delivered', payment: { status: 'CONFIRMED' } });
    const seen = (await w.call('get', `/orders/${o.order.id}`, patient)).body;
    expect(seen.timeline.map((t: { status: string }) => t.status)).toEqual(['placed', 'pharmacist_verified', 'preparing', 'out_for_delivery', 'delivered']);
    expect((await w.call('get', `/orders/${o.order.id}`, w.patient())).status).toBe(404);
    // The address is not readable in the database.
    expect(JSON.stringify(w.db.rows(COLLECTIONS.pharmacyOrders))).not.toContain('Test street');
  });

  it('refuses a prescription whose text was changed after the doctor signed it', async () => {
    const rx = await prescribe(w, w.user('doctor'), patient);
    const o = await order(w, patient, cart([{ drug_id: RX.id, quantity: 1, prescription_item_id: rx.item }]));
    await w.deps.db!.collection(COLLECTIONS.prescriptionItems).doc(rx.item).update({ quantity_prescribed: 900 });
    expect((await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: 1 })).body.code).toBe('RX_SIGNATURE_INVALID');
  });

  it('counts packs for every medicine of the catalogue', () => {
    for (const d of getEgyptDrugCatalog().values()) {
      const n = packsFor(d, 30, 'tablet');
      expect(Number.isInteger(n) && n >= 1 && n <= 30, `${d.brandNameEn} ${d.packSize} → ${n}`).toBe(true);
    }
  });

  it('a closed pharmacy and one without orders take nothing', async () => {
    const s = w.db.row(COLLECTIONS.pharmacySettings, PHARMACY)!;
    await w.deps.db!.collection(COLLECTIONS.pharmacySettings).doc(PHARMACY).set({ ...s, always_open: false, hours: [] });
    expect((await post('/orders', patient, cart([{ drug_id: OTC.id, quantity: 1 }]))).body.detail).toBe('pharmacy_closed');
    await w.deps.db!.collection(COLLECTIONS.pharmacySettings).doc(PHARMACY).set({ ...s, accepting_orders: false });
    expect((await w.call('get', `/pharmacies?district=${FAR_AREA}`, patient)).body.data).toHaveLength(0);
  });
});

describe('Shelf, shifts and staff', () => {
  it('warns about low stock and dates at 30, 60 and 90 days, and hides the purchase price from staff', async () => {
    const soon = (days: number) => addDays(cairoDate(), days);
    await shelve(w, manager, OTC.id, 2, { batches: [{ batch: 'OLD', expires: soon(-1), quantity: 4 }, { batch: 'A', expires: soon(20), quantity: 2 }] });
    await shelve(w, manager, RX.id, 9, { batches: [{ batch: 'B', expires: soon(50), quantity: 9 }] });
    await shelve(w, manager, GENERIC.id, 9, { batches: [{ batch: 'C', expires: soon(80), quantity: 9 }] });
    const all = (await w.call('get', '/pharmacy/stock', manager)).body;
    const of = (id: string) => all.data.find((i: { drug_id: string }) => i.drug_id === id);
    expect(of(OTC.id)).toMatchObject({ on_hand: 6, available: 2, cost_price_egp: 30 });
    expect(of(OTC.id).alerts).toEqual(expect.arrayContaining(['low', 'expired', 'expires_30']));
    expect(of(RX.id).alerts).toContain('expires_60');
    expect(of(GENERIC.id).alerts).toContain('expires_90');
    expect((await w.call('get', '/pharmacy/stock?view=low', manager)).body.data).toHaveLength(1);
    const seen = (await w.call('get', '/pharmacy/stock', staff)).body.data;
    expect(seen.every((i: { cost_price_egp: unknown }) => i.cost_price_egp === null)).toBe(true);
    // An employee counts the shelf, but does not change prices.
    await w.call('put', `/pharmacy/stock/${OTC.id}`, staff, { drug_id: OTC.id, batches: [{ batch: 'A', expires: soon(300), quantity: 8 }], sell_price_egp: 1 });
    expect(shelf(w, OTC.id)).toMatchObject({ sell_price_pt: 5000, cost_price_pt: 3000 });
  });

  it('reads a list from Excel or CSV and says which lines are wrong', async () => {
    const csv = ['drug,quantity,batch,expires,price', `${OTC.id},5,X1,2099-01-31,44.5`, `"${RX.brandNameEn.replace(/"/g, '""')}",7,X2,2099-02-28,`, 'nothing,3,,,', `${OTC.id},abc,,,`].join('\n');
    const res = await post('/pharmacy/stock/import', manager, { csv });
    expect(res.body).toEqual({ updated: 2, rejected: [{ line: 4, reason: 'unknown_drug' }, { line: 5, reason: 'bad_quantity' }] });
    expect(shelf(w, OTC.id)).toMatchObject({ sell_price_pt: 4450, batches: [{ batch: 'X1', quantity: 5 }] });
    expect(parseStockCsv(`drug\tquantity\n${OTC.id}\t4`).rows).toHaveLength(1);
    expect((await post('/pharmacy/stock/import', manager, { csv: 'a,b,c\n1,2,3' })).body.detail).toBe('csv_header_missing');
    expect((await post('/pharmacy/stock/import', staff, { csv })).status).toBe(403);
  });

  it('closes a shift with the cash that the ledger knows, and shows the difference', async () => {
    await post('/pharmacy/shifts/clock-in', staff, { name: 'evening', opening_cash_egp: 200 });
    expect((await post('/pharmacy/shifts/clock-in', staff, { name: 'night', opening_cash_egp: 0 })).status).toBe(409);
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 1 }], { fulfilment: 'pickup', delivery: null }));
    await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: 1 });
    await post(`/pharmacy/orders/${o.order.id}/pack`, staff, { version: 2 });
    expect((await post(`/pharmacy/orders/${o.order.id}/result`, staff, { result: 'delivered', cash_egp: 50 })).status).toBe(200);
    expect((await w.call('get', '/pharmacy/shifts', staff)).body.current).toMatchObject({ cash_in_egp: 50, expected_cash_egp: 250 });
    const end = (await post('/pharmacy/shifts/clock-out', staff, { counted_cash_egp: 245, notes: 'Fridge checked' })).body;
    expect(end.data[0]).toMatchObject({ status: 'closed', difference_egp: -5 });
    expect((await w.call('get', '/pharmacy/shifts', manager)).body.data).toHaveLength(1);
  });

  it('only the manager plans shifts, makes accounts and sees the money of the week', async () => {
    expect((await post('/pharmacy/shifts', manager, { staff_id: staff, date: cairoDate(), name: 'morning' })).body.data[0]).toMatchObject({ status: 'planned' });
    const body = { full_name: 'New Person', email: 'ph@example.test', password: 'Strong-Pass-2026', permissions: ['orders', 'dispense'] };
    expect((await post('/pharmacy/team', manager, body)).status).toBe(422);
    expect((await post('/pharmacy/team', manager, { ...body, license_number: 'EG-PH-9' })).status).toBe(201);
    for (const path of ['/pharmacy/team', '/pharmacy/pos']) expect((await w.call('get', path, staff)).status).toBe(403);
    expect((await w.call('get', '/pharmacy/dashboard', staff)).body).toMatchObject({ revenue: null });
    expect((await w.call('get', '/pharmacy/dashboard', manager)).body).toMatchObject({ revenue: { totals: {} }, staff: 2, stock: { items: 3 } });
    // Without the right to dispense, a prescription stays closed.
    const clerk = w.employee('pharmacy_staff', PHARMACY, ['orders']);
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 1 }]));
    expect((await w.call('get', '/pharmacy/orders', clerk)).status).toBe(200);
    expect((await post(`/pharmacy/orders/${o.order.id}/verify`, clerk, { version: 1 })).status).toBe(403);
  });
});

describe('The connection to an outside till', () => {
  const api = (method: 'get' | 'post', path: string, apiKey: string, body?: object) => {
    const r = request(w.app)[method](`/api/integrations/pharmacy/v1${path}`).set('Authorization', `Bearer ${apiKey}`);
    return body ? r.send(body) : r;
  };
  const settings = (over: object = {}) => w.call('put', '/pharmacy/pos', manager, { enabled: true, scopes: ['READ_STOCK_AVAILABILITY', 'READ_PRICES', 'SYNC_ONLINE_ORDERS', 'SYNC_RX_DISPENSE'], webhook_url: 'https://pos.example.test/hook', ...over });
  const newKey = async (scopes: string[]) => (await post('/pharmacy/pos/keys', manager, { label: 'Till 1', scopes })).body as { id: string; api_key: string };

  it('gives only what the key and the switches allow, and nothing after the key is revoked', async () => {
    await settings({ scopes: ['READ_STOCK_AVAILABILITY', 'SYNC_ONLINE_ORDERS'] });
    const k = await newKey(['READ_STOCK_AVAILABILITY', 'READ_PRICES']);
    expect(JSON.stringify(w.db.rows(COLLECTIONS.posKeys))).not.toContain(k.api_key);
    expect(JSON.stringify((await w.call('get', '/pharmacy/pos', manager)).body)).not.toContain(k.api_key);

    expect((await api('get', '/status', k.api_key)).body.scopes).toEqual(['READ_STOCK_AVAILABILITY']);
    const stock = (await api('get', '/stock', k.api_key)).body.data;
    expect(stock[0]).toMatchObject({ available: 10, price_egp: null });
    expect(JSON.stringify(stock)).not.toMatch(/cost|supplier|margin/);
    expect((await api('get', '/orders', k.api_key)).body).toMatchObject({ code: 'POS_SCOPE_FORBIDDEN' });
    expect((await api('get', '/stock', `${k.api_key.slice(0, -1)}x`)).status).toBe(401);
    expect((await api('get', '/stock', manager)).status).toBe(401);

    await w.call('delete', `/pharmacy/pos/keys/${k.id}`, manager);
    expect((await api('get', '/stock', k.api_key)).body.code).toBe('POS_KEY_INVALID');
  });

  it('takes stock from the till without touching reserved packs, and lets it move an order', async () => {
    await settings();
    const k = await newKey(['READ_STOCK_AVAILABILITY', 'SYNC_ONLINE_ORDERS']);
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 2 }]));
    const sync = await api('post', '/stock', k.api_key, { items: [{ drug_id: OTC.id, quantity: 30, price_egp: 55 }, { drug_id: 'no-such', quantity: 1 }] });
    expect(sync.body).toEqual({ updated: 1, rejected: [{ line: 2, reason: 'unknown_drug' }] });
    expect(shelf(w, OTC.id)).toMatchObject({ reserved: 2, sell_price_pt: 5500, cost_price_pt: 3000, batches: [{ quantity: 30 }] });

    const list = (await api('get', '/orders', k.api_key)).body.data;
    expect(list).toMatchObject([{ id: o.order.id, payment_status: 'PENDING_AT_DESK' }]);
    expect(JSON.stringify(list)).not.toMatch(/Test patient|Test street|\+20/);
    // A till cannot skip the pharmacist.
    expect((await api('post', `/orders/${o.order.id}/status`, k.api_key, { status: 'preparing' })).status).toBe(409);
    await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: 1 });
    expect((await api('post', `/orders/${o.order.id}/status`, k.api_key, { status: 'preparing' })).body.status).toBe('preparing');
  });

  it('sends signed messages and tries again when the till does not answer', async () => {
    await settings();
    const { webhook_secret } = (await post('/pharmacy/pos/secret', manager)).body;
    await order(w, patient, cart([{ drug_id: OTC.id, quantity: 1 }]));
    const queued = w.db.rows<PosDeliveryDoc>(COLLECTIONS.posDeliveries);
    expect(queued.map((d) => d.event)).toEqual(expect.arrayContaining(['order.created', 'payment.updated']));
    expect(JSON.stringify(queued)).not.toMatch(/Test patient|Test street/);

    const sent: Array<{ body: string; headers: Record<string, string> }> = [];
    let status = 503;
    const http: PosHttp = { send: async (_url, body, headers) => (sent.push({ body, headers }), status) };
    const bridge = createPosBridge(w.deps, http);
    expect(await bridge.dispatchPending()).toBe(queued.length);
    const { body, headers } = sent[0]!;
    const expected = createHmac('sha256', webhook_secret).update(`${headers['X-SmartHealth-Timestamp']}.${body}`).digest('hex');
    expect(headers['X-SmartHealth-Signature']).toBe(`sha256=${expected}`);
    expect(signWebhook(webhook_secret, headers['X-SmartHealth-Timestamp']!, body)).toBe(headers['X-SmartHealth-Signature']);
    expect(w.db.rows<PosDeliveryDoc>(COLLECTIONS.posDeliveries).every((d) => d.status === 'pending' && d.attempts === 1)).toBe(true);
    // Not before its time, and then it arrives.
    expect(await bridge.dispatchPending()).toBe(0);
    for (const d of w.db.rows<PosDeliveryDoc>(COLLECTIONS.posDeliveries)) await w.deps.db!.collection(COLLECTIONS.posDeliveries).doc(d.id).update({ next_at: '2020-01-01T00:00:00.000Z' });
    status = 200;
    await bridge.dispatchPending();
    expect(w.db.rows<PosDeliveryDoc>(COLLECTIONS.posDeliveries).every((d) => d.status === 'sent')).toBe(true);
  });

  it('shows a test message and never calls an address inside our own network', async () => {
    await settings({ webhook_url: null });
    const shown = (await post('/pharmacy/pos/simulate', manager, { event: 'order.created' })).body;
    expect(JSON.parse(shown.body)).toMatchObject({ event: 'order.created', data: { test: true } });
    expect(shown.sent).toBeNull();
    for (const url of ['https://127.0.0.1/x', 'https://localhost/x', 'https://10.0.0.8/x', 'https://[::1]/x', 'https://169.254.169.254/latest']) expect((await settings({ webhook_url: url })).status).toBe(422);
    for (const ip of ['192.168.1.4', '172.20.0.1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1', '0.0.0.0', '100.64.0.1']) expect(isPrivateAddress(ip)).toBe(true);
    expect(isPrivateAddress('41.33.10.2')).toBe(false);
  });
});
