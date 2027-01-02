import type { VitalDto, VitalKind } from '@smarthealth/contracts';

interface Reading {
  kind: VitalKind;
  value: number;
  value2: number | null;
  sugar_time: VitalDto['sugar_time'];
}

/**
 * Where a reading stands against the usual limits for adults. It only says “ask a doctor” or “call now”, and never names
 * an illness. Children have other limits at every age, so there is no answer for them.
 */
export function levelOf(r: Reading, adult: boolean): VitalDto['level'] {
  if (!adult || r.kind === 'weight') return null;
  const { value: v } = r;
  switch (r.kind) {
    case 'bp': {
      const low = r.value2 ?? 0;
      if (v >= 180 || low >= 120) return 'urgent';
      if (v >= 140 || low >= 90) return 'high';
      return v < 90 || low < 60 ? 'low' : 'ok';
    }
    case 'sugar':
      if (v < 54 || v >= 400) return 'urgent';
      if (v < 70) return 'low';
      return v >= (r.sugar_time === 'fasting' ? 126 : 200) ? 'high' : 'ok';
    case 'heart_rate':
      if (v < 40 || v > 150) return 'urgent';
      return v < 50 ? 'low' : v > 100 ? 'high' : 'ok';
    case 'spo2':
      return v < 90 ? 'urgent' : v < 94 ? 'low' : 'ok';
  }
}
