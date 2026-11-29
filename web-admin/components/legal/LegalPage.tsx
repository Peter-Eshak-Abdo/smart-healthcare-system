import { ArrowRight, FileText, HeartPulse, Info, PhoneCall, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

type Doc = 'terms' | 'privacy';

/** Readable, bilingual legal page (terms of use / privacy policy) with a section index. */
export async function LegalPage({ doc, locale }: { doc: Doc; locale: string }) {
  const t = await getTranslations('legal');
  const tStatus = await getTranslations('statusPages');
  const prefix = locale === 'en' ? '/en' : '';
  const sections = t.raw(`${doc}.sections`) as Array<{ h: string; p: string }>;
  const other: Doc = doc === 'terms' ? 'privacy' : 'terms';
  const Icon = doc === 'terms' ? FileText : ShieldCheck;

  return (
    <main className="min-h-[100dvh] bg-background" data-testid={`legal-${doc}`}>
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-4">
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <HeartPulse className="h-4 w-4 text-primary" aria-hidden="true" />
            <span dir="ltr">SmartHealth</span>
          </span>
          <Link
            href={`${prefix}/register` as never}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ArrowRight className="h-3.5 w-3.5 ltr:rotate-180" aria-hidden="true" />
            {t('backToRegister')}
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-5 py-10">
        <div className="sh-pop-in flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t(`${doc}.title`)}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('updated')}</p>
          </div>
        </div>

        <p className="mt-6 text-lg leading-8 text-foreground">{t(`${doc}.intro`)}</p>

        <div className="mt-5 flex items-start gap-2 rounded-2xl border border-destructive/30 bg-danger-surface p-4 text-sm font-medium text-destructive">
          <PhoneCall className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {tStatus('emergency')}
        </div>

        <nav aria-label={t(`${doc}.title`)} className="mt-8 rounded-2xl border border-border bg-card p-4">
          <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.h}>
                <a href={`#s${i + 1}`} className="text-primary hover:underline">
                  {s.h}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-8 space-y-4">
          {sections.map((s, i) => (
            <section
              key={s.h}
              id={`s${i + 1}`}
              className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm"
            >
              <h2 className="text-lg font-semibold text-foreground">{s.h}</h2>
              <p className="mt-2 leading-8 text-muted-foreground">{s.p}</p>
            </section>
          ))}
        </div>

        <div className="mt-8 flex items-start gap-2 rounded-2xl bg-muted/70 p-4 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t('draftNote')}
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={`${prefix}/${other}` as never}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            {other === 'privacy' ? <ShieldCheck className="h-4 w-4" aria-hidden="true" /> : <FileText className="h-4 w-4" aria-hidden="true" />}
            {t(other === 'privacy' ? 'readPrivacy' : 'readTerms')}
          </Link>
          <Link
            href={`${prefix}/register` as never}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t('backToRegister')}
          </Link>
        </div>
      </div>
    </main>
  );
}
