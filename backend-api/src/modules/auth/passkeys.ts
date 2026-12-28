import { randomUUID } from 'node:crypto';
import {
  PasskeyIdParamSchema,
  PasskeyRegisterRequestSchema,
  PasskeyStepUpOptionsRequestSchema,
  PasskeyStepUpVerifyRequestSchema,
  type StepUpPurpose,
} from '@smarthealth/contracts';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { Router, type Request } from 'express';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type PasskeyDoc } from '../../firebase/firestore-types.js';
import { requireRecentAuth } from '../../middleware/authorize.js';
import { createOriginCheck } from '../../middleware/security-headers.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import { AppError } from '../../shared/errors.js';

const CHALLENGE_TTL_SECONDS = 120;
const MAX_PASSKEYS = 10;

interface Ceremony {
  userId: string;
  challenge: string;
  origin: string;
  purpose: StepUpPurpose | 'register';
}

/**
 * Passkeys: the fingerprint reader, Face ID or Windows Hello of the user's own device. The biometric
 * never leaves the device; the server only sees a signature. They replace the password in step-up, and
 * the password stays available as the fallback. They cannot identify somebody else (SD-01).
 */
export function passkeyRoutes(deps: AppDeps): Router {
  const router = Router();
  const isAllowedOrigin = createOriginCheck(deps.env);

  /** The relying party is the site the user is on, and it must be one of ours. */
  function siteOf(req: Request): { origin: string; rpID: string } {
    const origin = req.header('origin');
    if (!origin || !isAllowedOrigin(origin)) {
      throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'passkey_origin_not_allowed' });
    }
    return { origin, rpID: new URL(origin).hostname };
  }

  async function startCeremony(ceremony: Ceremony): Promise<string> {
    const id = randomUUID();
    await deps.redis.set(`passkey:ch:${id}`, JSON.stringify(ceremony), 'EX', CHALLENGE_TTL_SECONDS);
    return id;
  }

  async function finishCeremony(id: string, userId: string, registering: boolean): Promise<Ceremony> {
    const key = `passkey:ch:${id}`;
    const raw = await deps.redis.get(key);
    // DEL reports how many keys it removed, so of two concurrent requests only one continues.
    if (!raw || (await deps.redis.del(key)) !== 1) {
      throw new AppError('AUTH_STEP_UP_INVALID', { statusOverride: 410, detail: 'challenge_expired_or_missing' });
    }
    const ceremony = JSON.parse(raw) as Ceremony;
    if (ceremony.userId !== userId || (ceremony.purpose === 'register') !== registering) {
      throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'challenge_mismatch' });
    }
    return ceremony;
  }

  async function passkeysOf(userId: string): Promise<PasskeyDoc[]> {
    const snap = await requireDb(deps).collection(COLLECTIONS.passkeys).where('user_id', '==', userId).get();
    return snap.docs.map((d) => d.data() as PasskeyDoc);
  }

  const toDto = ({ id, label, created_at, last_used_at }: PasskeyDoc) => ({ id, label, created_at, last_used_at });
  const descriptor = (p: PasskeyDoc) => ({ id: p.id, transports: p.transports as AuthenticatorTransport[] });

  router.get('/auth/passkeys', async (_req, res, next) => {
    try {
      res.status(200).json({ data: (await passkeysOf(res.locals.auth!.userId)).map(toDto) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/passkeys/options', requireRecentAuth(300), async (req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { origin, rpID } = siteOf(req);
      const existing = await passkeysOf(auth.userId);
      if (existing.length >= MAX_PASSKEYS) {
        throw new AppError('VALIDATION_FAILED', { statusOverride: 409, detail: 'too_many_passkeys' });
      }
      const options = await generateRegistrationOptions({
        rpName: 'SmartHealth',
        rpID,
        userName: auth.fullName,
        userID: new TextEncoder().encode(auth.userId),
        attestationType: 'none',
        excludeCredentials: existing.map(descriptor),
        authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      });
      const challengeId = await startCeremony({
        userId: auth.userId,
        challenge: options.challenge,
        origin,
        purpose: 'register',
      });
      res.status(200).json({ challenge_id: challengeId, options });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/auth/passkeys',
    requireRecentAuth(300),
    validate({ body: PasskeyRegisterRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as {
          challenge_id: string;
          label: string;
          credential: RegistrationResponseJSON;
        };
        const ceremony = await finishCeremony(body.challenge_id, auth.userId, true);
        const verified = await verifyRegistrationResponse({
          response: body.credential,
          expectedChallenge: ceremony.challenge,
          expectedOrigin: ceremony.origin,
          expectedRPID: new URL(ceremony.origin).hostname,
          requireUserVerification: true,
        }).catch((err: unknown) => {
          throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'passkey_rejected', cause: err });
        });
        if (!verified.verified) throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'passkey_rejected' });

        const { credential } = verified.registrationInfo;
        const doc: PasskeyDoc = {
          id: credential.id,
          user_id: auth.userId,
          public_key_b64: Buffer.from(credential.publicKey).toString('base64'),
          counter: credential.counter,
          transports: credential.transports ?? [],
          label: body.label,
          created_at: new Date().toISOString(),
          last_used_at: null,
        };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.passkeys).doc(doc.id);
        await db.runTransaction(async (tx) => {
          if ((await tx.get(ref)).exists) {
            throw new AppError('VALIDATION_FAILED', { statusOverride: 409, detail: 'passkey_already_registered' });
          }
          tx.set(ref, doc);
        });
        await writeAuditLog(db, auth, { action: 'PASSKEY_ADDED', resourceType: 'passkey', resourceId: doc.id });
        res.status(201).json(toDto(doc));
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/auth/passkeys/:passkeyId',
    validate({ params: PasskeyIdParamSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { passkeyId } = res.locals.validated!.params as { passkeyId: string };
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.passkeys).doc(passkeyId);
        const snap = await ref.get();
        if ((snap.data() as PasskeyDoc | undefined)?.user_id !== auth.userId) {
          throw new AppError('RESOURCE_NOT_FOUND');
        }
        await ref.delete();
        await writeAuditLog(db, auth, { action: 'PASSKEY_REMOVED', resourceType: 'passkey', resourceId: passkeyId });
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/auth/step-up/passkey/options',
    validate({ body: PasskeyStepUpOptionsRequestSchema }),
    async (req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const { purpose } = res.locals.validated!.body as { purpose: StepUpPurpose };
        const { origin, rpID } = siteOf(req);
        const passkeys = await passkeysOf(auth.userId);
        if (passkeys.length === 0) throw new AppError('RESOURCE_NOT_FOUND', { detail: 'no_passkey' });
        const options = await generateAuthenticationOptions({
          rpID,
          allowCredentials: passkeys.map(descriptor),
          userVerification: 'required',
        });
        const challengeId = await startCeremony({
          userId: auth.userId,
          challenge: options.challenge,
          origin,
          purpose,
        });
        res.status(200).json({ challenge_id: challengeId, options });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/auth/step-up/passkey/verify',
    validate({ body: PasskeyStepUpVerifyRequestSchema }),
    async (_req, res, next) => {
      try {
        const auth = res.locals.auth!;
        const body = res.locals.validated!.body as { challenge_id: string; credential: AuthenticationResponseJSON };
        const ceremony = await finishCeremony(body.challenge_id, auth.userId, false);
        const db = requireDb(deps);
        const ref = db.collection(COLLECTIONS.passkeys).doc(body.credential.id);
        const passkey = (await ref.get()).data() as PasskeyDoc | undefined;
        if (!passkey || passkey.user_id !== auth.userId) {
          throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'passkey_unknown' });
        }
        const verified = await verifyAuthenticationResponse({
          response: body.credential,
          expectedChallenge: ceremony.challenge,
          expectedOrigin: ceremony.origin,
          expectedRPID: new URL(ceremony.origin).hostname,
          requireUserVerification: true,
          credential: {
            id: passkey.id,
            publicKey: new Uint8Array(Buffer.from(passkey.public_key_b64, 'base64')),
            counter: passkey.counter,
            transports: passkey.transports as AuthenticatorTransport[],
          },
        }).catch((err: unknown) => {
          throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'passkey_rejected', cause: err });
        });
        if (!verified.verified) throw new AppError('AUTH_STEP_UP_INVALID', { detail: 'passkey_rejected' });

        await ref.update({
          counter: verified.authenticationInfo.newCounter,
          last_used_at: new Date().toISOString(),
        });
        await writeAuditLog(db, auth, {
          action: 'STEP_UP_VERIFIED',
          resourceType: 'passkey',
          resourceId: passkey.id,
          metadata: { method: 'passkey' },
        });
        res.status(200).json(
          await deps.stepUp.issueToken({
            userId: auth.userId,
            deviceId: passkey.id,
            purpose: ceremony.purpose as StepUpPurpose,
          }),
        );
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
