'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cairoFormat } from '@/lib/cairo';
import { useLang, useText } from '@/lib/i18n/text';
import { HEALTH, LIMIT, reading, type VitalDto, type VitalKind } from './text';

const H = 190;
const PAD = { top: 16, bottom: 26, start: 38, end: 16 };

/** Round numbers around the readings, three to five of them. */
export function ticksFor(low: number, high: number): number[] {
  const step = [1, 2, 5, 10, 20, 50, 100, 200].find((s) => (high - low) / s <= 4) ?? 500;
  const first = Math.floor(low / step) * step;
  const out = [first];
  while (out[out.length - 1]! < high) out.push(out[out.length - 1]! + step);
  return out.length > 1 ? out : [first, first + step];
}

/** One measurement over time. Blood pressure has two lines: the upper number is always the upper line. */
export function TrendChart({ kind, rows }: { kind: VitalKind; rows: VitalDto[] }) {
  const t = useText(HEALTH);
  const { locale } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(([e]) => e && setWidth(Math.max(240, Math.round(e.contentRect.width))));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const points = [...rows].sort((a, b) => a.at.localeCompare(b.at));
  const limit = points.some((p) => p.level !== null) ? LIMIT[kind] : undefined;
  const all = points.flatMap((p) => (p.value2 === null ? [p.value] : [p.value, p.value2]));
  const ticks = ticksFor(Math.min(...all, limit ?? Infinity), Math.max(...all, limit ?? -Infinity));
  const [bottom, top] = [ticks[0]!, ticks[ticks.length - 1]!];
  const times = points.map((p) => Date.parse(p.at));
  const [first, last] = [times[0]!, times[times.length - 1]!];
  const x = (time: number) => (last === first ? (PAD.start + width - PAD.end) / 2 : PAD.start + ((time - first) / (last - first)) * (width - PAD.start - PAD.end));
  const y = (v: number) => PAD.top + (1 - (v - bottom) / (top - bottom)) * (H - PAD.top - PAD.bottom);
  const path = (pick: (p: VitalDto) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${x(times[i]!).toFixed(1)} ${y(pick(p)).toFixed(1)}`).join('');
  const format = cairoFormat(locale);
  const shown = at === null ? null : points[at];
  const lines: Array<(p: VitalDto) => number> = kind === 'bp' ? [(p) => p.value, (p) => p.value2!] : [(p) => p.value];

  const near = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(times.reduce((best, time, i) => (Math.abs(x(time) - px) < Math.abs(x(times[best]!) - px) ? i : best), 0));
  };
  const keys = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt((i) => Math.min(points.length - 1, Math.max(0, (i ?? (step > 0 ? -1 : points.length)) + step)));
  };

  return (
    // Time runs from left to right in both languages, as on the paper of every hospital.
    <div ref={box} dir="ltr" className="relative" data-testid={`chart-${kind}`}>
      <svg width={width} height={H} role="img" tabIndex={0} aria-label={`${t.kind[kind]}. ${t.chartHelp}`} className="block touch-pan-y rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring" onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={keys}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.start} x2={width - PAD.end} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} />
            <text x={PAD.start - 6} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">{v}</text>
          </g>
        ))}
        {limit !== undefined ? (
          <g>
            <line x1={PAD.start} x2={width - PAD.end} y1={y(limit)} y2={y(limit)} className="stroke-muted-foreground" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={width - PAD.end} y={y(limit) - 5} textAnchor="end" className="fill-muted-foreground text-[11px]">{`${t.limit} ${limit}`}</text>
          </g>
        ) : null}
        <text x={PAD.start} y={H - 6} className="fill-muted-foreground text-[11px]">{last === first ? '' : format.dayShort(points[0]!.at)}</text>
        <text x={last === first ? width / 2 : width - PAD.end} y={H - 6} textAnchor={last === first ? 'middle' : 'end'} className="fill-muted-foreground text-[11px]">{format.dayShort(points[points.length - 1]!.at)}</text>
        {shown ? <line x1={x(Date.parse(shown.at))} x2={x(Date.parse(shown.at))} y1={PAD.top} y2={H - PAD.bottom} className="stroke-muted-foreground" strokeWidth={1} /> : null}
        {lines.map((pick, n) => (
          <g key={n}>
            <path d={path(pick)} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {points.map((p, i) =>
              // Every reading has a dot while there are few; later only the last one and the one being read.
              points.length <= 20 || i === points.length - 1 || i === at ? <circle key={p.id} cx={x(times[i]!)} cy={y(pick(p))} r={i === at ? 6 : 4} className="fill-primary stroke-card" strokeWidth={2} /> : null,
            )}
          </g>
        ))}
      </svg>
      {shown ? (
        <div role="status" className="pointer-events-none absolute top-0 z-10 rounded-xl border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg" style={x(Date.parse(shown.at)) > width / 2 ? { left: 0 } : { right: 0 }}>
          <b className="clinical-num block text-sm">{reading(shown)} <span className="text-xs font-normal">{t.unit[kind]}</span></b>
          <span dir="auto" className="block text-muted-foreground">{format.when(shown.at)}</span>
          {shown.sugar_time ? <span dir="auto" className="block text-muted-foreground">{t.sugarTime[shown.sugar_time]}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
