import compression from 'compression';
import express, { type Express, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAppDeps, type AppDeps } from './app-deps.js';
import type { AppEnv } from './config/env.js';
import { authenticateMiddleware } from './middleware/authenticate.js';
import { clientVersionMiddleware } from './middleware/client-version.js';
import { errorHandlerMiddleware, notFoundMiddleware } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import {
  corsMiddleware,
  httpLoggerMiddleware,
  readCountHeader,
  securityHeadersMiddleware,
} from './middleware/security-headers.js';
import { accessRoutes } from './modules/access/routes.js';
import { adminRoutes } from './modules/admin/routes.js';
import { aiRoutes } from './modules/ai/routes.js';
import { appointmentRoutes } from './modules/appointments/routes.js';
import { assistantRoutes } from './modules/assistant/routes.js';
import { passkeyRoutes } from './modules/auth/passkeys.js';
import { authRoutes, publicAuthRoutes } from './modules/auth/routes.js';
import { biometricRoutes, type BiometricAnalyzerPort } from './modules/biometrics/routes.js';
import { clinicRoutes } from './modules/clinic/routes.js';
import { doctorToolRoutes } from './modules/clinic/doctor-tools.js';
import { posApiRoutes, posSettingsRoutes } from './modules/commerce/pos.js';
import { commerceRoutes } from './modules/commerce/routes.js';
import { pharmacyStaffRoutes } from './modules/commerce/staff.js';
import { doctorRoutes } from './modules/doctor/routes.js';
import { emergencyRoutes } from './modules/emergency/routes.js';
import { medicationRoutes } from './modules/medications/routes.js';
import { meRoutes } from './modules/me/routes.js';
import { profileRoutes } from './modules/me/profile.js';
import { notificationRoutes } from './modules/notifications/routes.js';
import { operationsRoutes } from './modules/operations/routes.js';
import { patientRoutes } from './modules/patients/routes.js';
import { faceVerificationRoutes } from './modules/pharmacy/face-verification.js';
import { paymentRoutes, publicPaymentRoutes } from './modules/payments/routes.js';
import { pharmacyRoutes } from './modules/pharmacy/routes.js';
import { publicPrescriptionRoutes } from './modules/prescriptions/public.js';
import { prescriptionRoutes } from './modules/prescriptions/routes.js';
import { recordRoutes } from './modules/record/routes.js';
import { refRoutes } from './modules/ref/routes.js';
import { systemRoutes } from './modules/system/routes.js';
import { AppError } from './shared/errors.js';

export interface BuildAppOptions {
  deps?: AppDeps;
  biometricAnalyzer?: BiometricAnalyzerPort;
}

const clientAddress = (req: Request): string =>
  req.header('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 45) || (req.ip ?? 'unknown');

export function buildApp(env: AppEnv, opts: BuildAppOptions = {}): Express {
  const deps = opts.deps ?? createAppDeps(env);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Fast root health endpoint for Render.com port-scan & platform health checks
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      version: env.APP_VERSION,
      commit: env.GIT_COMMIT,
    });
  });

  // 1. Request ID + AsyncLocalStorage context
  app.use(requestIdMiddleware());
  // 2. Structured HTTP request logging with PHI redaction
  app.use(httpLoggerMiddleware(deps.logger));
  if (env.APP_ENV === 'local') app.use(readCountHeader());
  // Lists shrink to about a fifth. No answer depends on a cookie, so the size of an answer gives nothing away.
  app.use(compression());
  // 3. Helmet + HSTS + no-store + CORS allowlist
  app.use(...securityHeadersMiddleware());
  app.use(corsMiddleware(deps.env));
  // 4. Flood guard per IP, before any body parsing or token verification. It is deliberately generous
  //    (a hospital shares one address, and so do all visitors of the web portal); the per-user and per-action buckets below are the strict ones.
  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: 3000,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, _res, next) => next(new AppError('RATE_LIMITED', { detail: 'ip_flood_guard' })),
    }),
  );
  //    JSON body limit (1 MB)
  app.use(express.json({ limit: '1mb', strict: true }));

  // Public system routes (liveness, readiness, JWKS, mobile config) before version/auth gates
  app.use('/v1', systemRoutes(deps));

  // Tills of other companies sign in with an API key of their pharmacy, not with an account.
  app.use('/api/integrations/pharmacy/v1', posApiRoutes(deps));

  // 5. Client minimum version enforcement (426 Upgrade Required)
  app.use(clientVersionMiddleware(deps.env));

  // 6. Public registration, limited per IP. Signed-in /auth routes use the per-user bucket instead:
  //    a hospital shares one address, so a per-IP limit there would lock out its whole staff.
  //    The web portal forwards its calls, so many people arrive from one address: that address gets a
  //    wide limit, and the person behind it (first X-Forwarded-For entry) the strict one. The entry can
  //    be faked, but only up to the wide limit.
  app.use(
    '/v1/auth/register',
    deps.rateLimit.middleware('auth_connection', (req) => req.ip ?? 'unknown'),
    deps.rateLimit.middleware('auth_ip', clientAddress),
  );
  app.use('/v1', publicAuthRoutes(deps));

  // Receipt checks (QR code) and messages of the payment company carry their own signature.
  app.use('/v1/public', deps.rateLimit.middleware('auth_ip', clientAddress));
  app.use('/v1', publicPaymentRoutes(deps), publicPrescriptionRoutes(deps));

  // 7. Authentication -> AuthContext validation
  app.use(
    '/v1',
    authenticateMiddleware(deps.verifyJwt, deps.authContext, {
      staffMfaRequired: deps.env.STAFF_MFA_REQUIRED,
    }),
  );

  // 8. Global per-user rate limiter
  app.use('/v1', deps.rateLimit.middleware('global_user'));

  // 9. Stage 2 & Stage 4 Authenticated Domain Modules (Firestore + Firebase Auth)
  app.use(
    '/v1',
    authRoutes(deps),
    passkeyRoutes(deps),
    meRoutes(deps),
    profileRoutes(deps),
    notificationRoutes(deps),
    patientRoutes(deps),
    recordRoutes(deps),
    biometricRoutes(deps, opts.biometricAnalyzer),
    accessRoutes(deps),
    doctorRoutes(deps),
    refRoutes(deps),
    appointmentRoutes(deps),
    paymentRoutes(deps),
    clinicRoutes(deps),
    doctorToolRoutes(deps),
    commerceRoutes(deps),
    pharmacyStaffRoutes(deps),
    posSettingsRoutes(deps),
    medicationRoutes(deps),
    prescriptionRoutes(deps),
    pharmacyRoutes(deps),
    faceVerificationRoutes(deps),
    emergencyRoutes(deps),
    assistantRoutes(deps),
    aiRoutes(deps),
    adminRoutes(deps),
    operationsRoutes(deps),
  );

  // 10-11. 404 + RFC 9457 Problem Details error handler
  app.use(notFoundMiddleware());
  app.use(errorHandlerMiddleware(deps.logger, deps.db));

  return app;
}
