/* eslint-disable no-console */
/**
 * One-off cleanup for issue #24: legacy duplicate "PENICILLIN" allergy rows that earlier seed runs
 * wrote with a random id (the safety engine never matches that code; the seed now writes a stable id
 * with drug_class / CLS-PENICILLINS).
 *
 *   npm run cleanup:legacy-allergies -w backend-api                 # dry run (default): lists matches only
 *   SEED_CONFIRM_PROJECT=<project-id> npm run cleanup:legacy-allergies -w backend-api -- --apply
 *
 * Writes require the same confirmation as the seed script (see src/shared/seed-guard.ts). The stable
 * seeded row (drug_class CLS-PENICILLINS) is never touched. An audit entry is written per deletion.
 */
import { loadEnv } from '../src/config/env.js';
import { createFirebaseBundle } from '../src/firebase/firebase-admin.js';
import { COLLECTIONS, type MedicalRecordDoc } from '../src/firebase/firestore-types.js';
import { writeAuditLog } from '../src/security/audit.js';
import { assertSeedAllowed, keyFingerprint } from '../src/shared/seed-guard.js';

function isLegacyPenicillinRow(row: Partial<MedicalRecordDoc>): boolean {
  return row.kind === 'allergy' && row.allergen_code === 'PENICILLIN';
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const env = loadEnv();
  const fb = createFirebaseBundle(env);
  if (!fb.db) throw new Error('Firebase credentials required.');

  if (apply) {
    assertSeedAllowed({
      appEnv: env.APP_ENV,
      projectId: env.FIREBASE_PROJECT_ID,
      emulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
      targetEnv: process.env.SEED_TARGET_ENV,
      confirmProject: process.env.SEED_CONFIRM_PROJECT,
      expectFingerprint: process.env.SEED_EXPECT_KEY_FINGERPRINT,
      fingerprint: keyFingerprint(env),
    });
  }

  const snap = await fb.db
    .collection(COLLECTIONS.medicalRecords)
    .where('kind', '==', 'allergy')
    .where('allergen_code', '==', 'PENICILLIN')
    .get();
  const rows = snap.docs.filter((d) => isLegacyPenicillinRow(d.data() as Partial<MedicalRecordDoc>));

  console.log(`${apply ? 'DELETING' : 'DRY RUN —'} ${rows.length} legacy PENICILLIN allergy row(s) in ${env.FIREBASE_PROJECT_ID}`);
  for (const d of rows) {
    const row = d.data() as MedicalRecordDoc;
    console.log(`  ${d.id}  patient=${row.patient_id}`);
    if (apply) {
      await d.ref.delete();
      await writeAuditLog(fb.db, null, {
        action: 'LEGACY_ALLERGY_ROW_DELETED',
        resourceType: 'medical_record',
        resourceId: d.id,
        patientId: row.patient_id,
        metadata: { issue: 24, allergen_code: 'PENICILLIN' },
      });
    }
  }
  if (!apply && rows.length > 0) console.log('Nothing was changed. Re-run with --apply (and SEED_CONFIRM_PROJECT) to delete.');
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
