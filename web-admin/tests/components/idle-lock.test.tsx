import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdleLock } from '@/components/shell/IdleLock';
import ar from '@/i18n/messages/ar.json';

const reauthWithPassword = vi.fn();
const reauthWithTotp = vi.fn();
vi.mock('@/lib/auth/reauth', () => ({
  reauthWithPassword: (...a: unknown[]) => reauthWithPassword(...a),
  reauthWithTotp: (...a: unknown[]) => reauthWithTotp(...a),
}));

beforeEach(() => {
  reauthWithPassword.mockReset();
  reauthWithTotp.mockReset();
});
afterEach(cleanup);

/** A shell with an unsaved draft + the lock, like AppShell. */
function Shell({ onSignOut = () => undefined }: { onSignOut?: () => void }) {
  const [locked, setLocked] = useState(false);
  const [draft, setDraft] = useState('');
  return (
    <>
      <div id="app-shell-content">
        <input aria-label="draft" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button type="button" onClick={() => setLocked(true)}>
          lock
        </button>
      </div>
      <IdleLock locked={locked} arabic onUnlock={() => setLocked(false)} onSignOut={onSignOut} />
    </>
  );
}

const lockIt = () => fireEvent.click(screen.getByText('lock'));

describe('IdleLock', () => {
  it('renders nothing while unlocked', () => {
    render(<NextIntlClientProvider locale="ar" messages={ar}><Shell /></NextIntlClientProvider>);
    expect(screen.queryByTestId('idle-lock')).toBeNull();
  });

  it('locks: dialog appears, app behind is inert, and the unsaved draft is kept after re-auth', async () => {
    reauthWithPassword.mockResolvedValue({ status: 'ok' });
    render(<NextIntlClientProvider locale="ar" messages={ar}><Shell /></NextIntlClientProvider>);
    fireEvent.change(screen.getByLabelText('draft'), { target: { value: 'Augmentin 1g x2' } });
    lockIt();

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('الجلسة اتقفلت لعدم النشاط')).toBeTruthy();
    expect(document.getElementById('app-shell-content')?.hasAttribute('inert')).toBe(true);
    expect(screen.getByTestId('idle-lock-submit').hasAttribute('disabled')).toBe(true); // needs a password

    fireEvent.change(screen.getByTestId('idle-lock-password'), { target: { value: 'secret-pass' } });
    fireEvent.click(screen.getByTestId('idle-lock-submit'));
    await waitFor(() => expect(screen.queryByTestId('idle-lock')).toBeNull());

    expect(reauthWithPassword).toHaveBeenCalledWith('secret-pass');
    expect(document.getElementById('app-shell-content')?.hasAttribute('inert')).toBe(false);
    expect((screen.getByLabelText('draft') as HTMLInputElement).value).toBe('Augmentin 1g x2'); // draft preserved
  });

  it('a wrong password shows an error and stays locked', async () => {
    reauthWithPassword.mockRejectedValue(new Error('auth/wrong-password'));
    render(<NextIntlClientProvider locale="ar" messages={ar}><Shell /></NextIntlClientProvider>);
    lockIt();
    fireEvent.change(screen.getByTestId('idle-lock-password'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByTestId('idle-lock-submit'));
    expect(await screen.findByTestId('idle-lock-error')).toBeTruthy();
    expect(screen.getByTestId('idle-lock')).toBeTruthy();
  });

  it('MFA accounts continue with the 6-digit authenticator code', async () => {
    reauthWithPassword.mockResolvedValue({ status: 'mfa', resolver: { hints: [] } });
    reauthWithTotp.mockResolvedValue(undefined);
    render(<NextIntlClientProvider locale="ar" messages={ar}><Shell /></NextIntlClientProvider>);
    lockIt();
    fireEvent.change(screen.getByTestId('idle-lock-password'), { target: { value: 'pw' } });
    fireEvent.click(screen.getByTestId('idle-lock-submit'));

    const code = await screen.findByTestId('idle-lock-code');
    fireEvent.change(code, { target: { value: '12a3456' } }); // non-digits dropped, max 6
    expect((code as HTMLInputElement).value).toBe('123456');
    fireEvent.click(screen.getByTestId('idle-lock-submit'));
    await waitFor(() => expect(screen.queryByTestId('idle-lock')).toBeNull());
    expect(reauthWithTotp).toHaveBeenCalledWith({ hints: [] }, '123456');
  });

  it('offers sign out', () => {
    const onSignOut = vi.fn();
    render(<NextIntlClientProvider locale="ar" messages={ar}><Shell onSignOut={onSignOut} /></NextIntlClientProvider>);
    lockIt();
    fireEvent.click(screen.getByTestId('idle-lock-signout'));
    expect(onSignOut).toHaveBeenCalled();
  });
});
