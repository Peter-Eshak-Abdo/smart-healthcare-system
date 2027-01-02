import { Timestamp } from 'firebase-admin/firestore';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { decodeValue, encodeValue, readBackup } from '../../src/backup/format.js';
import { restoreRecords } from '../../src/backup/restore.js';
import {
  backupCollections,
  expiredBackups,
  loadBackupFile,
  REFERENCE_COLLECTIONS,
  startBackup,
  TEMPORARY_COLLECTIONS,
  verifyBackup,
  type BackupDoc,
} from '../../src/backup/service.js';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { createKeyring } from '../../src/security/crypto/keyring.js';
import { runMaintenance } from '../../src/workers/maintenance.js';
import { FakeDb } from '../helpers/fake-db.js';
import { createTestEnv } from '../helpers/keys.js';
import { World } from '../helpers/world.js';

function deps(w: World) {
  return { ...w.deps, db: w.db.asFirestore(), redis: w.redis };
}
async function make(w: World, scope: 'clinical' | 'full' = 'clinical'): Promise<BackupDoc> {
  return (await startBackup(deps(w), { scope, trigger: 'manual' })).done;
}

describe('encrypted backups', () => {
  it('brings every record back after the database is lost', async () => {
    const w = new World();
    const patient = w.patient();
    w.db.seed(COLLECTIONS.medicalRecords, 'm1', { patient_id: patient, text: 'حساسية بنسلين', nested: { list: [1, null, 'x'] } });
    const backup = await make(w);
    expect(backup).toMatchObject({ status: 'completed', error: null, account_count: 0 });
    expect(backup.verified_at).not.toBeNull();

    const { file } = await loadBackupFile(w.db.asFirestore(), backup.id);
    const { records } = readBackup(w.deps.keyring, file);
    const empty = new FakeDb();
    const dry = await restoreRecords(empty.asFirestore(), null, records, { mode: 'missing', apply: false });
    expect(empty.data.size).toBe(0); // a dry run writes nothing
    const done = await restoreRecords(empty.asFirestore(), null, records, { mode: 'missing', apply: true });
    expect(done).toEqual(dry);
    for (const name of backupCollections('clinical')) {
      expect(empty.rows(name), name).toEqual(w.db.rows(name));
    }
  });

  it('adds only what is missing unless told to overwrite', async () => {
    const w = new World();
    const a = w.patient();
    const b = w.patient();
    const backup = await make(w);
    const { records } = readBackup(w.deps.keyring, (await loadBackupFile(w.db.asFirestore(), backup.id)).file);
    const saved = w.db.row<{ blood_type: string }>(COLLECTIONS.patients, a)!.blood_type;
    const users = w.db.collection(COLLECTIONS.patients);
    await users.doc(a).update({ blood_type: 'AB-' });
    await users.doc(b).delete();

    const opts = { apply: true, collections: [COLLECTIONS.patients] };
    const first = await restoreRecords(w.db.asFirestore(), null, records, { ...opts, mode: 'missing' });
    expect(first.collections[COLLECTIONS.patients]).toEqual({ written: 1, kept: 1 });
    expect(w.db.row(COLLECTIONS.patients, a)).toMatchObject({ blood_type: 'AB-' });
    expect(w.db.row(COLLECTIONS.patients, b)).toBeDefined();
    await restoreRecords(w.db.asFirestore(), null, records, { ...opts, mode: 'overwrite' });
    expect(w.db.row(COLLECTIONS.patients, a)).toMatchObject({ blood_type: saved });
  });

  it('holds no readable data and refuses a changed file, a cut file or another key', async () => {
    const w = new World();
    w.db.seed(COLLECTIONS.medicalRecords, 'm1', { text: 'penicillin-allergy-marker' });
    const backup = await make(w);
    const { file } = await loadBackupFile(w.db.asFirestore(), backup.id);
    expect(file.includes('penicillin')).toBe(false);
    expect(file.includes(COLLECTIONS.medicalRecords)).toBe(false);

    for (const at of [40, Math.floor(file.length / 2), file.length - 1]) {
      const bad = Buffer.from(file);
      bad[at] = bad[at]! ^ 1;
      expect(() => readBackup(w.deps.keyring, bad), `byte ${at}`).toThrow(/^backup_/);
    }
    expect(() => readBackup(w.deps.keyring, file.subarray(0, -40))).toThrow('backup_damaged_or_wrong_key');
    expect(() => readBackup(w.deps.keyring, Buffer.from('hello'))).toThrow('backup_not_recognised');
    const other = createKeyring({ ...createTestEnv(), KEK_K1: Buffer.alloc(32, 9).toString('base64') });
    expect(() => readBackup(other, file)).toThrow('backup_damaged_or_wrong_key');
  });

  it('notices a stored part that was changed or lost', async () => {
    const w = new World();
    const backup = await make(w);
    const [part] = w.db.rows<{ data: Buffer; seq: number }>(COLLECTIONS.backupChunks);
    const id = `${backup.id}_00000`;
    const changed = Buffer.from(part!.data);
    changed[changed.length - 1] = changed[changed.length - 1]! ^ 1;
    await w.db.collection(COLLECTIONS.backupChunks).doc(id).update({ data: changed });
    expect(await verifyBackup(deps(w), backup.id)).toMatchObject({ ok: false, error: 'backup_checksum_mismatch' });
    await w.db.collection(COLLECTIONS.backupChunks).doc(id).delete();
    expect(await verifyBackup(deps(w), backup.id)).toMatchObject({ ok: false, error: 'backup_part_missing' });
  });

  it('leaves out messages, codes and tokens, and every collection has a decision', async () => {
    const w = new World();
    w.db.seed(COLLECTIONS.outboxEvents, 'o1', { status: 'pending' }).seed(COLLECTIONS.drugReference, 'd1', { name: 'x' });
    const clinical = await make(w);
    expect(Object.keys(clinical.collections)).not.toContain(COLLECTIONS.outboxEvents);
    expect(Object.keys(clinical.collections)).not.toContain(COLLECTIONS.drugReference);
    expect((await make(w, 'full')).collections[COLLECTIONS.drugReference]).toBe(1);
    const known = new Set([...backupCollections('clinical'), ...REFERENCE_COLLECTIONS, ...TEMPORARY_COLLECTIONS]);
    expect(Object.values(COLLECTIONS).filter((c) => !known.has(c))).toEqual([]);
  });

  it('keeps dates and bytes, and stops at a type it does not know', () => {
    const value = { at: new Timestamp(1_700_000_000, 5), raw: Buffer.from([0, 255]), list: [{ n: null }] };
    expect(decodeValue(JSON.parse(JSON.stringify(encodeValue(value))))).toEqual(value);
    expect(() => encodeValue({ at: new Date() })).toThrow('backup_unsupported_type:Date');
  });

  it('records a failure with a code and frees the lock for the next try', async () => {
    const w = new World();
    w.db.seed(COLLECTIONS.users, 'bad', { at: new Date() });
    expect(await make(w)).toMatchObject({ status: 'failed', error: 'backup_unsupported_type' });
    await w.db.collection(COLLECTIONS.users).doc('bad').delete();
    expect((await make(w)).status).toBe('completed');
  });

  it('keeps 7 days, 4 weeks and 3 months, and never the last good one', () => {
    const now = Date.parse('2026-12-30T12:00:00Z');
    const rows = Array.from({ length: 200 }, (_, i) => ({
      id: `b${i}`,
      status: 'completed' as const,
      started_at: new Date(now - i * 86_400_000).toISOString(),
    }));
    const gone = new Set(expiredBackups(rows, now));
    const kept = rows.filter((r) => !gone.has(r.id)).map((r) => r.started_at.slice(0, 10));
    expect(kept.slice(0, 7)).toEqual(rows.slice(0, 7).map((r) => r.started_at.slice(0, 10)));
    expect(kept).toContain('2026-10-31'); // the newest one of October
    expect(kept.length).toBeLessThanOrEqual(14);
    const old = { id: 'only', status: 'completed' as const, started_at: '2020-01-01T00:00:00.000Z' };
    expect(expiredBackups([old, { ...old, id: 'f', status: 'failed' as const }], now)).toEqual(['f']);
  });

  it('runs by itself once a day', async () => {
    const w = new World();
    const now = Date.now();
    expect(await runMaintenance(deps(w), now)).toBe('backup');
    expect(await runMaintenance(deps(w), now + 23 * 3_600_000)).toBe('nothing_due');
    expect(await runMaintenance(deps(w), now + 25 * 3_600_000)).toBe('backup');
  });
});

describe('a backup and the free reads of the day', () => {
  const production = (w: World, reads: number) => ({ ...deps(w), env: { ...w.deps.env, APP_ENV: 'production' as const }, readMeter: { snapshot: () => ({ day: '2027-01-02', reads, saved: 0 }) } });
  const lastOne = (w: World, document_count: number) =>
    w.db.seed(COLLECTIONS.backups, 'old', { id: 'old', status: 'completed', started_at: new Date(Date.now() - 30 * 3_600_000).toISOString(), document_count, chunk_count: 1 });

  it('waits when it would lock everybody out, by hand and at night', async () => {
    const w = new World();
    lastOne(w, 9_000);
    await expect(startBackup(production(w, 40_000), { scope: 'clinical', trigger: 'manual' })).rejects.toMatchObject({ detail: 'backup_waits_for_reads' });
    expect(await runMaintenance(production(w, 40_000))).toBe('waits_for_reads');
    expect(w.db.rows(COLLECTIONS.backups)).toHaveLength(1);
    expect(await runMaintenance(production(w, 1_000))).toBe('backup');
  });

  it('is made all the same when it would never fit, and outside the free live plan', async () => {
    const w = new World();
    lastOne(w, 60_000);
    expect(await runMaintenance(production(w, 49_000))).toBe('backup');
    const local = new World();
    lastOne(local, 9_000);
    expect(await runMaintenance({ ...production(local, 49_000), env: local.deps.env })).toBe('backup');
  });
});

describe('backup panel API', () => {
  it('lets only an admin list, start, check and download', async () => {
    const w = new World();
    const admin = w.user('admin');
    for (const role of ['doctor', 'pharmacist', 'paramedic'] as const) {
      const id = w.user(role);
      expect((await w.call('get', '/admin/backups', id)).status, role).toBe(403);
      expect((await w.call('get', '/admin/system-health', id)).status, role).toBe(403);
      expect((await w.call('post', '/admin/backups', id, {})).status, role).toBe(403);
    }
    expect((await request(w.app).get('/v1/admin/backups')).status).toBe(401);

    const started = await w.call('post', '/admin/backups', admin, {});
    expect(started.status).toBe(202);
    expect(started.body).not.toHaveProperty('chunk_count');
    const id = started.body.id as string;
    await vi.waitFor(async () => {
      const list = await w.call('get', '/admin/backups', admin);
      expect(list.body.data[0]).toMatchObject({ id, status: 'completed' });
    });
    expect((await w.call('post', `/admin/backups/${id}/verify`, admin, {})).body).toMatchObject({ ok: true, checksum_ok: true });
    const file = await w.call('get', `/admin/backups/${id}/download`, admin).buffer(true).parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', (c: Buffer) => parts.push(c));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
    expect(file.headers['content-disposition']).toMatch(/^attachment; filename="smarthealth-\d{8}-\d{4}-[a-f0-9]{8}\.shbk"$/);
    expect(readBackup(w.deps.keyring, file.body as Buffer).header.id).toBe(id);
    expect(w.auditActions()).toEqual(
      expect.arrayContaining(['BACKUP_STARTED', 'BACKUP_VERIFIED', 'BACKUP_DOWNLOADED']),
    );
  });

  it('refuses a second backup while one is running', async () => {
    const w = new World();
    const admin = w.user('admin');
    await w.redis.set('backup:lock', 'x', 'EX', 60);
    expect((await w.call('post', '/admin/backups', admin, {})).status).toBe(409);
  });

  it('shows the state of every part without a secret in it', async () => {
    const w = new World({ env: { GEMINI_API_KEYS: 'AIzaFakeKeyForTests-zzzz9999' } });
    const res = await w.call('get', '/admin/system-health', w.user('admin'));
    expect(res.status).toBe(200);
    const by = Object.fromEntries((res.body.components as Array<{ name: string; state: string }>).map((c) => [c.name, c.state]));
    expect(by).toMatchObject({ database: 'ok', cache: 'degraded', encryption_keys: 'ok', signing_keys: 'ok', ai_assistant: 'ok', sms: 'off', backups: 'degraded' });
    expect(res.body.state).toBe('degraded');
    expect(res.text).not.toContain('AIzaFakeKeyForTests-zzzz9999');
    expect(res.body.ai.keys).toEqual([{ key: 'AIza...9999', state: 'ready', reason: null, retry_at: null }]);
  });
});
