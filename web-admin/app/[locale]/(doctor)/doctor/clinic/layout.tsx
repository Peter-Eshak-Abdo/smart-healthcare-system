'use client';

import type { ReactNode } from 'react';
import { SubNav } from '@/components/care/ui';
import { defineText, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  { label: 'أقسام العيادة', days: 'الحجوزات والمواعيد', queue: 'الدور', leaves: 'الإجازات', team: 'السكرتارية', settings: 'إعدادات العيادة' },
  { label: 'Parts of the clinic', days: 'Bookings and hours', queue: 'Queue', leaves: 'Days off', team: 'Secretaries', settings: 'Clinic settings' },
);

export default function ClinicLayout({ children }: { children: ReactNode }) {
  const t = useText(TEXT);
  return (
    <>
      <SubNav label={t.label} items={[{ path: '/doctor/clinic', label: t.days }, { path: '/doctor/clinic/queue', label: t.queue }, { path: '/doctor/clinic/leaves', label: t.leaves }, { path: '/doctor/clinic/team', label: t.team }, { path: '/doctor/clinic/settings', label: t.settings }]} />
      {children}
    </>
  );
}
