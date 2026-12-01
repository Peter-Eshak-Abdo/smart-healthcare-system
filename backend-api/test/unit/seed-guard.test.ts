import { describe, expect, it } from 'vitest';
import { assertSeedAllowed, keyFingerprint, type SeedGuardInput } from '../../src/shared/seed-guard.js';

const keys = { KEK_CURRENT_ID: 'k1', KEK_K1: 'a'.repeat(44), BLIND_INDEX_KEY: 'b'.repeat(44) };
const base: SeedGuardInput = {
  appEnv: 'local',
  projectId: 'smart-healthcare-system-cce19',
  emulatorHost: undefined,
  targetEnv: undefined,
  confirmProject: undefined,
  expectFingerprint: undefined,
  fingerprint: keyFingerprint(keys),
};

describe('#31 seed guard', () => {
  it('fingerprints the key material (stable, 12 hex, changes with any key)', () => {
    expect(keyFingerprint(keys)).toMatch(/^[0-9a-f]{12}$/);
    expect(keyFingerprint(keys)).toBe(keyFingerprint({ ...keys }));
    expect(keyFingerprint({ ...keys, KEK_K1: 'c'.repeat(44) })).not.toBe(keyFingerprint(keys));
    expect(keyFingerprint({ ...keys, BLIND_INDEX_KEY: 'd'.repeat(44) })).not.toBe(keyFingerprint(keys));
  });

  it('refuses a real cloud project without explicit confirmation', () => {
    expect(() => assertSeedAllowed(base)).toThrow(/SEED_CONFIRM_PROJECT=smart-healthcare-system-cce19/);
    expect(() => assertSeedAllowed({ ...base, confirmProject: 'some-other-project' })).toThrow(/Refusing/);
  });

  it('allows the confirmed project, and the emulator without confirmation', () => {
    expect(() => assertSeedAllowed({ ...base, confirmProject: base.projectId })).not.toThrow();
    expect(() => assertSeedAllowed({ ...base, emulatorHost: '127.0.0.1:9099' })).not.toThrow();
  });

  it('refuses when SEED_TARGET_ENV does not match the loaded APP_ENV', () => {
    expect(() =>
      assertSeedAllowed({ ...base, confirmProject: base.projectId, targetEnv: 'production' }),
    ).toThrow(/SEED_TARGET_ENV=production but this machine's APP_ENV=local/);
    expect(() =>
      assertSeedAllowed({ ...base, appEnv: 'production', confirmProject: base.projectId, targetEnv: 'production' }),
    ).not.toThrow();
  });

  it('refuses when the key fingerprint differs from the expected (deployed) one', () => {
    expect(() =>
      assertSeedAllowed({ ...base, confirmProject: base.projectId, expectFingerprint: '000000000000' }),
    ).toThrow(/does not match SEED_EXPECT_KEY_FINGERPRINT/);
    expect(() =>
      assertSeedAllowed({ ...base, confirmProject: base.projectId, expectFingerprint: base.fingerprint }),
    ).not.toThrow();
  });

  it('applies the key-fingerprint check even against the emulator', () => {
    expect(() =>
      assertSeedAllowed({ ...base, emulatorHost: 'localhost:9099', expectFingerprint: '000000000000' }),
    ).toThrow(/fingerprint/);
  });

  it('requires a project id', () => {
    expect(() => assertSeedAllowed({ ...base, projectId: undefined })).toThrow(/FIREBASE_PROJECT_ID is required/);
  });
});
