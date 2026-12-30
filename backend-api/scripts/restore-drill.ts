/* eslint-disable no-console */
/**
 * Disaster drill on the local emulators: back up, delete EVERYTHING, restore, compare every record.
 * It refuses to run without the emulators, because it really deletes the whole database. Accounts come back
 * without passwords (as in a real restore), so empty the emulators and seed again before signing in.
 *
 *   npx tsx scripts/restore-drill.ts      # needs a seeded emulator, see AGENTS.md
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { encodeValue, readBackup } from '../src/backup/format.js';
import { restoreRecords } from '../src/backup/restore.js';
import { backupCollections, loadBackupFile, startBackup } from '../src/backup/service.js';
import { loadEnv } from '../src/config/env.js';
import { createFirebaseBundle } from '../src/firebase/firebase-admin.js';
import { InMemoryRedis } from '../src/integrations/redis.js';
import { verifyAuditChain } from '../src/security/audit.js';
import { createKeyring } from '../src/security/crypto/keyring.js';

const PROJECT = process.env.EMULATOR_PROJECT_ID ?? 'demo-smarthealth';
const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
if (!PROJECT.startsWith('demo-')) throw new Error('The drill only runs against a demo- project');

const demoKey = (name: string) => createHash('sha256').update(`${PROJECT}:${name}`).digest('base64');
Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_ENV: 'local',
  FIREBASE_PROJECT_ID: PROJECT,
  FIRESTORE_EMULATOR_HOST: FIRESTORE,
  FIREBASE_AUTH_EMULATOR_HOST: AUTH,
  KEK_CURRENT_ID: 'k1',
  KEK_K1: demoKey('kek'),
  BLIND_INDEX_KEY: demoKey('blind-index'),
});

async function main(): Promise<void> {
  const env = loadEnv();
  const { db, auth } = createFirebaseBundle(env);
  assert(db && auth, 'emulators are not running');
  const keyring = createKeyring(env);
  const snapshot = async () => {
    const all: Record<string, string> = {};
    for (const name of backupCollections('full')) {
      for (const d of (await db.collection(name).get()).docs) {
        all[`${name}/${d.id}`] = JSON.stringify(encodeValue(sortKeys(d.data())));
      }
    }
    return all;
  };
  const accounts = async () => (await auth.listUsers(1000)).users.map((u) => `${u.uid} ${u.email} ${JSON.stringify(u.customClaims)}`).sort();

  const chainState = async () => {
    const { status, last_event_id } = await verifyAuditChain(db);
    return { status, last_event_id };
  };
  const [before, people, chain] = [await snapshot(), await accounts(), await chainState()];
  assert(Object.keys(before).length > 0, 'the emulator is empty: seed it first');
  const logger = { info: () => undefined, warn: console.warn, error: console.error } as never;
  const t0 = performance.now();
  const { done } = await startBackup(
    { db, fbAuth: auth, redis: new InMemoryRedis(), keyring, env, logger },
    { scope: 'full', trigger: 'cli' },
  );
  const backup = await done;
  assert.equal(backup.status, 'completed', String(backup.error));
  const { file } = await loadBackupFile(db, backup.id);
  const t1 = performance.now();

  const wipe = async (url: string) => assert.equal((await fetch(url, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } })).status, 200);
  await wipe(`http://${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`);
  await wipe(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`);
  assert.equal(Object.keys(await snapshot()).length, 0);
  assert.equal((await accounts()).length, 0);

  const t2 = performance.now();
  const { records } = readBackup(keyring, file);
  await restoreRecords(db, auth, records, { mode: 'missing', apply: true });
  const t3 = performance.now();

  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(await accounts(), people);
  assert.deepEqual(await chainState(), chain);
  assert.equal(chain.status, 'ok');
  console.log(
    JSON.stringify(
      {
        documents: Object.keys(before).length,
        accounts: people.length,
        audit_chain: chain.status,
        backup_seconds: +((t1 - t0) / 1000).toFixed(2),
        restore_seconds: +((t3 - t2) / 1000).toFixed(2),
        file_kb: Math.round(file.length / 1024),
        uncompressed_kb: Math.round(backup.raw_bytes / 1024),
        result: 'every record, account and role is identical',
      },
      null,
      2,
    ),
  );
}

const sortKeys = (row: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b)));

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
