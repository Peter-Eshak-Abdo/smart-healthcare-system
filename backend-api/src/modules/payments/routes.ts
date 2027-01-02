import {
  AdjustCashRequestSchema,
  AdminPaymentsQuerySchema,
  CancelPaymentRequestSchema,
  CollectCashRequestSchema,
  CompleteRefundRequestSchema,
  CreatePaymentRequestSchema,
  DateRangeQuerySchema,
  DeskCreatePaymentRequestSchema,
  DeskPaymentsQuerySchema,
  OpenDisputeRequestSchema,
  PaymentIdParamSchema,
  PaymentReturnRequestSchema,
  PaymentSubjectSchema,
  PaymentTransferParamSchema,
  ReceiptCodeParamSchema,
  RefundChoiceRequestSchema,
  ResolveDisputeRequestSchema,
  SandboxPayRequestSchema,
  SetInstapayRequestSchema,
  StartRefundRequestSchema,
  SubmitProofRequestSchema,
  SwitchMethodRequestSchema,
  VerifyTransferRequestSchema,
  VoidCashRequestSchema,
  WebhookProviderParamSchema,
  type GatewayChannel,
  type PaymentMethod,
  type PaymentSubjectType,
  type RefundDestination,
  type SandboxOutcome,
} from '@smarthealth/contracts';
import { Router } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import type { Query } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { fresh } from '../../firebase/cached-firestore.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { aad } from '../../security/crypto/field-cipher.js';
import { addDays, cairoDate } from '../../shared/cairo-time.js';
import { toCsvRow } from '../../shared/csv.js';
import { AppError } from '../../shared/errors.js';
import * as engine from './engine.js';
import { toEgp, toPt, type PaymentDoc } from './engine.js';
import { gatewayReadiness, SandboxProvider, type WebhookEvent } from './gateway.js';
import { actorOf, deskOf, GENESIS_HASH, ledgerHash, paymentService, referenceKey, type CreditDoc, type LedgerDoc } from './service.js';

interface RefClaim {
  payment_id: string;
  transfer_id: string | null;
  at: string;
}

/** Without sign-in: the check behind the QR code of a receipt, and messages of the payment company. */
export function publicPaymentRoutes(deps: AppDeps): Router {
  const router = Router();
  const service = paymentService(deps);

  router.get('/public/receipts/:code', validate({ params: ReceiptCodeParamSchema }), async (_req, res, next) => {
    try {
      const { code } = res.locals.validated!.params as { code: string };
      const [id, mac] = code.split('.') as [string, string];
      const nothing = { valid: false, receipt_no: null, status: null, payee_name: null, paid_egp: null, refunded_egp: null, issued_at: null, is_test: null };
      if (service.receiptMac(id) !== mac) {
        res.status(200).json(nothing);
        return;
      }
      const { receipt: r } = await service.receipt(id, () => true);
      res.status(200).json({
        valid: true, receipt_no: r.receipt_no, status: r.status, payee_name: r.payee_name, paid_egp: r.paid_egp, refunded_egp: r.refunded_egp, issued_at: r.issued_at, is_test: r.is_test,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/webhooks/:provider', validate({ params: WebhookProviderParamSchema }), async (req, res, next) => {
    try {
      const { provider } = res.locals.validated!.params as { provider: string };
      if (service.provider?.id !== provider) throw new AppError('RESOURCE_NOT_FOUND');
      const sender = req.ip ?? 'unknown';
      await deps.rateLimit.assertNotBlocked('webhook_fail', sender);
      const event = service.provider.readWebhook(
        { 'x-smarthealth-signature': req.header('x-smarthealth-signature'), 'x-hmac': req.header('x-hmac') ?? (typeof req.query.hmac === 'string' ? req.query.hmac : undefined) },
        req.body,
      );
      if (!event) {
        await deps.rateLimit.consume('webhook_fail', sender);
        throw new AppError('PAY_SIGNATURE_INVALID');
      }
      const duplicate = event !== 'ignored' && (await service.gatewayEvent(event)).duplicate;
      res.status(200).json({ received: true, duplicate });
    } catch (err) {
      next(err);
    }
  });

  /**
   * The page after the payment, for anybody who has the number of the payment, because the app opens it in a browser
   * without a session. What the address says counts only with the signature of the company; it says no name and no reason.
   */
  router.post('/public/payments/return', validate({ body: PaymentReturnRequestSchema }), async (_req, res, next) => {
    try {
      const body = res.locals.validated!.body as { payment_id: string; params: Record<string, string> };
      const load = async () => (await service.ref(body.payment_id).get()).data() as PaymentDoc | undefined;
      let p = await load();
      if (!p) throw new AppError('RESOURCE_NOT_FOUND');
      const event = service.provider?.readReturn?.(body.params) ?? null;
      if (event && event !== 'ignored' && event.provider_ref === p.gateway?.provider_ref) {
        p = (await service.gatewayEvent(event)).payment ?? p;
      } else if (p.status === 'PROCESSING_GATEWAY' && (await deps.redis.set(`pay:ask:${p.id}`, '1', 'EX', 15, 'NX'))) {
        p = await service.pollGateway(p);
      }
      const paid = engine.isSettled(p.status) || engine.isCovered(p);
      const state = paid ? 'verified' : p.status === 'FAILED' || p.status === 'EXPIRED' || p.status === 'CANCELLED' ? 'failed' : 'pending';
      res.status(200).json({ state, payment_id: p.id, reference: p.reference, amount_egp: toEgp(p.due_pt), is_test: p.is_test });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function paymentRoutes(deps: AppDeps): Router {
  const router = Router();
  const service = paymentService(deps);
  const once = idempotencyMiddleware(deps.redis, { required: true });
  const self = requirePermission('payment:pay:self');
  const desk = requirePermission('payment:desk');
  const auditor = requirePermission('finance:audit');

  const mine = (auth: AuthLocals) => (p: PaymentDoc) => {
    if (p.payer_id !== auth.userId) throw new AppError('RESOURCE_NOT_FOUND');
  };
  const atMyDesk = (auth: AuthLocals) => {
    const d = deskOf(auth);
    return (p: PaymentDoc) => {
      if (p.payee_type !== d.type || p.payee_id !== d.id) throw new AppError('RESOURCE_NOT_FOUND');
    };
  };
  const load = async (id: string, check: (p: PaymentDoc) => void): Promise<PaymentDoc> => {
    const p = (await service.ref(id).get()).data() as PaymentDoc | undefined;
    if (!p) throw new AppError('RESOURCE_NOT_FOUND');
    check(p);
    return p;
  };
  const newest = (rows: PaymentDoc[]) => rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const rowsOf = async (q: Query) => (await q.get()).docs.map((d) => d.data() as PaymentDoc);

  // ── The patient ────────────────────────────────────────────────────────────────────────────

  router.get('/payments', self, async (_req, res, next) => {
    try {
      const rows = await rowsOf(service.query().where('payer_id', '==', res.locals.auth!.userId).limit(200));
      res.status(200).json({ data: await Promise.all(newest(rows).map((p) => service.toDto(p))) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payments/credits', self, async (_req, res, next) => {
    try {
      const snap = await requireDb(deps).collection(COLLECTIONS.paymentCredits).where('patient_id', '==', res.locals.auth!.userId).get();
      const rows = snap.docs.map((d) => d.data() as CreditDoc).filter((c) => c.balance_pt > 0);
      res.status(200).json({ data: rows.map((c) => ({ payee_type: c.payee_type, payee_id: c.payee_id, payee_name: c.payee_name, balance_egp: toEgp(c.balance_pt) })) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/payments/options', self, validate({ query: PaymentSubjectSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const q = res.locals.validated!.query as { subject_type: PaymentSubjectType; subject_id: string };
      const s = await service.loadSubject(q.subject_type, q.subject_id);
      if (s.payer_id !== auth.userId) throw new AppError('RESOURCE_NOT_FOUND');
      const [account, config, credit, current] = await Promise.all([
        service.payeeAccount(s.payee_type, s.payee_id),
        service.config(),
        requireDb(deps).collection(COLLECTIONS.paymentCredits).doc(`${auth.userId}_${s.payee_type}_${s.payee_id}`).get(),
        s.payment_id ? service.ref(s.payment_id).get() : null,
      ]);
      const existing = current?.data() as PaymentDoc | undefined;
      const p = service.provider;
      res.status(200).json({
        due_egp: toEgp(s.due_pt),
        payee_name: s.payee_name,
        credit_egp: toEgp((credit.data() as CreditDoc | undefined)?.balance_pt ?? 0),
        methods: [
          {
            method: 'INSTAPAY', channels: [], available: config.instapay_available && account.ipa !== null,
            note: !config.instapay_available ? 'instapay_outage' : account.ipa === null ? 'payee_has_no_ipa' : null,
          },
          { method: 'CASH', channels: [], available: true, note: null },
          { method: 'FALLBACK_GATEWAY', channels: p?.channels ?? [], available: p !== null, note: p === null ? 'gateway_off' : p.is_test ? 'test_mode' : null },
        ],
        current: existing ? await service.toDto(await service.tick(existing)) : null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments', self, once, validate({ body: CreatePaymentRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as {
        subject_type: PaymentSubjectType; subject_id: string; method: PaymentMethod; channel?: GatewayChannel; use_credit: boolean; expected_amount_egp?: number;
      };
      const p = await service.start(
        { type: body.subject_type, id: body.subject_id },
        {
          method: body.method, channel: body.method === 'FALLBACK_GATEWAY' ? (body.channel ?? 'card') : null, useCredit: body.use_credit, actor: actorOf(auth),
          key: res.locals.idempotencyKey ?? null, expected_pt: body.expected_amount_egp === undefined ? undefined : toPt(body.expected_amount_egp),
        },
        (s) => s.payer_id === auth.userId,
      );
      res.status(201).json(await service.toDto(p));
    } catch (err) {
      next(err);
    }
  });

  router.get('/payments/:paymentId', validate({ params: PaymentIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const p = await load(paymentId, (x) => {
        if (auth.role === 'patient') mine(auth)(x);
        else if (auth.permissions.has('payment:desk')) atMyDesk(auth)(x);
        else if (!auth.permissions.has('finance:audit')) throw new AppError('RESOURCE_NOT_FOUND');
      });
      res.status(200).json(await service.toDto(await service.tick(p)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/:paymentId/proof', self, once, validate({ params: PaymentIdParamSchema, body: SubmitProofRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { reference: string; amount_egp: number; image?: string };
      const db = requireDb(deps);
      await service.tick(await load(paymentId, mine(auth)));
      const refDoc = db.collection(COLLECTIONS.paymentRefs).doc(referenceKey(body.reference));
      const picture = body.image ? createHash('sha256').update(body.image).digest('hex') : null;
      const pictureDoc = picture ? db.collection(COLLECTIONS.paymentRefs).doc(`img_${picture}`) : null;
      let usedBy: { id: string; kind: string } | null = null;
      try {
        const p = await service.apply(
          paymentId,
          { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: mine(auth) },
          (x, now) => engine.submitProof(x, { reference: body.reference, claimed_pt: toPt(body.amount_egp), has_image: picture !== null }, now),
          {
            before: async (tx, x) => {
              // A transfer pays for one thing. The document of the reference is the lock between two payments.
              const claimed = (await tx.get(refDoc)).data() as RefClaim | undefined;
              if (claimed && claimed.payment_id !== x.id) {
                usedBy = { id: claimed.payment_id, kind: 'duplicate_reference' };
                throw new AppError('PAY_REFERENCE_USED');
              }
              const seen = pictureDoc ? ((await tx.get(pictureDoc)).data() as RefClaim | undefined) : undefined;
              if (seen && seen.payment_id !== x.id) usedBy = { id: seen.payment_id, kind: 'duplicate_screenshot' };
              const at = new Date().toISOString();
              return () => {
                tx.set(refDoc, { payment_id: x.id, transfer_id: null, at } satisfies RefClaim);
                if (pictureDoc && !seen) tx.set(pictureDoc, { payment_id: x.id, transfer_id: null, at } satisfies RefClaim);
              };
            },
          },
        );
        const transfer = p.transfers.find((t) => t.reference === body.reference && t.status === 'pending');
        if (body.image && transfer) {
          const id = `${p.id}_${transfer.id}`;
          await db.collection(COLLECTIONS.paymentProofs).doc(id).set({
            id, payment_id: p.id, image_enc: deps.fieldCipher.encrypt(body.image, aad('payment_proofs', 'image_enc', id)), at: transfer.submitted_at,
          });
        }
        res.status(200).json(await service.toDto(p));
      } finally {
        const other = usedBy as { id: string; kind: string } | null;
        if (other) {
          const id = randomUUID();
          await db.collection(COLLECTIONS.securityFlags).doc(id).set({
            id, user_id: auth.userId, flag_type: `payment_${other.kind}`, details: { payment_id: paymentId, other_payment_id: other.id }, created_at: new Date().toISOString(), resolved_at: null,
          });
        }
      }
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/:paymentId/method', self, once, validate({ params: PaymentIdParamSchema, body: SwitchMethodRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { method: PaymentMethod; channel?: GatewayChannel };
      await load(paymentId, mine(auth));
      const p = await service.switchTo(paymentId, { method: body.method, channel: body.channel ?? null, actor: actorOf(auth), key: res.locals.idempotencyKey ?? null });
      res.status(200).json(await service.toDto(p));
    } catch (err) {
      next(err);
    }
  });

  /** "The money left my account": for InstaPay the desk is called, for the gateway the company is asked. */
  router.post('/payments/:paymentId/reconcile', self, validate({ params: PaymentIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const p = await load(paymentId, mine(auth));
      const out =
        p.status === 'PROCESSING_GATEWAY'
          ? await service.pollGateway(p)
          : await service.apply(paymentId, { key: null, actor: actorOf(auth), check: mine(auth) }, (x, now) => engine.reconciling(x, 'asked_by_patient', now));
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  /** Plays the page of the test company. Refused as soon as a real company is set. */
  router.post('/payments/:paymentId/sandbox', self, once, validate({ params: PaymentIdParamSchema, body: SandboxPayRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const { outcome } = res.locals.validated!.body as { outcome: SandboxOutcome };
      const p = await load(paymentId, mine(auth));
      const provider = service.provider;
      if (!(provider instanceof SandboxProvider) || !p.gateway?.is_test) throw new AppError('PAY_METHOD_UNAVAILABLE', { detail: 'not_a_test_payment' });
      if (p.status !== 'PROCESSING_GATEWAY') throw new AppError('PAY_STATE_INVALID', { detail: `${p.status.toLowerCase()}_takes_no_test` });
      let out: PaymentDoc;
      if (outcome === 'timeout_paid' || outcome === 'timeout_failed') {
        out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth) }, (x, now) => engine.gatewayUnclear(x, { outcome }, now));
      } else {
        const event = provider.event(p, outcome);
        const read = provider.readWebhook({ 'x-smarthealth-signature': provider.sign(event) }, event) as WebhookEvent;
        out = (await service.gatewayEvent(read)).payment!;
      }
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/:paymentId/cancel', self, once, validate({ params: PaymentIdParamSchema, body: CancelPaymentRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const p = await load(paymentId, mine(auth));
      // Paid visits and orders are cancelled where they were made; that also decides how much goes back.
      if (p.paid_pt > 0 || p.transfers.some((t) => t.status === 'pending')) throw new AppError('PAY_STATE_INVALID', { detail: 'cancel_the_visit_or_order' });
      if (p.gateway?.unresolved) throw new AppError('PAY_GATEWAY_UNRESOLVED');
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth) }, (x, now) =>
        engine.switchMethod(x, { method: 'CASH', channel: null, gateway: null }, now),
      );
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/:paymentId/refund-choice', self, once, validate({ params: PaymentIdParamSchema, body: RefundChoiceRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { destination: 'ipa' | 'credit' | 'cash'; ipa?: string };
      const ipa = body.ipa ? deps.fieldCipher.encrypt(body.ipa, service.ipaAad(paymentId)) : null;
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: mine(auth) }, (x, now) =>
        engine.chooseRefund(x, { destination: body.destination, ipa_enc: ipa }, now),
      );
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/payments/:paymentId/dispute', self, once, validate({ params: PaymentIdParamSchema, body: OpenDisputeRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { category: string; reason: string };
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: mine(auth) }, (x, now) =>
        engine.openDispute(x, { ...body, actor: actorOf(auth) }, now),
      );
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_DISPUTE_OPENED', resourceType: 'payment', resourceId: paymentId, metadata: { category: body.category } });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.get('/payments/:paymentId/receipt', validate({ params: PaymentIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const out = await service.receipt(paymentId, (p) => {
        if (auth.role === 'patient') return p.payer_id === auth.userId;
        if (auth.permissions.has('payment:desk')) return p.payee_id === deskOf(auth).id;
        return auth.permissions.has('finance:audit');
      });
      res.status(200).json(out);
    } catch (err) {
      next(err);
    }
  });

  // ── The desk of a clinic or pharmacy ───────────────────────────────────────────────────────

  router.get('/desk/payments', desk, validate({ query: DeskPaymentsQuerySchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { view } = res.locals.validated!.query as { view: string };
      const d = deskOf(auth);
      const base = service.query().where('payee_id', '==', d.id);
      const open = view === 'to_verify' || view === 'refunds' || view === 'disputes';
      const rows = (await rowsOf((open ? base.where('needs_desk', '==', true) : base).limit(300))).filter((p) => {
        if (p.payee_type !== d.type) return false;
        if (view === 'to_verify') return p.transfers.some((t) => t.status === 'pending');
        if (view === 'refunds') return p.refunds.some((r) => r.status === 'pending');
        if (view === 'disputes') return p.dispute?.status === 'open';
        if (view === 'unpaid') return !p.closed && engine.remainingPt(p) > 0;
        return true;
      });
      res.status(200).json({ data: await Promise.all(newest(rows).slice(0, 100).map((p) => service.toDto(p))) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/desk/cash-up', desk, validate({ query: DateRangeQuerySchema }), async (_req, res, next) => {
    try {
      const q = res.locals.validated!.query as { from?: string; to?: string };
      const d = deskOf(res.locals.auth!);
      const to = q.to ?? cairoDate();
      res.status(200).json(await service.cashUp(d.type, d.id, q.from ?? to, to));
    } catch (err) {
      next(err);
    }
  });

  /** For a patient who pays at the desk without having chosen a method in the app. */
  router.post('/desk/payments', desk, once, validate({ body: DeskCreatePaymentRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as { subject_type: PaymentSubjectType; subject_id: string };
      const d = deskOf(auth);
      const p = await service.start(
        { type: body.subject_type, id: body.subject_id },
        { method: 'CASH', channel: null, useCredit: false, actor: actorOf(auth), key: res.locals.idempotencyKey ?? null },
        (s) => s.payee_type === d.type && s.payee_id === d.id,
      );
      res.status(201).json(await service.toDto(p));
    } catch (err) {
      next(err);
    }
  });

  router.get('/desk/payments/:paymentId/proofs/:transferId', desk, validate({ params: PaymentTransferParamSchema }), async (_req, res, next) => {
    try {
      const { paymentId, transferId } = res.locals.validated!.params as { paymentId: string; transferId: string };
      await load(paymentId, atMyDesk(res.locals.auth!));
      const id = `${paymentId}_${transferId}`;
      const doc = (await requireDb(deps).collection(COLLECTIONS.paymentProofs).doc(id).get()).data() as { image_enc: string } | undefined;
      if (!doc) throw new AppError('RESOURCE_NOT_FOUND');
      res.status(200).json({ image: deps.fieldCipher.decrypt(doc.image_enc, aad('payment_proofs', 'image_enc', id)) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/claim', desk, validate({ params: PaymentIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const p = await requireDb(deps).runTransaction(async (tx) => {
        const x = (await tx.get(service.ref(paymentId))).data() as PaymentDoc | undefined;
        if (!x) throw new AppError('RESOURCE_NOT_FOUND');
        atMyDesk(auth)(x);
        const next = engine.claim(x, { id: auth.userId, name: auth.fullName }, new Date());
        tx.update(service.ref(paymentId), { claimed_by: next.claimed_by });
        return next;
      });
      res.status(200).json(await service.toDto(p));
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/verify', desk, once, validate({ params: PaymentIdParamSchema, body: VerifyTransferRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as {
        transfer_id: string; decision: 'accept' | 'reject'; received_egp?: number; reason?: string; excess: 'credit' | 'refund'; expected_version?: number;
      };
      const check = atMyDesk(auth);
      const ipa = await service.savedRefundIpa(await load(paymentId, check));
      const out = await service.apply(
        paymentId,
        { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), expectedVersion: body.expected_version, check },
        (x, now, subject) =>
          service.backIfCancelled(
            engine.decideTransfer(
              x,
              {
                transfer_id: body.transfer_id, accept: body.decision === 'accept', received_pt: body.received_egp === undefined ? undefined : toPt(body.received_egp),
                reason: body.reason, excess: body.excess, actor: actorOf(auth),
              },
              now,
            ),
            subject,
            ipa,
            now,
          ),
      );
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_PROOF_DECIDED', resourceType: 'payment', resourceId: paymentId, metadata: { decision: body.decision, status: out.status } });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/collect', desk, once, validate({ params: PaymentIdParamSchema, body: CollectCashRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const { amount_egp } = res.locals.validated!.body as { amount_egp: number };
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: atMyDesk(auth) }, (x, now) =>
        engine.receive(x, { kind: 'cash', amount_pt: toPt(amount_egp), reference: null, actor: actorOf(auth) }, now),
      );
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/void', desk, once, validate({ params: PaymentIdParamSchema, body: VoidCashRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { transfer_id: string; reason: string };
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: atMyDesk(auth) }, (x, now) => engine.voidCash(x, body, now));
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_CASH_VOIDED', resourceType: 'payment', resourceId: paymentId, reason: body.reason });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/adjust', desk, once, validate({ params: PaymentIdParamSchema, body: AdjustCashRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { transfer_id: string; reason: string; amount_egp: number };
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: atMyDesk(auth) }, (x, now) =>
        engine.adjustCash(x, { transfer_id: body.transfer_id, reason: body.reason, amount_pt: toPt(body.amount_egp) }, now),
      );
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_CASH_ADJUSTED', resourceType: 'payment', resourceId: paymentId, reason: body.reason });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/refund', desk, once, validate({ params: PaymentIdParamSchema, body: StartRefundRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { amount_egp?: number; destination?: RefundDestination; reason: string };
      const check = atMyDesk(auth);
      const ipa = await service.savedRefundIpa(await load(paymentId, check));
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check }, (x, now) =>
        engine.openRefund(
          x,
          { amount_pt: body.amount_egp === undefined ? engine.keptPt(x) : toPt(body.amount_egp), destination: body.destination ?? null, ipa_enc: ipa, reason: body.reason },
          now,
        ),
      );
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_REFUND_OPENED', resourceType: 'payment', resourceId: paymentId, reason: body.reason });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  router.post('/desk/payments/:paymentId/refund-done', desk, once, validate({ params: PaymentIdParamSchema, body: CompleteRefundRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { refund_id: string; reference?: string };
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check: atMyDesk(auth) }, (x, now) =>
        engine.completeRefund(x, { refund_id: body.refund_id, reference: body.reference ?? null }, now),
      );
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_REFUND_SENT', resourceType: 'payment', resourceId: paymentId, metadata: { refund_id: body.refund_id } });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  /** The clinic, the pharmacy or an administrator closes a dispute. */
  router.post('/desk/payments/:paymentId/resolve-dispute', once, validate({ params: PaymentIdParamSchema, body: ResolveDisputeRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const body = res.locals.validated!.body as { resolution: 'keep' | 'refund' | 'accept_payment'; amount_egp?: number; reason: string };
      const check = (p: PaymentDoc) => {
        if (auth.permissions.has('finance:audit')) return;
        // The person who refused the money does not decide about the complaint alone.
        if (!auth.permissions.has('clinic:manage') && !auth.permissions.has('pharmacy:manage') && auth.role !== 'pharmacist') throw new AppError('RBAC_FORBIDDEN');
        atMyDesk(auth)(p);
      };
      const ipa = await service.savedRefundIpa(await load(paymentId, check));
      const out = await service.apply(paymentId, { key: res.locals.idempotencyKey ?? null, actor: actorOf(auth), check }, (x, now) =>
        engine.resolveDispute(
          x,
          { resolution: body.resolution, amount_pt: body.amount_egp === undefined ? undefined : toPt(body.amount_egp), reason: body.reason, refund_ipa_enc: ipa, actor: actorOf(auth) },
          now,
        ),
      );
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_DISPUTE_RESOLVED', resourceType: 'payment', resourceId: paymentId, reason: body.reason, metadata: { resolution: body.resolution } });
      res.status(200).json(await service.toDto(out));
    } catch (err) {
      next(err);
    }
  });

  // ── Administration ─────────────────────────────────────────────────────────────────────────

  const ledgerOf = async (id: string): Promise<LedgerDoc[]> =>
    (await fresh(requireDb(deps)).collection(COLLECTIONS.paymentLedger).where('payment_id', '==', id).get()).docs
      .map((d) => d.data() as LedgerDoc)
      .sort((a, b) => a.seq - b.seq);

  router.get('/payments/:paymentId/ledger', validate({ params: PaymentIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { paymentId } = res.locals.validated!.params as { paymentId: string };
      const p = await load(paymentId, (x) => {
        if (auth.permissions.has('finance:audit')) return;
        if (!auth.permissions.has('payment:desk')) throw new AppError('RBAC_FORBIDDEN');
        atMyDesk(auth)(x);
      });
      const rows = await ledgerOf(paymentId);
      let prev = GENESIS_HASH;
      const ok =
        rows.length === p.ledger_seq &&
        rows.every((r, i) => {
          const good = r.seq === i + 1 && r.prev_hash === prev && r.hash === ledgerHash(prev, r);
          prev = r.hash;
          return good;
        }) &&
        prev === p.ledger_hash;
      res.status(200).json({
        payment: await service.toDto(p),
        entries: rows.map((r) => ({
          id: r.id, payment_id: r.payment_id, seq: r.seq, at: r.at, type: r.type, actor_id: r.actor_id, actor_role: r.actor_role, from_status: r.from_status, to_status: r.to_status,
          amount_egp: toEgp(r.amount_pt), method: r.method, reference: r.reference, receipt_url: r.receipt_url, reason: r.reason,
        })),
        chain_ok: ok,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/payments', auditor, validate({ query: AdminPaymentsQuerySchema }), async (_req, res, next) => {
    try {
      const { view } = res.locals.validated!.query as { view: string };
      const q = service.query();
      let rows: PaymentDoc[];
      if (view === 'recent') rows = await rowsOf(q.orderBy('created_at', 'desc').limit(60));
      else if (view === 'suspicious') {
        const flags = await requireDb(deps).collection(COLLECTIONS.securityFlags).where('flag_type', 'in', ['payment_duplicate_reference', 'payment_duplicate_screenshot']).limit(50).get();
        const ids = [...new Set(flags.docs.map((d) => (d.data() as { details: { payment_id: string } }).details.payment_id))];
        rows = (await Promise.all(ids.map((id) => service.ref(id).get()))).flatMap((d) => (d.exists ? [d.data() as PaymentDoc] : []));
      } else rows = await rowsOf(q.where('status', '==', view === 'disputes' ? 'DISPUTED' : 'REFUND_PENDING').limit(100));
      res.status(200).json({ data: await Promise.all(newest(rows).map((p) => service.toDto(p))) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/admin/finance', auditor, async (_req, res, next) => {
    try {
      const today = cairoDate();
      const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const [cash, recent, flags, disputes, config] = await Promise.all([
        service.cashUp(null, '', addDays(today, -6), today),
        rowsOf(service.query().where('created_at', '>=', since.slice(0, 13)).limit(1000)),
        requireDb(deps).collection(COLLECTIONS.securityFlags).where('flag_type', 'in', ['payment_duplicate_reference', 'payment_duplicate_screenshot']).limit(50).get(),
        service.query().where('status', '==', 'DISPUTED').count().get(),
        service.config(),
      ]);
      const by_status: Record<string, number> = {};
      for (const p of recent) by_status[p.status] = (by_status[p.status] ?? 0) + 1;
      const p = service.provider;
      res.status(200).json({
        instapay: { available: config.instapay_available, note: config.note, changed_at: config.changed_at || null },
        gateway: { provider: p?.id ?? 'none', is_test: p?.is_test ?? false, enabled: p !== null, channels: [...(p?.channels ?? [])], ...gatewayReadiness(deps.env) },
        last_7_days: cash.totals,
        by_status,
        failover: {
          switched: recent.filter((x) => x.first_method === 'INSTAPAY' && x.method !== 'INSTAPAY').length,
          gateway_unresolved: recent.filter((x) => x.gateway?.unresolved).length,
          gateway_failed: recent.filter((x) => x.method === 'FALLBACK_GATEWAY' && x.status === 'FAILED').length,
        },
        open_disputes: disputes.data().count,
        duplicate_references: flags.docs.map((d) => {
          const f = d.data() as { id: string; flag_type: string; details: { payment_id: string }; created_at: string };
          return { id: f.id, payment_id: f.details.payment_id, kind: f.flag_type, at: f.created_at };
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/finance/instapay', auditor, validate({ body: SetInstapayRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const body = res.locals.validated!.body as { available: boolean; note?: string };
      const doc = { instapay_available: body.available, note: body.note ?? null, changed_at: new Date().toISOString() };
      await requireDb(deps).collection(COLLECTIONS.paymentConfig).doc('instapay').set(doc);
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_INSTAPAY_SWITCHED', resourceType: 'payment_config', resourceId: 'instapay', metadata: { available: body.available } });
      res.status(200).json({ available: doc.instapay_available, note: doc.note, changed_at: doc.changed_at });
    } catch (err) {
      next(err);
    }
  });

  /** No names, no medicines and no visit reasons: only ids, amounts and states. */
  router.get('/admin/finance/export', auditor, validate({ query: DateRangeQuerySchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const q = res.locals.validated!.query as { from?: string; to?: string };
      const to = q.to ?? cairoDate();
      const from = q.from ?? addDays(to, -29);
      const days: string[] = [];
      for (let d = from; d <= to && days.length < 92; d = addDays(d, 1)) days.push(d);
      const rows: LedgerDoc[] = [];
      for (let i = 0; i < days.length; i += 30) {
        const snap = await requireDb(deps).collection(COLLECTIONS.paymentLedger).where('day', 'in', days.slice(i, i + 30)).get();
        rows.push(...snap.docs.map((d) => d.data() as LedgerDoc));
      }
      rows.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
      await writeAuditLog(requireDb(deps), auth, { action: 'PAYMENT_LEDGER_EXPORTED', resourceType: 'payment_ledger', metadata: { from, to, rows: rows.length } });
      const head = ['at', 'payment_id', 'line', 'type', 'from_status', 'to_status', 'amount_egp', 'method', 'paid_through', 'payee', 'actor_id', 'actor_role', 'reference', 'hash'];
      const csv = [
        head,
        ...rows.map((r) => [
          r.at, r.payment_id, String(r.seq), r.type, r.from_status ?? '', r.to_status, toEgp(r.amount_pt).toFixed(2), r.method, r.kind ?? '', r.payee_key, r.actor_id ?? '', r.actor_role, r.reference ?? '', r.hash,
        ]),
      ]
        .map(toCsvRow)
        .join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="smarthealth-ledger-${from}-${to}.csv"`);
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
