import { buildApp } from './app.js';
import { createAppDeps } from './app-deps.js';
import { cleanSettings, loadEnv } from './config/env.js';
import { cryptoReadiness, signingReadiness } from './security/crypto/keyring.js';
import { keyFingerprint } from './shared/seed-guard.js';
import { createNotifier } from './integrations/notifier.js';
import { setAiLogger } from './ai/key-pool.js';
import { startCommerceWorker } from './workers/commerce.js';
import { startMaintenanceWorker } from './workers/maintenance.js';
import { startOutboxWorker } from './workers/outbox.js';
import { startReminderWorker } from './workers/reminders.js';

const env = loadEnv();
const deps = createAppDeps(env);
const app = buildApp(env, { deps });

setAiLogger(deps.logger);

const { unreadable } = cleanSettings(process.env);
if (unreadable.length > 0) {
  deps.logger.error({ settings: unreadable }, 'SETTINGS WITH A WRONG FORM: they count as not set');
}

const crypto = cryptoReadiness(deps.keyring);
if (!crypto.ok) {
  deps.logger.error(
    { missing: crypto.missing },
    'ENCRYPTION KEYS MISSING: patient sign-up and every PHI read/write will fail until these env vars are set',
  );
}

const unusable = signingReadiness(deps.keyring);
if (unusable.length > 0) {
  deps.logger.error({ missing: unusable }, 'SIGNING KEYS MISSING OR UNREADABLE: no prescription or emergency card can be signed');
}

const outboxHandle = deps.db
  ? startOutboxWorker(
      deps.db,
      createNotifier({
        logger: deps.logger,
        env,
        db: deps.db,
        redis: deps.redis,
        fieldCipher: deps.fieldCipher,
      }),
      deps.logger,
    )
  : null;

const reminderHandle = deps.db ? startReminderWorker(deps.db, deps.logger) : null;

const commerceHandle = deps.db ? startCommerceWorker(deps) : null;

const maintenanceHandle =
  deps.db && env.BACKUP_DAILY && (env.APP_ENV === 'production' || env.APP_ENV === 'staging')
    ? startMaintenanceWorker({ ...deps, db: deps.db })
    : null;

const readMeterHandle = deps.readMeter.start(deps.redis, deps.logger);

const port = Number(process.env.PORT) || env.PORT || 4000;
const server = app.listen(port, '0.0.0.0', () => {
  deps.logger.info(
    // Compare with the seed script's output: different fingerprints mean different KEK/blind-index keys.
    { host: '0.0.0.0', port, env: env.APP_ENV, key_fingerprint: keyFingerprint(env) },
    'backend-api listening',
  );
});

// Longer than the proxies in front (Render, Vercel) keep an idle connection. With Node's 5 seconds they now and then
// send a request on a connection that is just being closed, and the person sees an error.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;

async function shutdown(signal: string): Promise<void> {
  deps.logger.info({ signal }, 'Shutting down backend-api');
  outboxHandle?.stop();
  reminderHandle?.stop();
  commerceHandle?.stop();
  maintenanceHandle?.stop();
  server.close(async () => {
    await readMeterHandle.stop();
    await deps.close();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
