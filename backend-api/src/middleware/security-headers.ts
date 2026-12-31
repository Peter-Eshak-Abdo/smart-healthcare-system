import cors from 'cors';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import type { AppEnv } from '../config/env.js';
import { requestContext } from '../shared/request-context.js';

export function httpLoggerMiddleware(logger: Logger): RequestHandler {
  return pinoHttp({
    logger,
    genReqId: (_req, res) => String(res.locals.requestId ?? ''),
    customProps: () => ({ db_reads: requestContext.getStore()?.dbReads ?? 0 }),
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  });
}

/** On a developer's computer each answer says what it cost, for `npm run db:reads`. */
export function readCountHeader(): RequestHandler {
  return (_req, res, next) => {
    const context = requestContext.getStore();
    const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => typeof res;
    res.writeHead = ((...args: unknown[]) => {
      res.setHeader('X-Db-Reads', String(context?.dbReads ?? 0));
      return writeHead(...args);
    }) as typeof res.writeHead;
    next();
  };
}

export function securityHeadersMiddleware(): RequestHandler[] {
  return [
    helmet({
      hsts: { maxAge: 31_536_000, includeSubDomains: true },
    }),
    (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('Pragma', 'no-cache');
      next();
    },
  ];
}

/** First-party browser origins, shared by CORS and WebAuthn. */
export function createOriginCheck(env: AppEnv): (origin: string) => boolean {
  // WEB_ORIGIN may hold a comma-separated allowlist (web-admin + Flutter Web + previews).
  const allowed = new Set(
    (env.WEB_ORIGIN ?? '')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
  );
  // The project's own Firebase Hosting origins (Flutter Web build) are always first-party.
  if (env.FIREBASE_PROJECT_ID) {
    allowed.add(`https://${env.FIREBASE_PROJECT_ID}.web.app`);
    allowed.add(`https://${env.FIREBASE_PROJECT_ID}.firebaseapp.com`);
  }
  const isLocal = env.APP_ENV === 'local' || env.APP_ENV === 'test';
  return (origin) => {
    const normalized = origin.replace(/\/$/, '');
    return (
      allowed.has(normalized) ||
      (isLocal && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized))
    );
  };
}

export function corsMiddleware(env: AppEnv): RequestHandler {
  const isAllowed = createOriginCheck(env);
  const corsHandler = cors({
    origin(origin, cb) {
      // Non-browser clients (mobile, curl, server components) send no Origin header.
      cb(null, !origin || isAllowed(origin));
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept-Language',
      'X-Request-Id',
      'X-Client',
      'X-Device-Id',
      'Idempotency-Key',
      'X-Step-Up-Token',
      'If-Match',
    ],
    exposedHeaders: [
      'X-Request-Id',
      'Idempotency-Replayed',
      'RateLimit-Limit',
      'RateLimit-Remaining',
      'RateLimit-Reset',
      'Retry-After',
    ],
    preflightContinue: false,
    optionsSuccessStatus: 204,
  });
  return (req, res, next) => {
    corsHandler(req, res, (err?: unknown) => {
      if (err) return next(err);
      // A preflight from a non-allowlisted origin must never reach auth (it used to answer 401,
      // which browsers report as an opaque CORS failure). End it without CORS headers.
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  };
}
