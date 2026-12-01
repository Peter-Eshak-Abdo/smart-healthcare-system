import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalmCrisis, SpecialtyPicker } from '@/components/assistant/AssistantFallbacks';
import { ApiRequestError } from '@/lib/api/errors';
import { MANUAL_SPECIALTIES, MENTAL_HEALTH_HOTLINE, detectSelfHarm, isAiUnavailable } from '@/lib/safety/crisis';

afterEach(cleanup);

describe('detectSelfHarm (local, 0 tokens) — same table as the Flutter app', () => {
  const yes = [
    'عايز اموت', 'أنا عايزة أموت', 'نفسي اموت وارتاح', 'هانتحر', 'بفكر في الانتحار', 'مش عايز اعيش',
    'عايز اقتل نفسي', 'تعبت من الحياة', 'I want to die', 'thinking about suicide', "I don't want to live", 'I will hurt myself',
  ];
  const no = [
    'عندي صداع من امبارح', 'مش عايز اموت', 'جدي مات امبارح وانا حزين', 'ما عايزش ادوية كتير',
    'my head hurts', 'how to take paracetamol', '',
  ];
  it.each(yes)('flags %s', (s) => expect(detectSelfHarm(s)).toBe(true));
  it.each(no)('does not flag "%s"', (s) => expect(detectSelfHarm(s)).toBe(false));
});

describe('isAiUnavailable', () => {
  it('is true for 5xx / unreachable, false for consent, validation and rate limits', () => {
    expect(isAiUnavailable(new ApiRequestError(503, { code: 'AI_SERVICE_UNAVAILABLE' }))).toBe(true);
    expect(isAiUnavailable(new ApiRequestError(500, {}))).toBe(true);
    expect(isAiUnavailable(new TypeError('Failed to fetch'))).toBe(true);
    expect(isAiUnavailable(new ApiRequestError(403, { detail: 'consent_required' }))).toBe(false);
    expect(isAiUnavailable(new ApiRequestError(422, { code: 'VALIDATION_FAILED' }))).toBe(false);
    expect(isAiUnavailable(new ApiRequestError(429, { code: 'RATE_LIMITED' }))).toBe(false);
  });
});

describe('SpecialtyPicker', () => {
  it('lists exactly the seven specialties and returns the chosen one', () => {
    expect(MANUAL_SPECIALTIES.map((s) => s.ar)).toEqual([
      'باطنة عامة', 'مخ وأعصاب', 'قلب وأوعية دموية', 'جلدية', 'أطفال', 'عظام', 'نسا وتوليد',
    ]);
    const onPick = vi.fn();
    render(<SpecialtyPicker arabic onPick={onPick} onClose={() => undefined} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('اختار التخصص بنفسك')).toBeTruthy();
    for (const s of MANUAL_SPECIALTIES) expect(screen.getByTestId(`specialty-${s.code}`)).toBeTruthy();
    fireEvent.click(screen.getByTestId('specialty-cardiology'));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ code: 'cardiology' }));
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<SpecialtyPicker arabic onPick={() => undefined} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('CalmCrisis', () => {
  it('offers hotline, 123 and a trusted-contact SMS; says nothing was sent to an AI', () => {
    render(<CalmCrisis arabic contact={{ name: 'منى', phone: '+201001112222' }} onContinue={() => undefined} />);
    expect(screen.getByText('إحنا معاك. إنت مش لوحدك.')).toBeTruthy();
    expect(screen.getByTestId('crisis-hotline').getAttribute('href')).toBe(`tel:${MENTAL_HEALTH_HOTLINE}`);
    expect(screen.getByTestId('crisis-123').getAttribute('href')).toBe('tel:123');
    const sms = screen.getByTestId('crisis-trusted').getAttribute('href') ?? '';
    expect(sms.startsWith('sms:+201001112222?body=')).toBe(true);
    expect(screen.getByText(/ومتبعتتش لأي ذكاء اصطناعي/)).toBeTruthy();
  });

  it('without a contact shows a hint instead of a dead button; "keep talking" closes', () => {
    const onContinue = vi.fn();
    render(<CalmCrisis arabic contact={null} onContinue={onContinue} />);
    expect(screen.queryByTestId('crisis-trusted')).toBeNull();
    expect(screen.getByTestId('crisis-no-contact')).toBeTruthy();
    fireEvent.click(screen.getByTestId('crisis-continue'));
    expect(onContinue).toHaveBeenCalled();
  });
});
