import type { AppointmentStatus, ClinicSettings, PaymentStatus, QueueItem, QueueKind } from '@smarthealth/contracts';

/** The line of a clinic without a database: who is next, and when everybody is likely to go in. */

export interface QueueRow {
  source: 'appointment' | 'entry';
  id: string;
  kind: QueueKind;
  status: AppointmentStatus;
  name: string;
  company: string | null;
  product: string | null;
  starts_at: string | null;
  arrived_at: string;
  queue_number: number | null;
  /** Set only when somebody moved this person by hand. */
  queue_order: number | null;
  priority_reason: string | null;
  must_move: boolean;
  fee_egp: number;
  payment: { id: string; status: PaymentStatus } | null;
  started_at: string | null;
}
type Rules = Pick<ClinicSettings, 'queue_mode' | 'minutes' | 'rep_every'>;

/** Smaller goes first. In both modes a moved person keeps the place they were given. */
export function sortKey(r: QueueRow, mode: ClinicSettings['queue_mode']): number {
  if (r.queue_order !== null) return r.queue_order;
  if (mode === 'fcfs') return r.queue_number ?? Number.MAX_SAFE_INTEGER;
  return Date.parse(r.starts_at ?? r.arrived_at) / 60_000;
}

/** Urgent people first, then the line, with one representative after every few patients. */
export function waitingLine(rows: readonly QueueRow[], rules: Rules): QueueRow[] {
  const waiting = rows.filter((r) => r.status === 'checked_in').sort((a, b) => sortKey(a, rules.queue_mode) - sortKey(b, rules.queue_mode));
  const urgent = waiting.filter((r) => r.kind !== 'rep' && r.priority_reason !== null);
  const patients = waiting.filter((r) => r.kind !== 'rep' && r.priority_reason === null);
  const reps = waiting.filter((r) => r.kind === 'rep');

  const seen = rows.filter((r) => r.status === 'completed' || r.status === 'in_consultation').sort((a, b) => (a.started_at ?? '').localeCompare(b.started_at ?? ''));
  const lastRep = seen.map((r) => r.kind).lastIndexOf('rep');
  let since = seen.length - 1 - lastRep;

  const out: QueueRow[] = [];
  for (const p of [...urgent, ...patients]) {
    if (reps.length > 0 && since >= rules.rep_every && p.priority_reason === null) {
      out.push(reps.shift()!);
      since = 0;
    }
    out.push(p);
    since += 1;
  }
  return [...out, ...reps];
}

export function buildQueue(rows: readonly QueueRow[], rules: Rules, now: Date, opensAt: Date | null) {
  const line = waitingLine(rows, rules);
  const serving = rows.filter((r) => r.status === 'in_consultation');
  const at = new Map<string, { position: number; eta: number }>();
  const key = (r: QueueRow) => `${r.source}:${r.id}`;
  let cursor = Math.max(now.getTime(), opensAt?.getTime() ?? 0);
  for (const r of serving) {
    const started = r.started_at ? Date.parse(r.started_at) : now.getTime();
    at.set(key(r), { position: 0, eta: started });
    // A visit that takes longer than planned is expected to end in two minutes, again and again.
    cursor = Math.max(cursor, started + rules.minutes[r.kind] * 60_000, now.getTime() + 2 * 60_000);
  }
  line.forEach((r, i) => {
    at.set(key(r), { position: i + 1, eta: cursor });
    cursor += rules.minutes[r.kind] * 60_000;
  });
  const later = rows.filter((r) => r.status === 'booked').sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? ''));
  const etaOfBooked = new Map<string, number>();
  for (const r of later) {
    const eta = Math.max(cursor, Date.parse(r.starts_at ?? '') || 0);
    etaOfBooked.set(key(r), eta);
    cursor = eta + rules.minutes[r.kind] * 60_000;
  }

  const toItem = (r: QueueRow): QueueItem => {
    const place = at.get(key(r));
    const eta = place?.eta ?? etaOfBooked.get(key(r)) ?? null;
    return {
      id: r.id, source: r.source, kind: r.kind, status: r.status, name: r.name, company: r.company, product: r.product, starts_at: r.starts_at, queue_number: r.queue_number,
      priority: r.priority_reason !== null, priority_reason: r.priority_reason, must_move: r.must_move, minutes: rules.minutes[r.kind], fee_egp: r.fee_egp, payment: r.payment,
      position: place?.position ?? null, eta: eta === null ? null : new Date(eta).toISOString(), wait_minutes: eta === null ? null : Math.max(0, Math.round((eta - now.getTime()) / 60_000)),
    };
  };
  const rest = rows.filter((r) => !['in_consultation', 'checked_in', 'booked'].includes(r.status));
  return {
    now_serving: serving[0] ? toItem(serving[0]) : null,
    items: [...serving, ...line, ...later, ...rest].map(toItem),
    counts: {
      waiting: line.length,
      new: line.filter((r) => r.kind === 'new').length,
      follow_up: line.filter((r) => r.kind === 'follow_up').length,
      rep: line.filter((r) => r.kind === 'rep').length,
      done: rows.filter((r) => r.status === 'completed').length,
      expected: later.length,
    },
    ends_at: serving.length + line.length + later.length > 0 ? new Date(cursor).toISOString() : null,
  };
}
