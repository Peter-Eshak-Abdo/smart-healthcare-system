import { z } from 'zod';
import { DateSchema, DocIdSchema, TimestampSchema } from './common.js';
import { CashUpResponseSchema, GatewayChannelSchema, InstapayLinkSchema, IpaSchema, MoneySchema, PaymentDtoSchema, PaymentMethodSchema, PaymentStatusSchema, PositiveMoneySchema } from './payments.js';
import { DayHoursSchema, DeliveryAreaSchema, EgyptMobileSchema, GeoPointSchema, PostalAddressSchema } from './profile.js';
import { StaffPermissionSchema } from './clinic.js';

// ─── Pharmacies and the cart ────────────────────────────────────────────────────────────────

export const PharmacySettingsInputSchema = z
  .object({
    accepting_orders: z.boolean(),
    delivery: z.boolean(),
    pickup: z.boolean(),
    instapay_ipa: IpaSchema.nullable(),
    instapay_phone: EgyptMobileSchema.nullable(),
    instapay_link: InstapayLinkSchema.nullable().default(null),
    always_open: z.boolean(),
    hours: z.array(DayHoursSchema).max(21),
    governorate: z.string().regex(/^\d{2}$/),
    district: z.string().regex(/^\d{2}-\d{2}$/).nullable(),
    geo: GeoPointSchema.nullable(),
    areas: z.array(DeliveryAreaSchema).max(400),
  })
  .strict()
  .refine((v) => new Set(v.areas.map((a) => a.district)).size === v.areas.length, { message: 'District listed twice', path: ['areas'] });
export type PharmacySettingsInput = z.infer<typeof PharmacySettingsInputSchema>;
export const PharmacySettingsSchema = z
  .object({
    pharmacy: z.object({ id: DocIdSchema, name: z.string(), address: z.string().nullable(), phone: z.string().nullable(), license_number: z.string().nullable() }).strict(),
    accepting_orders: z.boolean(),
    delivery: z.boolean(),
    pickup: z.boolean(),
    instapay_ipa: z.string().nullable(),
    instapay_phone: z.string().nullable(),
    instapay_link: z.string().nullable(),
    always_open: z.boolean(),
    hours: z.array(DayHoursSchema),
    governorate: z.string(),
    district: z.string().nullable(),
    geo: GeoPointSchema.nullable(),
    areas: z.array(DeliveryAreaSchema),
    can_edit: z.boolean(),
  })
  .strict();
export type PharmacySettings = z.infer<typeof PharmacySettingsSchema>;

export const PharmacySearchQuerySchema = z
  .object({
    governorate: z.string().regex(/^\d{2}$/).optional(),
    district: z.string().regex(/^\d{2}-\d{2}$/).optional(),
    lat: z.coerce.number().min(21.5).max(32).optional(),
    lng: z.coerce.number().min(24).max(37.5).optional(),
    /** Only pharmacies that deliver to the district. */
    delivers: z.enum(['true', 'false']).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export const PharmacyListingSchema = z
  .object({
    id: DocIdSchema,
    name: z.string(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    governorate: z.string(),
    district: z.string().nullable(),
    geo: GeoPointSchema.nullable(),
    distance_km: z.number().nullable(),
    open_now: z.boolean(),
    always_open: z.boolean(),
    delivery: z.boolean(),
    pickup: z.boolean(),
    delivery_fee_egp: z.number().nullable(),
    eta_minutes: z.number().int().nullable(),
    /** How many of the patient's prescribed medicines are on the shelf here. */
    stock_match: z.object({ available: z.number().int(), wanted: z.number().int() }).strict(),
  })
  .strict();
export type PharmacyListing = z.infer<typeof PharmacyListingSchema>;
export const PharmacySearchResponseSchema = z.object({ data: z.array(PharmacyListingSchema) }).strict();
export const PharmacyIdParamSchema = z.object({ pharmacyId: DocIdSchema }).strict();

export const CatalogQuerySchema = z
  .object({ query: z.string().trim().max(80).optional(), otc: z.enum(['true', 'false']).default('true'), limit: z.coerce.number().int().min(1).max(60).default(30) })
  .strict();
export const CatalogItemSchema = z
  .object({
    drug_id: DocIdSchema,
    name: z.string(),
    name_ar: z.string(),
    strength: z.string(),
    pack_size: z.string().nullable(),
    price_egp: z.number(),
    available: z.number(),
    requires_prescription: z.boolean(),
    is_controlled: z.boolean(),
  })
  .strict();
export type CatalogItem = z.infer<typeof CatalogItemSchema>;
export const CatalogResponseSchema = z.object({ data: z.array(CatalogItemSchema) }).strict();

export const CartItemInputSchema = z
  .object({
    drug_id: DocIdSchema,
    /** Packs, not tablets. */
    quantity: z.number().int().min(1).max(50),
    prescription_item_id: DocIdSchema.nullable().default(null),
  })
  .strict();
export const DeliveryInputSchema = z
  .object({ address: PostalAddressSchema, phone: EgyptMobileSchema, backup_phone: EgyptMobileSchema.nullable().default(null), note: z.string().trim().max(200).default('') })
  .strict();
export const QuoteRequestSchema = z
  .object({
    pharmacy_id: DocIdSchema,
    fulfilment: z.enum(['delivery', 'pickup']),
    district: z.string().regex(/^\d{2}-\d{2}$/).nullable().default(null),
    items: z.array(CartItemInputSchema).min(1).max(40),
  })
  .strict();
export const QuoteLineSchema = z
  .object({
    drug_id: DocIdSchema,
    prescription_item_id: DocIdSchema.nullable(),
    rx_number: z.string().nullable(),
    name: z.string(),
    name_ar: z.string(),
    strength: z.string(),
    pack_size: z.string().nullable(),
    quantity: z.number().int(),
    /** Packs that cover what the doctor prescribed and nobody has dispensed yet. */
    prescribed_packs: z.number().int().nullable(),
    unit_price_egp: z.number(),
    line_total_egp: z.number(),
    available: z.number(),
    requires_prescription: z.boolean(),
    is_controlled: z.boolean(),
    needs_approval: z.boolean(),
    /** Why this line cannot be ordered; null when it can. */
    blocked: z
      .enum(['out_of_stock', 'rx_required', 'rx_expired', 'rx_cancelled', 'rx_dispensed', 'rx_in_other_order', 'controlled_over_limit', 'not_sold_here'])
      .nullable(),
  })
  .strict();
export type QuoteLine = z.infer<typeof QuoteLineSchema>;
export const QuoteResponseSchema = z
  .object({
    pharmacy: z.object({ id: DocIdSchema, name: z.string() }).strict(),
    lines: z.array(QuoteLineSchema),
    subtotal_egp: z.number(),
    delivery_fee_egp: z.number(),
    total_egp: z.number(),
    eta_minutes: z.number().int().nullable(),
    can_order: z.boolean(),
    problem: z.enum(['area_not_covered', 'pharmacy_closed', 'blocked_lines', 'not_accepting']).nullable(),
    cod_allowed: z.boolean(),
  })
  .strict();
export type QuoteResponse = z.infer<typeof QuoteResponseSchema>;

export const PrefillCartResponseSchema = z
  .object({
    items: z.array(
      z
        .object({
          prescription_item_id: DocIdSchema,
          prescription_id: DocIdSchema,
          rx_number: z.string(),
          doctor_name: z.string(),
          expires_at: TimestampSchema,
          drug_id: DocIdSchema,
          name: z.string(),
          name_ar: z.string(),
          strength: z.string(),
          packs: z.number().int(),
          remaining_units: z.number(),
          unit: z.string(),
          is_controlled: z.boolean(),
          price_egp: z.number().nullable(),
        })
        .strict(),
    ),
  })
  .strict();
export type PrefillCartResponse = z.infer<typeof PrefillCartResponseSchema>;

// ─── Orders ─────────────────────────────────────────────────────────────────────────────────

export const OrderStatusSchema = z.enum([
  'placed',
  'pharmacist_verified',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'delivery_failed',
  'delivered',
  'cod_refused',
  'cancelled',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const PlaceOrderRequestSchema = QuoteRequestSchema.extend({
  delivery: DeliveryInputSchema.nullable().default(null),
  method: PaymentMethodSchema,
  channel: GatewayChannelSchema.optional(),
  use_credit: z.boolean().default(false),
  expected_total_egp: MoneySchema.optional(),
  note: z.string().trim().max(300).default(''),
}).strict();
export const EditOrderRequestSchema = z
  .object({ version: z.number().int().nonnegative(), items: z.array(CartItemInputSchema).min(1).max(40), delivery: DeliveryInputSchema.optional() })
  .strict();
export const OrderIdParamSchema = z.object({ orderId: DocIdSchema }).strict();
export const CancelOrderRequestSchema = z.object({ reason: z.string().trim().max(300).default('') }).strict();

export const OrderItemSchema = z
  .object({
    key: z.string(),
    drug_id: DocIdSchema,
    prescription_item_id: DocIdSchema.nullable(),
    rx_number: z.string().nullable(),
    name: z.string(),
    name_ar: z.string(),
    strength: z.string(),
    quantity: z.number().int(),
    /** What the pharmacy really packed; null until then. */
    packed: z.number().int().nullable(),
    unit_price_egp: z.number(),
    requires_prescription: z.boolean(),
    is_controlled: z.boolean(),
    needs_approval: z.boolean(),
    substitute: z.object({ drug_id: DocIdSchema, name: z.string(), unit_price_egp: z.number(), approved: z.boolean().nullable() }).strict().nullable(),
  })
  .strict();
export const OrderDtoSchema = z
  .object({
    id: DocIdSchema,
    number: z.string(),
    status: OrderStatusSchema,
    /** Some medicines could not be supplied and their price was given back. */
    partial_dispensed: z.boolean(),
    fulfilment: z.enum(['delivery', 'pickup']),
    pharmacy: z.object({ id: DocIdSchema, name: z.string(), phone: z.string().nullable() }).strict(),
    patient_name: z.string(),
    items: z.array(OrderItemSchema),
    subtotal_egp: z.number(),
    delivery_fee_egp: z.number(),
    total_egp: z.number(),
    payment: z.object({ id: DocIdSchema, status: PaymentStatusSchema, method: PaymentMethodSchema }).strict().nullable(),
    delivery: z
      .object({ address: z.unknown(), phone: z.string(), backup_phone: z.string().nullable(), note: z.string() })
      .strict()
      .nullable(),
    courier: z.object({ name: z.string(), phone: z.string().nullable() }).strict().nullable(),
    eta: TimestampSchema.nullable(),
    attempts: z.number().int(),
    next_attempt_at: TimestampSchema.nullable(),
    timeline: z.array(z.object({ status: z.string(), at: TimestampSchema, by: z.string(), note: z.string().nullable() }).strict()),
    note: z.string(),
    signature_ok: z.boolean().nullable(),
    version: z.number().int().nonnegative(),
    created_at: TimestampSchema,
    updated_at: TimestampSchema,
  })
  .strict();
export type OrderDto = z.infer<typeof OrderDtoSchema>;
export const OrderListResponseSchema = z.object({ data: z.array(OrderDtoSchema) }).strict();
export const PlaceOrderResponseSchema = z.object({ order: OrderDtoSchema, payment: PaymentDtoSchema }).strict();

export const PharmacyOrdersQuerySchema = z.object({ view: z.enum(['active', 'done', 'all']).default('active') }).strict();
export const VerifyOrderRequestSchema = z
  .object({
    version: z.number().int().nonnegative(),
    /** Lines the pharmacist allows although they are above the prescription. */
    approved_keys: z.array(z.string().max(80)).max(40).default([]),
  })
  .strict();
export const PackOrderRequestSchema = z
  .object({
    version: z.number().int().nonnegative(),
    /** Only lines that differ from the order. 0 means not available. */
    packed: z.array(z.object({ key: z.string().max(80), quantity: z.number().int().min(0).max(50) }).strict()).max(40).default([]),
  })
  .strict();
export const SubstituteRequestSchema = z.object({ key: z.string().max(80), drug_id: DocIdSchema }).strict();
export const SubstituteAnswerRequestSchema = z.object({ key: z.string().max(80), approve: z.boolean() }).strict();
export const DispatchOrderRequestSchema = z
  .object({ courier_name: z.string().trim().min(2).max(80), courier_phone: EgyptMobileSchema.optional() })
  .strict();
export const DeliveryResultRequestSchema = z
  .object({
    result: z.enum(['delivered', 'cod_refused', 'unreachable', 'returned']),
    cash_egp: PositiveMoneySchema.optional(),
    note: z.string().trim().max(200).optional(),
    retry_at: TimestampSchema.optional(),
  })
  .strict();

// ─── Stock ──────────────────────────────────────────────────────────────────────────────────

export const StockBatchSchema = z
  .object({ batch: z.string().trim().min(1).max(40), expires: DateSchema, quantity: z.number().min(0).max(100_000) })
  .strict();
export const StockItemInputSchema = z
  .object({
    drug_id: DocIdSchema,
    batches: z.array(StockBatchSchema).max(20),
    low_at: z.number().int().min(0).max(10_000).default(5),
    sell_price_egp: PositiveMoneySchema.nullable().default(null),
    cost_price_egp: MoneySchema.nullable().default(null),
  })
  .strict();
export const StockItemSchema = z
  .object({
    drug_id: DocIdSchema,
    name: z.string(),
    name_ar: z.string(),
    strength: z.string(),
    active_ingredient: z.string(),
    requires_prescription: z.boolean(),
    is_controlled: z.boolean(),
    batches: z.array(z.object({ batch: z.string(), expires: z.string(), quantity: z.number() }).strict()),
    on_hand: z.number(),
    reserved: z.number(),
    available: z.number(),
    low_at: z.number(),
    sell_price_egp: z.number(),
    /** Only the manager sees what the pharmacy paid. */
    cost_price_egp: z.number().nullable(),
    alerts: z.array(z.enum(['low', 'out', 'expired', 'expires_30', 'expires_60', 'expires_90'])),
    updated_at: TimestampSchema,
  })
  .strict();
export type StockItem = z.infer<typeof StockItemSchema>;
export const StockQuerySchema = z
  .object({ view: z.enum(['all', 'low', 'expiring']).default('all'), query: z.string().trim().max(80).optional() })
  .strict();
export const StockResponseSchema = z
  .object({
    data: z.array(StockItemSchema),
    summary: z.object({ items: z.number().int(), low: z.number().int(), expiring: z.number().int(), expired: z.number().int() }).strict(),
  })
  .strict();
export const StockDrugParamSchema = z.object({ drugId: DocIdSchema }).strict();
export const StockImportRequestSchema = z.object({ csv: z.string().min(10).max(600_000) }).strict();
export const StockImportResponseSchema = z
  .object({ updated: z.number().int(), rejected: z.array(z.object({ line: z.number().int(), reason: z.string() }).strict()) })
  .strict();

// ─── Shifts and staff ───────────────────────────────────────────────────────────────────────

export const ShiftNameSchema = z.enum(['morning', 'evening', 'night']);
export const AssignShiftRequestSchema = z
  .object({ staff_id: DocIdSchema, date: DateSchema, name: ShiftNameSchema })
  .strict();
export const ClockInRequestSchema = z.object({ name: ShiftNameSchema, opening_cash_egp: MoneySchema }).strict();
export const ClockOutRequestSchema = z
  .object({ counted_cash_egp: MoneySchema, notes: z.string().trim().max(500).default('') })
  .strict();
export const ShiftSchema = z
  .object({
    id: DocIdSchema,
    date: DateSchema,
    name: ShiftNameSchema,
    staff: z.object({ id: DocIdSchema, name: z.string() }).strict(),
    status: z.enum(['planned', 'open', 'closed']),
    started_at: TimestampSchema.nullable(),
    ended_at: TimestampSchema.nullable(),
    opening_cash_egp: z.number(),
    cash_in_egp: z.number(),
    instapay_in_egp: z.number(),
    expected_cash_egp: z.number(),
    counted_cash_egp: z.number().nullable(),
    difference_egp: z.number().nullable(),
    notes: z.string(),
  })
  .strict();
export type Shift = z.infer<typeof ShiftSchema>;
export const ShiftsResponseSchema = z
  .object({ current: ShiftSchema.nullable(), data: z.array(ShiftSchema), handover_note: z.string().nullable(), waiting_payments: z.number().int() })
  .strict();
export const CreatePharmacyStaffRequestSchema = z
  .object({
    full_name: z.string().trim().min(3).max(120),
    email: z.string().trim().toLowerCase().email().max(254),
    phone: EgyptMobileSchema.optional(),
    password: z.string().min(8).max(128),
    /** Needed for `dispense`: the manager confirms that this person is a licensed pharmacist. */
    license_number: z.string().trim().min(3).max(64).optional(),
    permissions: z.array(StaffPermissionSchema).min(1),
  })
  .strict()
  .refine((v) => !v.permissions.includes('dispense') || Boolean(v.license_number), { message: 'license required', path: ['license_number'] });

export const PharmacyDashboardResponseSchema = z
  .object({
    orders: z.object({ placed: z.number().int(), preparing: z.number().int(), delivering: z.number().int(), delivered_today: z.number().int() }).strict(),
    revenue: CashUpResponseSchema.nullable(),
    to_verify: z.number().int(),
    refunds_to_send: z.number().int(),
    open_disputes: z.number().int(),
    stock: StockResponseSchema.shape.summary,
    shift: ShiftSchema.nullable(),
    pos: z.object({ connected: z.boolean(), last_seen_at: TimestampSchema.nullable(), failed_deliveries: z.number().int() }).strict(),
    staff: z.number().int(),
    activity: z.array(z.object({ at: TimestampSchema, action: z.string(), by: z.string() }).strict()),
  })
  .strict();

// ─── Connection to an outside till (POS / ERP) ──────────────────────────────────────────────

export const PosScopeSchema = z.enum(['READ_STOCK_AVAILABILITY', 'READ_PRICES', 'SYNC_ONLINE_ORDERS', 'SYNC_RX_DISPENSE']);
export type PosScope = z.infer<typeof PosScopeSchema>;
export const PosSettingsInputSchema = z
  .object({
    enabled: z.boolean(),
    scopes: z.array(PosScopeSchema),
    webhook_url: z
      .string()
      .url()
      .max(400)
      .refine((u) => u.startsWith('https://'), 'Must start with https://')
      .nullable(),
  })
  .strict();
export const PosSettingsSchema = z
  .object({
    enabled: z.boolean(),
    scopes: z.array(PosScopeSchema),
    webhook_url: z.string().nullable(),
    has_webhook_secret: z.boolean(),
    keys: z.array(
      z
        .object({
          id: DocIdSchema,
          label: z.string(),
          prefix: z.string(),
          scopes: z.array(PosScopeSchema),
          created_at: TimestampSchema,
          last_used_at: TimestampSchema.nullable(),
          revoked_at: TimestampSchema.nullable(),
        })
        .strict(),
    ),
    deliveries: z.array(
      z
        .object({ id: DocIdSchema, event: z.string(), status: z.enum(['pending', 'sent', 'failed']), attempts: z.number().int(), http_status: z.number().int().nullable(), at: TimestampSchema })
        .strict(),
    ),
  })
  .strict();
export type PosSettings = z.infer<typeof PosSettingsSchema>;
export const CreatePosKeyRequestSchema = z.object({ label: z.string().trim().min(2).max(60), scopes: z.array(PosScopeSchema).min(1) }).strict();
/** The only time the key is ever shown. */
export const CreatePosKeyResponseSchema = z.object({ id: DocIdSchema, api_key: z.string() }).strict();
export const PosKeyIdParamSchema = z.object({ keyId: DocIdSchema }).strict();
export const PosSecretResponseSchema = z.object({ webhook_secret: z.string() }).strict();
export const PosSimulateRequestSchema = z.object({ event: z.enum(['order.created', 'order.status_changed', 'payment.updated', 'rx.dispensed', 'ping']) }).strict();
export const PosSimulateResponseSchema = z
  .object({
    event: z.string(),
    body: z.string(),
    headers: z.record(z.string(), z.string()),
    /** Null when no address is set: the message is then only shown, not sent. */
    sent: z.object({ ok: z.boolean(), http_status: z.number().int().nullable(), error: z.string().nullable() }).strict().nullable(),
  })
  .strict();

export const PosStatusResponseSchema = z.object({ pharmacy_id: DocIdSchema, name: z.string(), scopes: z.array(PosScopeSchema), server_time: TimestampSchema }).strict();
export const PosStockQuerySchema = z.object({ updated_since: TimestampSchema.optional(), limit: z.coerce.number().int().min(1).max(500).default(200) }).strict();
export const PosStockResponseSchema = z
  .object({ data: z.array(z.object({ drug_id: DocIdSchema, name: z.string(), available: z.number().nullable(), price_egp: z.number().nullable(), updated_at: TimestampSchema }).strict()) })
  .strict();
export const PosStockSyncRequestSchema = z
  .object({
    items: z
      .array(
        z
          .object({ drug_id: DocIdSchema, quantity: z.number().min(0).max(100_000), price_egp: PositiveMoneySchema.optional(), batch: z.string().trim().max(40).optional(), expires: DateSchema.optional() })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();
export const PosOrderSchema = z
  .object({
    id: DocIdSchema,
    number: z.string(),
    status: OrderStatusSchema,
    fulfilment: z.enum(['delivery', 'pickup']),
    items: z.array(z.object({ drug_id: DocIdSchema, name: z.string(), quantity: z.number().int(), unit_price_egp: z.number() }).strict()),
    total_egp: z.number(),
    payment_status: PaymentStatusSchema.nullable(),
    payment_method: PaymentMethodSchema.nullable(),
    created_at: TimestampSchema,
    updated_at: TimestampSchema,
  })
  .strict();
export const PosOrdersQuerySchema = z.object({ status: OrderStatusSchema.optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }).strict();
export const PosOrdersResponseSchema = z.object({ data: z.array(PosOrderSchema) }).strict();
export const PosOrderStatusRequestSchema = z.object({ status: z.enum(['preparing', 'ready_for_pickup']), version: z.number().int().nonnegative().optional() }).strict();
export const PosDispenseListResponseSchema = z
  .object({
    data: z.array(
      z
        .object({ id: DocIdSchema, rx_number: z.string(), dispensed_at: TimestampSchema, reversed: z.boolean(), items: z.array(z.object({ drug_id: DocIdSchema, quantity: z.number(), batch: z.string().nullable() }).strict()) })
        .strict(),
    ),
  })
  .strict();
