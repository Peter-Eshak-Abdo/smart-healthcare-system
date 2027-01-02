import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { isAppRole, ROLE_COOKIE } from './roles';
import { roleManifest, roleTitle } from './role-title';

/**
 * The browser tab shows the emblem and the name of the person's role from the first byte inside a portal. On the other
 * pages, and after a sign-in or sign-out without a new page, `RoleIconSync` does the same in the browser.
 */
export async function roleMetadata(): Promise<Metadata> {
  const role = (await cookies()).get(ROLE_COOKIE)?.value;
  if (!isAppRole(role)) return {};
  const locale = await getLocale();
  return {
    title: roleTitle(role, locale),
    manifest: roleManifest(role, locale),
    icons: { icon: [{ url: `/brand/roles/${role}.svg`, type: 'image/svg+xml' }], apple: `/brand/roles/${role}.png` },
  };
}
