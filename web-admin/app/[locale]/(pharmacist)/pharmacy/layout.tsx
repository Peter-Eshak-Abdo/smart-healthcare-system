import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { requireRole } from '@/lib/auth/require-role';
import { roleMetadata } from '@/lib/auth/role-metadata';

export const generateMetadata = roleMetadata;

export default async function PharmacyLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const loc = locale === 'en' ? 'en' : 'ar';
  const me = await requireRole(['pharmacist', 'pharmacy_manager', 'pharmacy_staff'], loc);
  const tPh = await getTranslations('pharmacy');

  const subtitle = me.employment?.employer_name ?? me.practitioner?.facilities[0]?.name ?? tPh('selectFacility');

  return (
    <AppShell portal="pharmacy" role={me.role} permissions={me.permissions} userLabel={me.full_name} subtitle={subtitle}>
      {children}
    </AppShell>
  );
}
