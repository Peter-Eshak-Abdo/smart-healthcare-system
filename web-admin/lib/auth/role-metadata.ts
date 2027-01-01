import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { isAppRole, ROLE_COOKIE } from './roles';

/**
 * The browser tab shows the emblem with the sign of the person's role inside a portal. Outside (and so after signing
 * out) the pages use the plain emblem of app/[locale]/layout.tsx again.
 */
export async function roleMetadata(): Promise<Metadata> {
  const role = (await cookies()).get(ROLE_COOKIE)?.value;
  if (!isAppRole(role)) return {};
  return { icons: { icon: [{ url: `/brand/roles/${role}.svg`, type: 'image/svg+xml' }], apple: `/brand/roles/${role}.png` } };
}
