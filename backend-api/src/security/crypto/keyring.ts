import { createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';
import type { AppEnv } from '../../config/env.js';
import { normalizePemKey } from './pem.js';

export interface Ed25519PublicKey {
  kid: string;
  publicKey: KeyObject;
}

export interface Ed25519KeyPair extends Ed25519PublicKey {
  privateKey: KeyObject;
}

export interface Keyring {
  currentKekId: string;
  getKek(kid: string): Buffer;
  blindIndexKey: Buffer;
  rxKey: Ed25519KeyPair;
  rxPublicKeys: Ed25519PublicKey[];
  emergencyCardKey: Ed25519KeyPair;
  emergencyCardPublicKeys: Ed25519PublicKey[];
}

/**
 * Which field-encryption keys are usable right now. Names only — never values. A deployment that
 * forgot KEK_K<n> / BLIND_INDEX_KEY boots fine but every PHI write (e.g. patient sign-up) failed
 * with an opaque 500; this lets /v1/ready, startup logs and the sign-up route say so clearly.
 */
export function cryptoReadiness(keyring: Pick<Keyring, 'currentKekId' | 'getKek' | 'blindIndexKey'>): {
  ok: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  try {
    keyring.getKek(keyring.currentKekId);
  } catch {
    missing.push(`KEK_${keyring.currentKekId.toUpperCase()}`);
  }
  try {
    void keyring.blindIndexKey;
  } catch {
    missing.push('BLIND_INDEX_KEY');
  }
  return { ok: missing.length === 0, missing };
}

/**
 * Names (never values) of the signing keys that are missing or cannot be read. Without them no prescription can be
 * signed and no emergency card issued, but signing up and reading records still work.
 */
export function signingReadiness(keyring: Pick<Keyring, 'rxKey' | 'emergencyCardKey'>): string[] {
  const bad: string[] = [];
  try {
    void keyring.rxKey;
  } catch {
    bad.push('RX_SIGNING_PRIVATE_KEY');
  }
  try {
    void keyring.emergencyCardKey;
  } catch {
    bad.push('EMERGENCY_CARD_SIGNING_PRIVATE_KEY');
  }
  return bad;
}

function decodeKey32(b64: string, name: string): Buffer {
  const buf = Buffer.from(b64, 'base64');
  if (buf.length !== 32) {
    throw new Error(`${name} must decode to 32 bytes`);
  }
  return buf;
}

function loadEd25519Pair(kid: string, privatePem: string | undefined, name: string): Ed25519KeyPair {
  if (!privatePem) {
    throw new Error(`Missing ${name} private key in environment`);
  }
  const privateKey = createPrivateKey(normalizePemKey(privatePem));
  const publicKey = createPublicKey(privateKey);
  return { kid, privateKey, publicKey };
}

/**
 * Public halves of retired signing keys, as `{"<key id>": "<x value from the JWKS page>"}`. Without
 * them, changing the signing key would make every open prescription and card look forged.
 */
function loadPreviousKeys(json: string | undefined, name: string): Ed25519PublicKey[] {
  if (!json) return [];
  try {
    return Object.entries(JSON.parse(json) as Record<string, string>).map(([kid, x]) => ({
      kid,
      publicKey: createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' }),
    }));
  } catch {
    throw new Error(`${name} must be JSON: {"<key id>": "<x value of the public key>"}`);
  }
}

export function createKeyring(env: AppEnv): Keyring {
  const keks = new Map<string, Buffer>();
  for (const [k, v] of Object.entries(env)) {
    if (k.startsWith('KEK_K') && typeof v === 'string' && v.length > 0) {
      const kid = k.slice(4).toLowerCase(); // KEK_K1 -> k1
      keks.set(kid, decodeKey32(v, k));
    }
  }

  let rxKeyPair: Ed25519KeyPair | null = null;
  let ecKeyPair: Ed25519KeyPair | null = null;
  let bidxKey: Buffer | null = env.BLIND_INDEX_KEY
    ? decodeKey32(env.BLIND_INDEX_KEY, 'BLIND_INDEX_KEY')
    : null;

  const ensureRx = (): Ed25519KeyPair => {
    if (!rxKeyPair) {
      rxKeyPair = loadEd25519Pair(env.RX_SIGNING_KEY_ID, env.RX_SIGNING_PRIVATE_KEY, 'RX_SIGNING_PRIVATE_KEY');
    }
    return rxKeyPair;
  };

  const ensureEc = (): Ed25519KeyPair => {
    if (!ecKeyPair) {
      ecKeyPair = loadEd25519Pair(
        env.EMERGENCY_CARD_SIGNING_KEY_ID,
        env.EMERGENCY_CARD_SIGNING_PRIVATE_KEY,
        'EMERGENCY_CARD_SIGNING_PRIVATE_KEY',
      );
    }
    return ecKeyPair;
  };

  const previousRx = loadPreviousKeys(
    env.RX_SIGNING_PREVIOUS_PUBLIC_KEYS,
    'RX_SIGNING_PREVIOUS_PUBLIC_KEYS',
  );
  const previousEc = loadPreviousKeys(
    env.EMERGENCY_CARD_SIGNING_PREVIOUS_PUBLIC_KEYS,
    'EMERGENCY_CARD_SIGNING_PREVIOUS_PUBLIC_KEYS',
  );

  return {
    currentKekId: env.KEK_CURRENT_ID,
    getKek(kid: string): Buffer {
      const key = keks.get(kid);
      if (!key) {
        throw new Error(`KEK not found for kid="${kid}"`);
      }
      return key;
    },
    get blindIndexKey(): Buffer {
      if (!bidxKey) {
        bidxKey = decodeKey32(env.BLIND_INDEX_KEY ?? '', 'BLIND_INDEX_KEY');
      }
      return bidxKey;
    },
    get rxKey(): Ed25519KeyPair {
      return ensureRx();
    },
    get rxPublicKeys(): Ed25519PublicKey[] {
      return env.RX_SIGNING_PRIVATE_KEY ? [ensureRx(), ...previousRx] : previousRx;
    },
    get emergencyCardKey(): Ed25519KeyPair {
      return ensureEc();
    },
    get emergencyCardPublicKeys(): Ed25519PublicKey[] {
      return env.EMERGENCY_CARD_SIGNING_PRIVATE_KEY ? [ensureEc(), ...previousEc] : previousEc;
    },
  };
}

export function exportPublicJwk(pair: Ed25519PublicKey): {
  kty: 'OKP';
  crv: 'Ed25519';
  kid: string;
  x: string;
  use: 'sig';
  alg: 'EdDSA';
} {
  const jwk = pair.publicKey.export({ format: 'jwk' }) as { x?: string };
  if (!jwk.x) {
    throw new Error(`Failed to export public JWK x parameter for kid=${pair.kid}`);
  }
  return {
    kty: 'OKP',
    crv: 'Ed25519',
    kid: pair.kid,
    x: jwk.x,
    use: 'sig',
    alg: 'EdDSA',
  };
}
