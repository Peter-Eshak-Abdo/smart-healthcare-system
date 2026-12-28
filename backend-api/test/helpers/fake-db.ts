import type { Firestore } from 'firebase-admin/firestore';

type Row = Record<string, unknown>;
type Op = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains';
interface QueryState {
  filters: Array<[string, Op, unknown]>;
  order: Array<[string, 'asc' | 'desc']>;
  max: number;
  after: string | null;
}

/** FieldPath.documentId() and FieldValue sentinels are recognised by shape, not by private imports. */
const isDocId = (field: unknown): boolean => typeof field !== 'string';

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  return (a as string | number) < (b as string | number) ? -1 : 1;
}

function matches(value: unknown, op: Op, expected: unknown): boolean {
  switch (op) {
    case '==':
      return value === expected;
    case '!=':
      return value !== undefined && value !== expected;
    case 'in':
      return (expected as unknown[]).includes(value);
    case 'array-contains':
      return Array.isArray(value) && value.includes(expected);
    default: {
      // Like Firestore, range filters never match a missing or null field.
      if (value === undefined || value === null) return false;
      const c = compare(value, expected);
      return op === '<' ? c < 0 : op === '<=' ? c <= 0 : op === '>' ? c > 0 : c >= 0;
    }
  }
}

function applyValues(current: Row, patch: Row): Row {
  const next = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) throw new Error(`FakeDb: undefined value for "${key}" (Firestore rejects it)`);
    const kind = (value as object | null)?.constructor?.name;
    if (kind === 'ArrayUnionTransform') {
      const add = (value as { elements: unknown[] }).elements;
      const existing = Array.isArray(next[key]) ? (next[key] as unknown[]) : [];
      const seen = new Set(existing.map((e) => JSON.stringify(e)));
      next[key] = [...existing, ...add.filter((e) => !seen.has(JSON.stringify(e)))];
    } else if (kind === 'NumericIncrementTransform') {
      next[key] = Number(next[key] ?? 0) + (value as { operand: number }).operand;
    } else if (kind === 'DeleteTransform') {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  return next;
}

/**
 * In-memory Firestore double for route tests: queries, updates, batches and transactions. Transactions
 * run one at a time and buffer their writes, so a test can prove that a check and its write are atomic.
 * Composite-index requirements are not modelled; the emulator journeys cover those.
 */
export class FakeDb {
  readonly data = new Map<string, Map<string, Row>>();
  private txQueue: Promise<unknown> = Promise.resolve();

  seed(collection: string, id: string, doc: Row): this {
    this.col(collection).set(id, { id, ...doc });
    return this;
  }

  row<T = Row>(collection: string, id: string): T | undefined {
    return this.data.get(collection)?.get(id) as T | undefined;
  }

  rows<T = Row>(collection: string): T[] {
    return [...(this.data.get(collection)?.values() ?? [])] as T[];
  }

  private col(name: string): Map<string, Row> {
    const existing = this.data.get(name);
    if (existing) return existing;
    const created = new Map<string, Row>();
    this.data.set(name, created);
    return created;
  }

  private docRef(collection: string, id: string) {
    const store = () => this.col(collection);
    const ref = {
      id,
      path: `${collection}/${id}`,
      get: async () => this.snapshot(collection, id),
      set: async (value: Row, opts?: { merge?: boolean }) => {
        store().set(id, applyValues(opts?.merge ? (store().get(id) ?? {}) : {}, value));
      },
      create: async (value: Row) => {
        if (store().has(id)) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
        store().set(id, applyValues({}, value));
      },
      update: async (value: Row) => {
        const current = store().get(id);
        if (!current) throw Object.assign(new Error('NOT_FOUND'), { code: 5 });
        store().set(id, applyValues(current, value));
      },
      delete: async () => {
        store().delete(id);
      },
      collection: (sub: string) => this.collection(`${collection}/${id}/${sub}`),
    };
    return ref;
  }

  private snapshot(collection: string, id: string) {
    const row = this.data.get(collection)?.get(id);
    return {
      exists: row !== undefined,
      id,
      ref: this.docRef(collection, id),
      data: () => (row ? { ...row } : undefined),
    };
  }

  private query(collection: string, q: QueryState) {
    const derive = (patch: Partial<QueryState>) => this.query(collection, { ...q, ...patch });
    const run = () => {
      let entries = [...(this.data.get(collection)?.entries() ?? [])].filter(([, r]) =>
        q.filters.every(([f, op, v]) => matches(r[f], op, v)),
      );
      for (const [field] of q.order) entries = entries.filter(([, r]) => r[field] !== undefined);
      if (q.order.length > 0) {
        entries.sort(([, a], [, b]) => {
          for (const [field, dir] of q.order) {
            const c = compare(a[field], b[field]);
            if (c !== 0) return dir === 'asc' ? c : -c;
          }
          return 0;
        });
      }
      if (q.after !== null) {
        entries = entries.slice(entries.findIndex(([id]) => id === q.after) + 1);
      }
      const docs = entries.slice(0, q.max).map(([id]) => this.snapshot(collection, id));
      return { empty: docs.length === 0, size: docs.length, docs };
    };
    return {
      where: (field: string, op: Op, value: unknown) =>
        derive({ filters: [...q.filters, [field, op, value]] }),
      orderBy: (field: unknown, dir: 'asc' | 'desc' = 'asc') =>
        isDocId(field) ? derive({}) : derive({ order: [...q.order, [field as string, dir]] }),
      startAfter: (cursor: { id: string }) => derive({ after: cursor.id }),
      limit: (max: number) => derive({ max }),
      get: async () => run(),
      count: () => ({ get: async () => ({ data: () => ({ count: run().size }) }) }),
    };
  }

  collection(name: string) {
    return {
      ...this.query(name, { filters: [], order: [], max: Number.POSITIVE_INFINITY, after: null }),
      doc: (id: string) => this.docRef(name, id),
    };
  }

  batch() {
    const ops: Array<() => Promise<void>> = [];
    type Ref = ReturnType<FakeDb['docRef']>;
    const self = {
      set: (ref: Ref, v: Row, o?: { merge?: boolean }) => (ops.push(() => ref.set(v, o)), self),
      create: (ref: Ref, v: Row) => (ops.push(() => ref.create(v)), self),
      update: (ref: Ref, v: Row) => (ops.push(() => ref.update(v)), self),
      delete: (ref: Ref) => (ops.push(() => ref.delete()), self),
      commit: async () => {
        for (const op of ops) await op();
      },
    };
    return self;
  }

  async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const batch = this.batch();
      let wrote = false;
      const write =
        <A extends unknown[]>(op: (...args: A) => unknown) =>
        (...args: A) => {
          wrote = true;
          op(...args);
        };
      const result = await fn({
        get: async (target: { get: () => Promise<unknown> }) => {
          if (wrote) throw new Error('Firestore transactions require all reads before all writes');
          return target.get();
        },
        set: write(batch.set),
        create: write(batch.create),
        update: write(batch.update),
        delete: write(batch.delete),
      });
      await batch.commit();
      return result;
    };
    const next = this.txQueue.then(run, run);
    this.txQueue = next.catch(() => undefined);
    return next;
  }

  asFirestore(): Firestore {
    return this as unknown as Firestore;
  }
}
