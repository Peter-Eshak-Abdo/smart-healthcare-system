import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { AccountRecord, BackupRecord } from './format.js';

export interface RestoreOptions {
  /** `missing` only adds what is gone. `overwrite` also puts changed records back to the saved state. */
  mode: 'missing' | 'overwrite';
  apply: boolean;
  /** Only these collections. Without it: everything in the file. */
  collections?: string[] | undefined;
}

export interface RestoreResult {
  /** Per collection: how many were written (or would be) and how many were left alone. */
  collections: Record<string, { written: number; kept: number }>;
  accounts: { created: number; kept: number };
}

const BATCH = 300;

/** Puts records back. It never deletes: rows made after the backup stay, whatever the mode is. */
export async function restoreRecords(
  db: Firestore,
  fbAuth: Auth | null,
  records: BackupRecord[],
  opts: RestoreOptions,
): Promise<RestoreResult> {
  const result: RestoreResult = { collections: {}, accounts: { created: 0, kept: 0 } };
  const wanted = opts.collections ? new Set(opts.collections) : null;
  const docs = records.filter((r) => 'c' in r).filter((r) => !wanted || wanted.has(r.c));

  for (let i = 0; i < docs.length; i += BATCH) {
    const part = docs.slice(i, i + BATCH);
    const refs = part.map((r) => db.collection(r.c).doc(r.i));
    const exists = await Promise.all(refs.map(async (ref) => (await ref.get()).exists));
    const batch = db.batch();
    part.forEach((r, n) => {
      const row = (result.collections[r.c] ??= { written: 0, kept: 0 });
      if (exists[n] && opts.mode === 'missing') {
        row.kept += 1;
        return;
      }
      row.written += 1;
      batch.set(refs[n]!, r.d);
    });
    if (opts.apply) await batch.commit();
  }

  if (fbAuth && !wanted) {
    const accounts = records.filter((r) => 'a' in r).map((r) => r.a);
    for (let i = 0; i < accounts.length; i += 100) {
      await restoreAccounts(fbAuth, accounts.slice(i, i + 100), opts.apply, result.accounts);
    }
  }
  return result;
}

/** Accounts come back without a password, so their owners use "Forgot password" once. */
async function restoreAccounts(
  fbAuth: Auth,
  accounts: AccountRecord[],
  apply: boolean,
  counts: RestoreResult['accounts'],
): Promise<void> {
  const found = await fbAuth.getUsers(accounts.map((a) => ({ uid: a.uid })));
  const present = new Set(found.users.map((u) => u.uid));
  const missing = accounts.filter((a) => !present.has(a.uid));
  counts.kept += accounts.length - missing.length;
  counts.created += missing.length;
  if (!apply || missing.length === 0) return;
  const out = await fbAuth.importUsers(
    missing.map((a) => ({
      uid: a.uid,
      ...(a.email ? { email: a.email, emailVerified: a.email_verified } : {}),
      ...(a.phone ? { phoneNumber: a.phone } : {}),
      ...(a.name ? { displayName: a.name } : {}),
      disabled: a.disabled,
      customClaims: a.claims,
    })),
  );
  if (out.failureCount > 0) throw new Error(`backup_accounts_not_restored:${out.failureCount}`);
}
