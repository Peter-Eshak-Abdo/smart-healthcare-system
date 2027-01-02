'use client';

import type { LucideIcon } from 'lucide-react';
import { CalendarPlus, CalendarDays, ClipboardList, FileText, HeartPulse, IdCard, KeyRound, MessageCircleHeart, PhoneCall, Pill, QrCode, ScanLine, Server, ShieldAlert, Users } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

const ACTIONS = {
  book: ['/patient/appointments', CalendarPlus],
  medicines: ['/patient/medicines', Pill],
  ask: ['/patient/assistant', MessageCircleHeart],
  health: ['/patient/health', HeartPulse],
  pickup: ['/patient/prescriptions', QrCode],
  scan: ['/patient/scanner', ScanLine],
  offline: ['/emergency-card', IdCard],
  redeem: ['/doctor/access/redeem', KeyRound],
  clinic: ['/doctor/clinic', CalendarDays],
  patients: ['/doctor/patients', Users],
  prescriptions: ['/doctor/prescriptions', FileText],
  history: ['/pharmacy/history', ClipboardList],
  users: ['/admin/users', Users],
  audit: ['/admin/audit', FileText],
  review: ['/admin/emergency-review', ShieldAlert],
  system: ['/admin/system', Server],
  call: ['tel:123', PhoneCall],
} as const satisfies Record<string, readonly [string, LucideIcon]>;
export type QuickAction = keyof typeof ACTIONS;

const TILE = 'sh-tilt sh-bento-enter flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card p-3 text-center text-xs font-bold text-foreground';

/** Big tiles for the few things people come for. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const t = useTranslations('home.actions');
  const prefix = useLocale() === 'en' ? '/en' : '';
  return (
    <nav aria-label={t('title')} data-guide="quick" data-testid="quick-actions" className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-3">
      {actions.map((id, i) => {
        const [href, Icon] = ACTIONS[id];
        const inside = (
          <>
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${id === 'call' ? 'bg-danger-surface text-destructive' : 'bg-primary-subtle text-on-primary-subtle'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
            {t(id)}
          </>
        );
        const style = { animationDelay: `${i * 45}ms` };
        // The card opens as a whole page: that works the same with and without a connection.
        return href.startsWith('tel:') || id === 'offline' ? (
          <a key={id} href={href.startsWith('tel:') ? href : `${prefix}${href}`} data-testid={`quick-${id}`} className={TILE} style={style}>{inside}</a>
        ) : (
          <Link key={id} href={`${prefix}${href}` as never} className={TILE} style={style}>{inside}</Link>
        );
      })}
    </nav>
  );
}

/** A short numbered strip: the safe order of work at the counter and on the street. */
export function SafeSteps({ of }: { of: 'pharmacy' | 'er' }) {
  const t = useTranslations(`home.${of}`);
  return (
    <section data-testid="safe-steps" className="sh-detail sh-glass rounded-2xl p-4">
      <h2 className="mb-3 text-sm font-bold text-foreground">{t('title')}</h2>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {(['s1', 's2', 's3', 's4'] as const).map((s, i) => (
          <li key={s} className="sh-bento-enter flex items-start gap-2 text-xs leading-6 text-foreground" style={{ animationDelay: `${i * 70}ms` }}>
            <span className="clinical-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
            {t(s)}
          </li>
        ))}
      </ol>
    </section>
  );
}
