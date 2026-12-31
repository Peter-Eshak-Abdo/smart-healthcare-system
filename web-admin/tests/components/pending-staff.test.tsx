import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, it, vi } from 'vitest';
import { PendingStaffRequests } from '@/components/admin/PendingStaffRequests';
import en from '@/i18n/messages/en.json';

const row = (id: string, status: string) => ({
  id, full_name: `Dr ${id}`, email: `${id}@example.test`, role: 'doctor', status, created_at: '2026-12-31T00:00:00Z',
  practitioner: { type: 'doctor', license_number: 'EG-1', license_status: 'pending', specialty_code: null },
});
vi.mock('@/lib/api/client', () => ({ apiFetch: async () => ({ data: [row('open', 'active'), row('closed', 'deactivated')] }) }));

it('asks for approval of open accounts only', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={en}>
        <PendingStaffRequests />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  expect(await screen.findByText(/Dr open/)).toBeTruthy();
  expect(screen.queryByText(/Dr closed/)).toBeNull();
});
