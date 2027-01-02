import { act, cleanup, render, waitFor } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { RoleIconSync } from '@/components/brand/RoleIconSync';
import { setCurrentRole } from '@/lib/auth/current-role';
import { PORTALS } from '@/lib/auth/roles';
import { SIGNED_OUT } from '@/lib/auth/signed-out';

const HEAD = '<title>x</title><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">';
const links = () => [...document.head.querySelectorAll('link')].map((l) => l.getAttribute('href'));
const show = (locale = 'ar') => render(<NextIntlClientProvider locale={locale} messages={{}}><RoleIconSync generalTitle="نظام الرعاية الصحية الذكي" /></NextIntlClientProvider>);
const doctor = ['/brand/roles/doctor.png', '/brand/roles/doctor.svg', '/brand/roles/doctor.png', '/brand/roles/doctor.webmanifest'];
const general = ['/favicon.ico', '/icon.svg', '/apple-touch-icon.png', '/manifest.webmanifest'];

beforeEach(() => {
  document.head.innerHTML = HEAD;
  localStorage.clear();
  setCurrentRole(null);
});
afterEach(cleanup);

it('the tab follows the role after sign-in, stays on other pages and after a reload, and is general after sign-out', async () => {
  const first = show();
  expect(links()).toEqual(general);
  act(() => setCurrentRole('doctor'));
  await waitFor(() => expect(links()).toEqual(doctor));
  expect(document.title).toBe('سمارت هيلث · الطبيب');
  // Out of the portal, for example to the privacy page.
  act(() => setCurrentRole(null));
  expect(links()).toEqual(doctor);
  first.unmount();
  document.head.innerHTML = HEAD;
  show();
  await waitFor(() => expect(links()).toEqual(doctor));
  act(() => void window.dispatchEvent(new Event(SIGNED_OUT)));
  await waitFor(() => expect(links()).toEqual(general));
  expect(document.title).toBe('نظام الرعاية الصحية الذكي');
  expect(localStorage.length).toBe(0);
});

it('paints again when the next page brings its own head', async () => {
  show('en');
  act(() => setCurrentRole('secretary'));
  await waitFor(() => expect(document.title).toBe('SmartHealth · Secretary'));
  document.head.innerHTML = HEAD;
  await waitFor(() => expect(links()[3]).toBe('/brand/roles/secretary-en.webmanifest'));
  expect(document.title).toBe('SmartHealth · Secretary');
});

it('every role has its pictures and its install files', () => {
  const at = (f: string) => join(process.cwd(), 'public', f);
  for (const role of [...PORTALS.map((p) => p.role), 'pharmacy_manager', 'pharmacy_staff']) {
    for (const lang of ['', '-en']) {
      const manifest = JSON.parse(readFileSync(at(`brand/roles/${role}${lang}.webmanifest`), 'utf8')) as { id: string; icons: Array<{ src: string }> };
      expect(manifest.id).toBe('/?app=smarthealth');
      for (const i of manifest.icons) expect(existsSync(at(i.src)), i.src).toBe(true);
    }
  }
});
