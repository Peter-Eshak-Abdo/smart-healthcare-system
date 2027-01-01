import pages from './pages.json';

export interface GuideStep {
  /** CSS selector of the thing the step talks about; the first one on the page is used. */
  target: string;
  ar: string;
  en: string;
}
export interface Guide {
  id: string;
  match: string;
  title: { ar: string; en: string };
  intro: { ar: string; en: string };
  steps: GuideStep[];
}
export const GUIDES = pages as Guide[];

const toRegExp = (pattern: string) =>
  new RegExp(`^(?:${pattern.split('|').map((p) => p.replace(/:id/g, '[^/]+').replace(/\*/g, '.*')).join('|')})$`);
const RULES = GUIDES.map((guide) => ({ guide, test: toRegExp(guide.match) }));

/** The guide of a page. Every address has one: unknown addresses get the guide of the "page not found" page. */
export function guideFor(pathname: string): Guide {
  const path = pathname.replace(/^\/(ar|en)(?=\/|$)/, '').replace(/\/$/, '') || '/';
  return RULES.find((r) => r.test.test(path))!.guide;
}

/** What "Listen to Guide" reads. */
export const spoken = (guide: Guide, locale: 'ar' | 'en'): string =>
  [guide.intro[locale], ...guide.steps.map((s, i) => `${i + 1}. ${s[locale]}`)].join('\n');

/** The first visible element of a step, or null when the page has none right now (an empty list, for example). */
export function findTarget(step: GuideStep): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>(step.target)].find((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && !el.closest('[role="dialog"]');
    }) ?? null
  );
}
