import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { WidgetBoundary } from '@/components/common/WidgetBoundary';
import { ReminderAlerts } from '@/components/medicines/ReminderAlerts';
import { CardKeeper } from '@/components/offline/CardKeeper';
import { StepUpProvider } from '@/components/patient/StepUpProvider';
import { AppShell } from '@/components/shell/AppShell';
import { requireRole } from '@/lib/auth/require-role';
import { roleMetadata } from '@/lib/auth/role-metadata';

export const generateMetadata = roleMetadata;

export default async function PatientLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const loc = locale === 'en' ? 'en' : 'ar';
  const me = await requireRole('patient', loc);
  const t = await getTranslations('patient');

  return (
    <AppShell portal="patient" role={me.role} userLabel={me.full_name} subtitle={t('title')}>
      <StepUpProvider>{children}</StepUpProvider>
      <WidgetBoundary fallback={null}>
        <ReminderAlerts />
        <CardKeeper />
      </WidgetBoundary>
    </AppShell>
  );
}
