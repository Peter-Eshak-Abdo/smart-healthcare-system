'use client';

import type { PatientTimelineResponseSchema, TimelineVisit } from '@smarthealth/contracts';
import { GitCompareArrows, History, Pill, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import type { z } from 'zod';
import { Chip, Tabs, type Tone } from '@/components/care/ui';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { useGet } from '@/lib/api/hooks';
import { cairoFormat } from '@/lib/cairo';
import { defineText, useLang, useText } from '@/lib/i18n/text';

const TEXT = defineText(
  {
    title: 'زيارات المريض', views: 'السجلات', mine: 'سجل المريض عندي', all: 'السجل الطبي الشامل', none: 'مفيش زيارات هنا', compare: 'من آخر زيارتين عندك', days: 'يوم بينهم', newDx: 'تشخيص جديد', goneDx: 'مبقاش موجود', started: 'دوا بدأ', stopped: 'دوا وقف', same: 'مفيش فرق بين آخر زيارتين.',
    others: 'أدوية شغال عليها من دكاترة تانيين', otherNote: 'راجعها قبل ما تكتب دوا جديد. الفحص التلقائي بيحسبها معاه.', until: 'لحد', forDays: 'يوم', you: 'عندك',
  },
  {
    title: 'Visits of this patient', views: 'Records', mine: 'My clinic history', all: 'Full medical record', none: 'No visits here', compare: 'Between the last two visits with you', days: 'days between', newDx: 'New diagnosis', goneDx: 'No longer listed', started: 'Medicine started', stopped: 'Medicine stopped', same: 'Nothing changed between the last two visits.',
    others: 'Current medicines from other doctors', otherNote: 'Look at them before you prescribe. The automatic check includes them too.', until: 'until', forDays: 'days', you: 'with you',
  },
);

function Visit({ v, showDoctor }: { v: TimelineVisit; showDoctor: boolean }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  return (
    <li data-testid="visit" data-mine={v.mine} className="relative space-y-2 pb-5 ps-5">
      <span className={`absolute -start-[0.45rem] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-card ${v.mine ? 'bg-primary' : 'bg-ai'}`} aria-hidden="true" />
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">{cairoFormat(locale).day(v.at)}{showDoctor ? <Chip tone={v.mine ? 'info' : 'quiet'}><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />{v.mine ? t.you : v.doctor_name}</Chip> : null}</p>
      {v.diagnoses.length ? <div className="flex flex-wrap gap-1.5">{v.diagnoses.map((d) => <Chip key={d}>{d}</Chip>)}</div> : null}
      {v.summary ? <p className="text-sm leading-relaxed text-muted-foreground">{v.summary}</p> : null}
      {v.medicines.length ? <ul className="space-y-1 text-sm">{v.medicines.map((m, i) => <li key={i} className="flex items-start gap-2"><Pill className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span><bdi className="font-semibold">{m.name}</bdi> <span className="text-muted-foreground"><bdi>{m.dose}</bdi> · <span className="clinical-num">{m.days}</span> {t.forDays}</span></span></li>)}</ul> : null}
    </li>
  );
}

export function PatientTimeline({ patientId }: { patientId: string }) {
  const t = useText(TEXT);
  const { locale } = useLang();
  const fmt = cairoFormat(locale);
  const [view, setView] = useState<'mine' | 'all'>('mine');
  const q = useGet<z.infer<typeof PatientTimelineResponseSchema>>(`/v1/doctor/patients/${patientId}/timeline`);
  const d = q.data;
  const c = d?.comparison;
  const changes = c ? ([['newDx', 'warn', c.new_diagnoses], ['goneDx', 'good', c.gone_diagnoses], ['started', 'info', c.started_medicines], ['stopped', 'quiet', c.stopped_medicines]] as Array<['newDx' | 'goneDx' | 'started' | 'stopped', Tone, string[]]>).filter(([, , x]) => x.length) : [];
  return (
    <Section icon={History} title={t.title} testId="patient-timeline">
      <div className="space-y-4">
        <Tabs label={t.views} value={view} onChange={setView} items={[{ id: 'mine', label: t.mine, count: d?.mine.length }, { id: 'all', label: t.all, count: d?.all.length }]} />
        {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
        {q.isLoading ? <SkeletonRows shape="timeline" /> : null}
        {d && view === 'mine' && c ? (
          <div data-testid="comparison" className="rounded-2xl border border-primary/35 bg-primary/10 p-4">
            <p className="mb-2 flex flex-wrap items-center gap-2 text-sm font-bold text-foreground"><GitCompareArrows className="h-4 w-4 text-primary" aria-hidden="true" />{t.compare} <span className="clinical-num font-normal text-muted-foreground">({c.days_between} {t.days})</span></p>
            {changes.length === 0 ? <p className="text-sm text-muted-foreground">{t.same}</p> : null}
            {changes.map(([key, tone, list]) => <p key={key} className="flex flex-wrap items-center gap-1.5 py-1 text-sm"><span className="text-muted-foreground">{t[key]}:</span>{list.map((x) => <Chip key={x} tone={tone}>{x}</Chip>)}</p>)}
          </div>
        ) : null}
        {d && view === 'all' && d.other_doctors_medicines.length ? (
          <div data-testid="other-medicines" className="rounded-2xl border border-warning/50 bg-warning-surface p-4">
            <p className="text-sm font-bold text-foreground">{t.others}</p>
            <ul className="mt-2 space-y-1 text-sm text-foreground">{d.other_doctors_medicines.map((m, i) => <li key={i}><bdi className="font-semibold">{m.name}</bdi> · {m.doctor}{m.until ? ` · ${t.until} ${fmt.dayOf(m.until)}` : ''}</li>)}</ul>
            <p className="mt-2 text-xs text-muted-foreground">{t.otherNote}</p>
          </div>
        ) : null}
        {d ? d[view].length === 0 ? <Muted>{t.none}</Muted> : <ol className="border-s-2 border-border">{d[view].map((v) => <Visit key={v.id} v={v} showDoctor={view === 'all'} />)}</ol> : null}
      </div>
    </Section>
  );
}
