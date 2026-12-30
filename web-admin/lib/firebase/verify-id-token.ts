import { createRemoteJWKSet, decodeJwt, errors, jwtVerify } from 'jose';
import { cleanEnv } from '@/lib/env';

/**
 * Checks a Firebase ID token without the Admin SDK: the web server only has to know that Google
 * signed the token for this project. The Admin SDK needed the service-account key here, and it
 * loads `jose` with require(), which crashed every /api/auth/session call on Vercel.
 *
 * Revocation is not checked here. The API does that on every call, including the /v1/me call that
 * follows each sign-in and each portal page.
 */
const KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const googleKeys = createRemoteJWKSet(new URL(KEYS_URL), { timeoutDuration: 5_000 });

export type TokenVerdict = 'valid' | 'invalid' | 'unavailable';

function projectId(): string {
  return cleanEnv(process.env.FIREBASE_PROJECT_ID) || cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
}

export async function checkIdToken(
  token: string,
  keys: Parameters<typeof jwtVerify>[1] = googleKeys as never,
): Promise<TokenVerdict> {
  const project = projectId();
  if (!project) return 'unavailable';
  const expected = { issuer: `https://securetoken.google.com/${project}`, audience: project };

  // The Auth emulator issues unsigned tokens. Never on a deployed site.
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST && !process.env.VERCEL) {
    try {
      const claims = decodeJwt(token);
      const live = claims.iss === expected.issuer && claims.aud === expected.audience;
      return live && (claims.exp ?? 0) * 1000 > Date.now() ? 'valid' : 'invalid';
    } catch {
      return 'invalid';
    }
  }

  try {
    const { payload } = await jwtVerify(token, keys as never, {
      ...expected,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp', 'iat'],
      clockTolerance: 5,
    });
    return payload.sub ? 'valid' : 'invalid';
  } catch (err) {
    // An unknown key id is a forged or very old token. Failing to reach Google is not the user's fault.
    const tokenProblem = err instanceof errors.JOSEError && !(err instanceof errors.JWKSTimeout) && err.code !== 'ERR_JOSE_GENERIC';
    return tokenProblem ? 'invalid' : 'unavailable';
  }
}
