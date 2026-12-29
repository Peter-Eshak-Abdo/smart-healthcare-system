/* eslint-disable no-console */
/**
 * Moves every encrypted value to the key named by KEK_CURRENT_ID. Prints counts only, never values.
 *
 *   npx tsx scripts/crypto-rewrap.ts          # count what would change
 *   npx tsx scripts/crypto-rewrap.ts --apply  # write it
 *
 * Remove the old key only after a run that reports 0 left and 0 unreadable. See docs/runbooks/key-rotation.md.
 */
import { loadEnv } from '../src/config/env.js';
import { createFirebaseBundle } from '../src/firebase/firebase-admin.js';
import { COLLECTIONS } from '../src/firebase/firestore-types.js';
import { createFieldCipher } from '../src/security/crypto/field-cipher.js';
import { createKeyring } from '../src/security/crypto/keyring.js';
import { rewrapDocument } from '../src/security/crypto/rewrap.js';

async function main() {
  const apply = process.argv.includes('--apply');
  const env = loadEnv();
  const { db } = createFirebaseBundle(env);
  if (!db) throw new Error('Firebase credentials are required');
  const keyring = createKeyring(env);
  const cipher = createFieldCipher(keyring);
  const total = { rewrapped: 0, failed: 0 };

  for (const table of Object.values(COLLECTIONS)) {
    const count = { rewrapped: 0, failed: 0 };
    for (const { ref } of (await db.collection(table).select().get()).docs) {
      // In a transaction, so a note saved at the same moment is not overwritten with the old text.
      const res = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const out = rewrapDocument(cipher, keyring.currentKekId, table, ref.id, snap.data() ?? {});
        if (apply && out.rewrapped > 0) tx.update(ref, out.updates);
        return out;
      });
      count.rewrapped += res.rewrapped;
      count.failed += res.failed.length;
    }
    if (count.rewrapped || count.failed) {
      console.log(`${table}: ${count.rewrapped} ${apply ? 'moved' : 'to move'}, ${count.failed} unreadable`);
    }
    total.rewrapped += count.rewrapped;
    total.failed += count.failed;
  }
  console.log(
    `Total: ${total.rewrapped} ${apply ? 'moved to' : 'to move to'} ${keyring.currentKekId}, ${total.failed} unreadable.`,
  );
  if (total.failed > 0) process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
