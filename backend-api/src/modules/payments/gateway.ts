import type { GatewayChannel, SandboxOutcome } from '@smarthealth/contracts';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { AppDeps } from '../../app-deps.js';
import { remainingPt, type PaymentDoc } from './engine.js';

export type GatewayAnswer = 'paid' | 'failed' | 'pending' | 'unknown';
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
  createCheckout(p: { payment_id: string; reference: string; amount_pt: number; channel: GatewayChannel }): Promise<Checkout>;
  status(gateway: NonNullable<PaymentDoc['gateway']>): Promise<GatewayAnswer>;
  /** Null when the signature is wrong. */
  readWebhook(headers: Record<string, string | undefined>, body: unknown): WebhookEvent | null;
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

  async createCheckout(p: { payment_id: string; channel: GatewayChannel; reference: string; amount_pt: number }): Promise<Checkout> {
    const digest = createHash('sha256').update(`${p.payment_id}:${p.channel}`).digest('hex');
    return {
      provider_ref: `sbx_${digest.slice(0, 24)}`,
      checkout_url: null,
      fawry_code: p.channel === 'fawry' ? String(900_000_000 + (parseInt(digest.slice(0, 8), 16) % 99_999_999)) : null,
    };
  }

  async status(g: NonNullable<PaymentDoc['gateway']>): Promise<GatewayAnswer> {
    if (g.outcome === 'approve') return 'paid';
    if (g.outcome === 'decline') return 'failed';
    if (g.outcome === null) return 'pending';
    // No answer the first time, a clear one the second time.
    return g.polls < 1 ? 'unknown' : g.outcome === 'timeout_paid' ? 'paid' : 'failed';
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

interface PaymobTransaction {
  [key: string]: unknown;
  order?: { id?: number };
  source_data?: { pan?: string; sub_type?: string; type?: string };
}

/** Paymob: cards, and mobile wallets such as Vodafone Cash. Used only when the merchant's keys are set on the server. */
export class PaymobProvider implements PaymentProvider {
  readonly id = 'paymob' as const;
  readonly channels: readonly GatewayChannel[];
  private static readonly BASE = 'https://accept.paymob.com';

  constructor(
    private readonly cfg: { secretKey: string; publicKey: string; hmacSecret: string; integrations: Partial<Record<GatewayChannel, number>> },
    readonly is_test: boolean,
    private readonly http: typeof fetch = fetch,
  ) {
    this.channels = (['card', 'wallet'] as const).filter((c) => cfg.integrations[c] !== undefined);
  }

  private call(path: string, init: { method: string; body?: string }): Promise<Response> {
    return this.http(`${PaymobProvider.BASE}${path}`, {
      ...init,
      headers: { Authorization: `Token ${this.cfg.secretKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
  }

  async createCheckout(p: { payment_id: string; reference: string; amount_pt: number; channel: GatewayChannel }): Promise<Checkout> {
    const res = await this.call('/v1/intention/', {
      method: 'POST',
      body: JSON.stringify({
        amount: p.amount_pt,
        currency: 'EGP',
        payment_methods: [this.cfg.integrations[p.channel]],
        special_reference: p.payment_id,
        items: [{ name: p.reference, amount: p.amount_pt, quantity: 1 }],
        // The company asks for these fields; no data of the patient is given to it.
        billing_data: { first_name: 'SmartHealth', last_name: 'Patient', phone_number: '+201000000000', email: 'payments@example.com' },
      }),
    });
    if (!res.ok) throw new Error(`paymob_http_${res.status}`);
    const body = (await res.json()) as { id: string; client_secret: string };
    return {
      provider_ref: p.payment_id,
      checkout_url: `${PaymobProvider.BASE}/unifiedcheckout/?publicKey=${encodeURIComponent(this.cfg.publicKey)}&clientSecret=${encodeURIComponent(body.client_secret)}`,
      fawry_code: null,
    };
  }

  async status(g: NonNullable<PaymentDoc['gateway']>): Promise<GatewayAnswer> {
    try {
      const res = await this.call('/api/ecommerce/orders/transaction_inquiry', {
        method: 'POST',
        body: JSON.stringify({ merchant_order_id: g.provider_ref }),
      });
      if (res.status === 404) return 'pending';
      if (!res.ok) return 'unknown';
      const t = (await res.json()) as { success?: boolean; pending?: boolean };
      return t.pending ? 'pending' : t.success ? 'paid' : 'failed';
    } catch {
      return 'unknown';
    }
  }

  /** The fields and their order are fixed by Paymob's documentation. */
  static hmac(t: PaymobTransaction, secret: string): string {
    const text = [
      t.amount_cents, t.created_at, t.currency, t.error_occured, t.has_parent_transaction, t.id, t.integration_id,
      t.is_3d_secure, t.is_auth, t.is_capture, t.is_refunded, t.is_standalone_payment, t.is_voided, t.order?.id,
      t.owner, t.pending, t.source_data?.pan, t.source_data?.sub_type, t.source_data?.type, t.success,
    ]
      .map((v) => (v === undefined || v === null ? '' : String(v)))
      .join('');
    return createHmac('sha512', secret).update(text).digest('hex');
  }

  readWebhook(headers: Record<string, string | undefined>, body: unknown): WebhookEvent | null {
    const t = (body as { obj?: PaymobTransaction & { order?: { merchant_order_id?: string } } } | null)?.obj;
    if (!t || !same(headers['x-hmac'] ?? '', PaymobProvider.hmac(t, this.cfg.hmacSecret))) return null;
    const ref = t.order?.merchant_order_id;
    if (!ref || t.pending === true) return null;
    return {
      event_id: `paymob_${String(t.id)}`,
      provider_ref: ref,
      status: t.success === true ? 'paid' : 'failed',
      amount_pt: Number(t.amount_cents),
      transaction_ref: String(t.id),
    };
  }

  async refund(p: { transaction_ref: string | null; amount_pt: number }) {
    if (!p.transaction_ref) return { ok: false, reference: null };
    try {
      const res = await this.call('/api/acceptance/void_refund/refund', {
        method: 'POST',
        body: JSON.stringify({ transaction_id: p.transaction_ref, amount_cents: p.amount_pt }),
      });
      if (!res.ok) return { ok: false, reference: null };
      const body = (await res.json()) as { id?: number; success?: boolean };
      return { ok: body.success === true, reference: body.id ? String(body.id) : null };
    } catch {
      return { ok: false, reference: null };
    }
  }
}

/** The company set on the server, or the test company. Null switches online payment off. */
export function createProvider(deps: Pick<AppDeps, 'env' | 'fieldCipher'>): PaymentProvider | null {
  const env = deps.env;
  if (env.PAYMENT_GATEWAY === 'off') return null;
  if (env.PAYMENT_GATEWAY === 'paymob' && env.PAYMOB_SECRET_KEY && env.PAYMOB_PUBLIC_KEY && env.PAYMOB_HMAC_SECRET) {
    return new PaymobProvider(
      {
        secretKey: env.PAYMOB_SECRET_KEY,
        publicKey: env.PAYMOB_PUBLIC_KEY,
        hmacSecret: env.PAYMOB_HMAC_SECRET,
        integrations: {
          ...(env.PAYMOB_CARD_INTEGRATION_ID ? { card: env.PAYMOB_CARD_INTEGRATION_ID } : {}),
          ...(env.PAYMOB_WALLET_INTEGRATION_ID ? { wallet: env.PAYMOB_WALLET_INTEGRATION_ID } : {}),
        },
      },
      env.PAYMOB_SECRET_KEY.includes('_test_'),
    );
  }
  return new SandboxProvider(deps.fieldCipher.blindIndex('sandbox-webhook', 'payments').toString('hex'));
}
