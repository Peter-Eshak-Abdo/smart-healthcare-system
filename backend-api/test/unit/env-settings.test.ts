import { describe, expect, it } from 'vitest';
import { cleanSettings, loadEnv } from '../../src/config/env.js';
import { gatewayReadiness } from '../../src/modules/payments/gateway.js';

const testEnvSource = () => ({ APP_ENV: 'test', KEK_CURRENT_ID: 'k1', KEK_K1: Buffer.alloc(32, 7).toString('base64'), BLIND_INDEX_KEY: Buffer.alloc(32, 9).toString('base64') });

describe('settings that somebody pastes into the host', () => {
  it('a mistyped or empty key of an outside service does not stop the start, and only its name is reported', () => {
    const pasted = {
      ONESIGNAL_APP_ID: 'my onesignal app', ONESIGNAL_REST_API_KEY: '', VAPID_PUBLIC_KEY: 'short', PAYMOB_CARD_INTEGRATION_ID: 'card-4321',
      PAYMOB_SECRET_KEY: '  egy_sk_test_0123456789  ', PAYMENT_GATEWAY: ' Paymob ', API_PUBLIC_URL: 'smart.example',
    };
    const { values, unreadable } = cleanSettings(pasted);
    expect(unreadable.sort()).toEqual(['API_PUBLIC_URL', 'ONESIGNAL_APP_ID', 'PAYMOB_CARD_INTEGRATION_ID', 'VAPID_PUBLIC_KEY']);
    expect(values).toMatchObject({ PAYMOB_SECRET_KEY: 'egy_sk_test_0123456789', PAYMENT_GATEWAY: 'paymob' });
    const env = loadEnv({ ...testEnvSource(), ...pasted });
    expect(env.ONESIGNAL_APP_ID).toBeUndefined();
    expect(gatewayReadiness(env)).toMatchObject({ mode: 'incomplete', missing: expect.arrayContaining(['PAYMOB_CARD_INTEGRATION_ID']) });
  });

  it('an unknown payment company switches online payment off, not to the test company', () => {
    expect(loadEnv({ ...testEnvSource(), PAYMENT_GATEWAY: 'paymob live' }).PAYMENT_GATEWAY).toBe('off');
    expect(loadEnv(testEnvSource()).PAYMENT_GATEWAY).toBe('sandbox');
  });

  it('a wrong key of our own still stops the start', () => {
    expect(() => loadEnv({ ...testEnvSource(), KEK_K1: 'short' })).toThrow();
  });

  it('the health page names the version that Render runs', () => {
    expect(loadEnv({ ...testEnvSource(), RENDER_GIT_COMMIT: '0c3282147b0fae87' }).GIT_COMMIT).toBe('0c32821');
  });
});
