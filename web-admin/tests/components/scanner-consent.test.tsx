import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PatientScannerPage from '@/app/[locale]/(patient)/patient/scanner/page';
import { ApiRequestError } from '@/lib/api/errors';
import en from '@/i18n/messages/en.json';

const apiFetch = vi.fn();
vi.mock('@/lib/api/client', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));
vi.mock('@/lib/vision/compress', () => ({ compressImage: async (f: Blob) => f }));
vi.mock('@/components/three/SmartVisionScanner', () => ({ SmartVisionScanner: () => null }));

let agreed = false;
beforeEach(() => {
  agreed = false;
  apiFetch.mockReset();
  apiFetch.mockImplementation(async (path: string) => {
    if (path === '/v1/patients/me/consents') {
      agreed = true;
      return {};
    }
    if (!agreed) throw new ApiRequestError(403, { code: 'RBAC_FORBIDDEN', detail: 'consent_required' });
    return { summary: 'All normal', abnormal_values: [], next_steps: [], provider: 'gemini' };
  });
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <PatientScannerPage />
    </NextIntlClientProvider>,
  );
  fireEvent.change(screen.getByTestId('vision-gallery-input'), {
    target: { files: [new File(['x'], 'lab.jpg', { type: 'image/jpeg' })] },
  });
});
afterEach(cleanup);

it('asks before analysing a photo, then analyses the same photo', async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'I agree, analyse it' }));
  await screen.findByText('All normal');
  expect(apiFetch.mock.calls.map((c) => c[0])).toEqual([
    '/v1/ai/vision/lab-report',
    '/v1/patients/me/consents',
    '/v1/ai/vision/lab-report',
  ]);
  expect(apiFetch.mock.calls[1]![1].body).toEqual({ type: 'ai_vision', version: '1.0', granted: true });
});

it('sends nothing after a refusal', async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'No' }));
  await waitFor(() => expect(screen.queryByTestId('vision-consent')).toBeNull());
  expect(apiFetch).toHaveBeenCalledTimes(1);
});
