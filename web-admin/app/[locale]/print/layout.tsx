import type { ReactNode } from 'react';
import { requireRole } from '@/lib/auth/require-role';

export default async function PrintLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requireRole(['doctor', 'secretary', 'pharmacist', 'pharmacy_manager', 'pharmacy_staff', 'patient', 'admin'], locale === 'en' ? 'en' : 'ar');
  return <>{children}</>;
}
