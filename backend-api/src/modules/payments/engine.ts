import type {
  GatewayChannel,
  LedgerEntryTypeSchema,
  PayeeType,
  PaymentMethod,
  PaymentStatus,
  PaymentSubjectType,
  RefundDestination,
  SandboxOutcome,
} from '@smarthealth/contracts';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { AppError } from '../../shared/errors.js';

/**
 * The rules of a payment, without a database. Every function takes a payment and returns the changed copy together
 * with the lines for the ledger; the service saves both in one transaction. All amounts are whole piastres (`_pt`).
 */

export type LedgerType = z.infer<typeof LedgerEntryTypeSchema>;

export type MoneyKind = 'instapay' | 'cash' | 'gateway' | 'credit';

/** Money that came in, or that somebody says came in. */
export interface Transfer {
  id: string;
  kind: 'instapay' | 'cash' | 'gateway' | 'credit';
  status: 'pending' | 'accepted' | 'rejected' | 'voided';
  reference: string | null;
  claimed_pt: number;
  received_pt: number | null;
  has_image: boolean;
  /** Sent after the payment window had closed. */
  late: boolean;
  submitted_at: string;
  decided_at: string | null;
  decided_by: string | null;
  reason: string | null;
}

export interface Refund {
  id: string;
  /** `excess`: more came in than was due. `cancel`: nothing is bought any more. `partial`: the price went down. */
  kind: 'excess' | 'cancel' | 'partial';
  amount_pt: number;
  destination: RefundDestination | null;
  ipa_enc: string | null;
  status: 'needs_destination' | 'pending' | 'done';
  reference: string | null;
  reason: string;
  requested_at: string;
  done_at: string | null;
}

export interface Dispute {
  id: string;
  category: string;
  reason: string;
  opened_at: string;
  opened_by: string;
  status: 'open' | 'resolved';
  resolution: string | null;
  resolved_at: string | null;
}

export interface BreakdownLine {
  label: { ar: string; en: string };
  amount_pt: number;
}

export interface PaymentDoc {
  id: string;
  reference: string;
  subject_type: PaymentSubjectType;
  subject_id: string;
  /** Null for a walk-in patient without an account. */
  payer_id: string | null;
  payer_name: string;
  payee_type: PayeeType;
  payee_id: string;
  payee_name: string;
  method: PaymentMethod;
  first_method: PaymentMethod;
  channel: GatewayChannel | null;
  status: PaymentStatus;
  breakdown: BreakdownLine[];
  due_pt: number;
  paid_pt: number;
  refunded_pt: number;
  /** Nothing is bought any more, so all money has to go back. */
  closed: boolean;
  transfers: Transfer[];
  refunds: Refund[];
  dispute: Dispute | null;
  gateway: {
    provider: string;
    is_test: boolean;
    provider_ref: string;
    fawry_code: string | null;
    checkout_url: string | null;
    unresolved: boolean;
    polls: number;
    outcome: SandboxOutcome | null;
  } | null;
  expires_at: string | null;
  /** When the worker has to look at this payment again; null when there is nothing to wait for. */
  open_until: string | null;
  dispute_until: string | null;
  receipt_no: string | null;
  is_test: boolean;
  claimed_by: { id: string; name: string; until: string } | null;
  needs_desk: boolean;
  ledger_seq: number;
  ledger_hash: string;
  /** Keys of the last requests that changed this payment, so that a repeated one changes nothing. */
  applied_keys: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Actor {
  id: string | null;
  role: string;
}
export interface LedgerLine {
  type: LedgerType;
  from_status: PaymentStatus | null;
  to_status: PaymentStatus;
  amount_pt: number;
  reference: string | null;
  receipt_url: string | null;
  reason: string | null;
  /** The drawer or account the money went through; null when nothing moved. */
  kind: MoneyKind | null;
}
export interface Change {
  payment: PaymentDoc;
  lines: LedgerLine[];
}

export const PROOF_WINDOW_MS = 30 * 60_000;
export const FAWRY_WINDOW_MS = 24 * 3_600_000;
/** After this time without an answer from the desk the payment shows as being reconciled, and everybody is reminded. */
export const VERIFY_SLA_MS = 30 * 60_000;
export const DISPUTE_WINDOW_MS = 14 * 86_400_000;
const CLAIM_MS = 10 * 60_000;

const WAITING: Record<PaymentMethod, PaymentStatus> = {
  INSTAPAY: 'AWAITING_PROOF',
  CASH: 'PENDING_AT_DESK',
  FALLBACK_GATEWAY: 'PROCESSING_GATEWAY',
};
export const toPt = (egp: number): number => Math.round(egp * 100);
export const toEgp = (pt: number): number => pt / 100;
/** Paid for as far as the clinic or the pharmacy is concerned. */
export const isSettled = (s: PaymentStatus): boolean => s === 'CONFIRMED' || s === 'PARTIALLY_REFUNDED';

/** The price is covered, whatever else is going on (a refund of an excess, for example). */
export const isCovered = (p: PaymentDoc): boolean => !p.closed && keptPt(p) >= p.due_pt;

const pendingTransfer = (p: PaymentDoc) => p.transfers.some((t) => t.status === 'pending');
const openRefunds = (p: PaymentDoc) => p.refunds.filter((r) => r.status !== 'done');
/** What the clinic or pharmacy holds and has not promised back. */
export const keptPt = (p: PaymentDoc): number =>
  p.paid_pt - p.refunded_pt - openRefunds(p).reduce((sum, r) => sum + r.amount_pt, 0);
export const remainingPt = (p: PaymentDoc): number => (p.closed ? 0 : Math.max(0, p.due_pt - keptPt(p)));

function bad(p: PaymentDoc, what: string): never {
  throw new AppError('PAY_STATE_INVALID', { detail: `${p.status.toLowerCase()}_${what}` });
}

/** The status that follows from the money; one place decides it, so no action can forget a case. */
function settle(p: PaymentDoc, waiting: PaymentStatus): PaymentStatus {
  if (p.dispute?.status === 'open') return 'DISPUTED';
  if (pendingTransfer(p)) return 'AWAITING_VERIFICATION';
  if (openRefunds(p).length > 0) return 'REFUND_PENDING';
  const kept = keptPt(p);
  const wentBack = p.refunds.some((r) => r.status === 'done' && r.kind !== 'excess');
  if (p.closed) {
    if (p.paid_pt === 0) return 'CANCELLED';
    return kept === 0 ? 'REFUNDED' : p.refunded_pt > 0 ? 'PARTIALLY_REFUNDED' : 'CONFIRMED';
  }
  if (kept >= p.due_pt && p.paid_pt > 0) return wentBack ? 'PARTIALLY_REFUNDED' : 'CONFIRMED';
  if (kept > 0) return 'PARTIALLY_PAID';
  if (p.due_pt === 0) return 'CONFIRMED';
  return waiting;
}

interface Step {
  type: LedgerType;
  amount_pt?: number;
  reference?: string | null;
  reason?: string | null;
  receipt_url?: string | null;
  kind?: MoneyKind;
}

function finish(before: PaymentDoc, after: PaymentDoc, steps: Step[], now: Date, waiting?: PaymentStatus): Change {
  const fallback = waiting ?? (['CONFIRMED', 'PARTIALLY_PAID', 'AWAITING_VERIFICATION', 'PENDING_RECONCILIATION', 'DISPUTED'].includes(before.status) ? WAITING[after.method] : before.status);
  const status = settle(after, fallback);
  const at = now.toISOString();
  const paidNow = isSettled(status) || status === 'PARTIALLY_PAID';
  const openUntil =
    status === 'AWAITING_PROOF' || status === 'PROCESSING_GATEWAY'
      ? after.expires_at
      : status === 'AWAITING_VERIFICATION'
        ? new Date(now.getTime() + VERIFY_SLA_MS).toISOString()
        : null;
  const payment: PaymentDoc = {
    ...after,
    status,
    open_until: openUntil,
    needs_desk:
      status === 'AWAITING_VERIFICATION' ||
      status === 'PENDING_RECONCILIATION' ||
      status === 'DISPUTED' ||
      after.refunds.some((r) => r.status === 'pending'),
    claimed_by: pendingTransfer(after) ? after.claimed_by : null,
    dispute_until: after.paid_pt > 0 ? (after.dispute_until ?? new Date(now.getTime() + DISPUTE_WINDOW_MS).toISOString()) : after.dispute_until,
    receipt_no: paidNow ? (after.receipt_no ?? `SH-RC-${after.reference.slice(7)}-${at.slice(0, 10).replace(/-/g, '')}`) : after.receipt_no,
    version: before.version + 1,
    updated_at: at,
  };
  let from: PaymentStatus | null = before.status;
  const lines = steps.map((s) => {
    const line: LedgerLine = {
      type: s.type,
      from_status: from,
      to_status: status,
      amount_pt: s.amount_pt ?? 0,
      reference: s.reference ?? null,
      receipt_url: s.receipt_url ?? null,
      reason: s.reason ?? null,
      kind: s.kind ?? null,
    };
    from = status;
    return line;
  });
  return { payment, lines };
}

export function create(
  input: Pick<PaymentDoc, 'id' | 'reference' | 'subject_type' | 'subject_id' | 'payer_id' | 'payer_name' | 'payee_type' | 'payee_id' | 'payee_name' | 'method' | 'channel' | 'breakdown' | 'due_pt' | 'gateway'>,
  now: Date,
): Change {
  const at = now.toISOString();
  const base: PaymentDoc = {
    ...input,
    first_method: input.method,
    status: 'INITIATED',
    paid_pt: 0,
    refunded_pt: 0,
    closed: false,
    transfers: [],
    refunds: [],
    dispute: null,
    expires_at: windowEnd(input.method, input.channel, now),
    open_until: null,
    dispute_until: null,
    receipt_no: null,
    is_test: input.gateway?.is_test ?? false,
    claimed_by: null,
    needs_desk: false,
    ledger_seq: 0,
    ledger_hash: '',
    applied_keys: [],
    version: 0,
    created_at: at,
    updated_at: at,
  };
  const change = finish(base, base, [{ type: 'STATUS' }], now, WAITING[input.method]);
  const first: LedgerLine = {
    type: 'INITIATED', from_status: null, to_status: 'INITIATED', amount_pt: 0, reference: input.reference, receipt_url: null, reason: null, kind: null,
  };
  return { payment: change.payment, lines: [first, ...change.lines] };
}

export function windowEnd(method: PaymentMethod, channel: GatewayChannel | null, now: Date): string | null {
  if (method === 'CASH') return null;
  return new Date(now.getTime() + (channel === 'fawry' ? FAWRY_WINDOW_MS : PROOF_WINDOW_MS)).toISOString();
}

/** The patient says that money was sent. Also after the window has closed, and also for a second transfer. */
export function submitProof(p: PaymentDoc, input: { reference: string; claimed_pt: number; has_image: boolean }, now: Date): Change {
  const same = p.transfers.find((t) => t.reference === input.reference && t.status !== 'rejected');
  if (same) return { payment: p, lines: [] };
  if (p.status === 'PENDING_AT_DESK' || p.status === 'PROCESSING_GATEWAY') bad(p, 'takes_no_proof');
  if (p.transfers.filter((t) => t.status === 'pending').length >= 3) bad(p, 'too_many_proofs');
  const late = p.status === 'EXPIRED' || (p.expires_at !== null && p.status === 'AWAITING_PROOF' && p.expires_at < now.toISOString());
  const transfer: Transfer = {
    id: randomUUID(),
    kind: 'instapay',
    status: 'pending',
    reference: input.reference,
    claimed_pt: input.claimed_pt,
    received_pt: null,
    has_image: input.has_image,
    late,
    submitted_at: now.toISOString(),
    decided_at: null,
    decided_by: null,
    reason: null,
  };
  return finish(p, { ...p, transfers: [...p.transfers, transfer] }, [
    { type: 'PROOF', reference: input.reference, reason: late ? 'late_proof' : null },
  ], now);
}

/** Adds money that is certain: cash at the desk, an answer of the gateway, or credit from before. */
export function receive(
  p: PaymentDoc,
  input: { kind: 'cash' | 'gateway' | 'credit'; amount_pt: number; reference: string | null; actor: Actor; excess?: 'credit' | 'refund' },
  now: Date,
): Change {
  if (input.kind === 'gateway' && input.reference && p.transfers.some((t) => t.kind === 'gateway' && t.reference === input.reference && t.status === 'accepted')) {
    return { payment: p, lines: [] };
  }
  if (input.kind !== 'gateway') {
    if (p.closed) bad(p, 'is_closed');
    if (remainingPt(p) === 0) bad(p, 'is_paid');
    if (input.amount_pt > remainingPt(p)) throw new AppError('VALIDATION_FAILED', { detail: 'more_than_due' });
  }
  const at = now.toISOString();
  const transfer: Transfer = {
    id: randomUUID(),
    kind: input.kind,
    status: 'accepted',
    reference: input.reference,
    claimed_pt: input.amount_pt,
    received_pt: input.amount_pt,
    has_image: false,
    late: p.status === 'EXPIRED' || p.status === 'FAILED',
    submitted_at: at,
    decided_at: at,
    decided_by: input.actor.id,
    reason: null,
  };
  const after: PaymentDoc = {
    ...p,
    paid_pt: p.paid_pt + input.amount_pt,
    transfers: [...p.transfers, transfer],
    gateway: p.gateway ? { ...p.gateway, unresolved: false } : null,
  };
  const steps: Step[] = [{ type: input.kind === 'credit' ? 'CREDIT_USED' : 'PAYMENT_IN', amount_pt: input.amount_pt, reference: input.reference, kind: input.kind }];
  return handleExcess(p, after, steps, input.excess ?? 'credit', now);
}

/** Money above the price never stays unexplained: it becomes credit or a refund at once. */
function handleExcess(before: PaymentDoc, after: PaymentDoc, steps: Step[], how: 'credit' | 'refund', now: Date): Change {
  const should = after.closed ? 0 : after.due_pt;
  const excess = keptPt(after) - should;
  if (excess <= 0) return finish(before, after, steps, now);
  const refund = makeRefund({
    kind: after.closed ? 'cancel' : 'excess',
    amount_pt: excess,
    destination: after.closed || how === 'refund' ? null : 'credit',
    reason: after.closed ? 'paid_after_cancel' : 'overpaid',
  }, after.payer_id === null, now);
  return finish(before, withRefund(after, refund), [...steps, refundStep(refund)], now);
}

function makeRefund(r: Pick<Refund, 'kind' | 'amount_pt' | 'destination' | 'reason'> & { ipa_enc?: string | null }, cashOnly: boolean, now: Date): Refund {
  const destination = cashOnly ? 'cash' : r.destination;
  const ready = destination !== null && (destination !== 'ipa' || Boolean(r.ipa_enc));
  const credit = destination === 'credit';
  return {
    id: randomUUID(),
    kind: r.kind,
    amount_pt: r.amount_pt,
    destination,
    ipa_enc: r.ipa_enc ?? null,
    status: credit ? 'done' : ready ? 'pending' : 'needs_destination',
    reference: null,
    reason: r.reason,
    requested_at: now.toISOString(),
    done_at: credit ? now.toISOString() : null,
  };
}
const withRefund = (p: PaymentDoc, r: Refund): PaymentDoc => ({
  ...p,
  refunds: [...p.refunds, r],
  refunded_pt: p.refunded_pt + (r.status === 'done' ? r.amount_pt : 0),
});
const refundStep = (r: Refund): Step =>
  r.destination === 'credit'
    ? { type: 'CREDIT_GIVEN', amount_pt: -r.amount_pt, reason: r.reason, kind: 'credit' }
    : { type: 'REFUND_OPENED', reason: r.reason };

export function decideTransfer(
  p: PaymentDoc,
  input: { transfer_id: string; accept: boolean; received_pt?: number | undefined; reason?: string | undefined; excess: 'credit' | 'refund'; actor: Actor },
  now: Date,
): Change {
  const t = p.transfers.find((x) => x.id === input.transfer_id);
  if (!t) throw new AppError('RESOURCE_NOT_FOUND');
  if (t.status !== 'pending') bad(p, 'already_decided');
  const received = input.accept ? (input.received_pt ?? t.claimed_pt) : null;
  const decided: Transfer = {
    ...t,
    status: input.accept ? 'accepted' : 'rejected',
    received_pt: received,
    decided_at: now.toISOString(),
    decided_by: input.actor.id,
    reason: input.reason ?? null,
  };
  const after: PaymentDoc = {
    ...p,
    transfers: p.transfers.map((x) => (x.id === t.id ? decided : x)),
    paid_pt: p.paid_pt + (received ?? 0),
    // A new proof is possible right away after a rejection.
    expires_at: input.accept ? p.expires_at : new Date(now.getTime() + PROOF_WINDOW_MS).toISOString(),
  };
  if (!input.accept) {
    return finish(p, after, [{ type: 'REJECTED', reference: t.reference, reason: input.reason ?? null }], now, 'FAILED');
  }
  return handleExcess(p, after, [{ type: 'PAYMENT_IN', amount_pt: received!, kind: t.kind, reference: t.reference, reason: t.late ? 'late_proof' : null }], input.excess, now);
}

/** Cash that was entered by mistake. The line stays in the ledger and a second one takes it back. */
export function voidCash(p: PaymentDoc, input: { transfer_id: string; reason: string }, now: Date): Change {
  const t = cashTransfer(p, input.transfer_id);
  const after: PaymentDoc = {
    ...p,
    paid_pt: p.paid_pt - t.received_pt!,
    transfers: p.transfers.map((x) => (x.id === t.id ? { ...x, status: 'voided' as const, reason: input.reason } : x)),
  };
  if (keptPt(after) < 0) bad(p, 'was_refunded');
  return finish(p, after, [{ type: 'VOID', amount_pt: -t.received_pt!, kind: 'cash', reason: input.reason }], now, 'PENDING_AT_DESK');
}

export function adjustCash(p: PaymentDoc, input: { transfer_id: string; amount_pt: number; reason: string }, now: Date): Change {
  const t = cashTransfer(p, input.transfer_id);
  const diff = input.amount_pt - t.received_pt!;
  if (diff === 0) return { payment: p, lines: [] };
  const after: PaymentDoc = {
    ...p,
    paid_pt: p.paid_pt + diff,
    transfers: p.transfers.map((x) => (x.id === t.id ? { ...x, received_pt: input.amount_pt, reason: input.reason } : x)),
  };
  if (keptPt(after) < 0) bad(p, 'was_refunded');
  return handleExcess(p, after, [{ type: 'ADJUSTMENT', amount_pt: diff, kind: 'cash', reason: input.reason }], 'refund', now);
}

function cashTransfer(p: PaymentDoc, id: string): Transfer {
  const t = p.transfers.find((x) => x.id === id);
  if (!t) throw new AppError('RESOURCE_NOT_FOUND');
  if (t.kind !== 'cash' || t.status !== 'accepted') bad(p, 'not_cash');
  return t;
}

/** The price changed after the payment started: another visit type, a missing medicine, another district. */
export function reprice(p: PaymentDoc, input: { due_pt: number; breakdown: BreakdownLine[]; reason: string; refund_ipa_enc: string | null }, now: Date): Change {
  if (p.closed || (input.due_pt === p.due_pt && JSON.stringify(p.breakdown) === JSON.stringify(input.breakdown))) {
    return { payment: p, lines: [] };
  }
  const after: PaymentDoc = { ...p, due_pt: input.due_pt, breakdown: input.breakdown };
  const steps: Step[] = [{ type: 'REPRICED', reason: input.reason }];
  const excess = keptPt(after) - input.due_pt;
  if (excess <= 0 || pendingTransfer(after)) return finish(p, after, steps, now);
  const refund = makeRefund(
    { kind: 'partial', amount_pt: excess, destination: refundBackTo(p, input.refund_ipa_enc), ipa_enc: input.refund_ipa_enc, reason: input.reason },
    p.payer_id === null,
    now,
  );
  return finish(p, withRefund(after, refund), [...steps, refundStep(refund)], now);
}

/** Cash goes back as cash, a card payment to the card, InstaPay to the saved address of the patient. */
function refundBackTo(p: PaymentDoc, ipa: string | null): RefundDestination | null {
  const last = [...p.transfers].reverse().find((t) => t.status === 'accepted' && t.kind !== 'credit');
  if (!last) return 'credit';
  if (last.kind === 'cash') return 'cash';
  if (last.kind === 'gateway') return 'gateway';
  return ipa ? 'ipa' : null;
}

/** Nothing is bought any more. `share` is the part of the money that goes back, 0 to 1. */
export function close(p: PaymentDoc, input: { share: number; reason: string; refund_ipa_enc: string | null }, now: Date): Change {
  if (p.closed) return { payment: p, lines: [] };
  const back = Math.round(keptPt(p) * input.share);
  let after: PaymentDoc = { ...p, closed: true };
  const steps: Step[] = [{ type: 'STATUS', reason: input.reason }];
  if (back > 0) {
    const refund = makeRefund(
      { kind: 'cancel', amount_pt: back, destination: refundBackTo(p, input.refund_ipa_enc), ipa_enc: input.refund_ipa_enc, reason: input.reason },
      p.payer_id === null,
      now,
    );
    after = withRefund(after, refund);
    steps.push(refundStep(refund));
  }
  return finish(p, after, steps, now);
}

export function openRefund(
  p: PaymentDoc,
  input: { amount_pt: number; destination: RefundDestination | null; ipa_enc: string | null; reason: string },
  now: Date,
): Change {
  if (input.amount_pt > keptPt(p)) throw new AppError('VALIDATION_FAILED', { detail: 'more_than_paid' });
  const refund = makeRefund({ kind: 'partial', amount_pt: input.amount_pt, destination: input.destination ?? refundBackTo(p, input.ipa_enc), ipa_enc: input.ipa_enc, reason: input.reason }, p.payer_id === null, now);
  const after = withRefund({ ...p, due_pt: Math.max(0, p.due_pt - input.amount_pt) }, refund);
  return finish(p, after, [refundStep(refund)], now);
}

/** The patient chooses where waiting refunds go: an InstaPay address, credit at this clinic or pharmacy, or cash. */
export function chooseRefund(p: PaymentDoc, input: { destination: 'ipa' | 'credit' | 'cash'; ipa_enc: string | null }, now: Date): Change {
  const waiting = openRefunds(p);
  if (waiting.length === 0) bad(p, 'has_no_refund');
  const at = now.toISOString();
  const credit = input.destination === 'credit';
  const total = waiting.reduce((s, r) => s + r.amount_pt, 0);
  const after: PaymentDoc = {
    ...p,
    refunded_pt: p.refunded_pt + (credit ? total : 0),
    refunds: p.refunds.map((r) =>
      r.status === 'done' ? r : { ...r, destination: input.destination, ipa_enc: input.ipa_enc, status: credit ? ('done' as const) : ('pending' as const), done_at: credit ? at : null },
    ),
  };
  return finish(p, after, [credit ? { type: 'CREDIT_GIVEN', amount_pt: -total, kind: 'credit', reason: 'chosen_by_patient' } : { type: 'REFUND_OPENED', reason: `to_${input.destination}` }], now);
}

export function completeRefund(p: PaymentDoc, input: { refund_id: string; reference: string | null }, now: Date): Change {
  const r = p.refunds.find((x) => x.id === input.refund_id);
  if (!r) throw new AppError('RESOURCE_NOT_FOUND');
  if (r.status === 'done') return { payment: p, lines: [] };
  if (r.status === 'needs_destination') bad(p, 'needs_destination');
  if (r.destination === 'ipa' && !input.reference) throw new AppError('VALIDATION_FAILED', { detail: 'reference_required' });
  const after: PaymentDoc = {
    ...p,
    refunded_pt: p.refunded_pt + r.amount_pt,
    refunds: p.refunds.map((x) => (x.id === r.id ? { ...x, status: 'done' as const, reference: input.reference, done_at: now.toISOString() } : x)),
  };
  return finish(p, after, [{ type: 'REFUND_PAID', amount_pt: -r.amount_pt, kind: r.destination === 'ipa' ? 'instapay' : (r.destination ?? 'cash'), reference: input.reference, reason: r.reason }], now);
}

export function switchMethod(p: PaymentDoc, input: { method: PaymentMethod; channel: GatewayChannel | null; gateway: PaymentDoc['gateway'] }, now: Date): Change {
  if (p.closed || remainingPt(p) === 0) bad(p, 'takes_no_payment');
  if (pendingTransfer(p)) bad(p, 'has_open_proof');
  // The bank may still say "paid": a second attempt now could take the money twice.
  if (p.gateway?.unresolved) throw new AppError('PAY_GATEWAY_UNRESOLVED');
  const after: PaymentDoc = {
    ...p,
    method: input.method,
    channel: input.channel,
    gateway: input.gateway,
    is_test: p.is_test || (input.gateway?.is_test ?? false),
    expires_at: windowEnd(input.method, input.channel, now),
  };
  return finish(p, after, [{ type: 'METHOD_CHANGED', reason: `${p.method}_to_${input.method}` }], now, WAITING[input.method]);
}

export function gatewayFailed(p: PaymentDoc, reason: string, now: Date): Change {
  if (p.status !== 'PROCESSING_GATEWAY') return { payment: p, lines: [] };
  const after = { ...p, gateway: p.gateway ? { ...p.gateway, unresolved: false } : null };
  return finish(p, after, [{ type: 'STATUS', reason }], now, 'FAILED');
}
export function gatewayUnclear(p: PaymentDoc, patch: Partial<NonNullable<PaymentDoc['gateway']>>, now: Date): Change {
  if (p.status !== 'PROCESSING_GATEWAY' || !p.gateway) return { payment: p, lines: [] };
  const first = !p.gateway.unresolved;
  const change = finish(p, { ...p, gateway: { ...p.gateway, unresolved: true, ...patch } }, first ? [{ type: 'STATUS', reason: 'gateway_unclear' }] : [], now, 'PROCESSING_GATEWAY');
  return { ...change, payment: { ...change.payment, open_until: new Date(now.getTime() + 2 * 60_000).toISOString() } };
}

/** What the clock does to a payment. Returns null when nothing is due yet. */
export function onTime(p: PaymentDoc, now: Date): Change | null {
  if (p.open_until === null || p.open_until > now.toISOString()) return null;
  if (p.status === 'AWAITING_PROOF') return finish(p, p, [{ type: 'STATUS', reason: 'window_closed' }], now, 'EXPIRED');
  if (p.status === 'PROCESSING_GATEWAY' && !p.gateway?.unresolved) return finish(p, p, [{ type: 'STATUS', reason: 'window_closed' }], now, 'EXPIRED');
  if (p.status === 'AWAITING_VERIFICATION') return reconciling(p, 'desk_has_not_answered', now);
  return null;
}

/** The money has left the patient's account and the desk has not confirmed it yet. The booking stays reserved. */
export function reconciling(p: PaymentDoc, reason: string, now: Date): Change {
  if (p.status === 'PENDING_RECONCILIATION') return { payment: p, lines: [] };
  if (p.status !== 'AWAITING_VERIFICATION') bad(p, 'not_waiting');
  const at = now.toISOString();
  return {
    payment: { ...p, status: 'PENDING_RECONCILIATION', open_until: null, needs_desk: true, version: p.version + 1, updated_at: at },
    lines: [{ type: 'STATUS', from_status: p.status, to_status: 'PENDING_RECONCILIATION', amount_pt: 0, reference: null, receipt_url: null, reason, kind: null }],
  };
}

export function openDispute(p: PaymentDoc, input: { category: string; reason: string; actor: Actor }, now: Date): Change {
  if (p.dispute?.status === 'open') return { payment: p, lines: [] };
  const has = p.paid_pt > 0 || p.transfers.some((t) => t.status === 'rejected' || t.status === 'pending');
  if (!has) bad(p, 'nothing_to_dispute');
  if (p.dispute_until && p.dispute_until < now.toISOString()) bad(p, 'dispute_window_closed');
  const dispute: Dispute = {
    id: randomUUID(), category: input.category, reason: input.reason, opened_at: now.toISOString(), opened_by: input.actor.id ?? '', status: 'open', resolution: null, resolved_at: null,
  };
  return finish(p, { ...p, dispute }, [{ type: 'DISPUTE_OPENED', reason: input.category }], now);
}

export function resolveDispute(
  p: PaymentDoc,
  input: { resolution: 'keep' | 'refund' | 'accept_payment'; amount_pt?: number | undefined; reason: string; refund_ipa_enc: string | null; actor: Actor },
  now: Date,
): Change {
  if (p.dispute?.status !== 'open') bad(p, 'has_no_dispute');
  const at = now.toISOString();
  let after: PaymentDoc = { ...p, dispute: { ...p.dispute, status: 'resolved', resolution: `${input.resolution}: ${input.reason}`, resolved_at: at } };
  const steps: Step[] = [{ type: 'DISPUTE_RESOLVED', reason: input.reason }];
  if (input.resolution === 'refund') {
    const amount = input.amount_pt ?? keptPt(p);
    if (amount <= 0 || amount > keptPt(p)) throw new AppError('VALIDATION_FAILED', { detail: 'more_than_paid' });
    const refund = makeRefund({ kind: 'partial', amount_pt: amount, destination: refundBackTo(p, input.refund_ipa_enc), ipa_enc: input.refund_ipa_enc, reason: 'dispute' }, p.payer_id === null, now);
    after = withRefund({ ...after, due_pt: Math.max(0, after.due_pt - amount) }, refund);
    steps.push(refundStep(refund));
  }
  if (input.resolution === 'accept_payment') {
    // A proof that was refused although the money had arrived.
    const t = [...p.transfers].reverse().find((x) => x.status === 'rejected' || x.status === 'pending');
    if (!t) bad(p, 'has_no_proof');
    const received = input.amount_pt ?? t.claimed_pt;
    after = {
      ...after,
      paid_pt: after.paid_pt + received,
      transfers: after.transfers.map((x) => (x.id === t.id ? { ...x, status: 'accepted' as const, received_pt: received, decided_at: at, decided_by: input.actor.id, reason: input.reason } : x)),
    };
    steps.push({ type: 'PAYMENT_IN', amount_pt: received, kind: t.kind, reference: t.reference, reason: 'dispute' });
    return handleExcess(p, after, steps, 'credit', now);
  }
  return finish(p, after, steps, now);
}

/** Two changes that belong together and are saved as one. */
export function andThen(first: Change, next: (p: PaymentDoc) => Change): Change {
  const second = next(first.payment);
  return { payment: second.payment, lines: [...first.lines, ...second.lines] };
}

/** Two people at the desk must not check the same transfer. The mark ends by itself, so a shift can hand over. */
export function claim(p: PaymentDoc, actor: { id: string; name: string }, now: Date): PaymentDoc {
  const at = now.toISOString();
  if (p.claimed_by && p.claimed_by.id !== actor.id && p.claimed_by.until > at) {
    throw new AppError('CONFLICT_VERSION', { detail: 'claimed_by_other' });
  }
  return { ...p, claimed_by: { ...actor, until: new Date(now.getTime() + CLAIM_MS).toISOString() } };
}

/** How much of a doctor's fee goes back when the patient cancels. The clinic's own cancellation always returns all. */
export function visitRefundShare(startsAt: string, now: Date): number {
  const hours = (Date.parse(startsAt) - now.getTime()) / 3_600_000;
  return hours >= 12 ? 1 : hours >= 2 ? 0.5 : 0;
}
