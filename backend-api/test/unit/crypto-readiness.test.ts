import { describe, expect, it } from 'vitest';
import { createKeyring, cryptoReadiness } from '../../src/security/crypto/keyring.js';
import { createTestEnv } from '../helpers/keys.js';

describe('cryptoReadiness', () => {
  it('ok when the current KEK and blind-index key are configured', () => {
    expect(cryptoReadiness(createKeyring(createTestEnv()))).toEqual({ ok: true, missing: [] });
  });

  it('names (never values) the missing keys — e.g. a Render service without KEK_K1', () => {
    const env = createTestEnv({ KEK_K1: undefined, BLIND_INDEX_KEY: undefined });
    const out = cryptoReadiness(createKeyring(env));
    expect(out.ok).toBe(false);
    expect(out.missing).toEqual(['KEK_K1', 'BLIND_INDEX_KEY']);
  });

  it('detects KEK_CURRENT_ID pointing at a key that is not set', () => {
    const env = createTestEnv({ KEK_CURRENT_ID: 'k9' });
    expect(cryptoReadiness(createKeyring(env)).missing).toEqual(['KEK_K9']);
  });
});
