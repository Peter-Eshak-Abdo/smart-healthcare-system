import createNextIntlPlugin from 'next-intl/plugin';
import type { NextConfig } from 'next';
import { API_BASE_URL, AUTH_EMULATOR_HOST, GOOGLE_MAPS_KEY } from './lib/env';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

// Local demo / E2E only: allow the browser to reach the Firebase Auth emulator.
const authEmulatorOrigin = AUTH_EMULATOR_HOST ? `http://${AUTH_EMULATOR_HOST}` : '';

// Maps: pictures of OpenStreetMap always, Google's own addresses only when a key is set.
const OSM = 'https://tile.openstreetmap.org';
const GOOGLE = GOOGLE_MAPS_KEY ? ' https://maps.googleapis.com https://maps.gstatic.com' : '';

// Used only when the server has keys of OneSignal; its worker (public/push/onesignal) loads from here too.
const ONESIGNAL_CDN = 'https://cdn.onesignal.com';

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''} https://apis.google.com ${ONESIGNAL_CDN}${GOOGLE}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${OSM}${GOOGLE}`,
  "font-src 'self' https: data:",
  `connect-src 'self' ${authEmulatorOrigin} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com https://nominatim.openstreetmap.org https://api.onesignal.com https://onesignal.com${GOOGLE}`.replace(/\s+/g, ' '),
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
  "frame-ancestors 'none'",
  "media-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  output: 'standalone',
  typedRoutes: true,
  poweredByHeader: false,
  // Names the offline copy of the site (public/sw.js): a new version replaces the old copy.
  env: { NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now())).slice(0, 12) },
  async rewrites() {
    // The browser only talks to this site; see BROWSER_API_BASE in lib/env.ts.
    return [
      { source: '/v1/:path*', destination: `${API_BASE_URL}/v1/:path*` },
      // For till programs of pharmacies; see docs/pharmacy_integration_api.md.
      { source: '/api/integrations/:path*', destination: `${API_BASE_URL}/api/integrations/:path*` },
    ];
  },
  async headers() {
    return [
      {
        // The browser must notice a new worker at once.
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }, { key: 'Service-Worker-Allowed', value: '/' }],
      },
      {
        source: '/guides/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspDirectives },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(self)',
          },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
        ],
      },
      {
        source: '/:locale/(patient|doctor|desk|pharmacy|er|admin|print)/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, private' },
          { key: 'Pragma', value: 'no-cache' },
        ],
      },
      {
        source: '/(patient|doctor|desk|pharmacy|er|admin|print|profile)/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, private' },
          { key: 'Pragma', value: 'no-cache' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
