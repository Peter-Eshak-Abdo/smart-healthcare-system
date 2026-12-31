import type { Firestore } from 'firebase-admin/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheSize, createCachedFirestore, forgetCached, fresh } from '../../src/firebase/cached-firestore.js';
import { DAILY_READ_LIMIT, ReadMeter } from '../../src/firebase/read-meter.js';
import { FakeDb } from '../helpers/fake-db.js';

let raw: FakeDb;
let meter: ReadMeter;
let db: Firestore;
const START = new Date('2027-01-03T10:00:00Z').getTime();
const pass = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);
const reads = () => meter.snapshot().reads;
const names = async (source = db) => (await source.collection('users').where('role', '==', 'doctor').get()).docs.map((d) => d.data().name);
const name = async (id: string, source = db) => (await source.collection('users').doc(id).get()).data()?.name;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  raw = new FakeDb()
    .seed('users', 'a', { role: 'doctor', name: 'A' })
    .seed('users', 'b', { role: 'doctor', name: 'B' })
    .seed('users', 'p', { role: 'patient', name: 'P' });
  meter = new ReadMeter();
  db = createCachedFirestore(raw.asFirestore(), { meter, enabled: true });
  pass(120); // past the first moments after a deployment
});
afterEach(() => vi.useRealTimers());

describe('counting', () => {
  it('counts like Firestore: one per document, at least one per query, one per thousand counted', async () => {
    await names();
    expect(reads()).toBe(2);
    await db.collection('users').where('role', '==', 'nobody').get();
    expect(reads()).toBe(3);
    await db.collection('users').doc('missing').get();
    expect(reads()).toBe(4);
    await db.collection('users').count().get();
    expect(reads()).toBe(5);
    await db.runTransaction(async (tx) => void (await tx.get(db.collection('users').where('role', '==', 'doctor'))));
    expect(reads()).toBe(7);
  });

  it('starts at zero with the new day of the free plan, and survives a restart', async () => {
    const store = new Map<string, string>();
    const port = { get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: string) => void store.set(k, v) };
    meter.add(700, 'users');
    await meter.flush(port);
    const restarted = new ReadMeter();
    await restarted.restore(port);
    restarted.add(1, 'users');
    expect(restarted.snapshot().reads).toBe(701);
    vi.setSystemTime(new Date('2027-01-04T08:00:01Z')); // 10:00 in Cairo
    expect(restarted.snapshot().reads).toBe(0);
  });
});

describe('repeating answers', () => {
  it('asks once for the same question, also when it is asked twice at the same moment', async () => {
    await Promise.all([names(), names()]);
    await names();
    expect(reads()).toBe(2);
    expect(meter.snapshot().saved).toBe(4);
    // Each document of a short list is known too.
    expect(await name('a')).toBe('A');
    expect(reads()).toBe(2);
  });

  it('gives every reader an own copy', async () => {
    const first = (await db.collection('users').doc('a').get()).data()!;
    first.name = 'changed by a route';
    expect(await name('a')).toBe('A');
  });

  it('asks again when the time is over, and never repeats a collection that is not listed', async () => {
    await names();
    pass(901);
    await names();
    expect(reads()).toBe(4);
    raw.seed('share_codes', 's', { used: false });
    await db.collection('share_codes').doc('s').get();
    await db.collection('share_codes').doc('s').get();
    expect(reads()).toBe(6);
  });

  it('does not keep an error', async () => {
    const get = vi.spyOn(raw, 'collection').mockImplementationOnce(() => {
      throw new Error('RESOURCE_EXHAUSTED');
    });
    await expect((async () => names())()).rejects.toThrow('RESOURCE_EXHAUSTED');
    get.mockRestore();
    expect(await names()).toEqual(['A', 'B']);
  });

  it('keeps answers longer when the free reads of the day are nearly used up', async () => {
    meter.add(DAILY_READ_LIMIT * 0.8 + 1, 'users');
    await names();
    const before = reads();
    pass(3000);
    await names();
    expect(reads()).toBe(before);
  });

  it('forgets the answers that were not needed for the longest time when it is full', async () => {
    for (let i = 0; i < 9000; i += 1) await db.collection('users').doc(`u${i}`).get();
    expect(cacheSize(db).documents).toBeLessThanOrEqual(8000);
    const before = reads();
    await db.collection('users').doc('u8999').get();
    expect(reads()).toBe(before);
    await db.collection('users').doc('u0').get();
    expect(reads()).toBe(before + 1);
  });
});

describe('after a change', () => {
  const list = () => db.collection('users').where('role', '==', 'doctor');
  const changes: Record<string, () => Promise<unknown>> = {
    set: () => db.collection('users').doc('a').set({ role: 'doctor', name: 'new' }),
    update: () => db.collection('users').doc('a').update({ name: 'new' }),
    'update through a found document': async () => (await list().get()).docs[0]!.ref.update({ name: 'new' }),
    batch: () => db.batch().update(db.collection('users').doc('a'), { name: 'new' }).commit(),
    'batch with a found document': async () => db.batch().update((await list().get()).docs[0]!.ref, { name: 'new' }).commit(),
    transaction: () =>
      db.runTransaction(async (tx) => {
        const ref = db.collection('users').doc('a');
        await tx.get(ref);
        tx.update(ref, { name: 'new' });
      }),
  };
  it.each(Object.keys(changes))('%s: the next reader sees it', async (how) => {
    expect(await names()).toEqual(['A', 'B']);
    expect(await name('a')).toBe('A');
    await changes[how]!();
    expect(await names()).toEqual(['new', 'B']);
    expect(await name('a')).toBe('new');
  });

  it('a deleted document and a new one are noticed', async () => {
    await names();
    await db.collection('users').doc('a').delete();
    expect(await names()).toEqual(['B']);
    await db.collection('users').doc('c').create({ role: 'doctor', name: 'C' });
    expect(await names()).toEqual(['B', 'C']);
  });

  it('a new document leaves alone the lists it cannot belong to', async () => {
    await names();
    await db.collection('users').doc('q').create({ role: 'patient', name: 'Q' });
    const before = reads();
    await names();
    expect(reads()).toBe(before);
  });

  it('an answer that was on its way during a change is not kept', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const slow = {
      collection: (c: string) => ({
        ...raw.collection(c),
        doc: (id: string) => {
          const ref = raw.collection(c).doc(id);
          return { ...ref, get: async () => { const old = await ref.get(); await gate; return old; } };
        },
      }),
    } as unknown as Firestore;
    const cached = createCachedFirestore(slow, { meter, enabled: true });
    pass(120);
    const early = name('a', cached);
    await cached.collection('users').doc('a').update({ name: 'new' });
    release();
    expect(await early).toBe('A');
    expect(await name('a', cached)).toBe('new');
  });

  it('a change made outside is seen by `fresh` at once, and by everybody after `forgetCached`', async () => {
    await names();
    raw.seed('users', 'a', { role: 'doctor', name: 'outside' });
    expect(await names()).toEqual(['A', 'B']);
    expect(await names(fresh(db))).toEqual(['outside', 'B']);
    expect(await db.runTransaction(async (tx) => (await tx.get(db.collection('users').doc('a'))).data()?.name)).toBe('outside');
    forgetCached(db);
    expect(await names()).toEqual(['outside', 'B']);
  });

  it('a change through `fresh` counts as well', async () => {
    await names();
    await fresh(db).collection('users').doc('a').update({ name: 'new' });
    expect(await names()).toEqual(['new', 'B']);
  });

  it('records read right after a deployment are read once more after it', async () => {
    const started = createCachedFirestore(raw.asFirestore(), { meter, enabled: true });
    await name('a', started);
    raw.seed('users', 'a', { role: 'doctor', name: 'saved by the old copy' });
    pass(91);
    expect(await name('a', started)).toBe('saved by the old copy');
  });
});
