import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip, gunzipSync } from 'node:zlib';
import { Timestamp } from 'firebase-admin/firestore';
import type { Keyring } from '../security/crypto/keyring.js';

/**
 * The `.shbk` file: one line of plain JSON (which key, which project, when), then the records as
 * gzip-compressed JSON lines, encrypted with AES-256-GCM, then the 16-byte authentication tag.
 * The first line is authenticated too, so changing one byte anywhere makes the file unreadable.
 */

export interface BackupHeader {
  format: 'smarthealth-backup';
  version: 1;
  id: string;
  project: string;
  scope: 'clinical' | 'full';
  created_at: string;
  kid: string;
  salt: string;
  iv: string;
}

/** A Firebase Auth account. Passwords are not in it: Google does not allow reading them for a restore. */
export interface AccountRecord {
  uid: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  email_verified: boolean;
  disabled: boolean;
  claims: Record<string, unknown>;
}

export interface Counts {
  collections: Record<string, number>;
  accounts: number;
}

export type BackupRecord =
  | { c: string; i: string; d: Record<string, unknown> }
  | { a: AccountRecord }
  /** Always the last line. A file without it was cut off. */
  | { end: Counts };

export const totalDocuments = (counts: Counts): number =>
  Object.values(counts.collections).reduce((sum, n) => sum + n, 0);

export const addToCounts = (counts: Counts, record: BackupRecord): void => {
  if ('c' in record) counts.collections[record.c] = (counts.collections[record.c] ?? 0) + 1;
  else if ('a' in record) counts.accounts += 1;
};

/** JSON has no dates or bytes, so Firestore's own types are written as a one-key object and read back. */
export function encodeValue(value: unknown): unknown {
  if (value instanceof Timestamp) return { $time: [value.seconds, value.nanoseconds] };
  if (value instanceof Uint8Array) return { $bytes: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map(encodeValue);
  if (value !== null && typeof value === 'object') {
    const plain = Object.getPrototypeOf(value) as unknown;
    if (plain !== Object.prototype && plain !== null) {
      // Better no backup than one that silently loses a field.
      throw new Error(`backup_unsupported_type:${(value as object).constructor.name}`);
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encodeValue(v)]));
  }
  return value;
}

export function decodeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeValue);
  if (value === null || typeof value !== 'object') return value;
  const { $time, $bytes } = value as { $time?: [number, number]; $bytes?: string };
  const single = Object.keys(value).length === 1;
  if (single && Array.isArray($time)) return new Timestamp($time[0], $time[1]);
  if (single && typeof $bytes === 'string') return Buffer.from($bytes, 'base64');
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decodeValue(v)]));
}

/** Derived from the field-encryption key, so there is no second secret to keep, lose or leak. */
const backupKey = (keyring: Pick<Keyring, 'getKek'>, kid: string, salt: Buffer): Buffer =>
  Buffer.from(hkdfSync('sha256', keyring.getKek(kid), salt, 'smarthealth-backup-v1', 32));

export interface WriteResult {
  counts: Counts;
  sha256: string;
  size: number;
  rawSize: number;
  chunks: number;
}

/** Encrypts while reading, so memory use does not grow with the size of the database. */
export async function writeBackup(
  keyring: Pick<Keyring, 'getKek' | 'currentKekId'>,
  meta: Pick<BackupHeader, 'id' | 'project' | 'scope' | 'created_at'>,
  records: AsyncIterable<BackupRecord>,
  sink: (chunk: Buffer, index: number) => Promise<void>,
  chunkSize = 800_000,
): Promise<WriteResult> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const kid = keyring.currentKekId;
  const header: BackupHeader = {
    format: 'smarthealth-backup',
    version: 1,
    ...meta,
    kid,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
  };
  const head = Buffer.from(`${JSON.stringify(header)}\n`);
  const cipher = createCipheriv('aes-256-gcm', backupKey(keyring, kid, salt), iv);
  cipher.setAAD(head);

  const counts: Counts = { collections: {}, accounts: 0 };
  const hash = createHash('sha256');
  let rawSize = 0;
  let size = 0;
  let chunks = 0;
  let pending: Buffer[] = [head];
  let pendingSize = head.length;

  const flush = async (all: boolean) => {
    if (pendingSize < chunkSize && !all) return;
    let buf = Buffer.concat(pending);
    while (buf.length >= chunkSize || (all && buf.length > 0)) {
      const part = buf.subarray(0, chunkSize);
      buf = buf.subarray(chunkSize);
      hash.update(part);
      size += part.length;
      await sink(part, chunks);
      chunks += 1;
    }
    pending = buf.length > 0 ? [buf] : [];
    pendingSize = buf.length;
  };

  async function* lines() {
    const line = (r: BackupRecord) => {
      const out = Buffer.from(`${JSON.stringify(r)}\n`);
      rawSize += out.length;
      return out;
    };
    for await (const record of records) {
      addToCounts(counts, record);
      yield line('c' in record ? { ...record, d: encodeValue(record.d) as Record<string, unknown> } : record);
    }
    yield line({ end: counts });
  }

  await pipeline(
    Readable.from(lines()),
    createGzip({ level: 9 }),
    cipher,
    // The tag exists only after the cipher has finished, so it is appended here.
    new Transform({
      transform: (chunk, _enc, done) => done(null, chunk),
      flush(done) {
        done(null, cipher.getAuthTag());
      },
    }),
    new Writable({
      write(chunk: Buffer, _enc, done) {
        pending.push(chunk);
        pendingSize += chunk.length;
        flush(false).then(() => done(), done);
      },
      final(done) {
        flush(true).then(() => done(), done);
      },
    }),
  );
  return { counts, sha256: hash.digest('hex'), size, rawSize, chunks };
}

export function readHeader(file: Buffer): { header: BackupHeader; length: number } {
  const newline = file.subarray(0, 4096).indexOf(10);
  try {
    const header = JSON.parse(file.toString('utf8', 0, newline)) as BackupHeader;
    if (newline > 0 && header.format === 'smarthealth-backup' && header.version === 1) {
      return { header, length: newline + 1 };
    }
  } catch {
    // Reported below.
  }
  throw new Error('backup_not_recognised');
}

/**
 * Decrypts a whole file and checks it completely BEFORE returning a single record, so a restore can
 * never write half of a damaged or forged backup.
 */
export function readBackup(
  keyring: Pick<Keyring, 'getKek'>,
  file: Buffer,
): { header: BackupHeader; records: BackupRecord[]; counts: Counts } {
  const { header, length } = readHeader(file);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    backupKey(keyring, header.kid, Buffer.from(header.salt, 'base64')),
    Buffer.from(header.iv, 'base64'),
  );
  decipher.setAAD(file.subarray(0, length));
  decipher.setAuthTag(file.subarray(file.length - 16));
  let raw: Buffer;
  try {
    raw = gunzipSync(Buffer.concat([decipher.update(file.subarray(length, -16)), decipher.final()]));
  } catch {
    throw new Error('backup_damaged_or_wrong_key');
  }

  const records: BackupRecord[] = [];
  const counts: Counts = { collections: {}, accounts: 0 };
  let end: Counts | null = null;
  for (let from = 0; from < raw.length; ) {
    const to = raw.indexOf(10, from);
    const record = JSON.parse(raw.toString('utf8', from, to < 0 ? raw.length : to)) as BackupRecord;
    from = to < 0 ? raw.length : to + 1;
    if ('end' in record) {
      end = record.end;
      continue;
    }
    addToCounts(counts, record);
    records.push('c' in record ? { ...record, d: decodeValue(record.d) as Record<string, unknown> } : record);
  }
  const same = (a: Counts, b: Counts) =>
    a.accounts === b.accounts &&
    totalDocuments(a) === totalDocuments(b) &&
    Object.entries(a.collections).every(([name, n]) => b.collections[name] === n);
  if (!end || !same(end, counts)) throw new Error('backup_incomplete');
  return { header, records, counts };
}
