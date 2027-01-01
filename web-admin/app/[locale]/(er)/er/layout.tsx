import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { requireRole } from '@/lib/auth/require-role';
import { roleMetadata } from '@/lib/auth/role-metadata';

export const generateMetadata = roleMetadata;

export default async function ErLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const loc = locale === 'en' ? 'en' : 'ar';
  const me = await requireRole(['paramedic', 'doctor'], loc);
  const tEr = await getTranslations('er');

  return (
    <AppShell portal="er" role={me.role} userLabel={me.full_name} subtitle={tEr('title')}>
      {/* Sunlight console: pure white/black with #B00020 / #0040C1 accents (all text >= 7:1), readable in glare. */}
      <div
        data-theme="sunlight"
        data-testid="er-console"
        className="rounded-3xl border-4 border-destructive bg-background p-3 text-foreground sm:p-5"
      >
        {children}
      </div>
    </AppShell>
  );
}
