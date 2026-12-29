'use client';

import type { AppointmentStatus } from '@smarthealth/contracts';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const TONE: Record<AppointmentStatus, string> = {
  booked: 'bg-primary/12 text-primary',
  checked_in: 'bg-warning/15 text-warning',
  in_consultation: 'bg-success/15 text-success',
  completed: 'bg-muted text-muted-foreground',
  cancelled: 'bg-destructive/12 text-destructive',
  no_show: 'bg-destructive/12 text-destructive',
};

export function StatusChip({ status }: { status: AppointmentStatus }) {
  const t = useTranslations('patientPortal.appointments.status');
  return (
    <span data-testid="appointment-status" data-status={status} className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', TONE[status])}>
      {t(status)}
    </span>
  );
}
