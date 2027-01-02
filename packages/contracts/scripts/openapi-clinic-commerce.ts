import type { OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import type { z } from 'zod';
import { ClinicalAnswerSchema, ClinicalQuestionRequestSchema } from '../src/schemas/ai.js';
import { AppointmentIdParamSchema, DoctorIdParamSchema, SetVisitTypeRequestSchema } from '../src/schemas/appointments.js';
import * as clinic from '../src/schemas/clinic.js';
import * as shop from '../src/schemas/commerce.js';
import { PatientIdParamSchema } from '../src/schemas/doctor.js';
import * as pay from '../src/schemas/payments.js';
import * as profile from '../src/schemas/profile.js';
import * as record from '../src/schemas/record.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
interface Extra {
  params?: z.ZodTypeAny;
  query?: z.ZodTypeAny;
  body?: z.ZodTypeAny;
  /** The Idempotency-Key header is required: the same key gives the same answer and never a second effect. */
  once?: true;
  status?: 200 | 201;
}
type Row = [method: Method, path: string, summary: string, answer: z.ZodTypeAny | null, extra?: Extra];

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const problem = { description: 'RFC 9457 Problem Details error', content: { 'application/problem+json': { schema: ref('ProblemDetails') } } };

const P = { params: pay.PaymentIdParamSchema };
const O = { params: shop.OrderIdParamSchema };
const one = pay.PaymentDtoSchema;
const order = shop.OrderDtoSchema;

const PAYMENTS: Row[] = [
  ['get', '/payments', 'My payments, newest first', pay.PaymentListResponseSchema],
  ['post', '/payments', 'Pay for a booking or an order. The server works out the amount', one, { body: pay.CreatePaymentRequestSchema, once: true, status: 201 }],
  ['get', '/payments/credits', 'Money that clinics and pharmacies hold for me', pay.CreditsResponseSchema],
  ['get', '/payments/options', 'Price and the ways to pay for a booking or an order', pay.PaymentOptionsResponseSchema, { query: pay.PaymentSubjectSchema }],
  ['get', '/payments/{paymentId}', 'One payment, for the patient or the desk that receives it', one, P],
  ['post', '/payments/{paymentId}/proof', 'Send the InstaPay reference and, if wanted, a picture', one, { ...P, body: pay.SubmitProofRequestSchema, once: true }],
  ['post', '/payments/{paymentId}/method', 'Pay another way and keep the booking or cart', one, { ...P, body: pay.SwitchMethodRequestSchema, once: true }],
  ['post', '/payments/{paymentId}/reconcile', 'Ask the provider again after an unclear answer', one, P],
  ['post', '/payments/{paymentId}/sandbox', 'Test gateway only: choose how the payment ends', one, { ...P, body: pay.SandboxPayRequestSchema, once: true }],
  ['post', '/payments/{paymentId}/cancel', 'Cancel; money already paid is refunded by the time rules', one, { ...P, body: pay.CancelPaymentRequestSchema, once: true }],
  ['post', '/payments/{paymentId}/refund-choice', 'Choose where a refund goes', one, { ...P, body: pay.RefundChoiceRequestSchema, once: true }],
  ['post', '/payments/{paymentId}/dispute', 'Report a problem with a payment', one, { ...P, body: pay.OpenDisputeRequestSchema, once: true }],
  ['get', '/payments/{paymentId}/receipt', 'Digital receipt, also as a saved copy when the database is unavailable', pay.ReceiptResponseSchema, P],
  ['get', '/payments/{paymentId}/ledger', 'Every change of a payment, in order', pay.PaymentLedgerResponseSchema, P],
  ['get', '/desk/payments', 'Payments of my clinic or pharmacy', pay.PaymentListResponseSchema, { query: pay.DeskPaymentsQuerySchema }],
  ['post', '/desk/payments', 'Open a cash payment at the desk', one, { body: pay.DeskCreatePaymentRequestSchema, once: true, status: 201 }],
  ['get', '/desk/cash-up', 'Cash, InstaPay and gateway totals for some days', pay.CashUpResponseSchema, { query: pay.DateRangeQuerySchema }],
  ['get', '/desk/payments/{paymentId}/proofs/{transferId}', 'Picture of a transfer', pay.ImageDataUrlSchema, { params: pay.PaymentTransferParamSchema }],
  ['post', '/desk/payments/{paymentId}/claim', 'Take over the check of a transfer', one, P],
  ['post', '/desk/payments/{paymentId}/verify', 'Accept or reject a transfer, with a reason', one, { ...P, body: pay.VerifyTransferRequestSchema, once: true }],
  ['post', '/desk/payments/{paymentId}/collect', 'Cash received', one, { ...P, body: pay.CollectCashRequestSchema, once: true }],
  ['post', '/desk/payments/{paymentId}/void', 'Undo cash that was marked by mistake; nothing is deleted', one, { ...P, body: pay.VoidCashRequestSchema, once: true }],
  ['post', '/desk/payments/{paymentId}/adjust', 'Correct a cash amount, with a reason', one, { ...P, body: pay.AdjustCashRequestSchema, once: true }],
  ['post', '/desk/payments/{paymentId}/refund', 'Start a refund', one, { ...P, body: pay.StartRefundRequestSchema, once: true }],
  ['post', '/desk/payments/{paymentId}/refund-done', 'Refund handed over or transferred', one, { ...P, body: pay.CompleteRefundRequestSchema, once: true }],
  ['post', '/desk/payments/{paymentId}/resolve-dispute', 'Close a dispute', one, { ...P, body: pay.ResolveDisputeRequestSchema, once: true }],
  ['get', '/admin/payments', 'Payments, disputes and suspicious transfers of the whole system', pay.PaymentListResponseSchema, { query: pay.AdminPaymentsQuerySchema }],
  ['get', '/admin/finance', 'Totals, disputes and how often payments moved to another way', pay.AdminFinanceResponseSchema],
  ['put', '/admin/finance/instapay', 'Switch InstaPay on or off during an outage', null, { body: pay.SetInstapayRequestSchema }],
  ['get', '/admin/finance/export', 'Ledger as CSV without names or medical data', null, { query: pay.DateRangeQuerySchema }],
];

const L = { params: record.LabReportIdParamSchema };
const RECORD: Row[] = [
  ['get', '/patients/me/vitals', 'My measurements, newest first', record.VitalsResponseSchema, { query: record.VitalsQuerySchema }],
  ['post', '/patients/me/vitals', 'Write down a measurement', record.VitalDtoSchema, { body: record.AddVitalRequestSchema, status: 201 }],
  ['delete', '/patients/me/vitals/{vitalId}', 'Remove a measurement', null, { params: record.VitalIdParamSchema }],
  ['get', '/patients/me/lab-reports', 'My lab reports', record.LabReportsResponseSchema],
  ['post', '/patients/me/lab-reports', 'Keep a lab report: multipart with `file` (PDF or picture, up to 3 MB), `title` and `date`', record.LabReportDtoSchema, { status: 201 }],
  ['get', '/patients/me/lab-reports/{reportId}/file', 'The file itself', null, L],
  ['post', '/patients/me/lab-reports/{reportId}/explain', 'Explain the report in plain words; never a diagnosis', record.LabReportDtoSchema, { ...L, body: record.ExplainLabReportRequestSchema }],
  ['delete', '/patients/me/lab-reports/{reportId}', 'Remove a lab report and its file', null, L],
  ['get', '/doctor/patients/{patientId}/vitals', 'Measurements of a patient who gave access', record.VitalsResponseSchema, { params: PatientIdParamSchema, query: record.VitalsQuerySchema }],
  ['get', '/doctor/patients/{patientId}/lab-reports', 'Lab reports of a patient who gave access', record.LabReportsResponseSchema, { params: PatientIdParamSchema }],
  ['get', '/doctor/patients/{patientId}/lab-reports/{reportId}/file', 'The file itself; the patient sees that it was opened', null, { params: record.DoctorLabFileParamSchema }],
  ['get', '/auth/sessions', 'Where my account is signed in', record.SignInsResponseSchema],
  ['delete', '/auth/sessions/{signInId}', 'Sign out one other device', null, { params: record.SignInIdParamSchema }],
  ['post', '/auth/sessions/end-others', 'Sign out every device except this one', record.SignInsResponseSchema],
];

const CLINIC: Row[] = [
  ['get', '/clinic/queue', 'The queue of a day with an expected time for everybody', clinic.ClinicQueueResponseSchema, { query: clinic.ClinicDateQuerySchema }],
  ['post', '/clinic/queue/next', 'Call the next person', clinic.ClinicQueueResponseSchema, { once: true }],
  ['post', '/clinic/queue/walk-ins', 'Add a patient without a booking', clinic.ClinicQueueResponseSchema, { body: clinic.AddWalkInRequestSchema, once: true, status: 201 }],
  ['post', '/clinic/queue/reps', 'Add a medical representative (no fee)', clinic.ClinicQueueResponseSchema, { body: clinic.AddRepRequestSchema, once: true, status: 201 }],
  ['post', '/clinic/queue/{source}/{id}/status', 'Arrived, with the doctor, done or absent', clinic.ClinicQueueResponseSchema, { params: clinic.QueueItemParamSchema, body: clinic.SetQueueStatusRequestSchema }],
  ['post', '/clinic/queue/{source}/{id}/priority', 'Move an urgent case forward, with a reason', clinic.ClinicQueueResponseSchema, { params: clinic.QueueItemParamSchema, body: clinic.SetPriorityRequestSchema }],
  ['post', '/clinic/queue/{source}/{id}/move', 'Change the place in the queue', clinic.ClinicQueueResponseSchema, { params: clinic.QueueItemParamSchema, body: clinic.MoveInQueueRequestSchema }],
  ['get', '/appointments/{appointmentId}/queue', 'My place and expected time', clinic.MyQueueResponseSchema, { params: AppointmentIdParamSchema }],
  ['post', '/appointments/{appointmentId}/visit-type', 'Change between first visit and follow-up; the price difference is paid or refunded', null, { params: AppointmentIdParamSchema, body: SetVisitTypeRequestSchema }],
  ['get', '/clinic/settings', 'Fees, queue rules and payment address', clinic.ClinicSettingsResponseSchema],
  ['put', '/clinic/settings', 'Change fees, queue rules and payment address', clinic.ClinicSettingsResponseSchema, { body: clinic.ClinicSettingsInputSchema }],
  ['get', '/clinic/leaves', 'Days off', clinic.LeavesResponseSchema],
  ['post', '/clinic/leaves', 'Close a day, a half day or now; new bookings stop', clinic.LeavesResponseSchema, { body: clinic.LeaveInputSchema, once: true, status: 201 }],
  ['delete', '/clinic/leaves/{leaveId}', 'Take back a leave', clinic.LeavesResponseSchema, { params: clinic.LeaveIdParamSchema }],
  ['post', '/clinic/leaves/{leaveId}/resolve', 'Tell everybody and reschedule or refund', clinic.ResolveLeaveResponseSchema, { params: clinic.LeaveIdParamSchema, body: clinic.ResolveLeaveRequestSchema, once: true }],
  ['get', '/clinic/team', 'Secretaries of my clinic', clinic.StaffListResponseSchema],
  ['post', '/clinic/team', 'Create a secretary account', clinic.StaffMemberSchema, { body: clinic.CreateSecretaryRequestSchema, once: true, status: 201 }],
  ['patch', '/clinic/team/{staffId}', 'Change permissions or switch the account off', clinic.StaffMemberSchema, { params: clinic.StaffIdParamSchema, body: clinic.UpdateStaffRequestSchema }],
  ['get', '/clinic/dashboard', 'Queue, approvals and income of my clinic', clinic.ClinicDashboardResponseSchema],
  ['get', '/doctor/formulary', 'My own medicine list', clinic.FormularyResponseSchema],
  ['post', '/doctor/formulary', 'Add a medicine to my list', clinic.FormularyResponseSchema, { body: clinic.FormularyItemInputSchema, status: 201 }],
  ['put', '/doctor/formulary/{itemId}', 'Change a medicine in my list', clinic.FormularyResponseSchema, { params: clinic.FormularyIdParamSchema, body: clinic.FormularyItemInputSchema }],
  ['delete', '/doctor/formulary/{itemId}', 'Remove a medicine from my list', clinic.FormularyResponseSchema, { params: clinic.FormularyIdParamSchema }],
  ['get', '/ref/drugs/browse', 'Browse medicines by ingredient, company, group or form', clinic.DrugBrowseResponseSchema, { query: clinic.DrugBrowseQuerySchema }],
  ['get', '/doctor/patients/{patientId}/timeline', 'Visits at my clinic, and the whole record with the medicines of other doctors marked', clinic.PatientTimelineResponseSchema, { params: PatientIdParamSchema }],
  ['get', '/doctors/{doctorId}/photo', 'Picture of a doctor', profile.PhotoResponseSchema, { params: DoctorIdParamSchema }],
];

const SHOP: Row[] = [
  ['get', '/pharmacies', 'Pharmacies near a place: distance, delivery, fee and which of my medicines they have', shop.PharmacySearchResponseSchema, { query: shop.PharmacySearchQuerySchema }],
  ['get', '/pharmacies/{pharmacyId}/catalog', 'What a pharmacy sells', shop.CatalogResponseSchema, { params: shop.PharmacyIdParamSchema, query: shop.CatalogQuerySchema }],
  ['get', '/orders/prefill', 'A cart made of my active prescriptions (`pharmacy_id`)', shop.PrefillCartResponseSchema],
  ['post', '/orders/quote', 'Prices, delivery fee and what a pharmacist has to approve', shop.QuoteResponseSchema, { body: shop.QuoteRequestSchema }],
  ['get', '/orders', 'My orders', shop.OrderListResponseSchema],
  ['post', '/orders', 'Place an order; stock is reserved and the price is worked out again', shop.PlaceOrderResponseSchema, { body: shop.PlaceOrderRequestSchema, once: true, status: 201 }],
  ['get', '/orders/{orderId}', 'One of my orders with its timeline', order, O],
  ['put', '/orders/{orderId}', 'Change an order that is not packed yet (needs the version I saw)', order, { ...O, body: shop.EditOrderRequestSchema, once: true }],
  ['post', '/orders/{orderId}/cancel', 'Cancel my order', order, { ...O, body: shop.CancelOrderRequestSchema, once: true }],
  ['post', '/orders/{orderId}/substitute', 'Accept or refuse a substitute', order, { ...O, body: shop.SubstituteAnswerRequestSchema, once: true }],
  ['get', '/pharmacy/orders', 'Orders of my pharmacy', shop.OrderListResponseSchema, { query: shop.PharmacyOrdersQuerySchema }],
  ['get', '/pharmacy/orders/{orderId}', 'One order of my pharmacy', order, O],
  ['post', '/pharmacy/orders/{orderId}/verify', 'Check the prescription seal and approve the lines', order, { ...O, body: shop.VerifyOrderRequestSchema }],
  ['post', '/pharmacy/orders/{orderId}/substitute', 'Offer the same ingredient, strength and form of another maker', order, { ...O, body: shop.SubstituteRequestSchema }],
  ['post', '/pharmacy/orders/{orderId}/pack', 'Dispense and pack; missing lines are refunded', order, { ...O, body: shop.PackOrderRequestSchema, once: true }],
  ['post', '/pharmacy/orders/{orderId}/dispatch', 'Hand over to the courier', order, { ...O, body: shop.DispatchOrderRequestSchema }],
  ['post', '/pharmacy/orders/{orderId}/result', 'Delivered, refused or nobody there', order, { ...O, body: shop.DeliveryResultRequestSchema, once: true }],
  ['post', '/pharmacy/orders/{orderId}/cancel', 'Cancel an order as the pharmacy', order, { ...O, body: shop.CancelOrderRequestSchema, once: true }],
  ['get', '/pharmacy/settings', 'Place, hours, delivery areas and payment address', shop.PharmacySettingsSchema],
  ['put', '/pharmacy/settings', 'Change them', shop.PharmacySettingsSchema, { body: shop.PharmacySettingsInputSchema }],
  ['get', '/pharmacy/stock', 'Stock with low and soon expiring items', shop.StockResponseSchema, { query: shop.StockQuerySchema }],
  ['put', '/pharmacy/stock/{drugId}', 'Set batches and prices of a medicine', shop.StockItemSchema, { params: shop.StockDrugParamSchema, body: shop.StockItemInputSchema }],
  ['post', '/pharmacy/stock/import', 'Read stock from a CSV file', shop.StockImportResponseSchema, { body: shop.StockImportRequestSchema }],
  ['get', '/pharmacy/shifts', 'Shifts and the open one', shop.ShiftsResponseSchema],
  ['post', '/pharmacy/shifts', 'Give somebody a shift', shop.ShiftsResponseSchema, { body: shop.AssignShiftRequestSchema, status: 201 }],
  ['post', '/pharmacy/shifts/clock-in', 'Start my shift', shop.ShiftsResponseSchema, { body: shop.ClockInRequestSchema, status: 201 }],
  ['post', '/pharmacy/shifts/clock-out', 'End my shift: counted cash, difference and a note for the next one', shop.ShiftsResponseSchema, { body: shop.ClockOutRequestSchema }],
  ['get', '/pharmacy/team', 'People who work in my pharmacy', clinic.StaffListResponseSchema],
  ['post', '/pharmacy/team', 'Create a staff account', clinic.StaffMemberSchema, { body: shop.CreatePharmacyStaffRequestSchema, status: 201 }],
  ['patch', '/pharmacy/team/{staffId}', 'Change permissions or switch the account off', clinic.StaffMemberSchema, { params: clinic.StaffIdParamSchema, body: clinic.UpdateStaffRequestSchema }],
  ['get', '/pharmacy/dashboard', 'Orders, income, stock warnings and the open shift', shop.PharmacyDashboardResponseSchema],
  ['get', '/pharmacy/pos', 'Connection to the till program', shop.PosSettingsSchema],
  ['put', '/pharmacy/pos', 'Choose what is shared and where messages go', shop.PosSettingsSchema, { body: shop.PosSettingsInputSchema }],
  ['post', '/pharmacy/pos/keys', 'Create a key; it is shown once', shop.CreatePosKeyResponseSchema, { body: shop.CreatePosKeyRequestSchema, status: 201 }],
  ['delete', '/pharmacy/pos/keys/{keyId}', 'Revoke a key', shop.PosSettingsSchema, { params: shop.PosKeyIdParamSchema }],
  ['post', '/pharmacy/pos/secret', 'New secret for signed messages', shop.PosSecretResponseSchema, { status: 201 }],
  ['post', '/pharmacy/pos/simulate', 'Build a test message and, if wanted, send it', shop.PosSimulateResponseSchema, { body: shop.PosSimulateRequestSchema }],
];

/** For till programs: a key of the pharmacy instead of a person's sign-in. */
const POS: Row[] = [
  ['get', '/status', 'Check the key and see what it may do', shop.PosStatusResponseSchema],
  ['get', '/stock', 'Stock and, with READ_PRICES, selling prices', shop.PosStockResponseSchema, { query: shop.PosStockQuerySchema }],
  ['post', '/stock', 'Send stock from the till', null, { body: shop.PosStockSyncRequestSchema }],
  ['get', '/orders', 'Online orders changed since a time', shop.PosOrdersResponseSchema, { query: shop.PosOrdersQuerySchema }],
  ['post', '/orders/{orderId}/status', 'Move an order forward from the till', shop.PosOrderSchema, { ...O, body: shop.PosOrderStatusRequestSchema }],
  ['get', '/dispenses', 'Medicines dispensed today, without the patient', shop.PosDispenseListResponseSchema],
];

const ACCOUNT: Row[] = [
  ['get', '/me/profile', 'My full profile; the national ID is masked', profile.ProfileResponseSchema],
  ['put', '/me/profile', 'Change names, numbers, address and backup contact', profile.ProfileResponseSchema, { body: profile.ProfileInputSchema }],
  ['get', '/me/photo', 'My picture', profile.PhotoResponseSchema],
  ['put', '/me/photo', 'Set my picture', profile.PhotoResponseSchema, { body: profile.PutPhotoRequestSchema }],
  ['delete', '/me/photo', 'Remove my picture', profile.PhotoResponseSchema],
  ['post', '/ai/ask', 'Ask about a medicine: scope check, answer from the references, independent check, final wording', ClinicalAnswerSchema, { body: ClinicalQuestionRequestSchema }],
];

export function registerClinicAndCommerce(registry: OpenAPIRegistry): void {
  registry.registerComponent('securitySchemes', 'PosKey', { type: 'apiKey', in: 'header', name: 'X-Api-Key' });
  // Each request and answer is written once, under the name it has in this package.
  const names = new Map<unknown, string>(
    Object.entries({ ...clinic, ...shop, ...pay, ...profile, ...record, ClinicalAnswerSchema, ClinicalQuestionRequestSchema, SetVisitTypeRequestSchema }).map(([name, schema]) => [schema, name.replace(/Schema$/, '')]),
  );
  const written = new Set<string>();
  const json = (schema: z.ZodTypeAny) => {
    const name = names.get(schema);
    if (!name) throw new Error('A schema of the API document has no name');
    if (!written.has(name)) registry.register(name, schema);
    written.add(name);
    return { content: { 'application/json': { schema: ref(name) } } };
  };
  const add = (rows: Row[], tag: string, prefix: string, security: Array<Record<string, string[]>> | null) => {
    for (const [method, path, summary, answer, extra = {}] of rows) {
      registry.registerPath({
        method, path: `${prefix}${path}`, tags: [tag], summary: extra.once ? `${summary} (Idempotency-Key required)` : summary, ...(security ? { security } : {}),
        request: {
          ...(extra.params ? { params: extra.params as never } : {}),
          ...(extra.query ? { query: extra.query as never } : {}),
          ...(extra.body ? { body: json(extra.body) } : {}),
        },
        responses: { [extra.status ?? 200]: { description: 'OK', ...(answer ? json(answer) : {}) }, 401: problem, 403: problem, 404: problem, 409: problem, 422: problem },
      });
    }
  };
  const user = [{ BearerAuth: [] }];
  add(PAYMENTS, 'Payments', '/v1', user);
  add(
    [
      ['post', '/public/payments/return', 'The result of an online payment, for the page after it; no sign-in and no names', pay.PaymentReturnResponseSchema, { body: pay.PaymentReturnRequestSchema }],
      ['get', '/public/prescriptions/{code}', 'Check a printed prescription by its code; no patient and no medicine', record.PublicRxResponseSchema, { params: record.RxCodeParamSchema }],
      ['get', '/public/receipts/{code}', 'Check a printed receipt by its code; no names', pay.PublicReceiptResponseSchema, { params: pay.ReceiptCodeParamSchema }],
      ['post', '/payments/webhooks/{provider}', 'Signed message of a payment provider; a repeated one changes nothing', pay.WebhookAckSchema, { params: pay.WebhookProviderParamSchema }],
    ],
    'Payments', '/v1', null,
  );
  add(RECORD, 'Patient record', '/v1', user);
  add(CLINIC, 'Clinic', '/v1', user);
  add(SHOP, 'Pharmacy orders', '/v1', user);
  add(ACCOUNT, 'Me', '/v1', user);
  add(POS, 'Till connection', '/api/integrations/pharmacy/v1', [{ PosKey: [] }]);
}
