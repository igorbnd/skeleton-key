// Settings > news country (Req 14.1, 14.3, 14.4, 15.1, 15.2, 11.3, 11.4). Demo vault, injected IndexedDB.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseVault } from '../src/core';
import en from '../src/i18n/locales/en.json';
import { MemoryAdapter } from '../src/storage';
import { resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { fixtureAppConfig } from './arbitraries';
import { freshIndexedDb, installNewsFake } from './support/news-ui';
import { mountApp } from './support/mount-app';
// jsdom's Blob lacks arrayBuffer(); the memory adapter's save hashes through it.
const proto = Object.getPrototypeOf(new TextEncoder().encode('')) as { arrayBuffer?: () => Promise<ArrayBuffer> };
proto.arrayBuffer ??= function (this: Uint8Array): Promise<ArrayBuffer> {
  return Promise.resolve(this.slice().buffer);
};

const config = fixtureAppConfig.twoTypes;
const APP = config.id;
const name = (code: string): string => new Intl.DisplayNames('en', { type: 'region' }).of(code) ?? code;
beforeEach(() => {
  resetSuggestedCountryForTest();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});
async function openSettings(db = freshIndexedDb(), where: string | null = null) {
  const fake = installNewsFake({ where });
  mountApp({ config, env: db.env });
  fireEvent.click(await screen.findByRole('button', { name: en['ui.welcome.tryDemo'] }));
  await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
  window.location.hash = '#/settings';
  await screen.findByText(en['ui.settings.news.change']);
  return { db, fake };
}
/** Records the text of every vault write while the real adapter still runs. */
function spyWrites(): string[] {
  const texts: string[] = [];
  const orig = MemoryAdapter.prototype.writeVault;
  vi.spyOn(MemoryAdapter.prototype, 'writeVault').mockImplementation(function (this: MemoryAdapter, text, expected) {
    texts.push(text);
    return orig.call(this, text, expected);
  });
  return texts;
}
describe('Settings news section', () => {
  it('shows the current country and persists a choice to the preference store and the vault', async () => {
    const writes = spyWrites();
    const db2 = freshIndexedDb();
    await db2.write(APP, 'newsCountry', 'GB');
    await openSettings(db2, 'GB');
    expect(await screen.findByText(interp(en['ui.settings.news.current'], name('GB')))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: en['ui.settings.news.change'] }));
    fireEvent.click(await screen.findByRole('radio', { name: name('XX') }));
    await waitFor(async () => expect(await db2.read(APP, 'newsCountry')).toBe('XX'));
    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    const vault = parseVault(writes.at(-1) ?? '');
    expect(vault.ok && vault.value.settings.newsCountry).toBe('XX');
    expect((await screen.findAllByText(en['ui.settings.news.saved'])).length).toBeGreaterThan(0);
  });
  it('persists the suggestion switch to both stores', async () => {
    const writes = spyWrites();
    const { db } = await openSettings();
    fireEvent.click(screen.getByRole('switch', { name: en['ui.settings.news.noSuggest'] }));
    await waitFor(async () => expect(await db.read(APP, 'newsSuggestionDisabled')).toBe('true'));
    await waitFor(() => expect(writes.length).toBeGreaterThan(0));
    const vault = parseVault(writes.at(-1) ?? '');
    expect(vault.ok && vault.value.settings.newsSuggestionDisabled).toBe(true);
    expect((screen.getByRole('switch') as HTMLInputElement).checked).toBe(true);
  });
  it('keeps the preference and shows the storage message when the vault save fails', async () => {
    vi.spyOn(MemoryAdapter.prototype, 'writeVault').mockResolvedValue({ ok: false, error: 'WRITE_FAILED' });
    const { db } = await openSettings();
    fireEvent.click(screen.getByRole('switch', { name: en['ui.settings.news.noSuggest'] }));
    await waitFor(() => expect(screen.getAllByText(en['storage.error.WRITE_FAILED']).length).toBeGreaterThan(0));
    expect(await db.read(APP, 'newsSuggestionDisabled')).toBe('true');
  });
  it('makes no /api/where call after a choice or with suggestions disabled', async () => {
    const db = freshIndexedDb();
    await db.write(APP, 'newsCountry', 'GB');
    const { fake } = await openSettings(db, 'FR');
    expect(fake.whereCalls()).toHaveLength(0);
    cleanup();
    resetSuggestedCountryForTest();
    const db3 = freshIndexedDb();
    await db3.write(APP, 'newsSuggestionDisabled', 'true');
    const { fake: fake3 } = await openSettings(db3, 'FR');
    expect(fake3.whereCalls()).toHaveLength(0);
    cleanup();
    resetSuggestedCountryForTest();
    // news-page Req 5.6: no choice and suggestions on, still no call (Settings never asks).
    const { fake: fake4 } = await openSettings(freshIndexedDb(), 'FR');
    expect(fake4.whereCalls()).toHaveLength(0);
  });
  it('renders nothing for news when config.news is null', async () => {
    installNewsFake();
    mountApp({ config: fixtureAppConfig.oneTypeNoNews, env: freshIndexedDb().env });
    fireEvent.click(await screen.findByRole('button', { name: en['ui.welcome.tryDemo'] }));
    await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
    window.location.hash = '#/settings';
    await screen.findByText(en['ui.settings.language']);
    expect(screen.queryByText(en['ui.settings.news.heading'])).toBeNull();
  });
});
function interp(tpl: string, country: string): string {
  return tpl.replace('{country}', country);
}
