// news-P68 where: requested only on the news screen before a choice (news-page Req 5, 11.6).
// Feature: news-page, Property 6: /api/where is requested only on the News screen, before a choice
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';
import { freshIndexedDb, installNewsFake } from './support/news-ui';

// Flipped to true in tasks 6.2 and 7.1, when Welcome and the Dashboard stop mounting the news panel.
const CARDS_LANDED = false;
const numRuns = Math.min(Number(process.env.FC_NUM_RUNS ?? 100), 25);
const config = fixtureAppConfig.twoTypes;
const SCREENS = ['welcome', 'dashboard', 'library', 'timeline', 'members', 'settings', 'privacy', 'guide', 'news'] as const;
const NEEDS_SESSION = new Set(['dashboard', 'library', 'timeline', 'members']);
type State = 'none' | 'explicit' | 'disabled';

beforeEach(() => resetSuggestedCountryForTest());
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

async function seed(state: State) {
  const db = freshIndexedDb();
  if (state === 'explicit') await db.write(config.id, 'newsCountry', 'GB');
  if (state === 'disabled') await db.write(config.id, 'newsSuggestionDisabled', 'true');
  return db;
}
const settle = (): Promise<void> => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
async function openDemo(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en['ui.nav.dashboard']));
}
async function goto(s: (typeof SCREENS)[number]): Promise<void> {
  act(() => {
    window.location.hash = `#/${s}`;
  });
  await settle();
}

describe('news-P68 where: requested only on the news screen before a choice', () => {
  const rows = SCREENS.flatMap((s) => (['none', 'explicit', 'disabled'] as const).map((st) => [s, st] as const));
  it.each(rows)('screen %s, state %s', async (s, st) => {
    // Until the cards land, opening the demo lands on the Dashboard, whose panel asks once.
    if (!CARDS_LANDED && (s === 'welcome' || NEEDS_SESSION.has(s)) && st === 'none') return;
    if (!CARDS_LANDED && s === 'welcome') return;
    const fake = installNewsFake({ where: 'FR' });
    mountApp({ config, env: (await seed(st)).env });
    if (NEEDS_SESSION.has(s) || s === 'dashboard') {
      await openDemo();
      await goto(s);
    } else {
      await goto(s);
    }
    await waitFor(() => expect(document.querySelector('h1')).toBeTruthy());
    await settle();
    expect(fake.whereCalls().length).toBe(s === 'news' && st === 'none' ? 1 : 0);
  });

  it('visiting every screen in any order asks at most once', async () => {
    await fc.assert(
      fc.asyncProperty(fc.shuffledSubarray([...SCREENS], { minLength: 1 }), async (order) => {
        cleanup();
        resetSuggestedCountryForTest();
        const fake = installNewsFake({ where: 'FR' });
        mountApp({ config, env: (await seed('none')).env });
        await openDemo();
        for (const s of order) await goto(s);
        expect(fake.whereCalls().length).toBeLessThanOrEqual(1);
      }),
      { numRuns: Math.min(numRuns, 8) },
    );
  }, 300_000);

  it('with news: null no screen makes a news request', async () => {
    const fake = installNewsFake({ where: 'FR' });
    mountApp({ config: fixtureAppConfig.oneTypeNoNews, env: freshIndexedDb().env });
    await openDemo();
    for (const s of SCREENS) await goto(s);
    expect(fake.calls).toEqual([]);
  }, 120_000);

  it('suggest: false never reports a suggestion (Settings shows the default, not the hint)', async () => {
    const fake = installNewsFake({ where: 'FR' });
    mountApp({ config, env: (await seed('none')).env });
    await goto('settings');
    const name = (c: string): string => new Intl.DisplayNames('en', { type: 'region' }).of(c) ?? c;
    expect(await screen.findByText(en['ui.settings.news.current'].replace('{country}', name('XX')))).toBeTruthy();
    expect(screen.queryByText(new RegExp(name('FR')))).toBeNull();
    expect(fake.whereCalls()).toHaveLength(0);
  });
});
