import type { GatewayChannel, SandboxOutcome } from '@smarthealth/contracts';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AppDeps } from '../../app-deps.js';
import { remainingPt, type PaymentDoc } from './engine.js';

export type GatewayAnswer = 'paid' | 'failed' | 'pending' | 'unknown';
/** `event` is there when the company told which transaction it was; its message may still arrive and is the same one. */
export interface StatusAnswer {
  state: GatewayAnswer;
  event?: WebhookEvent;
}
export interface CheckoutRequest {
  payment_id: string;
  reference: string;
  amount_pt: number;
  channel: GatewayChannel;
  /** The page of the portal that the company opens after the payment. */
  return_url: string;
}
export interface Checkout {
  provider_ref: string;
  checkout_url: string | null;
  fawry_code: string | null;
}
export interface WebhookEvent {
  event_id: string;
  provider_ref: string;
  status: 'paid' | 'failed';
  amount_pt: number;
  transaction_ref: string;
}

/**
 * One payment company. The payment engine only knows this interface, so another company is one more file here and
 * nothing else. The card number never reaches SmartHealth: it is typed on the page of the company.
 */
export interface PaymentProvider {
  id: 'sandbox' | 'paymob';
  is_test: boolean;
  channels: readonly GatewayChannel[];
  createCheckout(p: CheckoutRequest): Promise<Checkout>;
  status(gateway: NonNullable<PaymentDoc['gateway']>): Promise<StatusAnswer>;
  /** Null when the signature is wrong, `ignored` for a genuine message that is not about a payment. */
  readWebhook(headers: Record<string, string | undefined>, body: unknown): WebhookEvent | 'ignored' | null;
  /** The same, from the address that the browser comes back with. */
  readReturn?(params: Record<string, string>): WebhookEvent | 'ignored' | null;
  refund(p: { provider_ref: string; transaction_ref: string | null; amount_pt: number }): Promise<{ ok: boolean; reference: string | null }>;
}

const same = (a: string, b: string): boolean => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Test company without money. The same outcome always gives the same answers, so that each failure of a real
 * company (refusal, no answer, late answer, the same message twice) can be shown and tested.
 */
export class SandboxProvider implements PaymentProvider {
  readonly id = 'sandbox' as const;
  readonly is_test = true;
  readonly channels = ['card', 'wallet', 'fawry'] as const;

  constructor(private readonly secret: string) {}

  async createCheckout(p: CheckoutRequest): Promise<Checkout> {
    const digest = createHash('sha256').update(`${p.payment_id}:${p.channel}`).digest('hex');
    return {
      provider_ref: `sbx_${digest.slice(0, 24)}`,
      checkout_url: null,
      fawry_code: p.channel === 'fawry' ? String(900_000_000 + (parseInt(digest.slice(0, 8), 16) % 99_999_999)) : null,
    };
  }

  async status(g: NonNullable<PaymentDoc['gateway']>): Promise<StatusAnswer> {
    if (g.outcome === 'approve') return { state: 'paid' };
    if (g.outcome === 'decline') return { state: 'failed' };
    if (g.outcome === null) return { state: 'pending' };
    // No answer the first time, a clear one the second time.
    return { state: g.polls < 1 ? 'unknown' : g.outcome === 'timeout_paid' ? 'paid' : 'failed' };
  }

  sign(body: WebhookEvent): string {
    return createHmac('sha256', this.secret).update(JSON.stringify(body)).digest('hex');
  }
  event(p: PaymentDoc, outcome: SandboxOutcome): WebhookEvent {
    const ref = p.gateway!.provider_ref;
    return {
      event_id: `${ref}_${outcome}`,
      provider_ref: ref,
      status: outcome === 'approve' || outcome === 'timeout_paid' ? 'paid' : 'failed',
      amount_pt: remainingPt(p),
      transaction_ref: `TEST-${ref.slice(4, 14).toUpperCase()}`,
    };
  }

  readWebhook(headers: Record<string, string | undefined>, body: unknown): WebhookEvent | null {
    const given = headers['x-smarthealth-signature'] ?? '';
    const e = body as WebhookEvent;
    if (!e || typeof e.event_id !== 'string' || typeof e.provider_ref !== 'string' || !['paid', 'failed'].includes(e.status)) return null;
    if (!Number.isInteger(e.amount_pt) || typeof e.transaction_ref !== 'string') return null;
    const clean: WebhookEvent = { event_id: e.event_id, provider_ref: e.provider_ref, status: e.status, amount_pt: e.amount_pt, transaction_ref: e.transaction_ref };
    return same(given, this.sign(clean)) ? clean : null;
  }

  async refund(p: { provider_ref: string }) {
    return { ok: true, reference: `TEST-RF-${p.provider_ref.slice(4, 12).toUpperCase()}` };
  }
}

/** A transaction as Paymob sends it. In the address after the payment the same values are flat (`order`, `source_data.pan`). */
type PaymobTransaction = Record<string, unknown>;

const PAYMOB = 'https://accept.paymob.com';
/** The fields that Paymob signs, in its documented order. */
const SIGNED = [
  'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture',
  'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
] as const;

/** Flat copy with text only, so that a message and the address after the payment are read by the same code. */
function signedFields(t: PaymobTransaction): Record<(typeof SIGNED)[number], string | null> {
  const nested = (path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], t);
  const order = (): unknown => (typeof t.order === 'object' ? nested('order.id') : (t.order ?? t.order_id));
  return Object.fromEntries(
    SIGNED.map((f) => {
      const v = f === 'order.id' ? order() : (t[f] ?? nested(f));
      return [f, v === undefined || v === null ? null : String(v)];
    }),
  ) as Record<(typeof SIGNED)[number], string | null>;
}

export interface PaymobConfig {
  secretKey: string;
  publicKey: string;
  hmacSecret: string;
  /** Only for asking what happened to a payment whose message never came. */
  apiKey?: string | undefined;
  integrations: Partial<Record<GatewayChannel, number>>;
  /** Where Paymob sends its message. Null when the server does not know its own address. */
  webhookUrl: string | null;
}

/** Paymob: cards, and mobile wallets such as Vodafone Cash. Used only when the merchant's keys are set on the server. */
export class PaymobProvider implements PaymentProvider {
  readonly id = 'paymob' as const;
  readonly channels: readonly GatewayChannel[];

  constructor(
    private readonly cfg: PaymobConfig,
    readonly is_test: boolean,
    private readonly http: typeof fetch = (...args) => fetch(...args),
  ) {
    this.channels = (['card', 'wallet'] as const).filter((c) => cfg.integrations[c] !== undefined);
  }

  private call(path: string, body: object, auth?: string): Promise<Response> {
    return this.http(`${PAYMOB}${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { ...(auth ? { Authorization: auth } : {}), 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
  }

  async createCheckout(p: CheckoutRequest): Promise<Checkout> {
    const res = await this.call(
      '/v1/intention/',
      {
        amount: p.amount_pt,
        currency: 'EGP',
        payment_methods: [this.cfg.integrations[p.channel]],
        // A second attempt for the same payment is a new order at Paymob, which refuses a reference it has seen.
        special_reference: `${p.payment_id}.${randomBytes(4).toString('hex')}`,
        items: [{ name: p.reference, amount: p.amount_pt, quantity: 1 }],
        // The company asks for these fields; no data of the patient is given to it.
        billing_data: { first_name: 'SmartHealth', last_name: 'Patient', phone_number: '+201000000000', email: 'payments@example.com', country: 'EGY' },
        ...(this.cfg.webhookUrl ? { notification_url: this.cfg.webhookUrl } : {}),
        redirection_url: p.return_url,
      },
      `Token ${this.cfg.secretKey}`,
    );
    if (!res.ok) throw new Error(`paymob_http_${res.status}`);
    const body = (await res.json()) as { client_secret?: string; intention_order_id?: number | string };
    if (!body.client_secret || !body.intention_order_id) throw new Error('paymob_answer_incomplete');
    return {
      // Paymob's own order number: the only reference to the payment that its signature covers.
      provider_ref: String(body.intention_order_id),
      checkout_url: `${PAYMOB}/unifiedcheckout/?publicKey=${encodeURIComponent(this.cfg.publicKey)}&clientSecret=${encodeURIComponent(body.client_secret)}`,
      fawry_code: null,
    };
  }

  async status(g: NonNullable<PaymentDoc['gateway']>): Promise<StatusAnswer> {
    // Without the key for questions, the signed message stays the only source.
    if (!this.cfg.apiKey) return { state: 'pending' };
    try {
      const login = await this.call('/api/auth/tokens', { api_key: this.cfg.apiKey });
      if (!login.ok) return { state: 'unknown' };
      const { token } = (await login.json()) as { token: string };
      const res = await this.call('/api/ecommerce/orders/transaction_inquiry', { auth_token: token, order_id: Number(g.provider_ref) }, `Bearer ${token}`);
      if (res.status === 404) return { state: 'pending' };
      if (!res.ok) return { state: 'unknown' };
      const event = this.toEvent((await res.json()) as PaymobTransaction);
      if (event === null || event === 'ignored' || event.provider_ref !== g.provider_ref) return { state: 'pending' };
      return { state: event.status, event };
    } catch {
      return { state: 'unknown' };
    }
  }

  static hmac(t: PaymobTransaction, secret: string, empty = ''): string {
    const fields = signedFields(t);
    return createHmac('sha512', secret).update(SIGNED.map((f) => fields[f] ?? empty).join('')).digest('hex');
  }

  /** Paymob does not say how it writes an empty field, which some wallets send; each way still needs the secret. */
  private isSigned(t: PaymobTransaction, given: string | undefined): boolean {
    return given !== undefined && ['', 'None', 'null'].some((empty) => same(given.toLowerCase(), PaymobProvider.hmac(t, this.cfg.hmacSecret, empty)));
  }

  /** Reads only signed fields. Refunds, voids, holds and unfinished attempts are not a payment. */
  private toEvent(t: PaymobTransaction): WebhookEvent | 'ignored' | null {
    const f = signedFields(t);
    const amount = Number(f.amount_cents);
    if (!f.id || !f['order.id'] || !Number.isInteger(amount)) return null;
    const isPayment = [f.pending, f.has_parent_transaction, f.is_refunded, f.is_voided, f.is_auth].every((v) => v !== 'true');
    const ours = Object.values(this.cfg.integrations).some((i) => String(i) === f.integration_id);
    if (!isPayment || !ours || f.currency !== 'EGP') return 'ignored';
    return { event_id: `paymob_${f.id}`, provider_ref: f['order.id'], status: f.success === 'true' ? 'paid' : 'failed', amount_pt: amount, transaction_ref: f.id };
  }

  readWebhook(headers: Record<string, string | undefined>, body: unknown): WebhookEvent | 'ignored' | null {
    const { type, obj } = (body ?? {}) as { type?: string; obj?: PaymobTransaction };
    if (!obj || !this.isSigned(obj, headers['x-hmac'])) return null;
    return type === undefined || type === 'TRANSACTION' ? this.toEvent(obj) : 'ignored';
  }

  readReturn(params: Record<string, string>): WebhookEvent | 'ignored' | null {
    return this.isSigned(params, params.hmac) ? this.toEvent(params) : null;
  }

  async refund(p: { transaction_ref: string | null; amount_pt: number }) {
    if (!p.transaction_ref) return { ok: false, reference: null };
    try {
      const res = await this.call('/api/acceptance/void_refund/refund', { transaction_id: p.transaction_ref, amount_cents: p.amount_pt }, `Token ${this.cfg.secretKey}`);
      if (!res.ok) return { ok: false, reference: null };
      const body = (await res.json()) as { id?: number; success?: boolean };
      return { ok: body.success === true, reference: body.id ? String(body.id) : null };
    } catch {
      return { ok: false, reference: null };
    }
  }
}

type GatewayEnv = Pick<
  AppDeps['env'],
  | 'PAYMENT_GATEWAY' | 'PAYMOB_SECRET_KEY' | 'PAYMOB_PUBLIC_KEY' | 'PAYMOB_HMAC_SECRET' | 'PAYMOB_API_KEY' | 'PAYMOB_CARD_INTEGRATION_ID'
  | 'PAYMOB_WALLET_INTEGRATION_ID' | 'API_PUBLIC_URL' | 'RENDER_EXTERNAL_URL'
>;

/** What an operator has to know. Names of settings only, never a value. */
export interface GatewayReadiness {
  mode: 'off' | 'sandbox' | 'test' | 'live' | 'incomplete';
  missing: string[];
  warnings: ('no_status_key' | 'no_wallet' | 'no_card' | 'no_webhook_address' | 'keys_of_two_modes')[];
  webhook_url: string | null;
}

export function gatewayReadiness(env: GatewayEnv): GatewayReadiness {
  const base = env.API_PUBLIC_URL ?? env.RENDER_EXTERNAL_URL;
  const webhook_url = base ? `${base.replace(/\/+$/, '')}/v1/payments/webhooks/paymob` : null;
  if (env.PAYMENT_GATEWAY !== 'paymob') return { mode: env.PAYMENT_GATEWAY, missing: [], warnings: [], webhook_url };
  const missing: string[] = (['PAYMOB_SECRET_KEY', 'PAYMOB_PUBLIC_KEY', 'PAYMOB_HMAC_SECRET'] as const).filter((k) => !env[k]);
  if (!env.PAYMOB_CARD_INTEGRATION_ID && !env.PAYMOB_WALLET_INTEGRATION_ID) missing.push('PAYMOB_CARD_INTEGRATION_ID');
  if (missing.length > 0) return { mode: 'incomplete', missing, warnings: [], webhook_url };
  const isTest = (k: string) => k.includes('_test_');
  const warnings: GatewayReadiness['warnings'] = [];
  if (isTest(env.PAYMOB_SECRET_KEY!) !== isTest(env.PAYMOB_PUBLIC_KEY!)) warnings.push('keys_of_two_modes');
  if (!webhook_url) warnings.push('no_webhook_address');
  if (!env.PAYMOB_API_KEY) warnings.push('no_status_key');
  if (!env.PAYMOB_CARD_INTEGRATION_ID) warnings.push('no_card');
  if (!env.PAYMOB_WALLET_INTEGRATION_ID) warnings.push('no_wallet');
  return { mode: isTest(env.PAYMOB_SECRET_KEY!) ? 'test' : 'live', missing, warnings, webhook_url };
}

/**
 * The company that `PAYMENT_GATEWAY` names. Null switches online payment off. With `paymob` and a missing key it is off
 * too: a clinic that believes it takes real money must never be given the test company instead.
 */
export function createProvider(deps: Pick<AppDeps, 'env' | 'fieldCipher'>): PaymentProvider | null {
  const env = deps.env;
  const ready = gatewayReadiness(env);
  if (ready.mode === 'off' || ready.mode === 'incomplete') return null;
  if (ready.mode === 'sandbox') return new SandboxProvider(deps.fieldCipher.blindIndex('sandbox-webhook', 'payments').toString('hex'));
  return new PaymobProvider(
    {
      secretKey: env.PAYMOB_SECRET_KEY!,
      publicKey: env.PAYMOB_PUBLIC_KEY!,
      hmacSecret: env.PAYMOB_HMAC_SECRET!,
      apiKey: env.PAYMOB_API_KEY,
      webhookUrl: ready.webhook_url,
      integrations: {
        ...(env.PAYMOB_CARD_INTEGRATION_ID ? { card: env.PAYMOB_CARD_INTEGRATION_ID } : {}),
        ...(env.PAYMOB_WALLET_INTEGRATION_ID ? { wallet: env.PAYMOB_WALLET_INTEGRATION_ID } : {}),
      },
    },
    ready.mode === 'test',
  );
}
