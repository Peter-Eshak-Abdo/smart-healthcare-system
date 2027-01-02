'use client';

import type { AppRole } from '@smarthealth/contracts';
import { useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { useCurrentRole } from '@/lib/auth/current-role';
import { isAppRole } from '@/lib/auth/roles';
import { roleManifest, roleTitle } from '@/lib/auth/role-title';
import { SIGNED_OUT } from '@/lib/auth/signed-out';

/** Only the name of the role, so that pages outside the portals know it after a reload too. */
const SLOT = 'sh-tab-role';
const GENERAL = { ico: '/favicon.ico', svg: '/icon.svg', touch: '/apple-touch-icon.png' };

function read(): AppRole | null {
  try {
    const saved = localStorage.getItem(SLOT);
    return isAppRole(saved) ? saved : null;
  } catch {
    return null;
  }
}
function save(role: AppRole | null): void {
  try {
    if (role) localStorage.setItem(SLOT, role);
    else localStorage.removeItem(SLOT);
  } catch {
    // Private window: the tab still follows the role until it is closed.
  }
}

function put(link: HTMLLinkElement, href: string): void {
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}

/** Changes the address of the links Next.js wrote and never adds or removes one, so that React still finds its own. */
export function paintTab(role: AppRole | null, locale: string, generalTitle: string): void {
  for (const link of document.head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) {
    const svg = link.type === 'image/svg+xml';
    put(link, role ? `/brand/roles/${role}.${svg ? 'svg' : 'png'}` : svg ? GENERAL.svg : GENERAL.ico);
  }
  for (const link of document.head.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]')) put(link, role ? `/brand/roles/${role}.png` : GENERAL.touch);
  for (const link of document.head.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]')) put(link, role ? roleManifest(role, locale) : `/manifest${locale === 'en' ? '-en' : ''}.webmanifest`);
  const title = role ? roleTitle(role, locale) : generalTitle;
  if (document.title !== title) document.title = title;
}

/** Keeps the tab, the home-screen icon and the install file with the person who is signed in, and general otherwise. */
export function RoleIconSync({ generalTitle }: { generalTitle: string }) {
  const locale = useLocale();
  const open = useCurrentRole();
  const [role, setRole] = useState<AppRole | null>(null);

  useEffect(() => {
    if (open) save(open);
    setRole(open ?? read());
  }, [open]);
  useEffect(() => {
    const out = () => {
      save(null);
      setRole(null);
    };
    // Signing in or out in another tab.
    const other = (e: StorageEvent) => e.key === SLOT && setRole(read());
    window.addEventListener(SIGNED_OUT, out);
    window.addEventListener('storage', other);
    return () => {
      window.removeEventListener(SIGNED_OUT, out);
      window.removeEventListener('storage', other);
    };
  }, []);
  useEffect(() => {
    const paint = () => paintTab(role, locale, generalTitle);
    paint();
    // Next.js writes the head of the next page after the navigation.
    const watch = new MutationObserver(paint);
    watch.observe(document.head, { childList: true });
    return () => watch.disconnect();
  }, [role, locale, generalTitle]);
  return null;
}
