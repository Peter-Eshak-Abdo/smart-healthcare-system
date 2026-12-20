import cors from 'cors';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import type { AppEnv } from '../config/env.js';

export function httpLoggerMiddleware(logger: Logger): RequestHandler {
  return pinoHttp({
    logger,
    genReqId: (_req, res) => String(res.locals.requestId ?? ''),
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
  });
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

export function corsMiddleware(env: AppEnv): RequestHandler {
  // WEB_ORIGIN may hold a comma-separated allowlist (web-admin + Flutter Web + previews).
  const configured = (env.WEB_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  const isLocal = env.APP_ENV === 'local' || env.APP_ENV === 'test';
  const allowedOrigins = new Set(configured);
  // The project's own Firebase Hosting origins (Flutter Web build) are always first-party.
  if (env.FIREBASE_PROJECT_ID) {
    allowedOrigins.add(`https://${env.FIREBASE_PROJECT_ID}.web.app`);
    allowedOrigins.add(`https://${env.FIREBASE_PROJECT_ID}.firebaseapp.com`);
  }
  const corsHandler = cors({
    origin(origin, cb) {
      // Non-browser clients (mobile, curl, server components) send no Origin header.
      if (!origin) return cb(null, true);
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.has(normalized)) return cb(null, true);
      if (isLocal && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) {
        return cb(null, true);
      }
      return cb(null, false);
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
