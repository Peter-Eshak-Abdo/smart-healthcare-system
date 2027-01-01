'use client';

import type { AppRole } from '@smarthealth/contracts';
import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ROLE_ICON } from './MedicalScene';

/** Made-up people of this demo installation; the same list is public in info.md and AGENTS.md. */
export const DEMO: ReadonlyArray<{ role: AppRole; email: string }> = [
  { role: 'patient', email: 'mona.patient@smarthealth.eg' },
  { role: 'doctor', email: 'karim.doctor@smarthealth.eg' },
  { role: 'secretary', email: 'noha.secretary@smarthealth.eg' },
  { role: 'pharmacist', email: 'khaled.pharmacist@smarthealth.eg' },
  { role: 'pharmacy_manager', email: 'hany.manager@smarthealth.eg' },
  { role: 'pharmacy_staff', email: 'mai.staff@smarthealth.eg' },
  { role: 'paramedic', email: 'tarek.paramedic@smarthealth.eg' },
  { role: 'admin', email: 'admin@smarthealth.eg' },
];
const DEMO_PASSWORD = 'SmartHealth@2026!';

export function DemoAccounts({ onUse }: { onUse: (role: AppRole, email: string, password: string) => void }) {
  const t = useTranslations('auth');
  return (
    <details data-testid="demo-accounts" className="group rounded-2xl border border-dashed border-border px-4 py-1 text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-muted-foreground hover:text-foreground">
        <FlaskConical className="h-4 w-4" aria-hidden="true" />
        {t('demo')}
      </summary>
      <p className="text-xs text-muted-foreground">{t('demoNote')}</p>
      <div className="flex flex-wrap gap-2 py-3">
        {DEMO.map(({ role, email }) => {
          const Icon = ROLE_ICON[role];
          const name = t(`roles.${role}`);
          return (
            <button key={role} type="button" data-testid={`demo-${role}`} aria-label={t('demoUse', { role: name })} onClick={() => onUse(role, email, DEMO_PASSWORD)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground hover:bg-muted">
              <Icon className="h-4 w-4" aria-hidden="true" />
              {name}
            </button>
          );
        })}
      </div>
    </details>
  );
}
