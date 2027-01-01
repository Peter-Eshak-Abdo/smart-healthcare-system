'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type InputHTMLAttributes, type Ref } from 'react';
import { cn } from '@/lib/utils';

/** A password box with an eye. The text always reads like an English word; the eye sits at the end of the page's direction. */
export function PasswordField({ className, error, ...input }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { id: string; error?: string | null; ref?: Ref<HTMLInputElement> }) {
  const t = useTranslations('auth');
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  const note = error ?? (caps ? t('capsLock') : null);
  return (
    <div>
      <div className="relative">
        <input
          {...input}
          type={shown ? 'text' : 'password'}
          dir="ltr"
          spellCheck={false}
          autoCapitalize="none"
          aria-invalid={Boolean(error)}
          aria-describedby={note ? `${input.id}-note` : undefined}
          onKeyUp={(e) => setCaps(e.getModifierState?.('CapsLock') ?? false)}
          className={cn('min-h-12 w-full sh-field sh-field-focus px-14 font-mono text-sm text-foreground placeholder:text-muted-foreground', className)}
        />
        <button
          type="button"
          data-testid={`${input.id}-eye`}
          aria-label={shown ? t('hidePassword') : t('showPassword')}
          aria-pressed={shown}
          aria-controls={input.id}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 end-0 flex min-w-12 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      {note ? <p id={`${input.id}-note`} role={error ? 'alert' : 'status'} className={cn('mt-1 text-xs font-semibold', error ? 'text-destructive' : 'text-warning')}>{note}</p> : null}
    </div>
  );
}
