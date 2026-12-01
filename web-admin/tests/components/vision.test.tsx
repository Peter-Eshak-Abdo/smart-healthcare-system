import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VisionResult } from '@/app/[locale]/(patient)/patient/scanner/VisionResult';
import { fitWithin } from '@/lib/vision/compress';

describe('vision compression', () => {
  it('caps the longest side at 1024 and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 1024)).toEqual({ width: 1024, height: 768 });
    expect(fitWithin(3000, 4000, 1024)).toEqual({ width: 768, height: 1024 });
  });
  it('never upscales small images', () => {
    expect(fitWithin(640, 480, 1024)).toEqual({ width: 640, height: 480 });
  });
});

afterEach(cleanup);

describe('VisionResult', () => {
  it('shows allergy and duplicate-therapy alerts for a medicine box', () => {
    render(
      <VisionResult
        mode="medicineBox"
        arabic
        data={{
          detected_brand: 'Augmentin 1g',
          detected_generic: 'Amoxicillin',
          usage_summary: 'مضاد حيوي',
          timing: 'مع الأكل',
          allergy_warnings: ['تحذير حساسية: بنسلين'],
          medication_warnings: ['تنبيه تكرار'],
          provider: 'gemini',
        }}
      />,
    );
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(screen.getByText('تحذير حساسية: بنسلين')).toBeTruthy();
    expect(screen.getByText('Augmentin 1g')).toBeTruthy();
  });

  it('labels the offline fallback and renders lab abnormal values with a status', () => {
    render(
      <VisionResult
        mode="lab"
        arabic
        data={{
          summary: 'ملخص',
          abnormal_values: [{ test_name: 'HbA1c', value: '8.1%', status: 'critical', meaning: 'عالي جداً' }],
          next_steps: ['زور الدكتور'],
          provider: 'deterministic_fallback',
        }}
      />,
    );
    expect(screen.getByText('التحليل الذكي مش متاح دلوقتي')).toBeTruthy();
    expect(screen.getByText('HbA1c')).toBeTruthy();
    expect(screen.getByText('حرج')).toBeTruthy();
    expect(screen.getByText('زور الدكتور')).toBeTruthy();
  });

  it('lists matched paper-Rx medications', () => {
    render(
      <VisionResult
        mode="paperRx"
        arabic={false}
        data={{
          medications: [{ raw_name: 'augmentin', matched_generic_name: 'Amoxicillin', matched_drug_id: 'd1', dose: '1g', frequency: 'q12h', duration_days: 7 }],
          notes: '',
          provider: 'cache',
        }}
      />,
    );
    expect(screen.getByText('Amoxicillin')).toBeTruthy();
    expect(screen.getByText('Matched to drug database')).toBeTruthy();
    expect(screen.getByText('1g · q12h · 7 days')).toBeTruthy();
  });
});
