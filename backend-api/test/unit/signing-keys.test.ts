import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createKeyring, exportPublicJwk, signingReadiness } from '../../src/security/crypto/keyring.js';
import { createTestEnv } from '../helpers/keys.js';

const pem = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const x = (key: string) => exportPublicJwk(createKeyring(createTestEnv({ RX_SIGNING_PRIVATE_KEY: key })).rxKey).x;

describe('signing keys as people paste them into a hosting page', () => {
  it.each([
    ['with quotes, as in .env', `"${pem.trim().replace(/\n/g, '\\n')}\\n"`],
    ['with single quotes', `'${pem.replace(/\n/g, '\\n')}'`],
    ['with \\r\\n written out', pem.replace(/\n/g, '\\r\\n')],
    ['with Windows line ends', pem.replace(/\n/g, '\r\n')],
    ['with line ends turned into spaces', pem.trim().replace(/\n/g, ' ')],
    ['with spaces around it', `  ${pem}  `],
  ])('reads a key %s', (_name, pasted) => {
    expect(x(pasted)).toBe(x(pem));
  });

  it('names a key that cannot be read, so that /v1/ready does not say ok', () => {
    const broken = '-----BEGIN PRIVATE KEY-----\nREPLACE_WITH_ED25519_PRIVATE_KEY\n-----END PRIVATE KEY-----\n';
    expect(signingReadiness(createKeyring(createTestEnv()))).toEqual([]);
    expect(signingReadiness(createKeyring(createTestEnv({ RX_SIGNING_PRIVATE_KEY: broken })))).toEqual(['RX_SIGNING_PRIVATE_KEY']);
    expect(signingReadiness(createKeyring(createTestEnv({ EMERGENCY_CARD_SIGNING_PRIVATE_KEY: undefined })))).toEqual([
      'EMERGENCY_CARD_SIGNING_PRIVATE_KEY',
    ]);
  });
});
