import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { gatewayReadiness, PaymobProvider } from '../../src/modules/payments/gateway.js';
import type { PaymentDoc } from '../../src/modules/payments/engine.js';
import { at, book, key, openClinic } from '../helpers/shop.js';
import { World } from '../helpers/world.js';

const SECRET = 'hmac-of-the-tests';
const ENV = {
  PAYMENT_GATEWAY: 'paymob' as const, PAYMOB_SECRET_KEY: 'egy_sk_test_unit', PAYMOB_PUBLIC_KEY: 'egy_pk_test_unit', PAYMOB_HMAC_SECRET: SECRET, PAYMOB_API_KEY: 'api-key-of-tests',
  PAYMOB_CARD_INTEGRATION_ID: 6741, PAYMOB_WALLET_INTEGRATION_ID: 6742, API_PUBLIC_URL: 'https://api.example.test/',
};
/** The transaction of Paymob's own documentation page about signatures. */
const SAMPLE = {
  amount_cents: 100000, created_at: '2024-06-13T11:33:44.592345', currency: 'EGP', error_occured: false, has_parent_transaction: false, id: 192036465, integration_id: 4097558, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false,
  is_standalone_payment: true, is_voided: false, order: { id: 217503754 }, owner: 302852, pending: false, source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' }, success: true,
};
const SAMPLE_TEXT = '1000002024-06-13T11:33:44.592345EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse217503754302852false2346MasterCardcardtrue';

describe('Paymob', () => {
  let w: World;
  let patient: string;
  let doctor: string;
  let calls: { url: string; body: Record<string, unknown>; auth: string | null }[];
  let inquiry: unknown;
  let orders: number;

  beforeEach(async () => {
    calls = [];
    orders = 5000;
    inquiry = null;
    vi.stubGlobal('fetch', async (url: string, init: { body: string; headers: Record<string, string> }) => {
      calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization ?? null });
      const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (url.endsWith('/v1/intention/')) return ok({ client_secret: 'egy_csk_test_1', intention_order_id: ++orders });
      if (url.endsWith('/api/auth/tokens')) return ok({ token: 'short-lived' });
      if (url.endsWith('/transaction_inquiry')) return inquiry ? ok(inquiry) : ok({}, 404);
      if (url.endsWith('/refund')) return ok({ id: 77, success: true });
      throw new Error(`unexpected ${url}`);
    });
    w = new World({ env: ENV });
    ({ doctor } = await openClinic(w));
    patient = w.patient();
  });
  afterEach(() => vi.unstubAllGlobals());

  const start = async (channel = 'card', time = '10:00') => {
    const subject_id = await book(w, patient, doctor, at(time));
    const res = await w.call('post', '/payments', patient, { subject_type: 'appointment', subject_id, method: 'FALLBACK_GATEWAY', channel }, key());
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body as { id: string; gateway: { checkout_url: string; is_test: boolean } };
  };
  const saved = (id: string) => w.db.row<PaymentDoc>(COLLECTIONS.payments, id)!;
  const transaction = (over: object = {}) => ({ ...SAMPLE, amount_cents: 40_000, id: 9001, integration_id: 6741, order: { id: orders, merchant_order_id: 'not-signed' }, ...over });
  const send = (obj: object, hmac = PaymobProvider.hmac(obj as never, SECRET)) => w.call('post', `/payments/webhooks/paymob?hmac=${hmac}`, '', { type: 'TRANSACTION', obj });
  const back = (payment_id: string, params: object = {}) => w.call('post', '/public/payments/return', '', { payment_id, params });

  it('signs the fields in the order of the documentation', () => {
    expect(PaymobProvider.hmac(SAMPLE, SECRET)).toBe(createHmac('sha512', SECRET).update(SAMPLE_TEXT).digest('hex'));
  });

  it('opens the page of the company with its own order, our address for the message and the way back', async () => {
    const p = await start('wallet');
    const [intent] = calls;
    expect(intent).toMatchObject({
      url: 'https://accept.paymob.com/v1/intention/', auth: `Token ${ENV.PAYMOB_SECRET_KEY}`,
      body: { amount: 40_000, currency: 'EGP', payment_methods: [6742], notification_url: 'https://api.example.test/v1/payments/webhooks/paymob' },
    });
    expect(intent!.body.redirection_url).toMatch(new RegExp(`/payment/callback\\?pid=${p.id}$`));
    expect(JSON.stringify(intent!.body)).not.toContain(patient);
    expect(p.gateway.checkout_url).toBe('https://accept.paymob.com/unifiedcheckout/?publicKey=egy_pk_test_unit&clientSecret=egy_csk_test_1');
    expect(p.gateway.is_test).toBe(true);
    expect(JSON.stringify(p)).not.toContain(ENV.PAYMOB_SECRET_KEY);
    expect(saved(p.id).gateway!.provider_ref).toBe('5001');
  });

  it('confirms with a signed message, once, and refuses a changed one', async () => {
    const p = await start();
    expect((await send(transaction(), '0'.repeat(128))).body.code).toBe('PAY_SIGNATURE_INVALID');
    const real = PaymobProvider.hmac(transaction() as never, SECRET);
    expect((await send(transaction({ amount_cents: 1 }), real)).body.code).toBe('PAY_SIGNATURE_INVALID');
    expect((await send(transaction())).body).toEqual({ received: true, duplicate: false });
    expect((await send(transaction())).body).toEqual({ received: true, duplicate: true });
    expect(saved(p.id)).toMatchObject({ status: 'CONFIRMED', paid_pt: 40_000 });
    expect((await back(p.id)).body).toMatchObject({ state: 'verified', amount_egp: 400, is_test: true });
  });

  it('a genuine message cannot be pointed at another payment', async () => {
    await start();
    const paid = transaction();
    const victim = await start('card', '12:00');
    // The unsigned number says "the other payment"; only the signed order number counts.
    expect((await send({ ...paid, order: { ...paid.order, merchant_order_id: victim.id } }, PaymobProvider.hmac(paid as never, SECRET))).status).toBe(200);
    expect(saved(victim.id).status).toBe('PROCESSING_GATEWAY');
    expect((await send({ ...paid, order: { id: orders } }, PaymobProvider.hmac(paid as never, SECRET))).body.code).toBe('PAY_SIGNATURE_INVALID');
  });

  it.each([
    ['a refund', { has_parent_transaction: true }], ['a transaction that was given back', { is_refunded: true }], ['a void', { is_voided: true }], ['an unfinished attempt', { pending: true }], ['a hold', { is_auth: true }],
    ['another currency', { currency: 'USD' }], ['an integration that is not ours', { integration_id: 1 }],
  ])('%s is answered politely and is not money', async (_name, over) => {
    const p = await start();
    expect((await send(transaction(over))).body).toEqual({ received: true, duplicate: false });
    expect(saved(p.id)).toMatchObject({ status: 'PROCESSING_GATEWAY', paid_pt: 0 });
  });

  it('a refused card can be tried again, as a new order, and the second try is paid', async () => {
    const p = await start();
    await send(transaction({ success: false }));
    expect((await back(p.id)).body.state).toBe('failed');
    const again = await w.call('post', `/payments/${p.id}/method`, patient, { method: 'FALLBACK_GATEWAY', channel: 'card' }, key());
    expect(again.body.status).toBe('PROCESSING_GATEWAY');
    const refs = calls.filter((c) => c.url.endsWith('/v1/intention/')).map((c) => c.body.special_reference);
    expect(new Set(refs).size).toBe(2);
    await send(transaction({ id: 9002 }));
    expect(saved(p.id)).toMatchObject({ status: 'CONFIRMED', paid_pt: 40_000 });
  });

  it('the way back counts only with a signature, also without a session', async () => {
    const p = await start();
    const { order, source_data, ...flat } = transaction();
    const params = Object.fromEntries(Object.entries({ ...flat, order: order.id, 'source_data.pan': source_data.pan, 'source_data.sub_type': source_data.sub_type, 'source_data.type': source_data.type }).map(([k, v]) => [k, String(v)]));
    expect((await back(p.id, { ...params, hmac: 'f'.repeat(128) })).body.state).toBe('pending');
    expect(saved(p.id).paid_pt).toBe(0);
    const good = await back(p.id, { ...params, hmac: PaymobProvider.hmac(transaction(), SECRET) });
    expect(good.body).toMatchObject({ state: 'verified', payment_id: p.id });
    expect(Object.keys(good.body).sort()).toEqual(['amount_egp', 'is_test', 'payment_id', 'reference', 'state']);
    // The message of the server comes later and changes nothing.
    expect((await send(transaction())).body.duplicate).toBe(true);
    expect((await back('00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });

  it('asks the company when no message came, and does not count the late message again', async () => {
    const p = await start();
    inquiry = transaction();
    const asked = await w.call('post', `/payments/${p.id}/reconcile`, patient, {});
    expect(asked.body).toMatchObject({ status: 'CONFIRMED', paid_egp: 400 });
    expect(calls.at(-1)).toMatchObject({ auth: 'Bearer short-lived', body: { auth_token: 'short-lived', order_id: 5001 } });
    expect((await send(transaction())).body.duplicate).toBe(true);
    expect(saved(p.id)).toMatchObject({ paid_pt: 40_000, refunds: [] });
  });

  it('gives the money back through the company', async () => {
    const p = await start();
    await send(transaction());
    await w.call('post', `/appointments/${saved(p.id).subject_id}/cancel`, patient, {});
    expect(calls.at(-1)).toMatchObject({ url: 'https://accept.paymob.com/api/acceptance/void_refund/refund', body: { transaction_id: '9001' } });
    expect(saved(p.id).status).toMatch(/REFUNDED$/);
  });

  it('tells the administrator what is missing, and never falls back to test payments', async () => {
    expect(gatewayReadiness({ ...ENV } as never)).toEqual({ mode: 'test', missing: [], warnings: [], webhook_url: 'https://api.example.test/v1/payments/webhooks/paymob' });
    expect(gatewayReadiness({ ...ENV, PAYMOB_SECRET_KEY: 'egy_sk_live_x', PAYMOB_API_KEY: undefined } as never)).toMatchObject({ mode: 'live', warnings: ['keys_of_two_modes', 'no_status_key'] });
    const half = new World({ env: { ...ENV, PAYMOB_HMAC_SECRET: undefined as never, PAYMOB_CARD_INTEGRATION_ID: undefined as never, PAYMOB_WALLET_INTEGRATION_ID: undefined as never } });
    const admin = half.user('admin', { aal: 'aal2' });
    const { gateway } = (await half.call('get', '/admin/finance', admin)).body;
    expect(gateway).toMatchObject({ enabled: false, mode: 'incomplete', missing: ['PAYMOB_HMAC_SECRET', 'PAYMOB_CARD_INTEGRATION_ID'] });
    expect(JSON.stringify(gateway)).not.toContain(ENV.PAYMOB_SECRET_KEY);
  });
});
