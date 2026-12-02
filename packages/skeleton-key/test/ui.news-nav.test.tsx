// ui-P77 nav: News item only with a session and news enabled (news-page Req 8.2 to 8.4).
// Feature: news-page, Property 4: the nav item exists exactly with a session and news
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { freshIndexedDb, installNewsFake } from './support/news-ui';

beforeEach(() => {
  resetSuggestedCountryForTest();
  installNewsFake();
});
const setLang = (l: string): void => {
  Object.defineProperty(window.navigator, 'language', { value: l, configurable: true });
};
afterEach(() => {
  Reflect.deleteProperty(window.navigator, 'language');
  cleanup();
  window.location.hash = '';
});
const cases = [
  { name: 'news', config: fixtureAppConfig.twoTypes, news: true },
  { name: 'no news', config: fixtureAppConfig.oneTypeNoNews, news: false },
] as const;
const locales = { en, uk } as const;

describe('ui-P77 nav: News item only with a session and news enabled', () => {
  for (const c of cases) {
    for (const locale of ['en', 'uk'] as const) {
      it(`${c.name}, ${locale}: session and no session`, async () => {
        const msgs = locales[locale];
        const db = freshIndexedDb();
        setLang(locale);
        const { container } = mountApp({ config: { ...c.config, locales: { ...c.config.locales, uk: {} } }, env: db.env });
        // No session: no nav at all.
        await waitFor(() => expect(document.documentElement.lang).toBe(locale));
        expect(container.querySelector('header nav')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: msgs['ui.welcome.tryDemo'] }));
        await waitFor(() => expect(container.querySelector('header nav')).toBeTruthy());
        const links = [...container.querySelectorAll('header nav a')] as HTMLAnchorElement[];
        const hrefs = links.map((a) => a.getAttribute('href'));
        if (!c.news) {
          expect(hrefs).not.toContain('#/news');
          return;
        }
        const i = hrefs.indexOf('#/news');
        expect(i).toBeGreaterThan(-1);
        expect(links[i]?.textContent).toBe(msgs['ui.nav.news']);
        expect(hrefs[i - 1]).toBe('#/guide');
        expect(hrefs[i + 1]).toBe('#/privacy');
        expect(links[i]?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        window.location.hash = '#/news';
        await waitFor(() => expect(links[i]?.getAttribute('aria-current')).toBe('page'));
      });
    }
  }
});
