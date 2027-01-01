import {
  AssignShiftRequestSchema,
  ClockInRequestSchema,
  ClockOutRequestSchema,
  CreatePharmacyStaffRequestSchema,
  StaffIdParamSchema,
  UpdateStaffRequestSchema,
  type Shift,
  type StaffPermission,
} from '@smarthealth/contracts';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type OrderDoc, type PractitionerDoc, type ShiftDoc, type StockDoc, type SystemLogDoc, type UserDoc } from '../../firebase/firestore-types.js';
import { requirePermission } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { addDays, cairoDate, cairoToUtc } from '../../shared/cairo-time.js';
import { AppError } from '../../shared/errors.js';
import { toEgp, toPt, type PaymentDoc } from '../payments/engine.js';
import { payeeKey, paymentService, type LedgerDoc } from '../payments/service.js';
import { addMember, listTeam, toMember, updateMember } from '../team/service.js';
import { managerOf, pharmacyOf } from './pharmacy.js';
import { posBridge } from './pos.js';
import { alertsOf } from './stock.js';

const STAFF_MAY: readonly StaffPermission[] = ['dispense', 'orders', 'inventory', 'cash', 'payments'];

/** Team, shifts with their cash drawer, and the manager's overview. */
export function pharmacyStaffRoutes(deps: AppDeps): Router {
  const router = Router();
  const payments = paymentService(deps);
  const onShift = requirePermission('pharmacy:shift');
  const manager = requirePermission('pharmacy:manage');
  const shifts = (db: Firestore) => db.collection(COLLECTIONS.pharmacyShifts);

  /** Cash and InstaPay that this person took during the shift, straight from the payment ledger. */
  async function takings(db: Firestore, s: ShiftDoc): Promise<{ cash: number; instapay: number }> {
    if (s.status === 'closed') return { cash: s.cash_in_pt, instapay: s.instapay_in_pt };
    if (!s.started_at) return { cash: 0, instapay: 0 };
    const today = cairoDate();
    const days = [...new Set([cairoDate(new Date(s.started_at)), today])];
    const rows = (await db.collection(COLLECTIONS.paymentLedger).where('payee_key', '==', payeeKey('pharmacy', s.pharmacy_id)).where('day', 'in', days).get()).docs
      .map((d) => d.data() as LedgerDoc)
      .filter((r) => r.actor_id === s.staff_id && r.at >= s.started_at! && r.amount_pt !== 0 && r.type !== 'CREDIT_USED' && r.type !== 'CREDIT_GIVEN');
    const sum = (kind: LedgerDoc['kind']) => rows.filter((r) => r.kind === kind).reduce((n, r) => n + r.amount_pt, 0);
    return { cash: sum('cash'), instapay: sum('instapay') };
  }
  async function toShift(db: Firestore, s: ShiftDoc): Promise<Shift> {
    const t = await takings(db, s);
    const expected = s.opening_pt + t.cash;
    return {
      id: s.id, date: s.date, name: s.name, staff: { id: s.staff_id, name: s.staff_name }, status: s.status, started_at: s.started_at, ended_at: s.ended_at, opening_cash_egp: toEgp(s.opening_pt), cash_in_egp: toEgp(t.cash),
      instapay_in_egp: toEgp(t.instapay), expected_cash_egp: toEgp(expected), counted_cash_egp: s.counted_pt === null ? null : toEgp(s.counted_pt), difference_egp: s.counted_pt === null ? null : toEgp(s.counted_pt - expected), notes: s.notes,
    };
  }
  const openShiftOf = async (db: Firestore, pharmacyId: string, staffId: string): Promise<ShiftDoc | null> =>
    ((await shifts(db).where('pharmacy_id', '==', pharmacyId).where('status', '==', 'open').get()).docs.map((d) => d.data() as ShiftDoc).find((s) => s.staff_id === staffId)) ?? null;
  const waiting = async (pharmacyId: string): Promise<PaymentDoc[]> =>
    (await payments.query().where('payee_id', '==', pharmacyId).where('needs_desk', '==', true).limit(300).get()).docs.map((d) => d.data() as PaymentDoc);

  async function answer(db: Firestore, pharmacyId: string, userId: string, all: boolean) {
    const from = addDays(cairoDate(), -14);
    const rows = (await shifts(db).where('pharmacy_id', '==', pharmacyId).where('date', '>=', from).get()).docs.map((d) => d.data() as ShiftDoc);
    rows.sort((a, b) => b.date.localeCompare(a.date) || (b.started_at ?? '').localeCompare(a.started_at ?? ''));
    const current = rows.find((s) => s.staff_id === userId && s.status === 'open') ?? null;
    const last = rows.filter((s) => s.status === 'closed' && s.notes).sort((a, b) => b.ended_at!.localeCompare(a.ended_at!))[0];
    return {
      current: current ? await toShift(db, current) : null, data: await Promise.all(rows.filter((s) => all || s.staff_id === userId).slice(0, 60).map((s) => toShift(db, s))),
      handover_note: last ? last.notes : null, waiting_payments: (await waiting(pharmacyId)).length,
    };
  }

  router.get('/pharmacy/shifts', onShift, async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      res.status(200).json(await answer(requireDb(deps), pharmacyOf(auth), auth.userId, auth.permissions.has('pharmacy:manage')));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/shifts', manager, validate({ body: AssignShiftRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const pharmacyId = managerOf(auth);
      const body = res.locals.validated!.body as { staff_id: string; date: string; name: ShiftDoc['name'] };
      const db = requireDb(deps);
      const person = (await db.collection(COLLECTIONS.users).doc(body.staff_id).get()).data() as UserDoc | undefined;
      const employed = (await listTeam(deps, pharmacyId, 'pharmacy_staff')).some((s) => s.id === body.staff_id && s.active);
      const licensed = ((await db.collection(COLLECTIONS.practitioners).doc(body.staff_id).get()).data() as PractitionerDoc | undefined)?.facility_ids.includes(pharmacyId);
      if (!person || (!employed && !licensed)) throw new AppError('RESOURCE_NOT_FOUND');
      const id = `${pharmacyId}_${body.date}_${body.name}_${body.staff_id}`.slice(0, 500);
      const ref = shifts(db).doc(id);
      const old = (await ref.get()).data() as ShiftDoc | undefined;
      if (!old) {
        await ref.set({
          id, pharmacy_id: pharmacyId, date: body.date, name: body.name, staff_id: body.staff_id, staff_name: person.full_name, status: 'planned', started_at: null, ended_at: null, opening_pt: 0, cash_in_pt: 0, instapay_in_pt: 0, counted_pt: null, notes: '',
        } satisfies ShiftDoc);
      }
      res.status(201).json(await answer(db, pharmacyId, auth.userId, true));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/shifts/clock-in', onShift, validate({ body: ClockInRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const pharmacyId = pharmacyOf(auth);
      const body = res.locals.validated!.body as { name: ShiftDoc['name']; opening_cash_egp: number };
      const db = requireDb(deps);
      if (await openShiftOf(db, pharmacyId, auth.userId)) throw new AppError('ORDER_STATE_INVALID', { detail: 'shift_already_open' });
      const date = cairoDate();
      const planned = `${pharmacyId}_${date}_${body.name}_${auth.userId}`.slice(0, 500);
      const old = (await shifts(db).doc(planned).get()).data() as ShiftDoc | undefined;
      // The same shift name twice on one day (a break without a handover) is a second drawer.
      const id = old && old.status !== 'planned' ? randomUUID() : planned;
      await shifts(db).doc(id).set({
        id, pharmacy_id: pharmacyId, date, name: body.name, staff_id: auth.userId, staff_name: auth.fullName, status: 'open', started_at: new Date().toISOString(), ended_at: null, opening_pt: toPt(body.opening_cash_egp), cash_in_pt: 0,
        instapay_in_pt: 0, counted_pt: null, notes: '',
      } satisfies ShiftDoc);
      await writeAuditLog(db, auth, { action: 'SHIFT_STARTED', resourceType: 'pharmacy_shift', resourceId: id, metadata: { name: body.name } });
      res.status(201).json(await answer(db, pharmacyId, auth.userId, auth.permissions.has('pharmacy:manage')));
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/shifts/clock-out', onShift, validate({ body: ClockOutRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const pharmacyId = pharmacyOf(auth);
      const body = res.locals.validated!.body as { counted_cash_egp: number; notes: string };
      const db = requireDb(deps);
      const open = await openShiftOf(db, pharmacyId, auth.userId);
      if (!open) throw new AppError('ORDER_STATE_INVALID', { detail: 'no_open_shift' });
      const t = await takings(db, open);
      await shifts(db).doc(open.id).update({ status: 'closed', ended_at: new Date().toISOString(), cash_in_pt: t.cash, instapay_in_pt: t.instapay, counted_pt: toPt(body.counted_cash_egp), notes: body.notes });
      // Transfers that this person was looking at go back to the queue for the next shift.
      for (const p of (await waiting(pharmacyId)).filter((x) => x.claimed_by?.id === auth.userId)) await payments.ref(p.id).update({ claimed_by: null });
      const difference = toPt(body.counted_cash_egp) - open.opening_pt - t.cash;
      await writeAuditLog(db, auth, { action: 'SHIFT_CLOSED', resourceType: 'pharmacy_shift', resourceId: open.id, metadata: { difference_egp: toEgp(difference) } });
      res.status(200).json(await answer(db, pharmacyId, auth.userId, auth.permissions.has('pharmacy:manage')));
    } catch (err) {
      next(err);
    }
  });

  router.get('/pharmacy/team', manager, async (_req, res, next) => {
    try {
      res.status(200).json({ data: (await listTeam(deps, managerOf(res.locals.auth!), 'pharmacy_staff')).map(toMember) });
    } catch (err) {
      next(err);
    }
  });
  router.post('/pharmacy/team', manager, validate({ body: CreatePharmacyStaffRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = managerOf(auth);
      const body = res.locals.validated!.body as { full_name: string; email: string; phone?: string; password: string; license_number?: string; permissions: StaffPermission[] };
      if (body.permissions.some((p) => !STAFF_MAY.includes(p))) throw new AppError('VALIDATION_FAILED', { detail: 'permission_not_for_role' });
      res.status(201).json(toMember(await addMember(deps, auth, { role: 'pharmacy_staff', employerId: id, facilityId: id, ...body })));
    } catch (err) {
      next(err);
    }
  });
  router.patch('/pharmacy/team/:staffId', manager, validate({ params: StaffIdParamSchema, body: UpdateStaffRequestSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = managerOf(auth);
      const { staffId } = res.locals.validated!.params as { staffId: string };
      const body = res.locals.validated!.body as { active?: boolean; permissions?: StaffPermission[] };
      if (body.permissions?.includes('dispense')) {
        const member = (await listTeam(deps, id, 'pharmacy_staff')).find((s) => s.id === staffId);
        if (member && !member.license_number) throw new AppError('VALIDATION_FAILED', { detail: 'license_required' });
      }
      res.status(200).json(toMember(await updateMember(deps, auth, id, staffId, body, STAFF_MAY)));
    } catch (err) {
      next(err);
    }
  });

  router.get('/pharmacy/dashboard', onShift, async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const id = pharmacyOf(auth);
      const boss = auth.permissions.has('pharmacy:manage');
      const db = requireDb(deps);
      const today = cairoDate();
      const bridge = posBridge(deps);
      const [active, done, stock, desk, shift, team, connection, sent] = await Promise.all([
        db.collection(COLLECTIONS.pharmacyOrders).where('pharmacy_id', '==', id).where('open', '==', true).limit(400).get(),
        db.collection(COLLECTIONS.pharmacyOrders).where('pharmacy_id', '==', id).where('status', '==', 'delivered').where('updated_at', '>=', cairoToUtc(today, '00:00')?.toISOString() ?? `${today}T00:00:00Z`).limit(400).get(),
        db.collection(COLLECTIONS.pharmacyStock).where('pharmacy_id', '==', id).get(),
        waiting(id),
        openShiftOf(db, id, auth.userId),
        listTeam(deps, id, 'pharmacy_staff'),
        bridge.connection(id),
        boss ? db.collection(COLLECTIONS.posDeliveries).where('pharmacy_id', '==', id).where('status', '==', 'failed').limit(100).get() : null,
      ]);
      const people = [auth.userId, ...team.map((s) => s.id)].slice(0, 30);
      const logs = boss
        ? (await Promise.all(people.slice(0, 8).map((p) => db.collection(COLLECTIONS.systemLogs).where('actor_id', '==', p).orderBy('occurred_at', 'desc').limit(5).get()))).flatMap((s) => s.docs.map((d) => d.data() as SystemLogDoc))
        : (await db.collection(COLLECTIONS.systemLogs).where('actor_id', '==', auth.userId).orderBy('occurred_at', 'desc').limit(10).get()).docs.map((d) => d.data() as SystemLogDoc);
      const nameOf = new Map([[auth.userId, auth.fullName], ...team.map((s) => [s.id, s.full_name] as const)]);
      const open = active.docs.map((d) => d.data() as OrderDoc);
      const alerts = stock.docs.map((d) => alertsOf(d.data() as StockDoc));
      const count = (...s: OrderDoc['status'][]) => open.filter((o) => s.includes(o.status)).length;
      res.status(200).json({
        orders: {
          placed: count('placed'), preparing: count('pharmacist_verified', 'preparing', 'ready_for_pickup'), delivering: count('out_for_delivery', 'delivery_failed'),
          delivered_today: done.size,
        },
        revenue: boss ? await payments.cashUp('pharmacy', id, addDays(today, -6), today) : null, to_verify: desk.filter((p) => p.transfers.some((t) => t.status === 'pending')).length,
        refunds_to_send: desk.filter((p) => p.refunds.some((r) => r.status === 'pending')).length, open_disputes: desk.filter((p) => p.status === 'DISPUTED').length,
        stock: {
          items: alerts.length, low: alerts.filter((a) => a.includes('low') || a.includes('out')).length, expiring: alerts.filter((a) => a.some((x) => x.startsWith('expires_'))).length, expired: alerts.filter((a) => a.includes('expired')).length,
        },
        shift: shift ? await toShift(db, shift) : null, pos: { connected: connection.enabled, last_seen_at: connection.last_seen_at, failed_deliveries: sent?.size ?? 0 }, staff: team.filter((s) => s.active).length,
        activity: logs.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)).slice(0, 12).map((l) => ({ at: l.occurred_at, action: l.action, by: nameOf.get(l.actor_id ?? '') ?? '' })),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
