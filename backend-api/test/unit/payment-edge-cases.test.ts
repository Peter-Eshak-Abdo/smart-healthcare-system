import type { Firestore } from 'firebase-admin/firestore';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { COLLECTIONS, type OrderDoc } from '../../src/firebase/firestore-types.js';
import { orderService } from '../../src/modules/commerce/pos.js';
import type { PaymentDoc } from '../../src/modules/payments/engine.js';
import { SandboxProvider } from '../../src/modules/payments/gateway.js';
import { createPaymentService, paymentService } from '../../src/modules/payments/service.js';
import { cairoDate } from '../../src/shared/cairo-time.js';
import { address, at, AREA, book, cart, FAR_AREA, GENERIC, key, openClinic, openPharmacy, order, OTC, prescribe, RX, shelf, inTwoDays, visit } from '../helpers/shop.js';
import { PHARMACY, World } from '../helpers/world.js';

/** One test for each numbered case of docs/payment_edge_cases_and_stories.md, all through the real HTTP routes. */
describe('The 30 payment edge cases', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  let secretary: string;
  let manager: string;
  let staff: string;
  const REF = 'IPN12345678';

  beforeEach(async () => {
    w = new World();
    patient = w.patient();
    ({ doctor, secretary } = await openClinic(w));
    ({ manager, staff } = await openPharmacy(w));
  });

  const payment = (id: string) => w.db.row<PaymentDoc>(COLLECTIONS.payments, id)!;
  const ledger = (id: string) => w.db.rows<{ payment_id: string; type: string; amount_pt: number; reason: string | null; seq: number }>(COLLECTIONS.paymentLedger).filter((l) => l.payment_id === id);
  const post = (path: string, as: string, body: object = {}, headers = key()) => w.call('post', path, as, body, headers);
  const pay = (id: string, method = 'INSTAPAY', over: object = {}, headers = key(), type = 'appointment') => post('/payments', patient, { subject_type: type, subject_id: id, method, ...over }, headers);
  const prove = (id: string, reference = REF, amount_egp = 400, over: object = {}, headers = key()) => post(`/payments/${id}/proof`, patient, { reference, amount_egp, ...over }, headers);
  const decide = (id: string, body: object, as = secretary) => post(`/desk/payments/${id}/verify`, as, body);
  /** Redis restarts, so only the database still knows the request. */
  const forget = () => (w.redis as unknown as { store: Map<string, unknown> }).store.clear();
  const expire = (id: string) => {
    const past = new Date(Date.now() - 60_000).toISOString();
    w.db.seed(COLLECTIONS.payments, id, { ...payment(id), expires_at: past, open_until: past });
  };
  /** A visit that is fully paid by InstaPay. */
  async function paidVisit(time = '10:00', reference = REF) {
    const visitId = await book(w, patient, doctor, at(time));
    const p = (await pay(visitId)).body;
    const t = (await prove(p.id, reference)).body.transfers[0].id;
    const done = await decide(p.id, { transfer_id: t, decision: 'accept' });
    expect(done.body.status, JSON.stringify(done.body)).toBe('CONFIRMED');
    return { visitId, id: p.id as string };
  }

  it('1. a double click on "Pay now" makes one payment', async () => {
    const id = await book(w, patient, doctor);
    const once = key();
    const [a, b] = await Promise.all([pay(id, 'INSTAPAY', {}, once), pay(id, 'INSTAPAY', {}, once)]);
    // The second click is refused while the first is running, or gets the same answer.
    expect([a.status, b.status].filter((s) => s === 201).length).toBeGreaterThanOrEqual(1);
    const other = await pay(id, 'INSTAPAY', {}, key());
    expect(other.status).toBe(201);
    expect(w.db.rows(COLLECTIONS.payments)).toHaveLength(1);
    expect((await post('/payments', patient, { subject_type: 'appointment', subject_id: id, method: 'CASH' }, {} as never)).body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('2. two InstaPay transfers for one visit: the second becomes credit', async () => {
    const { id } = await paidVisit();
    const second = await prove(id, 'IPN99999999');
    expect(second.body.status).toBe('AWAITING_VERIFICATION');
    const t = second.body.transfers.find((x: { status: string }) => x.status === 'pending').id;
    const done = await decide(id, { transfer_id: t, decision: 'accept' });
    expect(done.body).toMatchObject({ status: 'CONFIRMED', due_egp: 400, paid_egp: 800, refunded_egp: 400 });
    expect((await w.call('get', '/payments/credits', patient)).body.data).toMatchObject([{ payee_id: doctor, balance_egp: 400 }]);
    // And the credit pays for the next visit.
    const next = await book(w, patient, doctor, at('15:00'));
    expect((await pay(next, 'CASH', { use_credit: true })).body).toMatchObject({ status: 'CONFIRMED', paid_egp: 400 });
  });

  it('3. nobody confirms the transfer in time: reconciliation, the visit stays held, a dispute is possible', async () => {
    const visitId = await book(w, patient, doctor);
    const p = (await pay(visitId)).body;
    await prove(p.id);
    expire(p.id);
    await paymentService(w.deps).sweep();
    expect(payment(p.id).status).toBe('PENDING_RECONCILIATION');
    expect(visit(w, visitId).status).toBe('booked');
    const dispute = await post(`/payments/${p.id}/dispute`, patient, { category: 'not_received', reason: 'The money left my account' });
    expect(dispute.body.status).toBe('DISPUTED');
  });

  it('4. a reference that was used before is refused, and a fake one is rejected with a reason', async () => {
    await paidVisit();
    const second = (await pay(await book(w, patient, doctor, at('11:00')))).body;
    const used = await prove(second.id, REF);
    expect(used.status).toBe(409);
    expect(used.body.code).toBe('PAY_REFERENCE_USED');
    expect(w.db.rows<{ flag_type: string }>(COLLECTIONS.securityFlags).map((f) => f.flag_type)).toContain('payment_duplicate_reference');

    const fake = (await prove(second.id, 'FAKE-000001')).body;
    expect((await decide(second.id, { transfer_id: fake.transfers[0].id, decision: 'reject' })).status).toBe(422);
    const rejected = await decide(second.id, { transfer_id: fake.transfers[0].id, decision: 'reject', reason: 'The picture cannot be read' });
    expect(rejected.body).toMatchObject({ status: 'FAILED', paid_egp: 0 });
    expect(rejected.body.transfers[0].reason).toBe('The picture cannot be read');
    expect((await prove(second.id, 'IPN55555555')).body.status).toBe('AWAITING_VERIFICATION');
  });

  it('5. too little money: partly paid, the rest in cash or by a second transfer', async () => {
    const p = (await pay(await book(w, patient, doctor))).body;
    const t = (await prove(p.id, REF, 400)).body.transfers[0].id;
    const part = await decide(p.id, { transfer_id: t, decision: 'accept', received_egp: 250 });
    expect(part.body).toMatchObject({ status: 'PARTIALLY_PAID', paid_egp: 250, remaining_egp: 150 });
    expect((await post(`/desk/payments/${p.id}/collect`, secretary, { amount_egp: 200 })).status).toBe(422);
    expect((await post(`/desk/payments/${p.id}/collect`, secretary, { amount_egp: 150 })).body).toMatchObject({ status: 'CONFIRMED', remaining_egp: 0 });

    const q = (await pay(await book(w, patient, doctor, at('12:00')))).body;
    const t1 = (await prove(q.id, 'IPN00000001')).body.transfers[0].id;
    await decide(q.id, { transfer_id: t1, decision: 'accept', received_egp: 300 });
    const again = (await prove(q.id, 'IPN00000002', 100)).body;
    const t2 = again.transfers.find((x: { status: string }) => x.status === 'pending').id;
    expect((await decide(q.id, { transfer_id: t2, decision: 'accept' })).body.status).toBe('CONFIRMED');
  });

  it('6. too much money: the excess goes back or becomes credit', async () => {
    const p = (await pay(await book(w, patient, doctor))).body;
    const t = (await prove(p.id, REF, 500)).body.transfers[0].id;
    const out = (await decide(p.id, { transfer_id: t, decision: 'accept', excess: 'refund' })).body;
    expect(out.status).toBe('REFUND_PENDING');
    expect(out.refunds).toMatchObject([{ kind: 'excess', amount_egp: 100, status: 'needs_destination' }]);
    await post(`/payments/${p.id}/refund-choice`, patient, { destination: 'ipa', ipa: 'mona@instapay' });
    const sent = await post(`/desk/payments/${p.id}/refund-done`, secretary, { refund_id: out.refunds[0].id, reference: 'BACK123456' });
    expect(sent.body).toMatchObject({ status: 'CONFIRMED', refunded_egp: 100 });
  });

  it('7. the window closed although the patient had paid: a late proof is still taken', async () => {
    const p = (await pay(await book(w, patient, doctor))).body;
    expire(p.id);
    await paymentService(w.deps).sweep();
    expect(payment(p.id).status).toBe('EXPIRED');
    const late = (await prove(p.id)).body;
    expect(late.status).toBe('AWAITING_VERIFICATION');
    expect(late.transfers[0].late).toBe(true);
    expect((await decide(p.id, { transfer_id: late.transfers[0].id, decision: 'accept' })).body.status).toBe('CONFIRMED');
  });

  it('8. the answer was lost: the same key gives the same answer and changes nothing', async () => {
    const p = (await pay(await book(w, patient, doctor))).body;
    const once = key();
    const first = await prove(p.id, REF, 400, {}, once);
    const lines = ledger(p.id).length;
    // Also when Redis has forgotten the request.
    forget();
    const again = await prove(p.id, REF, 400, {}, once);
    expect(again.status).toBe(200);
    expect(again.body.transfers).toEqual(first.body.transfers);
    expect(ledger(p.id)).toHaveLength(lines);

    const body = cart([{ drug_id: OTC.id, quantity: 1 }]);
    const o = key();
    const one = await order(w, patient, body, o);
    forget();
    expect((await order(w, patient, body, o)).order.id).toBe(one.order.id);
    expect(shelf(w, OTC.id).reserved).toBe(1);
  });

  it('9. offline: nothing is sent without a key, and a draft priced long ago is checked again', async () => {
    // The apps keep a draft and block the button; the server makes sure that an old draft cannot buy at an old price.
    const body = { ...cart([{ drug_id: OTC.id, quantity: 2 }]), expected_total_egp: 99 };
    const res = await post('/orders', patient, body);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ detail: 'price_changed', total_egp: 120 });
    expect(w.db.rows(COLLECTIONS.pharmacyOrders)).toHaveLength(0);
  });

  it('10. the patient cancels after paying: how much goes back depends on the time', async () => {
    const early = await paidVisit();
    await post(`/appointments/${early.visitId}/cancel`, patient, {});
    expect(payment(early.id)).toMatchObject({ status: 'REFUND_PENDING', closed: true });
    expect(payment(early.id).refunds).toMatchObject([{ kind: 'cancel', amount_pt: 40_000 }]);

    const late = await paidVisit('12:00', 'IPN22222222');
    w.db.seed(COLLECTIONS.appointments, late.visitId, { ...visit(w, late.visitId), starts_at: new Date(Date.now() + 5 * 3_600_000).toISOString() });
    await post(`/appointments/${late.visitId}/cancel`, patient, {});
    expect(payment(late.id).refunds).toMatchObject([{ amount_pt: 20_000 }]);
  });

  it('11. the doctor has an emergency: everybody is told and can move or get the money back', async () => {
    const a = await paidVisit('10:00');
    const b = await paidVisit('11:00', 'IPN33333333');
    const leave = await post('/clinic/leaves', secretary, { date_from: inTwoDays(), date_to: inTwoDays(), part: 'full', reason: 'Emergency' });
    expect(leave.status, JSON.stringify(leave.body)).toBe(201);
    const id = leave.body.data[0].id;
    expect(leave.body.data[0].affected).toBe(2);
    expect((await post(`/clinic/leaves/${id}/resolve`, secretary, { action: 'reschedule' })).body).toMatchObject({ handled: 2, refunds_opened: 0 });
    expect(visit(w, a.visitId).must_move).toBe(true);
    const out = await post(`/clinic/leaves/${id}/resolve`, doctor, { action: 'refund' });
    expect(out.body).toMatchObject({ handled: 2, refunds_opened: 2 });
    for (const p of [a, b]) expect(payment(p.id)).toMatchObject({ status: 'REFUND_PENDING', closed: true });
    // The clinic's fault, so all of it goes back whatever the time.
    expect(payment(a.id).refunds).toMatchObject([{ amount_pt: 40_000 }]);
  });

  it('12. a visit changes its type after it was paid: the difference is paid or given back', async () => {
    const { visitId, id } = await paidVisit();
    const down = await post(`/appointments/${visitId}/visit-type`, secretary, { visit_type: 'follow_up' });
    expect(down.status, JSON.stringify(down.body)).toBe(200);
    expect(payment(id)).toMatchObject({ due_pt: 15_000 });
    expect(payment(id).refunds).toMatchObject([{ kind: 'partial', amount_pt: 25_000 }]);

    const other = await book(w, patient, doctor, at('12:00'));
    await post(`/appointments/${other}/visit-type`, secretary, { visit_type: 'follow_up' });
    const p = (await pay(other, 'CASH')).body;
    await post(`/desk/payments/${p.id}/collect`, secretary, { amount_egp: 150 });
    await post(`/appointments/${other}/visit-type`, secretary, { visit_type: 'new' });
    expect(payment(p.id)).toMatchObject({ status: 'PARTIALLY_PAID', due_pt: 40_000 });
  });

  /** An InstaPay order that the pharmacy has confirmed. */
  async function paidOrder(items: Parameters<typeof cart>[0], reference = 'ORD12345678') {
    const o = await order(w, patient, cart(items, { method: 'INSTAPAY' }));
    const amount = (o.payment as unknown as { due_egp: number }).due_egp;
    const t = (await prove(o.payment.id, reference, amount)).body.transfers[0].id;
    expect((await decide(o.payment.id, { transfer_id: t, decision: 'accept' }, staff)).body.status).toBe('CONFIRMED');
    return o;
  }
  const row = (id: string) => w.db.row<OrderDoc>(COLLECTIONS.pharmacyOrders, id)!;

  it('13. a medicine is missing after payment: a partial order gives its price back, or an equivalent is used', async () => {
    const rx = await prescribe(w, doctor, patient);
    const o = await paidOrder([{ drug_id: RX.id, quantity: 1, prescription_item_id: rx.item }, { drug_id: OTC.id, quantity: 2 }]);
    expect((await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: row(o.order.id).version })).status).toBe(200);

    const offer = await post(`/pharmacy/orders/${o.order.id}/substitute`, staff, { key: o.order.items[0]!.key, drug_id: GENERIC.id });
    expect(offer.status, JSON.stringify(offer.body)).toBe(200);
    const yes = await post(`/orders/${o.order.id}/substitute`, patient, { key: o.order.items[0]!.key, approve: true });
    expect(yes.body.items[0]).toMatchObject({ drug_id: GENERIC.id, substitute: { approved: true } });
    expect(shelf(w, RX.id).reserved).toBe(0);
    expect(shelf(w, GENERIC.id).reserved).toBe(1);

    const pack = await post(`/pharmacy/orders/${o.order.id}/pack`, staff, { version: row(o.order.id).version, packed: [{ key: o.order.items[1]!.key, quantity: 0 }] });
    expect(pack.status, JSON.stringify(pack.body)).toBe(200);
    expect(pack.body).toMatchObject({ partial_dispensed: true, total_egp: 70 });
    expect(payment(o.payment.id).refunds).toMatchObject([{ kind: 'partial', amount_pt: 10_000, reason: 'partial_dispensed' }]);
    expect(shelf(w, OTC.id)).toMatchObject({ reserved: 0 });
  });

  it('14. the cart changes right before the pharmacist confirms: the old version is refused', async () => {
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 1 }]));
    const edit = await w.call('put', `/orders/${o.order.id}`, patient, { version: o.order.version, items: [{ drug_id: OTC.id, quantity: 3 }] }, key());
    expect(edit.status, JSON.stringify(edit.body)).toBe(200);
    expect(edit.body.total_egp).toBe(170);
    expect(payment(o.payment.id).due_pt).toBe(17_000);
    expect(shelf(w, OTC.id).reserved).toBe(3);
    const stale = await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: o.order.version });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('CONFLICT_VERSION');
    expect((await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: edit.body.version })).status).toBe(200);
    expect((await w.call('put', `/orders/${o.order.id}`, patient, { version: edit.body.version + 1, items: [{ drug_id: OTC.id, quantity: 1 }] }, key())).status).toBe(409);
  });

  it('15. two patients want the last pack: one of them gets it', async () => {
    const other = w.patient();
    await w.call('put', `/pharmacy/stock/${OTC.id}`, manager, { drug_id: OTC.id, batches: [{ batch: 'L', expires: '2099-01-01', quantity: 1 }], sell_price_egp: 50 });
    const body = cart([{ drug_id: OTC.id, quantity: 1 }]);
    const [a, b] = await Promise.all([post('/orders', patient, body), post('/orders', other, body)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect([a, b].find((r) => r.status === 409)!.body.code).toBe('ORDER_OUT_OF_STOCK');
    expect(shelf(w, OTC.id).reserved).toBe(1);
  });

  /** A cash order that is with the courier. */
  async function onTheWay(items = [{ drug_id: OTC.id, quantity: 2 }] as Parameters<typeof cart>[0], who = patient) {
    const o = await order(w, who, cart(items));
    for (const [step, body] of [['verify', {}], ['pack', {}]] as const) {
      const res = await post(`/pharmacy/orders/${o.order.id}/${step}`, staff, { version: row(o.order.id).version, ...body });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    expect((await post(`/pharmacy/orders/${o.order.id}/dispatch`, staff, { courier_name: 'Ali', courier_phone: '01512345678' })).status).toBe(200);
    return o;
  }

  it('16. cash on delivery is refused: packs and prescription go back, and after three times it must be prepaid', async () => {
    for (let i = 0; i < 3; i += 1) {
      const o = await onTheWay();
      expect(shelf(w, OTC.id).batches[0]!.quantity).toBe(8);
      expect((await post(`/pharmacy/orders/${o.order.id}/result`, staff, { result: 'cod_refused' })).body.status).toBe('cod_refused');
      expect(shelf(w, OTC.id)).toMatchObject({ reserved: 0, batches: [{ quantity: 10 }] });
      expect(payment(o.payment.id).status).toBe('CANCELLED');
    }
    const blocked = await post('/orders', patient, cart([{ drug_id: OTC.id, quantity: 1 }]));
    expect(blocked.body.code).toBe('ORDER_COD_BLOCKED');
    expect((await post('/orders', patient, cart([{ drug_id: OTC.id, quantity: 1 }], { method: 'INSTAPAY' }))).status).toBe(201);
  });

  it('17. nobody opens the door: another attempt, and after the last one the packs go back', async () => {
    const rx = await prescribe(w, doctor, patient);
    const o = await onTheWay([{ drug_id: RX.id, quantity: 1, prescription_item_id: rx.item }]);
    const call = (result: string) => post(`/pharmacy/orders/${o.order.id}/result`, staff, { result });
    const first = await call('unreachable');
    expect(first.body).toMatchObject({ status: 'delivery_failed', attempts: 1, delivery: { backup_phone: '+201212345678' } });
    expect(first.body.next_attempt_at).toBeTruthy();
    await post(`/pharmacy/orders/${o.order.id}/dispatch`, staff, { courier_name: 'Ali' });
    await call('unreachable');
    await post(`/pharmacy/orders/${o.order.id}/dispatch`, staff, { courier_name: 'Ali' });
    expect((await call('unreachable')).status).toBe(409);
    expect((await call('returned')).body.status).toBe('cancelled');
    expect(shelf(w, RX.id).batches[0]!.quantity).toBe(10);
    // The prescription can be used again, and the dispensing ledger keeps both lines.
    expect(w.db.row<{ status: string }>(COLLECTIONS.prescriptions, rx.id)!.status).toBe('pending');
    expect(w.db.rows<{ reversed_at: string | null }>(COLLECTIONS.dispensations)[0]!.reversed_at).toBeTruthy();
  });

  it('18. another district changes the delivery fee before the order is confirmed', async () => {
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 1 }], { district: AREA, delivery: { address: address(FAR_AREA), phone: '01012345678' } }));
    // The fee follows the address, not the district of the quote.
    expect(o.order).toMatchObject({ delivery_fee_egp: 35, total_egp: 85 });
    const back = await w.call('put', `/orders/${o.order.id}`, patient, { version: o.order.version, items: [{ drug_id: OTC.id, quantity: 1 }], delivery: { address: address(AREA), phone: '01012345678' } }, key());
    expect(back.body).toMatchObject({ delivery_fee_egp: 20, total_egp: 70 });
    expect(payment(o.payment.id).due_pt).toBe(7_000);
    const nowhere = await post('/orders', patient, cart([{ drug_id: OTC.id, quantity: 1 }], { delivery: { address: address('02-01'), phone: '01012345678' } }));
    expect(nowhere.body).toMatchObject({ code: 'ORDER_NOT_AVAILABLE', detail: 'area_not_covered' });
  });

  it('19. InstaPay is down: the same payment goes on through the fallback and the booking stays', async () => {
    const visitId = await book(w, patient, doctor);
    const p = (await pay(visitId)).body;
    const admin = w.user('admin', { aal: 'aal2' });
    expect((await w.call('put', '/admin/finance/instapay', admin, { available: false, note: 'Bank network down' })).status).toBe(200);
    const options = (await w.call('get', `/payments/options?subject_type=appointment&subject_id=${visitId}`, patient)).body;
    expect(options.methods[0]).toMatchObject({ method: 'INSTAPAY', available: false, note: 'instapay_outage' });
    const moved = await post(`/payments/${p.id}/method`, patient, { method: 'FALLBACK_GATEWAY', channel: 'fawry' });
    expect(moved.body).toMatchObject({ id: p.id, reference: p.reference, status: 'PROCESSING_GATEWAY' });
    expect(moved.body.gateway.fawry_code).toMatch(/^\d{9}$/);
    expect((await post(`/payments/${p.id}/sandbox`, patient, { outcome: 'approve' })).body.status).toBe('CONFIRMED');
    expect(visit(w, visitId).status).toBe('booked');
    expect((await w.call('get', '/admin/finance', admin)).body.failover.switched).toBe(1);
  });

  it('20. the gateway gives no answer: a second attempt is locked until the company has been asked', async () => {
    const p = (await pay(await book(w, patient, doctor), 'FALLBACK_GATEWAY')).body;
    const unclear = await post(`/payments/${p.id}/sandbox`, patient, { outcome: 'timeout_paid' });
    expect(unclear.body).toMatchObject({ status: 'PROCESSING_GATEWAY', gateway: { unresolved: true } });
    const retry = await post(`/payments/${p.id}/method`, patient, { method: 'INSTAPAY' });
    expect(retry.body.code).toBe('PAY_GATEWAY_UNRESOLVED');
    let asked = await post(`/payments/${p.id}/reconcile`, patient);
    if (asked.body.status === 'PROCESSING_GATEWAY') asked = await post(`/payments/${p.id}/reconcile`, patient);
    expect(asked.body).toMatchObject({ status: 'CONFIRMED', paid_egp: 400 });
  });

  it('21. the company sends its message twice: the money counts once', async () => {
    const p = (await pay(await book(w, patient, doctor), 'FALLBACK_GATEWAY')).body;
    const provider = paymentService(w.deps).provider as SandboxProvider;
    const event = provider.event(payment(p.id), 'approve');
    const send = (signature: string) => post('/payments/webhooks/sandbox', '', event, { 'x-smarthealth-signature': signature } as never);
    expect((await send('0'.repeat(64))).body.code).toBe('PAY_SIGNATURE_INVALID');
    expect((await send(provider.sign(event))).body).toEqual({ received: true, duplicate: false });
    expect((await send(provider.sign(event))).body).toEqual({ received: true, duplicate: true });
    expect(payment(p.id)).toMatchObject({ status: 'CONFIRMED', paid_pt: 40_000 });
    expect(ledger(p.id).filter((l) => l.type === 'PAYMENT_IN')).toHaveLength(1);
  });

  it('22. a price from the phone is never used', async () => {
    const good = cart([{ drug_id: OTC.id, quantity: 1 }]);
    for (const extra of [{ total_egp: 1 }, { delivery_fee_egp: 0 }, { discount_egp: 50 }]) expect((await post('/orders', patient, { ...good, ...extra })).status).toBe(422);
    expect((await post('/orders', patient, { ...good, items: [{ drug_id: OTC.id, quantity: 1, unit_price_egp: 1 }] })).status).toBe(422);
    expect((await post('/orders', patient, { ...good, items: [{ drug_id: OTC.id, quantity: -1 }] })).status).toBe(422);
    const wrong = await pay(await book(w, patient, doctor), 'CASH', { expected_amount_egp: 1 });
    expect(wrong.body).toMatchObject({ detail: 'price_changed', amount_egp: 400 });
    expect((await order(w, patient, good)).order.total_egp).toBe(70);
  });

  it('23. the prescription ran out or was cancelled while it was in the cart', async () => {
    const rx = await prescribe(w, doctor, patient);
    const body = cart([{ drug_id: RX.id, quantity: 1, prescription_item_id: rx.item }]);
    const doc = w.db.row(COLLECTIONS.prescriptions, rx.id)!;
    for (const [change, reason] of [[{ expires_at: '2020-01-01T00:00:00.000Z' }, 'rx_expired'], [{ status: 'cancelled' }, 'rx_cancelled']] as const) {
      await w.deps.db!.collection(COLLECTIONS.prescriptions).doc(rx.id).set({ ...doc, ...change });
      const quote = await post('/orders/quote', patient, { pharmacy_id: PHARMACY, fulfilment: 'pickup', items: body.items });
      expect(quote.body).toMatchObject({ can_order: false, lines: [{ blocked: reason }] });
      expect((await post('/orders', patient, body)).body).toMatchObject({ code: 'ORDER_NOT_AVAILABLE', detail: reason });
    }
    expect(w.db.rows(COLLECTIONS.payments)).toHaveLength(0);
    // And without a prescription it cannot be ordered at all.
    expect((await post('/orders', patient, cart([{ drug_id: RX.id, quantity: 1 }]))).body.detail).toBe('rx_required');
  });

  it('24. a prescription that pharmacy A has dispensed cannot be ordered at pharmacy B', async () => {
    const rx = await prescribe(w, doctor, patient);
    const line = { drug_id: RX.id, quantity: 1, prescription_item_id: rx.item };
    const o = await order(w, patient, cart([line]));
    expect((await post('/orders', patient, cart([line]))).body.detail).toBe('rx_in_other_order');
    await post(`/pharmacy/orders/${o.order.id}/verify`, staff, { version: 1 });
    expect((await post(`/pharmacy/orders/${o.order.id}/pack`, staff, { version: 2 })).status).toBe(200);
    await post(`/pharmacy/orders/${o.order.id}/dispatch`, staff, { courier_name: 'Ali' });
    await post(`/pharmacy/orders/${o.order.id}/result`, staff, { result: 'delivered', cash_egp: 70 });
    expect(w.db.row<{ status: string }>(COLLECTIONS.prescriptions, rx.id)!.status).toBe('dispensed');

    const settings = w.db.row(COLLECTIONS.pharmacySettings, PHARMACY)!;
    w.db.seed(COLLECTIONS.pharmacySettings, 'pharmacy-b', { ...settings, id: 'pharmacy-b' });
    w.db.seed(COLLECTIONS.pharmacyStock, `pharmacy-b_${RX.id}`, { ...shelf(w, RX.id), id: `pharmacy-b_${RX.id}`, pharmacy_id: 'pharmacy-b' });
    expect((await post('/orders', patient, { ...cart([line]), pharmacy_id: 'pharmacy-b' })).body.detail).toBe('rx_dispensed');
  });

  it('25. cash was entered by mistake: a void with a reason, and both lines stay in the ledger', async () => {
    const p = (await pay(await book(w, patient, doctor), 'CASH')).body;
    const taken = (await post(`/desk/payments/${p.id}/collect`, secretary, { amount_egp: 400 })).body;
    const transfer_id = taken.transfers[0].id;
    expect((await post(`/desk/payments/${p.id}/void`, secretary, { transfer_id })).status).toBe(422);
    const voided = await post(`/desk/payments/${p.id}/void`, secretary, { transfer_id, reason: 'Wrong patient' });
    expect(voided.body).toMatchObject({ status: 'PENDING_AT_DESK', paid_egp: 0 });
    const book2 = await w.call('get', `/payments/${p.id}/ledger`, doctor);
    expect(book2.body.chain_ok).toBe(true);
    expect(book2.body.entries.filter((e: { amount_egp: number }) => e.amount_egp !== 0)).toMatchObject([{ type: 'PAYMENT_IN', amount_egp: 400 }, { type: 'VOID', amount_egp: -400, reason: 'Wrong patient' }]);
    // Somebody who changes a line in the database is found out.
    const line = ledger(p.id).find((l) => l.type === 'PAYMENT_IN')! as never as { id: string };
    w.db.seed(COLLECTIONS.paymentLedger, line.id, { ...line, amount_pt: 1 });
    expect((await w.call('get', `/payments/${p.id}/ledger`, doctor)).body.chain_ok).toBe(false);
  });

  it('26. the shift ends while a transfer is being checked: it goes back to the queue with the handover note', async () => {
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 1 }], { method: 'INSTAPAY' }));
    await prove(o.payment.id, 'ORD00000001', 70);
    await post('/pharmacy/shifts/clock-in', staff, { name: 'morning', opening_cash_egp: 100 });
    expect((await post(`/desk/payments/${o.payment.id}/claim`, staff)).body.claimed_by.id).toBe(staff);
    expect((await post('/pharmacy/shifts/clock-out', staff, { counted_cash_egp: 100, notes: 'One transfer left' })).status).toBe(200);
    const next = w.employee('pharmacy_staff', PHARMACY);
    const seen = (await w.call('get', '/pharmacy/shifts', next)).body;
    expect(seen).toMatchObject({ waiting_payments: 1, handover_note: 'One transfer left' });
    expect((await post(`/desk/payments/${o.payment.id}/claim`, next)).body.claimed_by.id).toBe(next);
  });

  it('27. a refund without a saved address: the patient is asked, or takes credit', async () => {
    const { visitId, id } = await paidVisit();
    await post(`/appointments/${visitId}/cancel`, patient, {});
    expect(payment(id).refunds).toMatchObject([{ status: 'needs_destination', destination: null }]);
    expect((await post(`/payments/${id}/refund-choice`, patient, { destination: 'ipa' })).status).toBe(422);
    expect((await post(`/payments/${id}/refund-choice`, patient, { destination: 'credit' })).body).toMatchObject({ status: 'REFUNDED' });

    // With an address in the profile nobody has to ask.
    expect((await w.call('put', '/me/profile', patient, { refund_ipa: 'mona@instapay' })).status).toBe(200);
    const second = await paidVisit('11:00', 'IPN44444444');
    await post(`/appointments/${second.visitId}/cancel`, patient, {});
    const shown = (await w.call('get', `/payments/${second.id}`, secretary)).body;
    expect(shown.refunds).toMatchObject([{ status: 'pending', destination: 'ipa', ipa: 'mona@instapay' }]);
  });

  it('28. a booking in the app and a walk-in at the desk want the same time: one of them gets it', async () => {
    // Walk-ins are for today, so the clock stands at eight in the morning of a working day.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(at('08:00')) });
    onTestFinished(() => void vi.useRealTimers());
    const starts_at = at('13:00', cairoDate());
    const [a, b] = await Promise.all([
      post('/appointments', patient, { doctor_id: doctor, starts_at }),
      post('/clinic/queue/walk-ins', secretary, { name: 'Walk In', starts_at }),
    ]);
    const codes = [a.status, b.status];
    expect(codes.filter((s) => s === 201), JSON.stringify([a.body, b.body])).toHaveLength(1);
    expect(codes, JSON.stringify([a.body, b.body])).toContain(409);
  });

  it('29. the database has no reads left: the receipt comes from the saved copy and is refreshed later', async () => {
    const { id } = await paidVisit();
    const live = await w.call('get', `/payments/${id}/receipt`, patient);
    expect(live.body).toMatchObject({ from_snapshot: false, receipt: { paid_egp: 400, payment_reference: payment(id).reference } });
    const spent = async () => Promise.reject(Object.assign(new Error('RESOURCE_EXHAUSTED'), { code: 8 }));
    const db = { collection: (name: string) => (name === COLLECTIONS.payments ? { doc: () => ({ get: spent }) } : w.db.asFirestore().collection(name)) };
    const service = createPaymentService({ ...w.deps, db: db as unknown as Firestore });
    const copy = await service.receipt(id, (p) => p.payer_id === patient);
    const stranger = service.receipt(id, (p) => p.payer_id === 'somebody-else');
    await expect(stranger).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    expect(copy.from_snapshot).toBe(true);
    expect(copy.receipt).toEqual(live.body.receipt);

    // The QR code opens a check without names.
    const code = (live.body.receipt.verify_url as string).split('/receipt/')[1]!;
    const check = (await w.call('get', `/public/receipts/${code}`, '')).body;
    expect(check).toMatchObject({ valid: true, paid_egp: 400 });
    expect(JSON.stringify(check)).not.toContain('Test patient');
    expect((await w.call('get', `/public/receipts/${code.slice(0, -1)}${code.endsWith('0') ? '1' : '0'}`, '')).body.valid).toBe(false);
  });

  it('30. a dispute is seen by the pharmacy and the administrator and ends with a written decision', async () => {
    const o = await paidOrder([{ drug_id: OTC.id, quantity: 1 }]);
    const id = o.payment.id;
    expect((await post(`/payments/${id}/dispute`, patient, { category: 'item_problem', reason: 'The box was open' })).body).toMatchObject({ status: 'DISPUTED', dispute: { status: 'open' } });
    expect((await w.call('get', '/desk/payments?view=disputes', manager)).body.data).toHaveLength(1);
    const admin = w.user('admin', { aal: 'aal2' });
    expect((await w.call('get', '/admin/payments?view=disputes', admin)).body.data).toHaveLength(1);
    // The employee who took the money does not decide.
    expect((await post(`/desk/payments/${id}/resolve-dispute`, staff, { resolution: 'keep', reason: 'Nothing wrong' })).status).toBe(403);
    const end = await post(`/desk/payments/${id}/resolve-dispute`, manager, { resolution: 'refund', amount_egp: 50, reason: 'Pack replaced by refund' });
    expect(end.body).toMatchObject({ dispute: { status: 'resolved' }, refunds: [{ amount_egp: 50 }] });
    expect(ledger(id).map((l) => l.type)).toEqual(expect.arrayContaining(['DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'REFUND_OPENED']));
    expect(w.auditActions()).toEqual(expect.arrayContaining(['PAYMENT_DISPUTE_OPENED', 'PAYMENT_DISPUTE_RESOLVED']));
  });

  it('orders that nobody paid give their packs back the next day', async () => {
    const o = await order(w, patient, cart([{ drug_id: OTC.id, quantity: 2 }], { method: 'INSTAPAY' }));
    expire(o.payment.id);
    await paymentService(w.deps).sweep();
    expect(row(o.order.id).payment_status).toBe('EXPIRED');
    w.db.seed(COLLECTIONS.pharmacyOrders, o.order.id, { ...row(o.order.id), updated_at: '2020-01-01T00:00:00.000Z' });
    expect(await orderService(w.deps).releaseUnpaid()).toBe(1);
    expect(row(o.order.id).status).toBe('cancelled');
    expect(shelf(w, OTC.id).reserved).toBe(0);
  });

  it('a late proof for a visit whose time was given away returns the money', async () => {
    const clinic = await openClinic(w, { prepay_required: true });
    const visitId = await book(w, patient, clinic.doctor);
    const p = (await pay(visitId)).body;
    expire(p.id);
    await paymentService(w.deps).sweep();
    expect(visit(w, visitId).status).toBe('cancelled');
    const late = (await prove(p.id)).body;
    expect(late.status, JSON.stringify(late)).toBe('AWAITING_VERIFICATION');
    const done = (await decide(p.id, { transfer_id: late.transfers[0].id, decision: 'accept' }, clinic.secretary)).body;
    expect(done.status, JSON.stringify(done)).toBe('REFUND_PENDING');
    expect(done.refunds).toMatchObject([{ amount_egp: 400 }]);
  });

  it('the administrator sees the figures and exports the ledger without names or medicines', async () => {
    await paidVisit();
    await pay(await book(w, patient, doctor, at('11:00')), 'CASH');
    const admin = w.user('admin', { aal: 'aal2' });
    expect((await w.call('get', '/admin/finance', admin)).body).toMatchObject({ open_disputes: 0, duplicate_references: [], instapay: { available: true } });
    const csv = (await w.call('get', '/admin/finance/export', admin)).text;
    expect(csv.split('\n')[0]).toBe('at,payment_id,line,type,from_status,to_status,amount_egp,method,paid_through,payee,actor_id,actor_role,reference,hash');
    expect(csv).toContain('PAYMENT_IN');
    expect(csv).not.toMatch(/Test patient|diagnos|drug/i);
    expect(w.auditActions()).toContain('PAYMENT_LEDGER_EXPORTED');
    expect((await w.call('get', '/admin/finance/export', doctor)).status).toBe(403);
  });
});
