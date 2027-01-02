import { z } from 'zod';
import { DateSchema, DocIdSchema, TimestampSchema } from './common.js';

/** Egyptian pounds with at most two decimals. The server counts in whole piastres. */
export const MoneySchema = z
  .number()
  .min(0)
  .max(1_000_000)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'At most two decimals');
export const PositiveMoneySchema = MoneySchema.refine((v) => v > 0, 'Must be more than zero');

export const PaymentMethodSchema = z.enum(['INSTAPAY', 'CASH', 'FALLBACK_GATEWAY']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;
export const GatewayChannelSchema = z.enum(['card', 'wallet', 'fawry']);
export type GatewayChannel = z.infer<typeof GatewayChannelSchema>;

export const PaymentStatusSchema = z.enum([
  'INITIATED',
  'AWAITING_PROOF',
  'PENDING_AT_DESK',
  'PROCESSING_GATEWAY',
  'AWAITING_VERIFICATION',
  'PENDING_RECONCILIATION',
  'CONFIRMED',
  'PARTIALLY_PAID',
  'FAILED',
  'EXPIRED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'DISPUTED',
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const PaymentSubjectTypeSchema = z.enum(['appointment', 'walk_in', 'pharmacy_order']);
export type PaymentSubjectType = z.infer<typeof PaymentSubjectTypeSchema>;
export const PayeeTypeSchema = z.enum(['doctor', 'pharmacy']);
export type PayeeType = z.infer<typeof PayeeTypeSchema>;

/** `name@instapay`, the address that the InstaPay app shows. */
export const IpaSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,48}@instapay$/, 'Expected name@instapay');
/** The payment link that the InstaPay app makes for its owner. Only InstaPay's own address, so a patient is never led elsewhere. */
export const InstapayLinkSchema = z
  .string()
  .trim()
  .max(200)
  .regex(/^https:\/\/ipn\.eg\/[A-Za-z0-9/._~%-]+$/);
export const PaymentReferenceSchema = z.string().regex(/^SH-PAY-[0-9A-HJKMNP-TV-Z]{6}$/);
/** The reference number of a transfer, as the bank shows it. */
export const TransferReferenceSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{6,40}$/, '6 to 40 letters, digits or dashes');
/** A screenshot that the browser or the app has made smaller first. */
export const ImageDataUrlSchema = z
  .string()
  .max(420_000, 'Image is too large')
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, 'Expected a JPEG, PNG or WebP image');

const ReasonSchema = z.string().trim().min(5).max(300);
export const PaymentIdParamSchema = z.object({ paymentId: DocIdSchema }).strict();
export const PaymentTransferParamSchema = z.object({ paymentId: DocIdSchema, transferId: DocIdSchema }).strict();

export const PaymentSubjectSchema = z
  .object({ subject_type: PaymentSubjectTypeSchema, subject_id: DocIdSchema })
  .strict();

export const CreatePaymentRequestSchema = PaymentSubjectSchema.extend({
  method: PaymentMethodSchema,
  channel: GatewayChannelSchema.optional(),
  use_credit: z.boolean().default(false),
  /** What the screen showed. Only compared: the server always calculates the amount itself. */
  expected_amount_egp: MoneySchema.optional(),
}).strict();

export const SubmitProofRequestSchema = z
  .object({ reference: TransferReferenceSchema, amount_egp: PositiveMoneySchema, image: ImageDataUrlSchema.optional() })
  .strict();
export const SwitchMethodRequestSchema = z
  .object({ method: PaymentMethodSchema, channel: GatewayChannelSchema.optional() })
  .strict();
export const CancelPaymentRequestSchema = z.object({ reason: z.string().trim().max(300).optional() }).strict();

export const RefundDestinationSchema = z.enum(['ipa', 'credit', 'cash', 'gateway']);
export type RefundDestination = z.infer<typeof RefundDestinationSchema>;
export const RefundChoiceRequestSchema = z
  .object({ destination: z.enum(['ipa', 'credit', 'cash']), ipa: IpaSchema.optional() })
  .strict()
  .refine((v) => v.destination !== 'ipa' || v.ipa !== undefined, { message: 'ipa required', path: ['ipa'] });
export const DisputeCategorySchema = z.enum([
  'not_received',
  'wrong_amount',
  'double_charge',
  'rejected_proof',
  'item_problem',
  'service_not_given',
  'other',
]);
export const OpenDisputeRequestSchema = z.object({ category: DisputeCategorySchema, reason: ReasonSchema }).strict();
export const SandboxOutcomeSchema = z.enum(['approve', 'decline', 'timeout_paid', 'timeout_failed']);
export type SandboxOutcome = z.infer<typeof SandboxOutcomeSchema>;
export const SandboxPayRequestSchema = z.object({ outcome: SandboxOutcomeSchema }).strict();

export const VerifyTransferRequestSchema = z
  .object({
    transfer_id: DocIdSchema,
    decision: z.enum(['accept', 'reject']),
    /** What really arrived in the account; the patient's own number is used when it is left out. */
    received_egp: PositiveMoneySchema.optional(),
    reason: ReasonSchema.optional(),
    excess: z.enum(['credit', 'refund']).default('credit'),
    expected_version: z.number().int().nonnegative().optional(),
  })
  .strict()
  .refine((v) => v.decision === 'accept' || v.reason !== undefined, { message: 'reason required', path: ['reason'] });
export const CollectCashRequestSchema = z.object({ amount_egp: PositiveMoneySchema }).strict();
export const DeskCreatePaymentRequestSchema = PaymentSubjectSchema;
export const VoidCashRequestSchema = z.object({ transfer_id: DocIdSchema, reason: ReasonSchema }).strict();
export const AdjustCashRequestSchema = VoidCashRequestSchema.extend({ amount_egp: PositiveMoneySchema }).strict();
export const StartRefundRequestSchema = z
  .object({ amount_egp: PositiveMoneySchema.optional(), destination: RefundDestinationSchema.optional(), reason: ReasonSchema })
  .strict();
export const CompleteRefundRequestSchema = z
  .object({ refund_id: DocIdSchema, reference: TransferReferenceSchema.optional() })
  .strict();
export const ResolveDisputeRequestSchema = z
  .object({
    resolution: z.enum(['keep', 'refund', 'accept_payment']),
    amount_egp: PositiveMoneySchema.optional(),
    reason: ReasonSchema,
  })
  .strict();

export const TransferDtoSchema = z
  .object({
    id: DocIdSchema,
    kind: z.enum(['instapay', 'cash', 'gateway', 'credit']),
    status: z.enum(['pending', 'accepted', 'rejected', 'voided']),
    reference: z.string().nullable(),
    claimed_egp: z.number(),
    received_egp: z.number().nullable(),
    has_image: z.boolean(),
    late: z.boolean(),
    submitted_at: TimestampSchema,
    decided_at: TimestampSchema.nullable(),
    reason: z.string().nullable(),
  })
  .strict();
export const RefundDtoSchema = z
  .object({
    id: DocIdSchema,
    kind: z.enum(['excess', 'cancel', 'partial']),
    amount_egp: z.number(),
    destination: RefundDestinationSchema.nullable(),
    /** Shown to the desk that has to send the money and to the person who gets it. */
    ipa: z.string().nullable(),
    status: z.enum(['needs_destination', 'pending', 'done']),
    reference: z.string().nullable(),
    reason: z.string(),
    requested_at: TimestampSchema,
    done_at: TimestampSchema.nullable(),
  })
  .strict();
export const DisputeDtoSchema = z
  .object({
    id: DocIdSchema,
    category: DisputeCategorySchema,
    reason: z.string(),
    opened_at: TimestampSchema,
    status: z.enum(['open', 'resolved']),
    resolution: z.string().nullable(),
    resolved_at: TimestampSchema.nullable(),
  })
  .strict();

export const PaymentDtoSchema = z
  .object({
    id: DocIdSchema,
    reference: PaymentReferenceSchema,
    subject_type: PaymentSubjectTypeSchema,
    subject_id: DocIdSchema,
    status: PaymentStatusSchema,
    method: PaymentMethodSchema,
    channel: GatewayChannelSchema.nullable(),
    payer_name: z.string(),
    payee: z.object({ type: PayeeTypeSchema, id: DocIdSchema, name: z.string() }).strict(),
    breakdown: z.array(z.object({ label: z.object({ ar: z.string(), en: z.string() }).strict(), amount_egp: z.number() }).strict()),
    due_egp: z.number(),
    paid_egp: z.number(),
    refunded_egp: z.number(),
    remaining_egp: z.number(),
    /** Where to send an InstaPay transfer; null for the other methods. */
    pay_to: z.object({ ipa: z.string().nullable(), phone: z.string().nullable(), link: z.string().nullable(), name: z.string() }).strict().nullable(),
    gateway: z
      .object({
        provider: z.string(),
        is_test: z.boolean(),
        fawry_code: z.string().nullable(),
        checkout_url: z.string().nullable(),
        /** The provider gave no clear answer, so a second attempt stays locked until it does. */
        unresolved: z.boolean(),
      })
      .strict()
      .nullable(),
    transfers: z.array(TransferDtoSchema),
    refunds: z.array(RefundDtoSchema),
    dispute: DisputeDtoSchema.nullable(),
    expires_at: TimestampSchema.nullable(),
    dispute_until: TimestampSchema.nullable(),
    receipt_no: z.string().nullable(),
    is_test: z.boolean(),
    claimed_by: z.object({ id: DocIdSchema, name: z.string() }).strict().nullable(),
    version: z.number().int().nonnegative(),
    created_at: TimestampSchema,
    updated_at: TimestampSchema,
  })
  .strict();
export type PaymentDto = z.infer<typeof PaymentDtoSchema>;
export const PaymentListResponseSchema = z.object({ data: z.array(PaymentDtoSchema) }).strict();

export const PaymentOptionsResponseSchema = z
  .object({
    due_egp: z.number(),
    payee_name: z.string(),
    credit_egp: z.number(),
    methods: z.array(
      z
        .object({
          method: PaymentMethodSchema,
          channels: z.array(GatewayChannelSchema),
          available: z.boolean(),
          note: z.enum(['instapay_outage', 'payee_has_no_ipa', 'gateway_off', 'test_mode']).nullable(),
        })
        .strict(),
    ),
    current: PaymentDtoSchema.nullable(),
  })
  .strict();
export type PaymentOptionsResponse = z.infer<typeof PaymentOptionsResponseSchema>;

export const CreditsResponseSchema = z
  .object({
    data: z.array(z.object({ payee_type: PayeeTypeSchema, payee_id: DocIdSchema, payee_name: z.string(), balance_egp: z.number() }).strict()),
  })
  .strict();

export const ReceiptSchema = z
  .object({
    receipt_no: z.string(),
    payment_reference: z.string(),
    payment_id: DocIdSchema,
    status: PaymentStatusSchema,
    issued_at: TimestampSchema,
    payer_name: z.string(),
    payee_name: z.string(),
    payee_type: PayeeTypeSchema,
    lines: z.array(z.object({ label: z.object({ ar: z.string(), en: z.string() }).strict(), amount_egp: z.number() }).strict()),
    total_egp: z.number(),
    paid_egp: z.number(),
    refunded_egp: z.number(),
    method: PaymentMethodSchema,
    channel: GatewayChannelSchema.nullable(),
    transfer_references: z.array(z.string()),
    is_test: z.boolean(),
    /** Opens the public check of this receipt, also as a QR code. */
    verify_url: z.string(),
  })
  .strict();
export type ReceiptDto = z.infer<typeof ReceiptSchema>;
export const ReceiptResponseSchema = z
  .object({
    receipt: ReceiptSchema,
    /** True when the database could not be asked and this is the last saved copy. */
    from_snapshot: z.boolean(),
  })
  .strict();
export const ReceiptCodeParamSchema = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{8,160}\.[a-f0-9]{24}$/) }).strict();
export const PublicReceiptResponseSchema = z
  .object({
    valid: z.boolean(),
    receipt_no: z.string().nullable(),
    status: PaymentStatusSchema.nullable(),
    payee_name: z.string().nullable(),
    paid_egp: z.number().nullable(),
    refunded_egp: z.number().nullable(),
    issued_at: TimestampSchema.nullable(),
    is_test: z.boolean().nullable(),
  })
  .strict();

export const LedgerEntryTypeSchema = z.enum([
  'INITIATED',
  'STATUS',
  'REPRICED',
  'PROOF',
  'PAYMENT_IN',
  'REJECTED',
  'VOID',
  'ADJUSTMENT',
  'REFUND_OPENED',
  'REFUND_PAID',
  'CREDIT_GIVEN',
  'CREDIT_USED',
  'DISPUTE_OPENED',
  'DISPUTE_RESOLVED',
  'METHOD_CHANGED',
]);
export const LedgerEntrySchema = z
  .object({
    id: DocIdSchema,
    payment_id: DocIdSchema,
    seq: z.number().int().positive(),
    at: TimestampSchema,
    type: LedgerEntryTypeSchema,
    actor_id: z.string().nullable(),
    actor_role: z.string(),
    from_status: PaymentStatusSchema.nullable(),
    to_status: PaymentStatusSchema,
    /** Money in is positive, money out negative, 0 when nothing moved. */
    amount_egp: z.number(),
    method: PaymentMethodSchema,
    reference: z.string().nullable(),
    receipt_url: z.string().nullable(),
    reason: z.string().nullable(),
  })
  .strict();
export const PaymentLedgerResponseSchema = z
  .object({ payment: PaymentDtoSchema, entries: z.array(LedgerEntrySchema), chain_ok: z.boolean() })
  .strict();

export const DeskPaymentsQuerySchema = z
  .object({ view: z.enum(['to_verify', 'unpaid', 'refunds', 'disputes', 'all']).default('to_verify') })
  .strict();
export const DateRangeQuerySchema = z
  .object({ from: DateSchema.optional(), to: DateSchema.optional() })
  .strict();
export const CashUpResponseSchema = z
  .object({
    from: DateSchema,
    to: DateSchema,
    totals: z
      .object({
        cash_egp: z.number(),
        instapay_egp: z.number(),
        gateway_egp: z.number(),
        credit_used_egp: z.number(),
        refunds_egp: z.number(),
        voids_egp: z.number(),
        net_egp: z.number(),
        payments: z.number().int(),
      })
      .strict(),
    by_day: z.array(z.object({ date: DateSchema, cash_egp: z.number(), instapay_egp: z.number(), gateway_egp: z.number() }).strict()),
    by_person: z.array(z.object({ id: z.string(), role: z.string(), cash_egp: z.number(), instapay_egp: z.number(), count: z.number().int() }).strict()),
  })
  .strict();
export type CashUpResponse = z.infer<typeof CashUpResponseSchema>;

export const AdminPaymentsQuerySchema = z
  .object({ view: z.enum(['recent', 'disputes', 'refunds', 'suspicious']).default('recent') })
  .strict();
export const AdminFinanceResponseSchema = z
  .object({
    instapay: z.object({ available: z.boolean(), note: z.string().nullable(), changed_at: TimestampSchema.nullable() }).strict(),
    /** Names of missing settings only, never a value. */
    gateway: z
      .object({
        provider: z.string(),
        is_test: z.boolean(),
        enabled: z.boolean(),
        channels: z.array(GatewayChannelSchema),
        mode: z.enum(['off', 'sandbox', 'test', 'live', 'incomplete']),
        missing: z.array(z.string()),
        warnings: z.array(z.enum(['no_status_key', 'no_wallet', 'no_card', 'no_webhook_address', 'keys_of_two_modes'])),
        webhook_url: z.string().nullable(),
      })
      .strict(),
    last_7_days: CashUpResponseSchema.shape.totals,
    by_status: z.record(z.string(), z.number().int()),
    /** Payments that started with InstaPay and were finished another way. */
    failover: z.object({ switched: z.number().int(), gateway_unresolved: z.number().int(), gateway_failed: z.number().int() }).strict(),
    open_disputes: z.number().int(),
    duplicate_references: z.array(z.object({ id: z.string(), payment_id: z.string(), kind: z.string(), at: TimestampSchema }).strict()),
  })
  .strict();
export const SetInstapayRequestSchema = z.object({ available: z.boolean(), note: z.string().trim().max(200).optional() }).strict();
/** What the browser came back with from the page of the payment company. */
export const PaymentReturnRequestSchema = z
  .object({
    payment_id: DocIdSchema,
    params: z
      .record(z.string().max(60), z.string().max(400))
      .refine((v) => Object.keys(v).length <= 60, { message: 'too_many' })
      .default({}),
  })
  .strict();
export const PaymentReturnResponseSchema = z
  .object({ state: z.enum(['verified', 'pending', 'failed']), payment_id: DocIdSchema, reference: z.string(), amount_egp: z.number(), is_test: z.boolean() })
  .strict();
export const WebhookProviderParamSchema = z.object({ provider: z.enum(['sandbox', 'paymob']) }).strict();
export const WebhookAckSchema = z.object({ received: z.literal(true), duplicate: z.boolean() }).strict();
