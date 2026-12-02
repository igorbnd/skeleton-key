// ui-P75 news-route: gated by config.news (news-page Req 2, 11.2).
// Feature: news-page, Property 2: the news route exists exactly when config.news is set
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { appConfigVariant, fixtureAppConfig } from './arbitraries';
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

const config = fixtureAppConfig.twoTypes;
const card = (): Element | null => document.querySelector('[data-slot="news-link"]');
const noPanel = (): void => {
  expect(document.querySelector('section.sk-news-panel')).toBeNull();
  expect(document.querySelector('.sk-news-banner')).toBeNull();
  expect(document.querySelector('.sk-news-item')).toBeNull();
};
const STORED = ['none', 'explicit', 'disabled'] as const;

describe('news link card on Welcome', () => {
  // Feature: news-page, Property 3 (Welcome half) and Property 5 (DOM half)
  it('ui-P76 news-link: welcome and dashboard make no news request (Welcome)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...STORED), async (state) => {
        cleanup();
        resetSuggestedCountryForTest();
        const fake = installNewsFake({ where: 'FR' });
        const db = freshIndexedDb();
        if (state === 'explicit') await db.write(config.id, 'newsCountry', 'GB');
        if (state === 'disabled') await db.write(config.id, 'newsSuggestionDisabled', 'true');
        mountApp({ config, env: db.env });
        await waitFor(() => expect(card()).toBeTruthy());
        // The Dashboard (demo session) is quiet too.
        fireEvent.click(screen.getByRole('button', { name: en['ui.welcome.tryDemo'] }));
        await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.nav.dashboard']));
        await waitFor(() => expect(card()).toBeTruthy());
        await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
        expect(fake.calls).toEqual([]);
        expect(card()?.querySelector('a')?.getAttribute('href')).toBe('#/news');
        noPanel();
        // ui-P78 DOM half: a country and one aria-hidden flag only after an explicit choice.
        const country = card()?.querySelector('.sk-news-link-country') ?? null;
        if (state === 'explicit') {
          await waitFor(() => expect(card()?.querySelector('.sk-news-link-country')).toBeTruthy());
          expect(card()?.textContent).toContain(new Intl.DisplayNames('en', { type: 'region' }).of('GB'));
          expect(card()?.querySelectorAll('svg[aria-hidden="true"]').length).toBeGreaterThanOrEqual(1);
        } else {
          expect(country).toBeNull();
          expect(card()?.textContent).not.toContain('France');
        }
      }),
      { numRuns: 6 },
    );
  }, 300_000);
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
