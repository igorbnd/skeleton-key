// ui-P75 news-route: gated by config.news (news-page Req 2, 11.2).
// Feature: news-page, Property 2: the news route exists exactly when config.news is set
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { appConfigVariant } from './arbitraries';
import { mountApp } from './support/mount-app';
import { freshIndexedDb, installNewsFake } from './support/news-ui';

const numRuns = Math.min(Number(process.env.FC_NUM_RUNS ?? 100), 25);
beforeEach(() => resetSuggestedCountryForTest());
const setLang = (l: string): void => {
  Object.defineProperty(window.navigator, 'language', { value: l, configurable: true });
};
afterEach(() => {
  Reflect.deleteProperty(window.navigator, 'language');
  cleanup();
  window.location.hash = '';
});

describe('news route gating', () => {
  it('ui-P75 news-route: gated by config.news', async () => {
    await fc.assert(
      fc.asyncProperty(
        appConfigVariant,
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom('en', 'uk'),
        async (base, newsOn, demo, locale) => {
          cleanup();
          resetSuggestedCountryForTest();
          const config = { ...base, locales: { ...base.locales, uk: {} }, news: newsOn ? { defaultCountry: 'XX', sources: 's' } : null };
          const fake = installNewsFake();
          const msgs = locale === 'uk' ? uk : en;
          const db = freshIndexedDb();
          setLang(locale);
          const { container } = mountApp({ config, hash: '#/news', env: db.env });
          if (demo) {
            window.location.hash = '#/welcome';
            fireEvent.click(await screen.findByRole('button', { name: msgs['ui.welcome.tryDemo'] }));
            await waitFor(() => expect(container.querySelector('header nav')).toBeTruthy());
            await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(msgs['ui.nav.dashboard']));
            window.location.hash = '#/news';
            await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe(msgs['ui.nav.dashboard']));
          }
          await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeTruthy());
          const h1 = screen.getByRole('heading', { level: 1 }).textContent;
          if (newsOn) {
            expect(h1).toBe(msgs['ui.news.title']);
            expect(container.querySelector('section.sk-news-panel')).toBeTruthy();
          } else {
            expect(h1).toBe(msgs['ui.notFound.title']);
            expect(container.querySelector('[data-slot="news"]')).toBeNull();
            expect(container.querySelector('[data-slot="news-link"]')).toBeNull();
            expect(container.querySelector('a[href="#/news"]')).toBeNull();
            expect(fake.calls).toEqual([]);
          }
        },
      ),
      { numRuns },
    );
  }, 300_000);
});
