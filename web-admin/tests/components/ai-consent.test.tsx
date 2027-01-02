import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import PatientSecurityPage from '@/app/[locale]/(patient)/patient/security/page';
import en from '@/i18n/messages/en.json';

const apiFetch = vi.fn();
vi.mock('@/lib/api/client', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));
vi.mock('@/lib/auth/passkeys', () => ({ passkeysAvailable: async () => false, listPasskeys: async () => [], addPasskey: vi.fn(), removePasskey: vi.fn() }));
vi.mock('@/components/patient/StepUpProvider', () => ({ useStepUp: () => vi.fn(), useConfirmPassword: () => vi.fn() }));
vi.mock('@/components/profile/SignIns', () => ({ SignIns: () => null }));
vi.mock('@/components/patient/FaceEnrolment', () => ({ FaceEnrolment: () => null }));
afterEach(cleanup);

it('withdraws both AI consents with one button', async () => {
  apiFetch.mockResolvedValue({ enrolled: false, enrolled_at: null, needs_reenrolment: false });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="Africa/Cairo">
        <PatientSecurityPage />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByTestId('ai-stop'));
  await screen.findByText(en.patientPortal.security.aiStopped);
  const sent = apiFetch.mock.calls.filter((c) => c[0] === '/v1/patients/me/consents').map((c) => c[1].body);
  expect(sent).toEqual([
    { type: 'ai_assistant', version: '1.0', granted: false },
    { type: 'ai_vision', version: '1.0', granted: false },
  ]);
});
