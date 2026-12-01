import type { Firestore } from 'firebase-admin/firestore';

type Row = Record<string, unknown>;

/**
 * Tiny in-memory Firestore double for route tests. Supports what the routes under test use:
 * collection().doc().get()/set(), chained where('==')/limit()/get(), and runTransaction()
 * (so audit-log writes succeed). Everything else throws, which keeps tests honest.
 */
export class FakeDb {
  readonly data = new Map<string, Map<string, Row>>();

  seed(collection: string, id: string, doc: Row): this {
    const col = this.data.get(collection) ?? new Map<string, Row>();
    col.set(id, { id, ...doc });
    this.data.set(collection, col);
    return this;
  }

  private query(collection: string, filters: Array<[string, unknown]>, max: number) {
    const rows = [...(this.data.get(collection)?.values() ?? [])].filter((r) =>
      filters.every(([f, v]) => r[f] === v),
    );
    const docs = rows.slice(0, max).map((r) => ({ id: String(r.id), data: () => r, exists: true }));
    return { empty: docs.length === 0, size: docs.length, docs };
  }

  collection(name: string) {
    const runQuery = this.query.bind(this);
    const seedDoc = this.seed.bind(this);
    const store = this.data;
    const build = (filters: Array<[string, unknown]>, max: number) => ({
      where: (field: string, op: string, value: unknown) => {
        if (op !== '==') throw new Error(`FakeDb supports only '==' (got ${op})`);
        return build([...filters, [field, value]], max);
      },
      // Rows come back in insertion order; tests seed them already ordered.
      orderBy: () => build(filters, max),
      limit: (n: number) => build(filters, n),
      get: async () => runQuery(name, filters, max),
    });
    return {
      ...build([], Number.POSITIVE_INFINITY),
      doc: (id: string) => ({
        id,
        get: async () => {
          const row = store.get(name)?.get(id);
          return { exists: row !== undefined, id, data: () => row };
        },
        set: async (value: Row) => {
          seedDoc(name, id, value);
        },
      }),
    };
  }

  async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    return fn({
      get: async () => ({ exists: false, data: () => undefined }),
      create: () => undefined,
      set: () => undefined,
    });
  }

  asFirestore(): Firestore {
    return this as unknown as Firestore;
  }
}
