import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { AppProviders } from '@/components/providers/AppProviders';
import { BRAND_DARK } from '@/lib/brand';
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

const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000';

const siteTitle = (locale: string): string => (locale === 'en' ? 'Smart Healthcare System' : 'نظام الرعاية الصحية الذكي');

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const en = (await params).locale === 'en';
  const title = siteTitle(en ? 'en' : 'ar');
  const description = en
    ? 'One medical record for patients, doctors, pharmacists and emergency teams.'
    : 'ملف طبي واحد للمريض والدكتور والصيدلي وفريق الطوارئ.';
  return {
    metadataBase: new URL(SITE),
    title,
    description,
    applicationName: 'SmartHealth',
    manifest: en ? '/manifest-en.webmanifest' : '/manifest.webmanifest',
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '32x32' },
        { url: '/icon.svg', type: 'image/svg+xml' },
      ],
      apple: '/apple-touch-icon.png',
    },
    appleWebApp: { capable: true, title: 'SmartHealth', statusBarStyle: 'black-translucent' },
    // Next writes only the newer name; older iPhones read this one.
    other: { 'apple-mobile-web-app-capable': 'yes' },
    openGraph: { type: 'website', siteName: 'SmartHealth', title, description, locale: en ? 'en_US' : 'ar_EG', images: [{ url: '/og.png', width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: BRAND_DARK,
};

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
          <AppProviders title={siteTitle(locale)}>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
