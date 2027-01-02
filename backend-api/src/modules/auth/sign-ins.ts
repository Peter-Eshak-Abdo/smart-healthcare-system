import { SignInIdParamSchema } from '@smarthealth/contracts';
import { Router, type Request } from 'express';
import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { AppDeps } from '../../app-deps.js';
import { requireDb } from '../../firebase/firestore-helpers.js';
import { COLLECTIONS, type PushTokenDoc, type SignInDoc } from '../../firebase/firestore-types.js';
import { leaveTopics } from '../../integrations/push-topics.js';
import { validate } from '../../middleware/validate.js';
import { writeAuditLog } from '../../security/audit.js';
import type { AuthLocals } from '../../security/auth-context.js';
import { AppError } from '../../shared/errors.js';

const SEEN_EVERY_MS = 3_600_000;
const KEEP_MS = 60 * 24 * 3_600_000;
const SHOWN = 50;
/** Saved sign-ins and when they were last written, so that an open portal writes once an hour and reads nothing. */
const written = new Map<string, number>();

const idOf = (userId: string, authTime: number): string => createHash('sha256').update(`${userId}:${authTime}`).digest('hex').slice(0, 32);

/** “Chrome · Windows”: enough to know one's own devices. No address and no place are kept. */
export function deviceName(userAgent: string, client: 'web' | 'app'): string {
  const has = (...words: string[]) => words.some((w) => userAgent.includes(w));
  const system = has('Android') ? 'Android' : has('iPhone', 'iPad') ? 'iOS' : has('Windows') ? 'Windows' : has('Mac OS') ? 'macOS' : has('Linux') ? 'Linux' : null;
  const browser = has('Edg/') ? 'Edge' : has('OPR/') ? 'Opera' : has('Firefox/', 'FxiOS') ? 'Firefox' : has('Chrome/', 'CriOS') ? 'Chrome' : has('Safari/') ? 'Safari' : null;
  const name = client === 'app' && !browser ? 'SmartHealth app' : browser;
  return [name, system].filter(Boolean).join(' · ') || 'Unknown device';
}

/** Called when a page or the app asks who is signed in. Never holds up or fails that answer. */
export function noteSignIn(deps: AppDeps, auth: AuthLocals, req: Request): void {
  const authTime = auth.claims.auth_time;
  if (!deps.db || authTime === undefined) return;
  const id = idOf(auth.userId, authTime);
  const now = Date.now();
  if (now - (written.get(id) ?? 0) < SEEN_EVERY_MS) return;
  if (written.size > 5000) written.clear();
  written.set(id, now);
  const client = (req.header('x-client') ?? '').startsWith('mobile/') ? 'app' : 'web';
  const row: SignInDoc = { id, user_id: auth.userId, auth_time: authTime, device: deviceName(req.header('user-agent') ?? '', client), client, last_seen_at: new Date(now).toISOString() };
  void deps.db.collection(COLLECTIONS.signIns).doc(id).set(row).catch(() => written.delete(id));
}

export async function forgetSignIns(db: Firestore, userId: string): Promise<void> {
  const rows = await db.collection(COLLECTIONS.signIns).where('user_id', '==', userId).limit(400).get();
  const batch = db.batch();
  for (const d of rows.docs) {
    written.delete(d.id);
    batch.delete(d.ref);
  }
  await batch.commit();
}

/** The places where an account is signed in. Signing out (`/auth/logout`) ends all of them. */
export function signInRoutes(deps: AppDeps): Router {
  const router = Router();

  async function list(auth: AuthLocals) {
    const rows = (await requireDb(deps).collection(COLLECTIONS.signIns).where('user_id', '==', auth.userId).orderBy('last_seen_at', 'desc').limit(SHOWN).get()).docs.map((d) => d.data() as SignInDoc);
    const since = new Date(Date.now() - KEEP_MS).toISOString();
    return rows
      .filter((r) => r.auth_time === auth.claims.auth_time || r.last_seen_at > since)
      .map((r) => ({ id: r.id, device: r.device, client: r.client, signed_in_at: new Date(r.auth_time * 1000).toISOString(), last_seen_at: r.last_seen_at, current: r.auth_time === auth.claims.auth_time }));
  }

  /** From the next request on, the tokens of these sign-ins are refused, also fresh ones. */
  async function end(auth: AuthLocals, rows: SignInDoc[]): Promise<void> {
    if (rows.length === 0) return;
    const db = requireDb(deps);
    const times = new Set(rows.map((r) => r.auth_time));
    const tokens = await db.collection(COLLECTIONS.pushTokens).where('user_id', '==', auth.userId).get();
    const batch = db.batch();
    batch.update(db.collection(COLLECTIONS.users).doc(auth.userId), { ended_sign_ins: FieldValue.arrayUnion(...times) });
    for (const r of rows) batch.delete(db.collection(COLLECTIONS.signIns).doc(r.id));
    const gone = tokens.docs.filter((d) => times.has((d.data() as PushTokenDoc).auth_time ?? -1));
    for (const d of gone) batch.delete(d.ref);
    await batch.commit();
    await leaveTopics(deps.pushTopics, gone.map((d) => d.data() as PushTokenDoc));
    await deps.authContext.invalidate(auth.userId);
    await writeAuditLog(db, auth, { action: 'AUTH_SESSION_ENDED', resourceType: 'user', resourceId: auth.userId, metadata: { count: rows.length } });
  }

  router.get('/auth/sessions', async (_req, res, next) => {
    try {
      res.status(200).json({ data: await list(res.locals.auth!) });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/auth/sessions/:signInId', validate({ params: SignInIdParamSchema }), async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      const { signInId } = res.locals.validated!.params as { signInId: string };
      const row = (await requireDb(deps).collection(COLLECTIONS.signIns).doc(signInId).get()).data() as SignInDoc | undefined;
      if (row?.user_id !== auth.userId) throw new AppError('RESOURCE_NOT_FOUND');
      if (row.auth_time === auth.claims.auth_time) throw new AppError('VALIDATION_FAILED', { detail: 'use_logout_for_this_device' });
      await end(auth, [row]);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/sessions/end-others', async (_req, res, next) => {
    try {
      const auth = res.locals.auth!;
      // A batch holds 500 changes. An account that is used on very many devices needs more than one.
      for (let round = 0; round < 10; round += 1) {
        const rows = (await requireDb(deps).collection(COLLECTIONS.signIns).where('user_id', '==', auth.userId).limit(200).get()).docs.map((d) => d.data() as SignInDoc);
        await end(auth, rows.filter((r) => r.auth_time !== auth.claims.auth_time));
        if (rows.length < 200) break;
      }
      res.status(200).json({ data: await list(auth) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
