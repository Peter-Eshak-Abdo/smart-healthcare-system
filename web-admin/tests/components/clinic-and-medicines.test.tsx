import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PatientMedicinesPage from '@/app/[locale]/(patient)/patient/medicines/page';
import { BookDoctor } from '@/components/appointments/BookDoctor';
import { ApiRequestError } from '@/lib/api/errors';
import en from '@/i18n/messages/en.json';

const apiFetch = vi.fn();
vi.mock('@/lib/api/client', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));

const SLOT = '2027-01-05T15:00:00.000Z';
const doctor = {
  id: 'doc1',
  full_name: 'Dr Nadia Hassan',
  specialty: { code: 'cardio', name: { ar: 'قلب', en: 'Cardiology' } },
  facility: { id: 'f1', name: 'Nile Clinic', address: null },
  governorate: 'القاهرة',
  fee_egp: 350,
  slot_minutes: 20,
};
const drug = (id: string, brand_name: string, price_egp: number | null) => ({
  id,
  brand_name,
  brand_name_ar: brand_name,
  ingredients: [{ code: 'metformin', name: 'Metformin', strength: '500mg' }],
  manufacturer: null,
  requires_prescription: true,
  on_market: true,
  price_egp,
});
const dose = { schedule_id: 's1', name: 'Glucophage', dose: '1 tablet', due_at: '2027-01-05T07:00:00.000Z', status: 'due' };

let book: () => unknown;
const LATE = '2027-01-12T15:00:00.000Z';
const NO_RIGHT = { eligible: false, reason: 'no_exam' as string | null, lastExamDate: null as string | null, validUntil: null as string | null, remainingDays: 0, alreadyUsed: false, windowDays: 14 };
let right = NO_RIGHT;

beforeEach(() => {
  book = () => ({});
  apiFetch.mockReset();
  apiFetch.mockImplementation(async (path: string, opts?: { method?: string }) => {
    if (path === '/v1/appointments' && opts?.method === 'POST') return book();
    if (path.startsWith('/v1/doctors?')) return { data: [doctor], facets: { specialties: [doctor.specialty], governorates: ['القاهرة'] } };
    if (path.startsWith('/v1/doctors/doc1/slots')) return { doctor, days: [{ date: '2027-01-05', slots: [SLOT] }, { date: '2027-01-12', slots: [LATE] }], visit_types: [{ type: 'new', fee_egp: 400, minutes: 20, available: true }, { type: 'follow_up', fee_egp: 150, minutes: 10, available: right.eligible }], follow_up: right };
    if (path === '/v1/patients/me/doses') return { data: [dose] };
    if (path === '/v1/patients/me/medication-schedules') return { data: [] };
    if (path.includes('equivalent_to=d1')) return { prices_as_of: '2026-06-20', data: [drug('d2', 'Cidophage', null)] };
    if (path.startsWith('/v1/ref/drugs')) return { prices_as_of: '2026-06-20', data: [drug('d1', 'Glucophage', 72.5)] };
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(cleanup);

const show = (ui: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Africa/Cairo">
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
const sent = (path: string, method: string) => apiFetch.mock.calls.filter(([p, o]) => p === path && o?.method === method).map(([, o]) => o);

describe('booking a doctor', () => {
  const pick = async () => {
    fireEvent.click(await screen.findByTestId('doctor-result'));
    fireEvent.click((await screen.findAllByTestId('slot'))[0]!);
  };

  it('needs a chosen time, and does not share the record unless the patient ticks it', async () => {
    const onBooked = vi.fn();
    show(<BookDoctor onBooked={onBooked} />);
    fireEvent.click(await screen.findByTestId('doctor-result'));
    expect((screen.getByTestId('confirm-booking') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click((await screen.findAllByTestId('slot'))[0]!);
    fireEvent.click(screen.getByTestId('confirm-booking'));
    await waitFor(() => expect(onBooked).toHaveBeenCalledOnce());
    const [request] = sent('/v1/appointments', 'POST');
    expect(request.body).toEqual({ doctor_id: 'doc1', starts_at: SLOT, share_record: false, visit_type: 'new' });
    expect(request.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('explains a time that was just taken and reads the free times again', async () => {
    book = () => {
      throw new ApiRequestError(409, { code: 'APPT_SLOT_TAKEN' });
    };
    show(<BookDoctor onBooked={vi.fn()} />);
    await pick();
    fireEvent.click(screen.getByTestId('confirm-booking'));
    expect(await screen.findByText(en.errors.APPT_SLOT_TAKEN)).toBeTruthy();
    await waitFor(() => expect(apiFetch.mock.calls.filter(([p]) => p.includes('/slots')).length).toBe(2));
    expect((screen.getByTestId('confirm-booking') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('a follow-up visit', () => {
  const OPEN = { eligible: true, reason: null, lastExamDate: '2027-01-02', validUntil: '2027-01-08', remainingDays: 6, alreadyUsed: false, windowDays: 14 };
  const openDoctor = async () => {
    show(<BookDoctor onBooked={() => undefined} />);
    fireEvent.click(await screen.findByTestId('doctor-result'));
    return (await screen.findByTestId('kind-follow_up')) as HTMLButtonElement;
  };

  it('is switched off without a recent visit, says why and leads to a new visit', async () => {
    right = NO_RIGHT;
    const followUp = await openDoctor();
    expect(followUp.disabled).toBe(true);
    expect(screen.getByTestId('follow-up-no').textContent).toContain('last 14 days');
    fireEvent.click(screen.getByTestId('book-exam-instead'));
    expect(screen.getByTestId('kind-new').getAttribute('aria-pressed')).toBe('true');
  });

  it.each([['already_used', 'You have used the follow-up'], ['exam_not_completed', 'not finished yet'], ['not_offered', 'offers no follow-up'], ['expired', 'last 14 days']])('explains %s', async (reason, text) => {
    right = { ...OPEN, eligible: false, reason };
    await openDoctor();
    expect(screen.getByTestId('follow-up-no').textContent).toContain(text);
  });

  it('shows the last day and offers no later time', async () => {
    right = OPEN;
    const followUp = await openDoctor();
    expect(screen.getByTestId('follow-up-ok').textContent).toMatch(/8 Jan.*6 days left.*2 Jan/);
    fireEvent.click((await screen.findAllByTestId('slot'))[1]!);
    fireEvent.click(followUp);
    expect(screen.getAllByTestId('slot')).toHaveLength(1);
    expect((screen.getByTestId('confirm-booking') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('slot'));
    fireEvent.click(screen.getByTestId('confirm-booking'));
    await waitFor(() => expect(sent('/v1/appointments', 'POST')[0]?.body).toMatchObject({ visit_type: 'follow_up', starts_at: SLOT }));
  });
});

describe('medicines page', () => {
  it('records a dose for the exact time it was due', async () => {
    show(<PatientMedicinesPage />);
    const row = await screen.findByTestId('dose');
    expect(row.textContent).toContain('9:00'); // 07:00Z in Cairo
    fireEvent.click(within(row).getByTestId('dose-taken'));
    await waitFor(() =>
      expect(sent('/v1/patients/me/doses', 'PUT')[0]?.body).toEqual({ schedule_id: 's1', due_at: dose.due_at, status: 'taken' }),
    );
  });

  it('dates its prices and says when a price is not known', async () => {
    show(<PatientMedicinesPage />);
    fireEvent.change(screen.getByTestId('drug-query'), { target: { value: 'gluco' } });
    expect((await screen.findByTestId('price')).textContent).toBe('72.5 EGP');
    expect(screen.getByTestId('drug-prices').textContent).toContain('2026');
    fireEvent.click(screen.getByTestId('show-alternatives'));
    await waitFor(() => expect(screen.getAllByTestId('price').map((p) => p.textContent)).toContain('Price not known'));
  });
});
