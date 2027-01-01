import type { Firestore } from 'firebase-admin/firestore';
import { COLLECTIONS } from './firestore-types.js';
import { ReadMeter } from './read-meter.js';

/**
 * How long an answer may be repeated, in seconds. A write through this server removes the answers it touches at
 * once, so the time only matters for changes made elsewhere: a script, the console, or the old copy of the server
 * during a deployment. Collections that are not listed are always read.
 */
const KEEP_SECONDS: Readonly<Record<string, number>> = {
  // Reference data: changes only when it is loaded again
  [COLLECTIONS.drugReference]: 6 * 3600,
  [COLLECTIONS.icd10Reference]: 6 * 3600,
  [COLLECTIONS.allergensReference]: 6 * 3600,
  [COLLECTIONS.specialtiesReference]: 6 * 3600,
  [COLLECTIONS.facilities]: 6 * 3600,
  [COLLECTIONS.doctorSchedules]: 3600,
  // People and their records
  [COLLECTIONS.users]: 900,
  [COLLECTIONS.practitioners]: 900,
  [COLLECTIONS.patients]: 900,
  [COLLECTIONS.emergencyContacts]: 900,
  [COLLECTIONS.medicalRecords]: 900,
  [COLLECTIONS.encounters]: 900,
  [COLLECTIONS.prescriptions]: 900,
  [COLLECTIONS.prescriptionItems]: 900,
  [COLLECTIONS.dispensations]: 900,
  [COLLECTIONS.accessGrants]: 900,
  [COLLECTIONS.consents]: 900,
  // Asked again and again by open pages and by the workers
  [COLLECTIONS.appointments]: 600,
  [COLLECTIONS.notifications]: 600,
  [COLLECTIONS.medicationSchedules]: 600,
  [COLLECTIONS.doseLogs]: 600,
  [COLLECTIONS.outboxEvents]: 600,
  [COLLECTIONS.emergencySessions]: 600,
  [COLLECTIONS.systemLogs]: 600,
  [COLLECTIONS.securityFlags]: 600,
  [COLLECTIONS.biometricTemplates]: 600,
  [COLLECTIONS.backups]: 600,
  [COLLECTIONS.aiUsageMetrics]: 60,
  // Clinics and pharmacies
  [COLLECTIONS.userProfiles]: 900,
  [COLLECTIONS.userPhotos]: 3600,
  [COLLECTIONS.staffMembers]: 900,
  [COLLECTIONS.clinicSettings]: 3600,
  [COLLECTIONS.clinicLeaves]: 900,
  [COLLECTIONS.queueEntries]: 600,
  [COLLECTIONS.formularies]: 900,
  [COLLECTIONS.payments]: 300,
  [COLLECTIONS.paymentLedger]: 300,
  [COLLECTIONS.paymentCredits]: 300,
  [COLLECTIONS.paymentConfig]: 300,
  [COLLECTIONS.pharmacySettings]: 3600,
  [COLLECTIONS.pharmacyStock]: 300,
  [COLLECTIONS.pharmacyOrders]: 300,
  [COLLECTIONS.pharmacyShifts]: 300,
  [COLLECTIONS.patientStanding]: 900,
  [COLLECTIONS.posConnections]: 900,
  [COLLECTIONS.posDeliveries]: 300,
};

/**
 * After a deployment the old copy of the server may still save a change for some seconds. Records that were read in
 * this first time are read once more after it.
 */
const OVERLAP_MS = 90_000;

/** Near the daily limit an older list is better than none. Decisions about safety use `fresh` and are not affected. */
const SCARCE_FACTOR = 4;

/** Upper limits, so that the cache fits a small server: about 2 KB for each document. */
const MAX_DOCUMENTS = 8000;
const MAX_PER_ANSWER = 2500;
/** An answer with few documents also fills the cache for reading each of them by its id. */
const MAX_PRIMED = 50;

const RAW = Symbol('raw');
const FRESH = Symbol('fresh');
const CONTROL = Symbol('control');

type Row = Record<string, unknown>;
interface RawRef {
  id: string;
  path: string;
  get(): Promise<RawDoc>;
}
interface RawDoc {
  exists: boolean;
  id: string;
  ref: RawRef;
}
interface RawQuery {
  get(): Promise<RawRows>;
  count(): { get(): Promise<{ data(): { count: number } }> };
}
interface RawRows {
  size: number;
  docs: RawDoc[];
}
type Method = (...args: unknown[]) => unknown;

interface Change {
  collection: string;
  path: string;
  /** Only for a new document: which queries it can belong to is then known. */
  created?: Row;
}
interface Entry {
  collection: string;
  value: unknown;
  expires: number;
  documents: number;
  /** What reading it again would cost. */
  cost: number;
  path?: string;
  equals?: ReadonlyArray<readonly [string, unknown]>;
}
interface Shape {
  key: string | null;
  equals: ReadonlyArray<readonly [string, unknown]>;
}

const unwrap = (value: unknown): unknown =>
  (value !== null && typeof value === 'object' ? (value as { [RAW]?: unknown })[RAW] : undefined) ?? value;

const collectionOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));

const isPlain = (v: unknown): boolean =>
  v === null || ['string', 'number', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.every(isPlain));

class Cache {
  /** In order of use: the first entry is the one that was not needed for the longest time. */
  private readonly entries = new Map<string, Entry>();
  private readonly keys = new Map<string, Set<string>>();
  private readonly running = new Map<string, { collection: string; answer: Promise<Entry> }>();
  private readonly epoch = new Map<string, number>();
  private readonly started = Date.now();
  private documents = 0;

  constructor(
    readonly meter: ReadMeter,
    private readonly enabled: boolean,
  ) {}

  async read(
    key: string | null,
    collection: string,
    load: () => Promise<Pick<Entry, 'value' | 'documents' | 'cost' | 'path' | 'equals'> & { prime?: RawDoc[] }>,
  ): Promise<unknown> {
    const seconds = (KEEP_SECONDS[collection] ?? 0) * (this.meter.isScarce ? SCARCE_FACTOR : 1);
    if (!this.enabled || key === null || !seconds) {
      const direct = await load();
      this.meter.add(direct.cost, collection);
      return direct.value;
    }

    const hit = this.entries.get(key);
    if (hit && hit.expires > Date.now()) {
      this.entries.delete(key);
      this.entries.set(key, hit);
      this.meter.save(hit.cost);
      return hit.value;
    }
    const same = this.running.get(key);
    if (same) {
      const shared = await same.answer;
      this.meter.save(shared.cost);
      return shared.value;
    }

    const epoch = this.epoch.get(collection) ?? 0;
    const answer = load().then(({ prime, ...loaded }): Entry => {
      const now = Date.now();
      const overlapEnds = this.started + OVERLAP_MS;
      const expires = KEEP_SECONDS[collection]! <= 900 && now < overlapEnds ? overlapEnds : now + seconds * 1000;
      const entry: Entry = { ...loaded, collection, expires };
      this.meter.add(entry.cost, collection);
      // Something in the collection changed while this was being read, so the answer may already be old.
      if ((this.epoch.get(collection) ?? 0) === epoch && entry.documents <= MAX_PER_ANSWER) {
        this.store(key, entry);
        for (const doc of prime ?? []) {
          this.store(doc.ref.path, { collection, value: doc, expires: entry.expires, documents: 1, cost: 1, path: doc.ref.path });
        }
      }
      return entry;
    });
    const mine = { collection, answer };
    this.running.set(key, mine);
    try {
      return (await answer).value;
    } finally {
      if (this.running.get(key) === mine) this.running.delete(key);
    }
  }

  changed(changes: readonly Change[]): void {
    for (const change of changes) {
      const { collection } = change;
      this.epoch.set(collection, (this.epoch.get(collection) ?? 0) + 1);
      for (const [key, r] of this.running) if (r.collection === collection) this.running.delete(key);
      for (const key of [...(this.keys.get(collection) ?? [])]) {
        if (this.isAffected(this.entries.get(key)!, change)) this.remove(key);
      }
    }
  }

  clear(): void {
    for (const collection of Object.keys(KEEP_SECONDS)) this.epoch.set(collection, (this.epoch.get(collection) ?? 0) + 1);
    this.entries.clear();
    this.keys.clear();
    this.running.clear();
    this.documents = 0;
  }

  size(): { answers: number; documents: number } {
    return { answers: this.entries.size, documents: this.documents };
  }

  private isAffected(entry: Entry, change: Change): boolean {
    if (entry.path !== undefined) return entry.path === change.path;
    if (!change.created) return true;
    // A new document cannot belong to "user_id == A" if its user_id is B.
    return (entry.equals ?? []).every(([field, value]) => {
      const written = change.created![field];
      return field.includes('.') || written === value || (typeof written === 'object' && written !== null);
    });
  }

  private store(key: string, entry: Entry): void {
    this.remove(key);
    this.entries.set(key, entry);
    this.documents += entry.documents;
    const keys = this.keys.get(entry.collection) ?? new Set<string>();
    this.keys.set(entry.collection, keys.add(key));
    for (const oldest of this.entries.keys()) {
      if (this.documents <= MAX_DOCUMENTS) break;
      this.remove(oldest);
    }
  }

  private remove(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.keys.get(entry.collection)?.delete(key);
    this.documents -= entry.documents;
  }
}

/** Everything the app does not wrap itself is passed on to the real object. */
function wrap<T extends object>(raw: T, own: Record<PropertyKey, unknown>): T {
  return new Proxy(raw, {
    get(target, prop) {
      if (prop === RAW) return target;
      if (Object.hasOwn(own, prop)) return own[prop];
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === 'function' ? (value as Method).bind(target) : value;
    },
  });
}

function wrapDatabase(raw: Firestore, cache: Cache, fresh: boolean): Firestore {
  const call = (target: object, name: string, args: unknown[]) =>
    ((target as Record<string, Method>)[name] as Method).apply(target, args.map(unwrap));

  const wrapDoc = (doc: RawDoc): RawDoc => wrap(doc, { ref: wrapRef(doc.ref) });

  const wrapRows = (rows: RawRows): RawRows => {
    const docs = rows.docs.map(wrapDoc);
    return wrap(rows, { docs, forEach: (fn: (d: RawDoc) => void) => docs.forEach((d) => fn(d)) });
  };

  const change = (ref: RawRef, created?: Row): Change => ({
    collection: collectionOf(ref.path),
    path: ref.path,
    ...(created ? { created } : {}),
  });

  /** Also after an error: a write that timed out may have arrived. */
  const writing = async (changes: readonly Change[], write: () => unknown): Promise<unknown> => {
    try {
      return await write();
    } finally {
      cache.changed(changes);
    }
  };

  function wrapRef(ref: RawRef): RawRef {
    const collection = collectionOf(ref.path);
    const write =
      (name: string) =>
      (...args: unknown[]) =>
        writing([change(ref, name === 'create' ? (args[0] as Row) : undefined)], () => call(ref, name, args));
    return wrap(ref, {
      get: () =>
        cache.read(fresh ? null : ref.path, collection, async () => ({
          value: wrapDoc(await ref.get()),
          documents: 1,
          cost: 1,
          path: ref.path,
        })),
      set: write('set'),
      create: write('create'),
      update: write('update'),
      delete: write('delete'),
      collection: (name: string) => wrapQuery(call(ref, 'collection', [name]) as RawQuery, `${ref.path}/${name}`),
    });
  }

  function wrapQuery(query: RawQuery, collection: string, shape: Shape = { key: '', equals: [] }): RawQuery {
    const key = (what: string) => (fresh || shape.key === null ? null : `${collection}?${what}${shape.key}`);
    return new Proxy(query, {
      get(target, prop) {
        if (prop === RAW) return target;
        if (prop === 'get') {
          return () =>
            cache.read(key(''), collection, async () => {
              const rows = await target.get();
              const value = wrapRows(rows);
              return {
                value,
                documents: Math.max(1, rows.size),
                cost: Math.max(1, rows.size),
                equals: shape.equals,
                ...(rows.size <= MAX_PRIMED ? { prime: value.docs } : {}),
              };
            });
        }
        if (prop === 'count') {
          return () => ({
            get: () =>
              cache.read(key('count'), collection, async () => {
                const value = await target.count().get();
                // Billed as one read for up to 1,000 counted documents.
                return { value, documents: 1, cost: Math.max(1, Math.ceil(value.data().count / 1000)), equals: shape.equals };
              }),
          });
        }
        const value = Reflect.get(target, prop, target) as unknown;
        if (typeof value !== 'function') return value;
        if (prop === 'doc') return (...args: unknown[]) => wrapRef((value as Method).apply(target, args) as RawRef);
        if (prop === 'add') {
          return (data: Row) =>
            writing([{ collection, path: `${collection}/`, created: data }], () => (value as Method).call(target, data));
        }
        return (...args: unknown[]) => {
          const next = (value as Method).apply(target, args.map(unwrap));
          if (next === null || typeof next !== 'object' || !('get' in next)) return next;
          const known = shape.key !== null && args.every((a) => a === undefined || isPlain(a));
          return wrapQuery(next as RawQuery, collection, {
            key: known ? `${shape.key}|${String(prop)}${JSON.stringify(args)}` : null,
            equals:
              prop === 'where' && args[1] === '==' && typeof args[0] === 'string'
                ? [...shape.equals, [args[0], args[2]] as const]
                : shape.equals,
          });
        };
      },
    });
  }

  /** `set`, `create`, `update` and `delete` of a batch or a transaction; `changes` is announced when it is saved. */
  const writes = (target: object, changes: Change[], self: () => unknown) =>
    Object.fromEntries(
      ['set', 'create', 'update', 'delete'].map((name) => [
        name,
        (...args: unknown[]) => {
          changes.push(change(unwrap(args[0]) as RawRef, name === 'create' ? (args[1] as Row) : undefined));
          call(target, name, args);
          return self();
        },
      ]),
    );

  const batch = () => {
    const target = raw.batch();
    const changes: Change[] = [];
    const wrapped: object = wrap(target as object, {
      ...writes(target, changes, () => wrapped),
      commit: () => writing(changes, () => target.commit()),
    });
    return wrapped;
  };

  /** Reads inside a transaction are never answered from the cache: they decide what is written. */
  const runTransaction = (body: (tx: object) => Promise<unknown>, options?: unknown) => {
    const changes: Change[] = [];
    return writing(changes, () =>
      (raw.runTransaction as unknown as Method).call(
        raw,
        (tx: object) => {
          const wrapped: object = wrap(tx, {
            ...writes(tx, changes, () => wrapped),
            get: async (target: unknown) => {
              const source = unwrap(target) as { path?: string };
              const result = (await call(tx, 'get', [source])) as RawDoc | RawRows;
              if ('docs' in result) {
                const rows = wrapRows(result);
                cache.meter.add(Math.max(1, rows.size), rows.docs[0] ? collectionOf(rows.docs[0].ref.path) : 'transactions');
                return rows;
              }
              cache.meter.add(1, collectionOf(result.ref.path));
              return wrapDoc(result);
            },
          });
          return body(wrapped);
        },
        ...(options === undefined ? [] : [options]),
      ),
    );
  };

  return wrap(raw as object, {
    [CONTROL]: cache,
    collection: (name: string) => wrapQuery(raw.collection(name) as unknown as RawQuery, name),
    doc: (path: string) => wrapRef(raw.doc(path) as unknown as RawRef),
    batch,
    runTransaction,
  }) as Firestore;
}

/**
 * The database as the whole backend sees it: counts every read, answers repeated ones from memory, and forgets an
 * answer as soon as a write touches it. All writes of the server go through here, so no route has to remember that.
 * It assumes one running server, as on the present hosting; more than one would see each other's changes only after
 * the times above.
 */
export function createCachedFirestore(raw: Firestore, options: { meter: ReadMeter; enabled: boolean }): Firestore {
  const cache = new Cache(options.meter, options.enabled);
  const direct = wrapDatabase(raw, cache, true);
  return wrap(wrapDatabase(raw, cache, false) as object, { [FRESH]: direct, [CONTROL]: cache }) as Firestore;
}

/**
 * The same database without repeated answers, for decisions about safety and access: may this doctor see the
 * patient, which allergies count for this prescription, is this account still active.
 */
export function fresh(db: Firestore): Firestore {
  return (db as { [FRESH]?: Firestore })[FRESH] ?? db;
}

/** After changes that did not go through this server. */
export function forgetCached(db: Firestore): void {
  (db as { [CONTROL]?: Cache })[CONTROL]?.clear();
}

export function cacheSize(db: Firestore): { answers: number; documents: number } {
  return (db as { [CONTROL]?: Cache })[CONTROL]?.size() ?? { answers: 0, documents: 0 };
}
