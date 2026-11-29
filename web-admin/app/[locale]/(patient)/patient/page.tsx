import type { MeResponse } from '@smarthealth/contracts';
import { cookies } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { Smartphone } from 'lucide-react';
import { serverApiFetch } from '@/lib/api/server';

export default async function PatientHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const loc = locale === 'en' ? 'en' : 'ar';
  const t = await getTranslations('patient');
  // The layout already authorised this request; re-read /me for page data.
  const token = (await cookies()).get('sh_id_token')?.value ?? '';
  const me = await serverApiFetch<MeResponse>('/v1/me', token, loc);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-sm text-muted-foreground">{t('welcome')}</p>
        <h1 className="mt-1 text-2xl font-bold text-foreground" data-testid="patient-name">
          {me.full_name}
        </h1>
        {me.patient?.mrn ? (
          <p className="mt-3 text-sm text-foreground">
            {t('mrn')}:{' '}
            <bdi className="clinical-num font-mono font-semibold" data-testid="patient-mrn">
              {me.patient.mrn}
            </bdi>
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h2 className="text-base font-bold text-foreground">{t('accountCard')}</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">{t('email')}</dt>
            <dd className="font-medium text-foreground">
              <bdi dir="ltr">{me.email ?? '—'}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t('phone')}</dt>
            <dd className="font-medium text-foreground">
              <bdi dir="ltr" className="clinical-num">{me.phone ?? '—'}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t('status')}</dt>
            <dd className="font-medium text-success">{t('active')}</dd>
          </div>
        </dl>
      </section>

      <section className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-5 text-sm text-foreground">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <p>{t('mobileHint')}</p>
      </section>
    </div>
  );
}
