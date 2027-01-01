'use client';

import type { AppRole } from '@smarthealth/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Globe, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { PageTools } from '@/components/shell/PageTools';
import { PreferencesSync } from '@/components/settings/PreferencesSync';
import { IdleLock } from '@/components/shell/IdleLock';
import { LogoMark } from '@/components/brand/Logo';
import { navFor, type PortalKind } from '@/components/shell/nav';
import { NetworkPill } from '@/components/net/NetworkBanner';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { setCurrentRole } from '@/lib/auth/current-role';
import { signOutFirebaseBrowser } from '@/lib/firebase/client';
import { usePreferences } from '@/lib/prefs/preferences';
import { useRxBuilderStore } from '@/stores/rx-builder.store';

export function AppShell({
  portal,
  role,
  permissions = [],
  userLabel,
  subtitle,
  children,
}: {
  portal: PortalKind;
  /** A portal can serve several roles: a pharmacy has a manager, pharmacists and staff. */
  role: AppRole;
  permissions?: readonly string[];
  userLabel: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const locale = useLocale() as 'ar' | 'en';
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearDrafts = useRxBuilderStore((s) => s.clearAllDrafts);
  const { theme } = usePreferences();

  const tApp = useTranslations('app');
  const tCommon = useTranslations('nav.common');
  const tAuth = useTranslations('auth');
  const tDoc = useTranslations('doctor');
  const tNav = useTranslations('nav');

  const timeoutMs = portal === 'admin' ? 10 * 60_000 : 15 * 60_000;
  const warnBeforeMs = 60_000;
  const [warnSeconds, setWarnSeconds] = useState<number | null>(null);
  const [lastActivity, setLastActivity] = useState<number>(() => Date.now());
  // After the idle window the console is blurred and asks for re-auth; it is NOT unmounted, so unsaved drafts survive.
  const [locked, setLocked] = useState(false);

  const handleLogout = useCallback(async () => {
    await signOutFirebaseBrowser();
    queryClient.clear();
    clearDrafts();
    sessionStorage.removeItem('sh:cart');
    router.replace((locale === 'ar' ? '/login' : '/en/login') as never);
    router.refresh();
  }, [clearDrafts, locale, queryClient, router]);

  useEffect(() => {
    if (portal === 'er' || locked) return;
    const bump = () => {
      setLastActivity(Date.now());
      setWarnSeconds(null);
    };
    const events = ['pointerdown', 'keydown'] as const;
    for (const ev of events) {
      window.addEventListener(ev, bump, { passive: true });
    }
    const timer = window.setInterval(() => {
      const remaining = timeoutMs - (Date.now() - lastActivity);
      if (remaining <= 0) {
        setWarnSeconds(null);
        setLocked(true);
      } else if (remaining <= warnBeforeMs) {
        setWarnSeconds(Math.ceil(remaining / 1000));
      }
    }, 1000);
    return () => {
      for (const ev of events) window.removeEventListener(ev, bump);
      window.clearInterval(timer);
    };
  }, [lastActivity, locked, portal, timeoutMs]);

  const toggleLocale = () => {
    const nextLocale = locale === 'ar' ? 'en' : 'ar';
    const stripped = pathname.replace(/^\/(ar|en)/, '') || '/';
    const target = nextLocale === 'ar' ? stripped : `/en${stripped === '/' ? '' : stripped}`;
    router.push(target as never);
  };

  const prefix = locale === 'ar' ? '' : '/en';
  const navItems = navFor(portal, role, permissions).map((i) => {
    const Icon = i.icon;
    return { href: `${prefix}${i.path}`, label: tNav(i.label as never), icon: <Icon className="h-4 w-4" aria-hidden="true" /> };
  });
  useEffect(() => {
    setCurrentRole(role, permissions);
    return () => setCurrentRole(null);
  }, [role, permissions.join()]);

  // Longest matching nav href wins, so /doctor/patients/123 highlights "Patients", not "Dashboard".
  const currentNav = [...navItems]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));

  return (
    <>
    <PreferencesSync />
    <div id="app-shell-content" data-portal={portal} data-role={role} className="min-h-screen bg-background text-foreground flex flex-col">
      <div className="flex flex-1">
        <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e border-border p-4 sh-glass md:flex">
          <div className="mb-6 flex items-center gap-2 px-2">
            <LogoMark variant={portal === 'er' || theme === 'emergency' ? 'emergency' : theme === 'light' || theme === 'sunlight' ? 'light' : 'dark'} size={36} className="shrink-0" role={role} />
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-foreground">{tApp('name')}</p>
              <p className="truncate text-xs text-muted-foreground">{subtitle ?? portal.toUpperCase()}</p>
            </div>
          </div>

          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto" aria-label={portal}>
            {navItems.map((item) => {
              const active = currentNav?.href === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href as never}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 border-t border-border pt-4">
            <p className="truncate px-2 text-xs font-medium text-foreground">{userLabel}</p>
            <button
              type="button"
              onClick={() => void handleLogout()}
              data-testid="logout-button"
              className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm font-medium text-destructive hover:bg-danger-surface"
            >
              <LogOut className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              <span>{tCommon('logout')}</span>
            </button>
          </div>
        </aside>

        <div className="flex flex-1 flex-col min-w-0">
          <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border sh-glass px-4 md:px-6">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-foreground md:hidden">
                <LogoMark size={28} role={role} variant={theme === 'light' || theme === 'sunlight' ? 'light' : theme === 'emergency' ? 'emergency' : 'dark'} />
                <span className="max-[22rem]:hidden">{tApp('name')}</span>
              </span>
              <span className="hidden text-sm text-muted-foreground md:inline">
                {portal === 'doctor' ? tDoc('welcome') : subtitle ?? tApp('tagline')}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <NetworkPill />
              <NotificationBell />
              <PageTools placement="header" />

              <button
                type="button"
                onClick={toggleLocale}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tCommon('language')}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label={tCommon('logout')}
                data-testid="logout-button-mobile"
                className="inline-flex items-center rounded-xl border border-border bg-card p-2 text-destructive hover:bg-danger-surface md:hidden"
              >
                <LogOut className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </header>

          <main className="sh-portal-glow sh-lattice flex-1 p-4 pb-28 md:p-6 md:pb-6">
            {currentNav && portal !== 'er' ? (
              <div
                data-testid="portal-hero"
                className="sh-portal-hero no-print mb-5 flex items-center gap-3 rounded-2xl px-4 py-3"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card/80 text-[color:var(--portal-a)] shadow-sm">
                  {currentNav.icon}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-extrabold text-foreground">{currentNav.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{subtitle ?? tApp('tagline')}</p>
                </div>
              </div>
            ) : null}
            {children}
          </main>

          <nav
            aria-label={portal}
            className="no-print sh-glass fixed inset-x-3 bottom-3 z-40 flex items-stretch gap-1 overflow-x-auto rounded-2xl p-1 shadow-xl [scrollbar-width:none] md:hidden"
          >
            {/* Every destination stays reachable (the patient portal has fourteen); the strip scrolls instead of dropping items. */}
            {navItems.map((item) => {
              const active = currentNav?.href === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href as never}
                  aria-current={active ? 'page' : undefined}
                  ref={(el) => {
                    if (active) el?.scrollIntoView({ inline: 'center', block: 'nearest' });
                  }}
                  className={`flex min-h-12 min-w-[4.6rem] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold ${
                    active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {item.icon}
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {warnSeconds !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4"
        >
          <div className="w-full max-w-md sh-glass rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold text-foreground">{tAuth('sessionExpiringTitle')}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {tAuth('sessionExpiringBody', { seconds: warnSeconds })}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground"
              >
                {tCommon('logout')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLastActivity(Date.now());
                  setWarnSeconds(null);
                }}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                {tAuth('staySignedIn')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
    <IdleLock
      locked={locked}
      arabic={locale === 'ar'}
      onUnlock={() => {
        setLastActivity(Date.now());
        setWarnSeconds(null);
        setLocked(false);
      }}
      onSignOut={() => void handleLogout()}
    />
    </>
  );
}
