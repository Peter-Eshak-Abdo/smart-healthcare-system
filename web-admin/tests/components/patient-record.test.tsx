import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PrintPrescriptionPage from '@/app/[locale]/print/prescriptions/[id]/page';
import VerifyPrescriptionPage from '@/app/[locale]/verify-rx/[code]/page';
import { LabReports } from '@/components/health/LabReports';
import { ticksFor } from '@/components/health/TrendChart';
import { limitFor, type VitalDto } from '@/components/health/text';
import { AddVital, VitalsView } from '@/components/health/Vitals';
import { SignIns } from '@/components/profile/SignIns';
import en from '@/i18n/messages/en.json';
import { ApiRequestError } from '@/lib/api/errors';
import { useDictation } from '@/lib/voice/dictate';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (original) => ({ ...(await original<object>()), apiFetch }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'rx1', code: 'rx1_0' }), useSearchParams: () => new URLSearchParams('mine=1'), useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/en' }));
vi.mock('@/lib/firebase/client', () => ({ signOutFirebaseBrowser: vi.fn() }));

const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Africa/Cairo">{ui}</NextIntlClientProvider>
    </QueryClientProvider>,
  );
const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`;
const bp = (id: string, day: number, value: number, value2: number, level = 'ok') => ({ id, kind: 'bp', value, value2, sugar_time: null, at: at(day), note: null, level });

beforeEach(() => {
  apiFetch.mockReset();
});
afterEach(cleanup);

describe('measurements', () => {
  it('sends both numbers of the blood pressure, and a dangerous one offers the call', async () => {
    apiFetch.mockResolvedValue(bp('1', 5, 190, 110, 'urgent'));
    show(<AddVital />);
    fireEvent.change(screen.getByTestId('vital-value'), { target: { value: '190' } });
    fireEvent.change(screen.getByTestId('vital-value2'), { target: { value: '110' } });
    fireEvent.click(screen.getByTestId('save-vital'));
    expect((await screen.findByTestId('vital-urgent')).querySelector('a')!.getAttribute('href')).toBe('tel:123');
    expect(apiFetch.mock.calls[0]![1].body).toEqual({ kind: 'bp', value: 190, value2: 110, sugar_time: null, note: null });
  });

  it('draws two lines for the pressure and reads each point with the arrow keys', async () => {
    apiFetch.mockResolvedValue({ data: [bp('3', 20, 150, 95, 'high'), bp('2', 10, 130, 85), bp('1', 1, 120, 80)] });
    show(<VitalsView own />);
    const chart = await screen.findByTestId('chart-bp');
    expect(chart.querySelectorAll('path')).toHaveLength(2);
    fireEvent.keyDown(chart.querySelector('svg')!, { key: 'ArrowLeft' });
    expect(chart.querySelector('[role=status]')!.textContent).toContain('150/95');
    fireEvent.keyDown(chart.querySelector('svg')!, { key: 'ArrowLeft' });
    expect(chart.querySelector('[role=status]')!.textContent).toContain('130/85');
    expect(screen.getAllByTestId('vital-row')).toHaveLength(3);
  });

  it('has round numbers on the side', () => {
    expect(ticksFor(78, 152)).toEqual([60, 80, 100, 120, 140, 160]);
    expect(ticksFor(70, 70)).toEqual([70, 71]);
  });
});

describe('the limit line', () => {
  it('follows the time of the meal, and is missing for a mixture and for children', () => {
    const r = (sugar_time: VitalDto['sugar_time'], level: VitalDto['level'] = 'ok') => ({ sugar_time, level }) as VitalDto;
    expect(limitFor('sugar', [r('fasting')])).toBe(126);
    expect(limitFor('sugar', [r('random'), r('after_meal')])).toBe(200);
    expect(limitFor('sugar', [r('fasting'), r('random')])).toBeUndefined();
    expect(limitFor('bp', [r(null)])).toBe(140);
    expect(limitFor('bp', [r(null, null)])).toBeUndefined();
  });
});

describe('lab reports', () => {
  it('asks before the file goes to an AI service, and says when none answered', async () => {
    const report = { id: 'r1', title: 'Blood count', date: '2026-12-30', type: 'application/pdf', size: 90_000, created_at: at(30), explanation: null };
    let agreed = false;
    apiFetch.mockImplementation(async (path: string) => {
      if (path.endsWith('/consents')) return void (agreed = true);
      if (!path.endsWith('/explain')) return { data: [report] };
      if (!agreed) throw new ApiRequestError(403, { code: 'RBAC_FORBIDDEN', detail: 'consent_required' });
      return { ...report, explanation: { summary: 'Show it to a doctor.', abnormal_values: [], recommended_specialty_code: 'internal_medicine', next_steps: [], by_ai: false, locale: 'en', at: at(30) } };
    });
    show(<LabReports own />);
    fireEvent.click(await screen.findByTestId('explain-lab'));
    fireEvent.click(await screen.findByTestId('lab-agree'));
    const text = await screen.findByTestId('lab-explanation');
    expect(text.dataset.ai).toBe('false');
    expect(text.textContent).toContain('not available right now');
  });
});

describe('the check of a printed prescription', () => {
  const rx = { valid: true, signature_intact: true, rx_number: 'RX-2027-000001', doctor_name: 'Dr. Karim', specialty: 'Cardiology', licence_number: 'EG-1', facility: 'Cairo clinic', issued_at: at(1), expires_at: at(30), status: 'pending', medicines: 2 };
  it.each([
    ['genuine', rx],
    ['changed', { ...rx, signature_intact: false }],
    ['false', { valid: false }],
  ])('shows a %s one', async (state, answer) => {
    apiFetch.mockResolvedValue(answer);
    show(<VerifyPrescriptionPage />);
    expect((await screen.findByTestId('rx-check')).dataset.state).toBe(state);
  });
  it('an address that is no code is a false one and not an error', async () => {
    apiFetch.mockRejectedValue(new ApiRequestError(422, { code: 'VALIDATION_FAILED' }));
    show(<VerifyPrescriptionPage />);
    expect((await screen.findByTestId('rx-check')).dataset.state).toBe('false');
  });
});

it('prints both languages, the licence and a code that a phone can read, on the chosen paper', async () => {
  apiFetch.mockResolvedValue({
    id: 'rx1', rx_number: 'RX-2027-000001', status: 'pending', issued_at: at(1), expires_at: at(30), verify_url: 'https://x.test/verify-rx/rx1_0', patient: { id: 'p', mrn: 'SH-1', full_name: 'Mona', age: 30, sex: 'female' },
    prescriber: { id: 'd', name: 'Dr. Karim', license_number: 'EG-77', specialty: 'Cardiology', facility: 'Cairo clinic' }, dispensations: [], signature: { alg: 'EdDSA', kid: 'k', value_b64: 'x' }, version: 1,
    items: [{ id: 'i', drug: { brand_name: 'Panadol', generic_name: 'paracetamol', strength: '500 mg', dosage_form: 'tablet' }, dose: '1 tablet', route: 'oral', frequency: 'twice_daily', duration_days: 5, quantity_prescribed: 10, quantity_unit: 'tablet', instructions: null }],
  });
  show(<PrintPrescriptionPage />);
  const paper = await screen.findByTestId('rx-paper');
  expect(apiFetch.mock.calls[0]![0]).toBe('/v1/patients/me/prescriptions/rx1');
  expect(paper.textContent).toContain('مرتين في اليوم');
  expect(paper.textContent).toContain('twice daily');
  expect(screen.getByTestId('licence').textContent).toBe('EG-77');
  expect(await screen.findByTestId('rx-qr')).toBeTruthy();
  expect(paper.dataset.size).toBe('A5');
  fireEvent.click(screen.getByTestId('paper-A4'));
  expect(paper.querySelector('style')!.textContent).toContain('size: A4');
});

it('another device can be signed out, and this one only together with all', async () => {
  const row = (id: string, current: boolean) => ({ id, device: 'Chrome · Windows', client: 'web', signed_in_at: at(1), last_seen_at: at(2), current });
  apiFetch.mockResolvedValue({ data: [row('a', true), row('b', false)] });
  show(<SignIns />);
  expect(await screen.findAllByTestId('sign-in-row')).toHaveLength(2);
  expect(screen.getAllByTestId('end-sign-in')).toHaveLength(1);
  expect(screen.getByTestId('sign-out-everywhere')).toBeTruthy();
});

describe('speaking instead of typing', () => {
  function Probe({ onText }: { onText: (s: string) => void }) {
    const d = useDictation('ar', onText);
    return <button type="button" data-problem={d.problem ?? ''} data-on={d.listening} onClick={d.toggle}>mic</button>;
  }
  afterEach(() => vi.unstubAllGlobals());

  it('writes what it hears in Egyptian Arabic, and never sends it by itself', async () => {
    const made: Array<{ lang: string; onresult: (e: unknown) => void; onend: () => void; start: () => void }> = [];
    vi.stubGlobal('webkitSpeechRecognition', class { lang = ''; onresult = () => {}; onend = () => {}; start = () => void made.push(this as never); abort = () => {}; stop = () => this.onend(); });
    const heard = vi.fn();
    render(<Probe onText={heard} />);
    fireEvent.click(screen.getByText('mic'));
    expect(made[0]!.lang).toBe('ar-EG');
    expect(screen.getByText('mic').dataset.on).toBe('true');
    act(() => made[0]!.onresult({ results: [[{ transcript: 'عندي' }], [{ transcript: 'صداع' }]] }));
    expect(heard).toHaveBeenLastCalledWith('عندي صداع', true);
    fireEvent.click(screen.getByText('mic'));
    await waitFor(() => expect(screen.getByText('mic').dataset.on).toBe('false'));
  });

  it('says so when the browser has no such service', () => {
    render(<Probe onText={() => {}} />);
    fireEvent.click(screen.getByText('mic'));
    expect(screen.getByText('mic').dataset.problem).toBe('unsupported');
  });
});
