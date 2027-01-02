'use client';

/**
 * Saved copies of the signed-in patient's own pages, for when the server or the connection is gone.
 *
 * They are encrypted with a key that the browser keeps and never gives out, so a copied profile folder is useless
 * elsewhere. Someone who uses this unlocked browser profile can still read them: that is the purpose of an emergency
 * card. Signing out deletes everything. Staff screens, which show other people's data, are never saved.
 */
const DB = 'sh-vault';
const SAVED = 'saved';
const KEYS = 'keys';

interface Row {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
  at: number;
}
export interface Saved<T> {
  value: T;
  /** When it was fetched. */
  at: number;
}

let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(SAVED);
      request.result.createObjectStore(KEYS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('vault_unavailable'));
  }).catch((err: unknown) => {
    opening = null;
    throw err;
  });
  return opening;
}

async function run<T>(store: string, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = work(db.transaction(store, mode).objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('vault_failed'));
  });
}

async function key(): Promise<CryptoKey> {
  const saved = (await run(KEYS, 'readonly', (s) => s.get('key'))) as CryptoKey | undefined;
  if (saved) return saved;
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await run(KEYS, 'readwrite', (s) => s.put(fresh, 'key'));
  return fresh;
}

/** Saving is a convenience: a full disk or private browsing must never break the page. */
export async function save(name: string, value: unknown): Promise<void> {
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(value)));
    await run(SAVED, 'readwrite', (s) => s.put({ iv, data, at: Date.now() } satisfies Row, name));
  } catch {
    // Nothing saved; the live answer is already on the screen.
  }
}

export async function load<T>(name: string): Promise<Saved<T> | null> {
  try {
    const row = (await run(SAVED, 'readonly', (s) => s.get(name))) as Row | undefined;
    if (!row) return null;
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, await key(), row.data);
    return { value: JSON.parse(new TextDecoder().decode(text)) as T, at: row.at };
  } catch {
    return null;
  }
}

/** The emergency card, and whether its owner wants it to stay on this device; see lib/offline/card.ts. */
const STAYS = ['emergency-card', 'emergency-card-keep'];

/** At sign-out, and when another person signs in on this browser. Only a card that its owner asked to keep stays. */
export async function clearVault(): Promise<void> {
  try {
    const kept = (await load<boolean>('emergency-card-keep'))?.value === true ? await Promise.all(STAYS.map((name) => load<unknown>(name))) : [];
    await run(SAVED, 'readwrite', (s) => s.clear());
    await run(KEYS, 'readwrite', (s) => s.clear());
    for (const [i, row] of kept.entries()) if (row) await save(STAYS[i]!, row.value);
  } catch {
    // Nothing was saved.
  }
}

/** Empties the vault when it belongs to somebody else. */
export async function claimVault(userId: string): Promise<void> {
  const owner = await load<string>('owner');
  if (owner?.value === userId) return;
  await clearVault();
  await save('owner', userId);
}
