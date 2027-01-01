import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ar from '@/i18n/messages/ar.json';
import en from '@/i18n/messages/en.json';

let path = '/en/patient/medicines';
vi.mock('next/navigation', () => ({ usePathname: () => path, useRouter: () => ({ push: vi.fn() }) }));

const { PasswordField } = await import('@/components/common/PasswordField');
const { SettingsHub } = await import('@/components/settings/SettingsHub');
const { GuidePanel } = await import('@/components/guide/GuidePanel');
const { GuideTour } = await import('@/components/guide/GuideTour');
const { GUIDES, guideFor } = await import('@/lib/guides/find');
const { PREFS_KEY, resetPreferences } = await import('@/lib/prefs/preferences');

afterEach(cleanup);
const show = (ui: React.ReactNode, locale: 'ar' | 'en' = 'en') =>
  render(<NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : ar} timeZone="Africa/Cairo">{ui}</NextIntlClientProvider>);
const root = document.documentElement;
const stored = () => JSON.parse(window.localStorage.getItem(PREFS_KEY)!) as Record<string, unknown>;

describe('show password', () => {
  for (const [locale, showIt, hideIt] of [['en', 'Show password', 'Hide password'], ['ar', 'اظهر كلمة السر', 'اخفي كلمة السر']] as const) {
    it(`works and says what it does (${locale})`, () => {
      show(<PasswordField id="pw" defaultValue="secret-1" />, locale);
      const box = document.getElementById('pw') as HTMLInputElement;
      expect(box.type).toBe('password');
      const eye = screen.getByRole('button', { name: showIt });
      expect(eye.tabIndex).toBe(0);
      fireEvent.click(eye);
      expect(box.type).toBe('text');
      expect(box.value).toBe('secret-1');
      fireEvent.click(screen.getByRole('button', { name: hideIt }));
      expect(box.type).toBe('password');
    });
  }
});

describe('settings', () => {
  beforeEach(() => act(() => resetPreferences()));
  it('Senior Comfort: large type, no motion, labels, slow voice, and it is remembered', () => {
    show(<SettingsHub onClose={() => undefined} />);
    fireEvent.click(screen.getByTestId('preset-senior'));
    expect(stored()).toMatchObject({ preset: 'senior', font: 'xl', motion: 'reduced', labels: true, simple: true, voice: { autoRead: true } });
    expect(root.dataset).toMatchObject({ motion: 'reduced', labels: '', simple: '' });
    fireEvent.click(screen.getByTestId('preset-standard'));
    expect(stored()).toMatchObject({ preset: 'standard', font: 'normal', motion: 'full' });
  });
  it('changes one thing at a time as well', () => {
    show(<SettingsHub onClose={() => undefined} />);
    fireEvent.click(screen.getByTestId('themes').querySelector('[data-value="sunlight"]')!);
    fireEvent.click(screen.getByTestId('vision').querySelector('[data-value="protanopia"]')!);
    fireEvent.click(screen.getByTestId('notify-medicines'));
    expect(root.dataset).toMatchObject({ theme: 'sunlight', vision: 'protanopia' });
    expect(stored()).toMatchObject({ notify: { medicines: false, emergency: true } });
  });
});

describe('guides', () => {
  const pages = (dir: string, at = ''): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      if (d.isDirectory()) return pages(join(dir, d.name), d.name.startsWith('(') ? at : `${at}/${d.name}`);
      return d.name === 'page.tsx' ? [at || '/'] : [];
    });
  const all = pages(join(process.cwd(), 'app/[locale]'));
  it.each(all.filter((p) => !p.includes('...')))('%s has its own guide', (route) => {
    const address = route.replace(/\[\w+\]/g, 'abc123');
    expect(guideFor(address).id).not.toBe('not-found');
    expect(guideFor(`/en${address}`)).toBe(guideFor(address));
  });
  it('every guide has steps, both languages, pictures and a film', () => {
    for (const g of GUIDES) {
      expect(g.steps.length).toBeGreaterThan(0);
      for (const s of [g.title, g.intro, ...g.steps]) expect(s.ar && s.en).toBeTruthy();
      for (const locale of ['ar', 'en']) {
        expect(existsSync(`public/guides/images/${g.id}.${locale}.webp`), `${g.id} picture`).toBe(true);
        expect(existsSync(`public/guides/videos/${g.id}.${locale}.webm`), `${g.id} film`).toBe(true);
      }
    }
  });
  it('shows the steps of the open page, and a storyboard when the film cannot load', () => {
    path = '/en/patient/medicines';
    show(<GuidePanel onClose={() => undefined} />);
    expect(screen.getByTestId('guide-panel').textContent).toContain('My medicines');
    fireEvent.error(screen.getByTestId('guide-video'));
    expect(screen.getByTestId('guide-storyboard')).toBeTruthy();
  });
  it('walks through the page step by step', () => {
    path = '/en/login';
    const done = vi.fn();
    show(<GuideTour onClose={done} />);
    const { steps } = guideFor(path);
    for (const s of steps) {
      expect(document.body.textContent).toContain(s.en);
      fireEvent.click(screen.getByTestId('tour-next'));
    }
    expect(done).toHaveBeenCalledTimes(1);
  });
});
