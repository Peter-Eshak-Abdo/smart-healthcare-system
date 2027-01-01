'use client';

import { LogIn } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { statusSecondaryBtn } from '@/components/common/StatusScreen';
import { Beat } from '@/components/skeletons/HoloSkeleton';
import { signOutFirebaseBrowser } from '@/lib/firebase/client';

/** Signs out first; otherwise the sign-in page would bring the same account straight back. */
export function SwitchAccount() {
  const t = useTranslations('notAuth');
  const login = useLocale() === 'en' ? '/en/login' : '/login';
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      data-testid="switch-account"
      disabled={busy}
      className={statusSecondaryBtn}
      onClick={() => {
        setBusy(true);
        void signOutFirebaseBrowser().finally(() => window.location.assign(login));
      }}
    >
      {busy ? <Beat /> : <LogIn className="h-4 w-4" aria-hidden="true" />}
      {t('switch')}
    </button>
  );
}
