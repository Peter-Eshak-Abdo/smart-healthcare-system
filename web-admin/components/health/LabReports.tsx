'use client';

import { FileText, FlaskConical, ImageIcon, Sparkles } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AskButton, Chip, Field } from '@/components/care/ui';
import { BTN_PRIMARY, BTN_SECONDARY, FIELD } from '@/components/common/controls';
import { ProblemAlert } from '@/components/common/ProblemAlert';
import { Muted, Section, SkeletonRows } from '@/components/patient/ui';
import { Beat } from '@/components/skeletons/HoloSkeleton';
import { apiFetch, apiFetchBlob } from '@/lib/api/client';
import { ApiRequestError } from '@/lib/api/errors';
import { useGet, useSend } from '@/lib/api/hooks';
import { cairoDate, cairoFormat } from '@/lib/cairo';
import { useLang, useText } from '@/lib/i18n/text';
import { compressImage } from '@/lib/vision/compress';
import { HEALTH, type LabReportDto } from './text';

const MINE = '/v1/patients/me/lab-reports';
const MAX = 3 * 1024 * 1024;

function AddReport() {
  const t = useText(HEALTH);
  const qc = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ title: '', date: cairoDate() });
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: async (picked: File) => {
      // A photo is made smaller here; a PDF goes as it is.
      const body: Blob = picked.type === 'application/pdf' ? picked : await compressImage(picked, 1800, 0.8).catch(() => { throw new Error('bad_file'); });
      if (body.size > MAX) throw new Error('too_big');
      const data = new FormData();
      data.set('title', form.title.trim());
      data.set('date', form.date);
      data.set('file', body, picked.type === 'application/pdf' ? 'report.pdf' : 'report.jpg');
      return apiFetch<LabReportDto>(MINE, { method: 'POST', formData: data, idempotencyKey: crypto.randomUUID() });
    },
    onSuccess: () => {
      setForm({ title: '', date: cairoDate() });
      setFile(null);
      if (picker.current) picker.current.value = '';
      void qc.invalidateQueries({ queryKey: ['api', MINE] });
    },
    onError: (e) => setProblem(e instanceof ApiRequestError ? (e.status === 413 ? t.tooBig : null) : e.message === 'too_big' ? t.tooBig : e.message === 'bad_file' ? t.badFile : null),
  });
  const save = (e: FormEvent) => {
    e.preventDefault();
    setProblem(null);
    if (file) send.mutate(file);
  };
  return (
    <form onSubmit={save} data-testid="add-lab" className="mb-5 space-y-4 rounded-2xl border border-dashed border-border bg-background p-4">
      <h3 className="text-sm font-bold text-foreground">{t.addLab}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.labName} hint={t.labNameHint}><input data-testid="lab-title" required minLength={2} maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={FIELD} /></Field>
        <Field label={t.labDate}><input type="date" dir="ltr" required max={cairoDate()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={FIELD} /></Field>
      </div>
      <Field label={t.file} hint={t.fileHint}>
        <input ref={picker} data-testid="lab-file" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={`${FIELD} file:me-3 file:rounded-lg file:border-0 file:bg-primary/12 file:px-3 file:py-1.5 file:text-primary`} />
      </Field>
      {problem ? <p role="alert" className="text-sm font-semibold text-destructive">{problem}</p> : send.error ? <ProblemAlert error={send.error} /> : null}
      <button type="submit" data-testid="save-lab" className={BTN_PRIMARY} disabled={send.isPending || !file}>{send.isPending ? <Beat className="h-4 w-4" /> : null}{t.saveLab}</button>
    </form>
  );
}

function Explanation({ of }: { of: NonNullable<LabReportDto['explanation']> }) {
  const t = useText(HEALTH);
  return (
    <div data-testid="lab-explanation" data-ai={of.by_ai} lang={of.locale} dir={of.locale === 'ar' ? 'rtl' : 'ltr'} className="mt-3 space-y-3 rounded-2xl bg-muted/60 p-4 text-sm leading-7 text-foreground">
      {of.by_ai ? null : <p className="font-semibold text-warning">{t.noAi}</p>}
      <p>{of.summary}</p>
      {of.abnormal_values.length > 0 ? (
        <ul className="space-y-2">
          {of.abnormal_values.map((v) => (
            <li key={v.test_name} className="rounded-xl bg-card p-3">
              <p className="flex flex-wrap items-center gap-2 font-semibold"><bdi>{v.test_name}</bdi><bdi className="clinical-num">{v.value}</bdi><Chip tone={v.status === 'normal' ? 'good' : v.status === 'critical' ? 'bad' : 'warn'}>{t.status[v.status]}</Chip></p>
              {v.meaning ? <p className="text-muted-foreground">{v.meaning}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {of.next_steps.length > 0 ? <div><p className="font-semibold">{t.next}</p><ul className="list-disc ps-5">{of.next_steps.map((s) => <li key={s}>{s}</li>)}</ul></div> : null}
      <p className="text-xs text-muted-foreground">{t.notDoctor}</p>
    </div>
  );
}

function Report({ report, path, own }: { report: LabReportDto; path: string; own: boolean }) {
  const t = useText(HEALTH);
  const { locale } = useLang();
  const qc = useQueryClient();
  const [fresh, setFresh] = useState<LabReportDto['explanation']>(null);
  const [asking, setAsking] = useState(false);
  const open = useMutation({
    mutationFn: () => apiFetchBlob(`${path}/${report.id}/file`),
    onSuccess: ({ blob, filename }) => {
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
      // Pictures and PDFs are shown by the browser itself; a phone that cannot do that saves the file under this name.
      if (!('pdfViewerEnabled' in navigator && navigator.pdfViewerEnabled) && report.type === 'application/pdf') link.download = filename ?? 'lab-report.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  });
  const explain = useMutation({
    mutationFn: async (agreed: boolean) => {
      if (agreed) await apiFetch('/v1/patients/me/consents', { method: 'POST', body: { type: 'ai_vision', version: '1.0', granted: true } });
      return apiFetch<LabReportDto>(`${MINE}/${report.id}/explain`, { method: 'POST', body: { locale } });
    },
    onSuccess: (r) => {
      setAsking(false);
      setFresh(r.explanation);
      if (r.explanation?.by_ai) void qc.invalidateQueries({ queryKey: ['api', MINE] });
    },
    onError: (e) => setAsking(e instanceof ApiRequestError && e.problem.detail === 'consent_required'),
  });
  const remove = useSend({ refresh: [MINE] });
  const error = open.error ?? remove.error ?? (asking ? null : explain.error);
  const Icon = report.type === 'application/pdf' ? FileText : ImageIcon;
  const shown = fresh ?? report.explanation;
  return (
    <li data-testid="lab-report" className="rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><p className="font-semibold text-foreground">{report.title}</p><p className="text-xs text-muted-foreground">{cairoFormat(locale).dayOf(report.date)} · <bdi className="clinical-num">{Math.max(1, Math.round(report.size / 1024))} KB</bdi></p></div>
        <button type="button" data-testid="open-lab" className={BTN_SECONDARY} disabled={open.isPending} onClick={() => open.mutate()}>{t.open}</button>
        {own ? <button type="button" data-testid="explain-lab" className={BTN_SECONDARY} disabled={explain.isPending} onClick={() => explain.mutate(false)}>{explain.isPending ? <Beat className="h-4 w-4" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}{explain.isPending ? t.explaining : shown ? t.again : t.explain}</button> : null}
        {own ? <AskButton danger reason={false} label={t.remove} question={t.removeLab} testId="remove-lab" onSend={() => remove.mutate({ path: `${MINE}/${report.id}`, method: 'DELETE' })} /> : null}
      </div>
      {asking ? (
        <div data-testid="lab-consent" className="mt-3 space-y-3 rounded-2xl border border-primary bg-card p-4">
          <p className="text-sm leading-7 text-foreground">{t.consent}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid="lab-agree" className={BTN_PRIMARY} disabled={explain.isPending} onClick={() => explain.mutate(true)}>{t.agree}</button>
            <button type="button" className={BTN_SECONDARY} onClick={() => setAsking(false)}>{t.cancel}</button>
          </div>
        </div>
      ) : null}
      {error ? <ProblemAlert error={error} className="mt-3" /> : null}
      {shown ? <Explanation of={shown} /> : null}
    </li>
  );
}

export function LabReports({ path = MINE, own = false }: { path?: string; own?: boolean }) {
  const t = useText(HEALTH);
  const q = useGet<{ data: LabReportDto[] }>(path);
  return (
    <Section icon={FlaskConical} title={t.labs} testId="lab-reports">
      {own ? <AddReport /> : null}
      {q.error ? <ProblemAlert error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.isLoading ? <SkeletonRows rows={2} /> : null}
      {q.data?.data.length === 0 ? <Muted>{t.noLabs}</Muted> : null}
      <ul className="space-y-3">{q.data?.data.map((r) => <Report key={r.id} report={r} path={path} own={own} />)}</ul>
    </Section>
  );
}
