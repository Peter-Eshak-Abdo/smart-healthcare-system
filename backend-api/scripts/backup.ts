/* eslint-disable no-console */
/**
 * Backups from the command line. See docs/runbooks/backup-restore.md.
 *
 *   npx tsx scripts/backup.ts create [--full] [--out=folder]   # make one, and save a copy to a folder
 *   npx tsx scripts/backup.ts list
 *   npx tsx scripts/backup.ts verify --file=x.shbk | --id=<backup id>
 *   npx tsx scripts/backup.ts restore --file=x.shbk            # shows what would change
 *   npx tsx scripts/backup.ts restore --file=x.shbk --apply    # puts missing records back
 *       --overwrite            also resets changed records to the saved state
 *       --only=users,patients  only these collections
 *
 * Writing to a real project also needs SEED_CONFIRM_PROJECT=<project id>, like every operator script.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readBackup, totalDocuments } from '../src/backup/format.js';
import { restoreRecords } from '../src/backup/restore.js';
import { loadBackupFile, startBackup, type BackupDoc } from '../src/backup/service.js';
import { loadEnv } from '../src/config/env.js';
import { createFirebaseBundle } from '../src/firebase/firebase-admin.js';
import { COLLECTIONS } from '../src/firebase/firestore-types.js';
import { InMemoryRedis } from '../src/integrations/redis.js';
import { createKeyring } from '../src/security/crypto/keyring.js';
import { assertSeedAllowed, keyFingerprint } from '../src/shared/seed-guard.js';

const args = process.argv.slice(3);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

async function main(): Promise<void> {
  const env = loadEnv();
  const keyring = createKeyring(env);
  const { db, auth } = createFirebaseBundle(env);
  const command = process.argv[2];
  const needDb = () => {
    if (!db) throw new Error('Firebase credentials are required');
    return db;
  };
  const loadFile = async (): Promise<Buffer> => {
    const file = option('file');
    if (file) return readFileSync(file);
    const id = option('id');
    if (!id) throw new Error('Pass --file=<path> or --id=<backup id>');
    return (await loadBackupFile(needDb(), id)).file;
  };

  if (command === 'create') {
    const logger = { info: () => undefined, warn: console.warn, error: console.error } as never;
    const { done } = await startBackup(
      { db: needDb(), fbAuth: auth, redis: new InMemoryRedis(), keyring, env, logger },
      { scope: flag('full') ? 'full' : 'clinical', trigger: 'cli' },
    );
    const b = await done;
    if (b.status !== 'completed') throw new Error(`Backup failed: ${b.error}`);
    console.log(
      `Backup ${b.id}: ${b.document_count} documents, ${b.account_count} accounts, ` +
        `${(b.size_bytes / 1024).toFixed(0)} KB (from ${(b.raw_bytes / 1024).toFixed(0)} KB), ` +
        `${((b.duration_ms ?? 0) / 1000).toFixed(1)} s, read back and checked.`,
    );
    const out = option('out');
    if (out) {
      mkdirSync(out, { recursive: true });
      const target = path.join(out, `smarthealth-${b.started_at.replace(/[:.]/g, '-')}.shbk`);
      writeFileSync(target, (await loadBackupFile(needDb(), b.id)).file);
      console.log(`Saved ${target}`);
    }
    return;
  }
  if (command === 'list') {
    const snap = await needDb().collection(COLLECTIONS.backups).orderBy('started_at', 'desc').limit(30).get();
    for (const b of snap.docs.map((d) => d.data() as BackupDoc)) {
      console.log(`${b.started_at}  ${b.status.padEnd(9)} ${b.scope.padEnd(8)} ${b.document_count} documents  ${b.id}`);
    }
    return;
  }
  if (command !== 'verify' && command !== 'restore') {
    throw new Error('Use: create | list | verify | restore (see the top of scripts/backup.ts)');
  }

  const started = Date.now();
  const { header, records, counts } = readBackup(keyring, await loadFile());
  console.log(
    `File is complete and genuine: ${totalDocuments(counts)} documents and ${counts.accounts} accounts ` +
      `of project "${header.project}", saved ${header.created_at}.`,
  );
  if (command === 'verify') return;

  const apply = flag('apply');
  const mode = flag('overwrite') ? 'overwrite' : 'missing';
  if (apply) {
    assertSeedAllowed({
      appEnv: env.APP_ENV,
      projectId: env.FIREBASE_PROJECT_ID,
      emulatorHost: process.env.FIRESTORE_EMULATOR_HOST,
      targetEnv: process.env.SEED_TARGET_ENV,
      confirmProject: process.env.SEED_CONFIRM_PROJECT,
      expectFingerprint: process.env.SEED_EXPECT_KEY_FINGERPRINT,
      fingerprint: keyFingerprint(env),
    });
  }
  const only = option('only')?.split(',');
  const out = await restoreRecords(needDb(), auth, records, { mode, apply, collections: only });
  for (const [name, n] of Object.entries(out.collections)) {
    if (n.written > 0) console.log(`  ${name}: ${n.written} ${apply ? 'restored' : 'to restore'}, ${n.kept} already there`);
  }
  console.log(
    `${apply ? 'Restored' : 'Would restore'} ${Object.values(out.collections).reduce((s, n) => s + n.written, 0)} documents ` +
      `and ${out.accounts.created} accounts into "${env.FIREBASE_PROJECT_ID}" in ${((Date.now() - started) / 1000).toFixed(1)} s.` +
      (apply ? '' : ' Nothing was changed. Add --apply to do it.'),
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
