import { AlertTriangle, BadgeCheck, CloudOff, Copy, Clock } from 'lucide-react';
import type { VisionMode } from '@/components/three/SmartVisionScanner';

type Json = Record<string, unknown>;
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const objects = (v: unknown): Json[] => (Array.isArray(v) ? v.filter((x): x is Json => typeof x === 'object' && x !== null) : []);
const text = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

const card = 'rounded-2xl border border-border bg-card p-4';

function Pill({ tone, children }: { tone: 'danger' | 'warning' | 'success'; children: React.ReactNode }) {
  const cls =
    tone === 'danger'
      ? 'bg-danger-surface text-danger'
      : tone === 'success'
        ? 'bg-success-surface text-success'
        : 'bg-warning-surface text-warning';
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${cls}`}>{children}</span>;
}

function Alerts({ items, tone }: { items: string[]; tone: 'danger' | 'warning' }) {
  if (!items.length) return null;
  const Icon = tone === 'danger' ? AlertTriangle : Copy;
  return (
    <div role="alert" className={`${card} space-y-2 ${tone === 'danger' ? 'border-danger' : 'border-warning'}`}>
      {items.map((m) => (
        <p key={m} className="flex items-start gap-2 text-base font-semibold">
          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone === 'danger' ? 'text-danger' : 'text-warning'}`} aria-hidden="true" />
          {m}
        </p>
      ))}
    </div>
  );
}

/** Structured Arabic/English result cards for the three Smart Vision modes. */
export function VisionResult({ mode, data, arabic }: { mode: VisionMode; data: Json; arabic: boolean }) {
  const offline = data.provider === 'deterministic_fallback';
  const status = (s: string) =>
    s === 'high' ? (arabic ? 'مرتفع' : 'High') : s === 'low' ? (arabic ? 'منخفض' : 'Low') : s === 'critical' ? (arabic ? 'حرج' : 'Critical') : arabic ? 'طبيعي' : 'Normal';

  return (
    <div className="space-y-3" data-testid="vision-result">
      {offline ? (
        <Pill tone="warning">
          <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
          {arabic ? 'التحليل الذكي مش متاح دلوقتي' : 'Smart analysis unavailable right now'}
        </Pill>
      ) : null}

      {mode === 'medicineBox' ? (
        <>
          <Alerts items={strings(data.allergy_warnings)} tone="danger" />
          <Alerts items={strings(data.medication_warnings)} tone="warning" />
          <div className={card}>
            <h2 className="text-xl font-bold">{text(data.detected_brand)}</h2>
            {text(data.detected_generic) ? <p className="text-muted-foreground">{text(data.detected_generic)}</p> : null}
            <p className="mt-2">{text(data.usage_summary)}</p>
            <p className="mt-2 flex items-center gap-2">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {text(data.timing)}
            </p>
          </div>
        </>
      ) : null}

      {mode === 'paperRx' ? (
        objects(data.medications).length === 0 ? (
          <div className={card}>{text(data.notes)}</div>
        ) : (
          objects(data.medications).map((m, i) => (
            <div key={`${text(m.raw_name)}-${i}`} className={`${card} space-y-1`}>
              <h2 className="text-lg font-bold">{text(m.matched_generic_name) || text(m.raw_name)}</h2>
              {m.matched_drug_id ? (
                <Pill tone="success">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {arabic ? 'متطابق مع قاعدة الأدوية' : 'Matched to drug database'}
                </Pill>
              ) : null}
              <p>
                {[text(m.dose), text(m.frequency), m.duration_days ? (arabic ? `${text(m.duration_days)} يوم` : `${text(m.duration_days)} days`) : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          ))
        )
      ) : null}

      {mode === 'lab' ? (
        <>
          <div className={card}>{text(data.summary)}</div>
          {objects(data.abnormal_values).map((v, i) => (
            <div key={`${text(v.test_name)}-${i}`} className={`${card} space-y-1`}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{text(v.test_name)}</h2>
                <span>{text(v.value)}</span>
                <Pill tone={v.status === 'critical' ? 'danger' : v.status === 'normal' ? 'success' : 'warning'}>
                  {status(text(v.status))}
                </Pill>
              </div>
              <p>{text(v.meaning)}</p>
            </div>
          ))}
          {strings(data.next_steps).length ? (
            <div className={card}>
              <h2 className="font-bold">{arabic ? 'الخطوات الجاية' : 'Next steps'}</h2>
              <ul className="mt-1 list-disc ps-5">
                {strings(data.next_steps).map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
