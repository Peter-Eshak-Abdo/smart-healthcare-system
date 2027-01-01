import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { AppProviders } from '@/components/providers/AppProviders';
import { PREFS_BOOT } from '@/lib/prefs/boot';
import { routing } from '@/i18n/routing';
import { Cairo, IBM_Plex_Sans_Arabic, Inter, JetBrains_Mono } from 'next/font/google';
import '../globals.css';

// Self-hosted at build time (served from our own origin, so the strict CSP stays intact and no
// browser ever talks to Google Fonts). `subsets` and `preload` only say what the page asks for at once: the other
// files of a family are still there and load when a letter needs them.
const cairo = Cairo({ subsets: ['arabic'], weight: ['600', '700', '800'], variable: '--font-cairo', display: 'swap' });
const plex = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600', '700'], variable: '--font-plex', display: 'swap' });
const inter = Inter({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--font-inter', display: 'swap', preload: false });
const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-mono-jb', display: 'swap', preload: false });

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as 'ar' | 'en')) {
    notFound();
  }
  const messages = await getMessages();
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <html
      lang={locale}
      dir={dir}
      data-theme="dark"
      suppressHydrationWarning
      className={`${cairo.variable} ${plex.variable} ${inter.variable} ${mono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT }} />
      </head>
      <body>
        <NextIntlClientProvider messages={messages}>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
