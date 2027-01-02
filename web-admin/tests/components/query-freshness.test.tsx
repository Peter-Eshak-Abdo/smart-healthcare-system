import { useQuery } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import messages from '@/i18n/messages/en.json';
import { AppProviders } from '@/components/providers/AppProviders';
import { apiFetch } from '@/lib/api/client';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/patient', useRouter: () => ({}) }));
vi.mock('@/lib/firebase/client', () => ({ getFirebaseIdToken: async () => 'token', startSessionCookieSync: () => () => undefined }));

function Page() {
  const q = useQuery({ queryKey: ['list'], queryFn: () => apiFetch<{ n: number }>('/v1/list') });
  return <p>{`answer ${q.data?.n ?? ''}`}</p>;
}
function Site() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}>page</button>
      {open ? <Page /> : null}
    </>
  );
}

describe('going back to a page', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the known answer without a request, until something was saved', async () => {
    let asked = 0;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'GET') asked += 1;
      return Response.json({ n: asked });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AppProviders title="SmartHealth"><Site /></AppProviders>
      </NextIntlClientProvider>,
    );
    await screen.findByText('answer 1');
    const leaveAndReturn = () => {
      act(() => screen.getByRole('button').click());
      act(() => screen.getByRole('button').click());
    };

    leaveAndReturn();
    await screen.findByText('answer 1');
    expect(asked).toBe(1);

    await act(async () => void (await apiFetch('/v1/other', { method: 'POST', body: {} })));
    expect(asked).toBe(1);
    leaveAndReturn();
    await screen.findByText('answer 2');
  });
});
