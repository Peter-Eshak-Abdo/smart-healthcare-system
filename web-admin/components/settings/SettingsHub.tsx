'use client';

import { AlertTriangle, Baby, CheckCircle2, CircleAlert, Download, HeartHandshake, RotateCcw, Stethoscope, Volume2 } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { Drawer } from '@/components/common/Drawer';
import { useInstall } from '@/components/pwa/InstallApp';
import { choosePreset, DEFAULTS, FONT_SCALE, FONT_STEPS, setPreferences, usePreferences, type Preset } from '@/lib/prefs/preferences';
import { cn } from '@/lib/utils';
import { useSpeech } from '@/lib/voice/speak';

const PRESET_ICON = { standard: Stethoscope, senior: HeartHandshake, junior: Baby } as const;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-border pt-4">
      <legend className="pe-3 text-sm font-bold text-foreground">{title}</legend>
      <div className="mt-2 space-y-3">{children}</div>
    </fieldset>
  );
}

/** Buttons of which exactly one is pressed. */
function Choice<T extends string>({ options, value, label, onPick, testId }: { options: readonly T[]; value: T; label: (o: T) => ReactNode; onPick: (o: T) => void; testId: string }) {
  return (
    <div className="flex flex-wrap gap-2" data-testid={testId}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          data-value={o}
          onClick={() => onPick(o)}
          className={cn('min-h-11 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors', o === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted')}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

function Switch({ label, on, onChange, testId }: { label: string; on: boolean; onChange: (on: boolean) => void; testId?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} data-testid={testId} onClick={() => onChange(!on)} className="flex min-h-12 w-full items-center justify-between gap-4 rounded-xl px-1 text-start text-sm font-medium text-foreground">
      <span>{label}</span>
      <span aria-hidden="true" className={cn('flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors', on ? 'justify-end border-primary bg-primary' : 'justify-start border-input bg-muted')}>
        <span className={cn('h-5 w-5 rounded-full', on ? 'bg-primary-foreground' : 'bg-muted-foreground')} />
      </span>
    </button>
  );
}

export function SettingsHub({ onClose }: { onClose: () => void }) {
  const t = useTranslations('settings');
  const locale = useLocale() === 'en' ? 'en' : 'ar';
  const p = usePreferences();
  const router = useRouter();
  const pathname = usePathname();
  const voice = useSpeech(locale);
  const { kind, install } = useInstall();

  const setLanguage = (next: 'ar' | 'en') => {
    const bare = pathname.replace(/^\/(ar|en)(?=\/|$)/, '') || '/';
    router.push(((next === 'en' ? `/en${bare === '/' ? '' : bare}` : bare) + window.location.search) as never);
  };

  return (
    <Drawer title={t('title')} closeLabel={t('close')} onClose={onClose} testId="settings-hub">
      <div className="space-y-5">
        <section>
          <h3 className="mb-2 text-sm font-bold">{t('presets.title')}</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(PRESET_ICON) as Preset[]).map((id) => {
              const Icon = PRESET_ICON[id];
              const on = p.preset === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  data-testid={`preset-${id}`}
                  onClick={() => choosePreset(id)}
                  className={cn('rounded-2xl border-2 p-3 text-start transition-colors', on ? 'border-primary bg-primary-subtle text-on-primary-subtle' : 'border-border bg-background hover:bg-muted')}
                >
                  <Icon className="mb-2 h-7 w-7" aria-hidden="true" />
                  <span className="block text-sm font-bold">{t(`presets.${id}.name`)}</span>
                  <span className="mt-0.5 block text-xs opacity-90">{t(`presets.${id}.about`)}</span>
                </button>
              );
            })}
          </div>
        </section>

        <Group title={t('font.title')}>
          <Choice testId="font-steps" options={FONT_STEPS} value={p.font} onPick={(font) => setPreferences({ font })} label={(o) => t(`font.${o}`)} />
          <p className="rounded-xl bg-muted p-3 font-semibold" style={{ fontSize: `${FONT_SCALE[p.font]}rem` }}>{t('font.sample')}</p>
        </Group>

        <Group title={t('theme.title')}>
          <Choice testId="themes" options={['dark', 'light', 'system', 'sunlight', 'emergency'] as const} value={p.theme} onPick={(theme) => setPreferences({ theme })} label={(o) => t(`theme.${o}`)} />
        </Group>

        <Group title={t('vision.title')}>
          <Choice testId="vision" options={['none', 'deuteranopia', 'protanopia', 'tritanopia'] as const} value={p.vision} onPick={(vision) => setPreferences({ vision })} label={(o) => t(`vision.${o}`)} />
          <div className="flex flex-wrap gap-2 text-sm font-bold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-surface px-3 py-1 text-success"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />{t('vision.ok')}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-surface px-3 py-1 text-warning"><AlertTriangle className="h-4 w-4" aria-hidden="true" />{t('vision.care')}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-surface px-3 py-1 text-destructive"><CircleAlert className="h-4 w-4" aria-hidden="true" />{t('vision.danger')}</span>
          </div>
        </Group>

        <Group title={t('motion.title')}>
          <Choice testId="motion" options={['full', 'subtle', 'reduced'] as const} value={p.motion} onPick={(motion) => setPreferences({ motion })} label={(o) => t(`motion.${o}`)} />
          <Switch testId="labels" label={t('labels')} on={p.labels} onChange={(labels) => setPreferences({ labels })} />
          <Switch testId="simple" label={t('simple')} on={p.simple} onChange={(simple) => setPreferences({ simple })} />
        </Group>

        <Group title={t('language.title')}>
          <Choice testId="languages" options={['ar', 'en'] as const} value={locale} onPick={setLanguage} label={(o) => t(`language.${o}`)} />
        </Group>

        <Group title={t('voice.title')}>
          {voice.supported ? (
            <>
              <Switch testId="auto-read" label={t('voice.auto')} on={p.voice.autoRead} onChange={(autoRead) => setPreferences({ voice: { autoRead } })} />
              <label className="block text-sm font-medium">
                {t('voice.rate')}
                <span className="mt-1 flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">{t('voice.slow')}</span>
                  <input type="range" min={0.5} max={1.5} step={0.05} value={p.voice.rate} onChange={(e) => setPreferences({ voice: { rate: Number(e.target.value) } })} className="h-11 flex-1 accent-primary" />
                  <span className="text-xs text-muted-foreground">{t('voice.fast')}</span>
                </span>
              </label>
              <button type="button" className={BTN_SECONDARY} onClick={() => voice.toggle(t('voice.sample'))}>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                {t('voice.test')}
              </button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t('voice.none')}</p>
          )}
        </Group>

        <Group title={t('notify.title')}>
          <Switch testId="notify-medicines" label={t('notify.medicines')} on={p.notify.medicines} onChange={(medicines) => setPreferences({ notify: { medicines } })} />
          <Switch testId="notify-appointments" label={t('notify.appointments')} on={p.notify.appointments} onChange={(appointments) => setPreferences({ notify: { appointments } })} />
          <Switch testId="notify-emergency" label={t('notify.emergency')} on={p.notify.emergency} onChange={(emergency) => setPreferences({ notify: { emergency } })} />
          <Switch testId="quiet" label={t('notify.quiet')} on={p.notify.quiet.on} onChange={(on) => setPreferences({ notify: { quiet: { on } } })} />
          {p.notify.quiet.on ? (
            <>
              <div className="flex gap-3">
                {(['from', 'to'] as const).map((edge) => (
                  <label key={edge} className="flex-1 text-sm font-medium">
                    {t(`notify.${edge}`)}
                    <input type="time" value={p.notify.quiet[edge]} onChange={(e) => setPreferences({ notify: { quiet: { [edge]: e.target.value } } })} className={`${FIELD} clinical-num mt-1`} />
                  </label>
                ))}
              </div>
              <p className="text-xs leading-6 text-muted-foreground">{t('notify.quietNote')}</p>
            </>
          ) : null}
        </Group>

        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {kind === 'prompt' ? (
            <button type="button" className={BTN_PRIMARY} onClick={() => void install()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('install')}
            </button>
          ) : null}
          <button type="button" data-testid="settings-reset" className={BTN_SECONDARY} onClick={() => setPreferences(DEFAULTS)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('reset')}
          </button>
          <p className="w-full text-xs text-muted-foreground">{t('saved')}</p>
        </div>
      </div>
    </Drawer>
  );
}
