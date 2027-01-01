import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { requireRole } from '@/lib/auth/require-role';
import { roleMetadata } from '@/lib/auth/role-metadata';

export const generateMetadata = roleMetadata;

/** The secretary's desk. A notice about money opens /desk for the doctor too, who has the same pages elsewhere. */
export default async function DeskLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const loc = (await params).locale === 'en' ? 'en' : 'ar';
  const me = await requireRole(['secretary', 'doctor'], loc);
  if (me.role === 'doctor') redirect(`${loc === 'en' ? '/en' : ''}/doctor/payments` as never);
  return (
    <AppShell portal="desk" role={me.role} permissions={me.permissions} userLabel={me.full_name} subtitle={me.employment?.employer_name ?? me.full_name}>
      {children}
    </AppShell>
  );
}
