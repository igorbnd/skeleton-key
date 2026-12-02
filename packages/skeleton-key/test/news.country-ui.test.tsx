// Country_Banner, picker and /api/where call counts (Req 11.3, 11.4, 13.1, 13.4, 13.6, 14.3, 15.1; 15.1 hook cases).
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { freshIndexedDb, installNewsFake, item, newsBody } from './support/news-ui';
import { mountApp } from './support/mount-app';
// jsdom's Blob lacks arrayBuffer(); the memory adapter's save hashes through it.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

const config = fixtureAppConfig.twoTypes;
const APP = config.id;
const interp = (tpl: string, vars: Record<string, string>): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), tpl);
const name = (code: string): string => new Intl.DisplayNames('en', { type: 'region' }).of(code) ?? code;
beforeEach(() => {
  resetSuggestedCountryForTest();
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
});
describe('Country_Banner wording', () => {
  it('words a suggestion as a proposal and stores nothing until the user chooses', async () => {
    const db = freshIndexedDb();
    const fake = installNewsFake({ where: 'GB', news: (c) => newsBody([item(1, { title: `News ${c}` })]) });
    mountApp({ config, hash: '#/news', env: db.env });
    await screen.findByText('News GB');
    expect(screen.getByText(interp(en['ui.news.banner.suggested'], { country: name('GB') }))).toBeTruthy();
    expect(screen.queryByText(interp(en['ui.news.banner.showing'], { country: name('GB') }))).toBeNull();
    expect(await db.read(APP, 'newsCountry')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['ui.news.banner.use'] }));
    await waitFor(async () => expect(await db.read(APP, 'newsCountry')).toBe('GB'));
    await screen.findByText(interp(en['ui.news.banner.showing'], { country: name('GB') }));
    expect(screen.queryByRole('button', { name: en['ui.news.banner.use'] })).toBeNull();
    expect(fake.whereCalls()).toHaveLength(1);
  });
  it('words an explicit choice as "Showing news for"', async () => {
    const db = freshIndexedDb();
    await db.write(APP, 'newsCountry', 'GB');
    installNewsFake({ where: 'FR' });
    mountApp({ config, hash: '#/news', env: db.env });
    expect(await screen.findByText(interp(en['ui.news.banner.showing'], { country: name('GB') }))).toBeTruthy();
    expect(screen.queryByRole('button', { name: en['ui.news.banner.use'] })).toBeNull();
  });
  it('words the configured default as "Showing news for" with no suggestion', async () => {
    installNewsFake({ where: null });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    expect(await screen.findByText(/^Showing news for/)).toBeTruthy();
  });
});
describe('Country picker', () => {
  it('moves focus into the dialog, returns it to Change, announces and refetches on a choice', async () => {
    const db = freshIndexedDb();
    const fake = installNewsFake({ where: 'GB' });
    mountApp({ config, hash: '#/news', env: db.env });
    await screen.findByText('Headline 1');
    const change = screen.getByRole('button', { name: en['ui.news.banner.change'] });
    fireEvent.click(change);
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(change));
    fireEvent.click(change);
    const other = await screen.findByRole('radio', { name: name('XX') });
    fireEvent.click(other);
    await waitFor(async () => expect(await db.read(APP, 'newsCountry')).toBe('XX'));
    await waitFor(() => expect(fake.newsCalls()).toContain('/api/news?country=XX'));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent ?? '').toContain(interp(en['ui.news.announce.country'], { country: name('XX') })),
    );
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: en['ui.news.banner.change'] })));
  });
  it('ignores an invalid stored value and falls back to the default', async () => {
    const db = freshIndexedDb();
    await db.write(APP, 'newsCountry', 'gbr');
    installNewsFake({ where: null });
    mountApp({ config, hash: '#/news', env: db.env });
    await screen.findByText('Headline 1');
    expect(screen.getByText(interp(en['ui.news.banner.showing'], { country: name('XX') }))).toBeTruthy();
  });
});
describe('/api/where call counts', () => {
  it('is called exactly once on the News screen with no choice, and by no other screen', async () => {
    const fake = installNewsFake({ where: 'GB' });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await screen.findByText('Headline 1');
    expect(fake.whereCalls()).toHaveLength(1);
    for (const h of ['#/welcome', '#/settings', '#/privacy']) {
      act(() => {
        window.location.hash = h;
      });
      await waitFor(() => expect(document.querySelector('h1')).toBeTruthy());
    }
    expect(fake.whereCalls()).toHaveLength(1);
  });
  it('is never called once a country was chosen', async () => {
    const db = freshIndexedDb();
    await db.write(APP, 'newsCountry', 'GB');
    const fake = installNewsFake({ where: 'FR' });
    mountApp({ config, hash: '#/news', env: db.env });
    await screen.findByText('Headline 1');
    expect(fake.whereCalls()).toHaveLength(0);
  });
  it('is never called with suggestions disabled', async () => {
    const db = freshIndexedDb();
    await db.write(APP, 'newsSuggestionDisabled', 'true');
    const fake = installNewsFake({ where: 'FR' });
    mountApp({ config, hash: '#/news', env: db.env });
    await screen.findByText('Headline 1');
    expect(fake.whereCalls()).toHaveLength(0);
    expect(fake.newsCalls()).toEqual(['/api/news?country=XX']);
  });
  it('is not called again after the user chooses from a suggestion', async () => {
    const fake = installNewsFake({ where: 'GB' });
    mountApp({ config, hash: '#/news', env: freshIndexedDb().env });
    await screen.findByText('Headline 1');
    fireEvent.click(screen.getByRole('button', { name: en['ui.news.banner.use'] }));
    await screen.findByText(interp(en['ui.news.banner.showing'], { country: name('GB') }));
    expect(fake.whereCalls()).toHaveLength(1);
  });
});
