import { createHash } from 'node:crypto';

/**
 * Safety rails for operator scripts that write to Firestore/Auth (seed, cleanups).
 *
 * Two backends sharing one Firestore but holding different KEK_K1 / BLIND_INDEX_KEY cannot read each
 * other's encrypted rows (issue #31). These checks make it hard to seed a real project from a machine
 * with the wrong keys, and make the keys comparable at a glance via a fingerprint.
 */

/** Short, non-reversible id of the encryption material. Logged by the API at boot and by seed scripts. */
export function keyFingerprint(env: {
  KEK_CURRENT_ID?: string | undefined;
  KEK_K1?: string | undefined;
  BLIND_INDEX_KEY?: string | undefined;
}): string {
  const material = `${env.KEK_CURRENT_ID ?? ''}|${env.KEK_K1 ?? ''}|${env.BLIND_INDEX_KEY ?? ''}`;
  return createHash('sha256').update(`smarthealth-key-fp:${material}`).digest('hex').slice(0, 12);
}

export interface SeedGuardInput {
  /** `APP_ENV` of the environment the script loaded (local | test | staging | production). */
  appEnv: string;
  /** `FIREBASE_PROJECT_ID` the script is about to write to. */
  projectId: string | undefined;
  /** `FIREBASE_AUTH_EMULATOR_HOST`; when set the script talks to the local emulator. */
  emulatorHost: string | undefined;
  /** `SEED_TARGET_ENV`: if set it must equal `appEnv`. */
  targetEnv: string | undefined;
  /** `SEED_CONFIRM_PROJECT`: must equal `projectId` to write to a real cloud project. */
  confirmProject: string | undefined;
  /** `SEED_EXPECT_KEY_FINGERPRINT`: if set it must equal the local key fingerprint. */
  expectFingerprint: string | undefined;
  fingerprint: string;
}

/** Throws an Error with an actionable message when the script must not run. */
export function assertSeedAllowed(input: SeedGuardInput): void {
  if (!input.projectId) {
    throw new Error('FIREBASE_PROJECT_ID is required: refusing to run without a target project.');
  }
  if (input.targetEnv && input.targetEnv !== input.appEnv) {
    throw new Error(
      `Refusing to run: SEED_TARGET_ENV=${input.targetEnv} but this machine's APP_ENV=${input.appEnv}. ` +
        'Load the target environment\'s config (and keys) before running this script.',
    );
  }
  if (input.expectFingerprint && input.expectFingerprint !== input.fingerprint) {
    throw new Error(
      `Refusing to run: key fingerprint ${input.fingerprint} does not match SEED_EXPECT_KEY_FINGERPRINT=` +
        `${input.expectFingerprint}. These KEK_K1/BLIND_INDEX_KEY differ from the target environment's, so ` +
        'the data this writes would be unreadable by the deployed API.',
    );
  }
  if (input.emulatorHost) return; // local emulator: nothing to protect
  if (input.confirmProject !== input.projectId) {
    throw new Error(
      `Refusing to write to the REAL Firebase project "${input.projectId}" without confirmation. ` +
        `Re-run with SEED_CONFIRM_PROJECT=${input.projectId} (and, ideally, SEED_TARGET_ENV and ` +
        'SEED_EXPECT_KEY_FINGERPRINT copied from the deployed API\'s startup log).',
    );
  }
}
