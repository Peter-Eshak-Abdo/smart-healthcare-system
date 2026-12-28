import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import { describe, expect, it } from 'vitest';
import { COLLECTIONS } from '../../src/firebase/firestore-types.js';
import { World } from '../helpers/world.js';

const ORIGIN = 'http://localhost:3000';
const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest();

/** A minimal platform authenticator: what the browser and the fingerprint reader do together. */
class SoftAuthenticator {
  readonly id = randomBytes(16);
  private readonly key: { publicKey: KeyObject; privateKey: KeyObject } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  private counter = 0;

  constructor(
    private readonly origin = ORIGIN,
    private readonly userVerified = true,
  ) {}

  private authData(attested?: Buffer): Buffer {
    this.counter += 1;
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    const flags = 0x01 | (this.userVerified ? 0x04 : 0) | (attested ? 0x40 : 0);
    return Buffer.concat([sha256('localhost'), Buffer.from([flags]), counter, attested ?? Buffer.alloc(0)]);
  }

  private clientData(type: string, challenge: string): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false }));
  }

  private wrap(response: Record<string, string | string[]>) {
    const id = this.id.toString('base64url');
    return { id, rawId: id, type: 'public-key', clientExtensionResults: {}, response };
  }

  create(challenge: string) {
    const jwk = this.key.publicKey.export({ format: 'jwk' });
    const cose = new Map<number, number | Uint8Array>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, new Uint8Array(Buffer.from(jwk.x!, 'base64url'))],
      [-3, new Uint8Array(Buffer.from(jwk.y!, 'base64url'))],
    ]);
    const attested = Buffer.concat([
      Buffer.alloc(16),
      Buffer.from([0, this.id.length]),
      this.id,
      Buffer.from(isoCBOR.encode(cose)),
    ]);
    const attestation = isoCBOR.encode(
      new Map<string, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', new Uint8Array(this.authData(attested))],
      ]) as never,
    );
    return this.wrap({
      clientDataJSON: this.clientData('webauthn.create', challenge).toString('base64url'),
      attestationObject: Buffer.from(attestation).toString('base64url'),
      transports: ['internal'],
    });
  }

  get(challenge: string) {
    const clientData = this.clientData('webauthn.get', challenge);
    const authData = this.authData();
    const signature = sign('sha256', Buffer.concat([authData, sha256(clientData)]), this.key.privateKey);
    return this.wrap({
      clientDataJSON: clientData.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      signature: signature.toString('base64url'),
    });
  }
}

const headers = { Origin: ORIGIN };

async function enrol(w: World, user: string, device = new SoftAuthenticator()) {
  const opts = await w.call('post', '/auth/passkeys/options', user, {}, headers);
  const res = await w.call('post', '/auth/passkeys', user, {
    challenge_id: opts.body.challenge_id,
    label: 'My phone',
    credential: device.create(opts.body.options.challenge),
  });
  return { device, res };
}

async function stepUp(w: World, user: string, device: SoftAuthenticator, purpose = 'biometric_delete') {
  const opts = await w.call('post', '/auth/step-up/passkey/options', user, { purpose }, headers);
  const body = { challenge_id: opts.body.challenge_id, credential: device.get(opts.body.options.challenge) };
  return { body, res: await w.call('post', '/auth/step-up/passkey/verify', user, body) };
}

describe('passkeys (WebAuthn)', () => {
  it('registers a device and uses it to approve a protected action', async () => {
    const w = new World();
    const patient = w.patient();
    const { device, res } = await enrol(w, patient);
    expect(res.status).toBe(201);

    const denied = await w.call('delete', '/patients/me/biometrics/face', patient);
    expect(denied.body.code).toBe('AUTH_STEP_UP_REQUIRED');

    const proof = await stepUp(w, patient, device);
    expect(proof.res.body.purpose).toBe('biometric_delete');
    const token = { 'X-Step-Up-Token': proof.res.body.step_up_token as string };
    expect((await w.call('delete', '/patients/me/biometrics/face', patient, undefined, token)).status).toBe(204);
    expect(w.auditActions()).toEqual(expect.arrayContaining(['PASSKEY_ADDED', 'STEP_UP_VERIFIED']));
  });

  it('refuses a replayed answer, another user’s passkey and an answer for another site', async () => {
    const w = new World();
    const patient = w.patient();
    const { device } = await enrol(w, patient);
    const first = await stepUp(w, patient, device);
    expect(first.res.status).toBe(200);
    expect((await w.call('post', '/auth/step-up/passkey/verify', patient, first.body)).status).toBe(410);

    const other = w.patient();
    const own = await enrol(w, other);
    expect(own.res.status).toBe(201);
    expect((await stepUp(w, other, device)).res.body.detail).toBe('passkey_unknown');

    const phishing = await enrol(w, w.patient(), new SoftAuthenticator('http://localhost:9999'));
    expect(phishing.res.body.detail).toBe('passkey_rejected');
  });

  it('requires the fingerprint, face or PIN check, not just possession of the device', async () => {
    const w = new World();
    const { res } = await enrol(w, w.patient(), new SoftAuthenticator(ORIGIN, false));
    expect(res.body.detail).toBe('passkey_rejected');
  });

  it('refuses unknown origins and lets only the owner remove a passkey', async () => {
    const w = new World();
    const patient = w.patient();
    const evil = await w.call('post', '/auth/passkeys/options', patient, {}, { Origin: 'https://evil.example' });
    expect(evil.body.detail).toBe('passkey_origin_not_allowed');

    const { res } = await enrol(w, patient);
    const path = `/auth/passkeys/${res.body.id}`;
    expect((await w.call('delete', path, w.patient())).status).toBe(404);
    expect((await w.call('delete', path, patient)).status).toBe(204);
    expect(w.db.rows(COLLECTIONS.passkeys)).toHaveLength(0);
  });
});
