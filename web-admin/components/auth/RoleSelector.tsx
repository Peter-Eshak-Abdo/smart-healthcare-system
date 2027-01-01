'use client';

import type { AppRole } from '@smarthealth/contracts';
import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { PORTALS } from '@/lib/auth/roles';
import { cn } from '@/lib/utils';
import { ROLE_ICON, ROLE_LIGHT } from './MedicalScene';

/** Prepares the screen and the page after sign-in. It never decides what the account may open. */
export function RoleSelector({ role, onPick }: { role: AppRole; onPick: (role: AppRole) => void }) {
  const t = useTranslations('auth');
  return (
    <fieldset data-testid="role-selector">
      <legend className="mb-2 text-sm font-semibold text-foreground">{t('chooseRole')}</legend>
      <div className="grid grid-cols-5 gap-1.5">
        {PORTALS.map(({ role: r }) => {
          const Icon = ROLE_ICON[r];
          const on = r === role;
          return (
            <button
              key={r}
              type="button"
              aria-pressed={on}
              data-role={r}
              onClick={() => onPick(r)}
              style={{ '--light': ROLE_LIGHT[r] } as CSSProperties}
              className={cn('sh-role flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border px-1 text-[0.7rem] font-bold leading-tight transition-all', on ? 'sh-role-on' : 'border-border bg-card text-muted-foreground hover:text-foreground')}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full break-words text-center">{t(`roles.${r}`)}</span>
            </button>
          );
        })}
      </div>
      <p className="sh-detail mt-1.5 text-xs text-muted-foreground">{t('roleHint')}</p>
    </fieldset>
  );
}
