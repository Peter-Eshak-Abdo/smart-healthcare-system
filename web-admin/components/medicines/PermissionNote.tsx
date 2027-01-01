'use client';

import { BellOff, BellRing } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { BTN_PRIMARY } from '@/components/common/controls';
import { linkPush, pushState } from '@/lib/notifications/push';

type Permission = 'default' | 'granted' | 'denied' | 'unsupported';
const permission = (): Permission => ('Notification' in window ? Notification.permission : 'unsupported');

/** Asks only after a press, and says in plain words what to do when the browser has them blocked. */
export function PermissionNote() {
  const t = useTranslations('patientPortal.medicines.alert');
  const [state, setState] = useState<Permission | null>(null);
  useEffect(() => setState(permission()), []);
  if (state === null || state === 'granted') return null;
  const allow = async () => {
    await Notification.requestPermission();
    setState(permission());
    if (pushState() === 'on') await linkPush({ ask: false }).catch(() => undefined);
  };
  return (
    <div data-testid="notification-permission" data-state={state} className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm text-foreground">
      {state === 'default' ? <BellRing className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" /> : <BellOff className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />}
      <p className="min-w-0 flex-1 basis-60 leading-7">{t(state === 'default' ? 'allow' : state === 'denied' ? 'blocked' : 'unsupported')}</p>
      {state === 'default' ? <button type="button" data-testid="allow-notifications" className={BTN_PRIMARY} onClick={() => void allow()}>{t('allowButton')}</button> : null}
    </div>
  );
}
