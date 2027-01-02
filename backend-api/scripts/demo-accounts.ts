/* eslint-disable no-console */
/**
 * Demo accounts have a public password. Run this before anybody real uses the system.
 *
 *   npm run demo:accounts -w backend-api                              # only counts them, changes nothing
 *   ... -- --rotate --apply      # new password from DEMO_NEW_PASSWORD for all demo accounts, everybody signed out
 *   ... -- --disable --apply     # closes all demo accounts; needs one active administrator who is not a demo account
 *
 * Both also close the accounts that the browser tests left behind (`@example.test`). Nothing is deleted, because
 * the audit log refers to these accounts. A real project needs SEED_CONFIRM_PROJECT=<project id> as well.
 */
import type { UserRecord } from 'firebase-admin/auth';
import { loadEnv } from '../src/config/env.js';
import { createFirebaseBundle } from '../src/firebase/firebase-admin.js';
import { COLLECTIONS, type UserDoc } from '../src/firebase/firestore-types.js';
import { createPushTopics } from '../src/integrations/push-topics.js';
import { removePushTokens } from '../src/modules/notifications/routes.js';
import { createLogger } from '../src/shared/logger.js';
import { assertSeedAllowed, keyFingerprint } from '../src/shared/seed-guard.js';

const flag = (name: string) => process.argv.includes(`--${name}`);
const isDemo = (email = '') => /@([a-z0-9-]+\.)*smarthealth\.eg$/i.test(email);
const isTest = (email = '') => /@example\.test$/i.test(email);

async function main(): Promise<void> {
  const [rotate, disable, apply] = [flag('rotate'), flag('disable'), flag('apply')];
  if (rotate && disable) throw new Error('Choose one: --rotate or --disable');
  const env = loadEnv();
  const { auth, db } = createFirebaseBundle(env);
  if (!auth || !db) throw new Error('Firebase credentials are required');

  const topics = createPushTopics(env, createLogger('error'));
  const all: UserRecord[] = [];
  let page: string | undefined;
  do {
    const r = await auth.listUsers(1000, page);
    all.push(...r.users);
    page = r.pageToken;
  } while (page);
  const demo = all.filter((u) => isDemo(u.email));
  const tests = all.filter((u) => isTest(u.email));
  const open = (list: UserRecord[]) => list.filter((u) => !u.disabled).length;
  console.log(`${env.FIREBASE_PROJECT_ID}: ${all.length} accounts`);
  console.log(`  demo accounts (@smarthealth.eg): ${demo.length}, open: ${open(demo)}`);
  console.log(`  left by browser tests (@example.test): ${tests.length}, open: ${open(tests)}`);
  if (!rotate && !disable) return;

  const password = process.env.DEMO_NEW_PASSWORD ?? '';
  if (rotate && (password.length < 12 || password === 'SmartHealth@2026!')) {
    throw new Error('Set DEMO_NEW_PASSWORD to a new password of at least 12 characters');
  }
  if (disable) {
    const admins = await db.collection(COLLECTIONS.users).where('role', '==', 'admin').get();
    const own = admins.docs.filter((d) => {
      const account = all.find((u) => u.uid === d.id);
      return account && !account.disabled && !isDemo(account.email) && !isTest(account.email) && (d.data() as UserDoc).status === 'active';
    });
    if (own.length === 0) {
      throw new Error('Nobody could manage the system afterwards: first give an account of your own the administrator role');
    }
  }
  if (!apply) {
    console.log(`Nothing changed. Add --apply to ${rotate ? 'set the new password' : 'close the demo accounts'} and close the test accounts.`);
    return;
  }
  assertSeedAllowed({
    appEnv: env.APP_ENV,
    projectId: env.FIREBASE_PROJECT_ID,
    emulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    targetEnv: process.env.SEED_TARGET_ENV,
    confirmProject: process.env.SEED_CONFIRM_PROJECT,
    expectFingerprint: process.env.SEED_EXPECT_KEY_FINGERPRINT,
    fingerprint: keyFingerprint(env),
  });

  const change = async (u: UserRecord, close: boolean) => {
    const ref = db.collection(COLLECTIONS.users).doc(u.uid);
    const doc = (await ref.get()).data() as UserDoc | undefined;
    const session_epoch = Number(doc?.session_epoch ?? 0) + 1;
    const status = close ? 'deactivated' : doc?.status;
    if (!close) await auth.updateUser(u.uid, { password });
    await auth.setCustomUserClaims(u.uid, { ...u.customClaims, session_epoch, ...(status ? { status } : {}) });
    await auth.revokeRefreshTokens(u.uid);
    if (doc) await ref.update({ session_epoch, updated_at: new Date().toISOString(), ...(close ? { status: 'deactivated' } : {}) });
    if (!close) return;
    await removePushTokens(db, u.uid, topics);
    // Last, so that a second run still finds an account whose change failed half way.
    await auth.updateUser(u.uid, { disabled: true });
  };
  const work = [
    ...demo.filter((u) => rotate || !u.disabled).map((u) => ({ u, close: disable })),
    ...tests.filter((u) => !u.disabled).map((u) => ({ u, close: true })),
  ];
  let failed = 0;
  // Ten at a time stays below the limits of Firebase Authentication.
  for (let i = 0; i < work.length; i += 10) {
    const done = await Promise.allSettled(work.slice(i, i + 10).map(({ u, close }) => change(u, close)));
    failed += done.filter((r) => r.status === 'rejected').length;
  }
  console.log(`${work.length - failed} of ${work.length} accounts changed.`);
  if (failed) throw new Error(`${failed} accounts failed: run the same command again`);
}

main().then(
  () => process.exit(0),
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
