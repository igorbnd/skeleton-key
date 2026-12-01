import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyVault } from '../src/storage';
import {
  NEWS_COUNTRY_PREF,
  NEWS_SUGGESTION_DISABLED_PREF,
  applyCountryChoice,
  applySuggestionToggle,
  buildNewsSettingsModel,
} from '../src/ui/forms/news-settings';
import { loadSuggestedCountry, resetSuggestedCountryForTest } from '../src/ui/screens/news/use-news-country';
import { installNewsFetchGuard, setFetchFake, uninstallNewsFetchGuard } from './support/news-fetch-guard';
import { counterIds, testConfig } from './support/stubs';

const vault = createEmptyVault(testConfig, { now: () => 0, nextId: counterIds('v') });

beforeAll(() => installNewsFetchGuard());
afterEach(() => {
  setFetchFake(null);
  resetSuggestedCountryForTest();
});
afterAll(() => uninstallNewsFetchGuard());

describe('news settings: choice validation', () => {
  it('accepts a code in either case and writes preference and vault', () => {
    const r = applyCountryChoice('gb', { vault, vaultWritable: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.prefWrite).toEqual({ key: NEWS_COUNTRY_PREF, value: 'GB' });
    expect(r.nextVault?.settings.newsCountry).toBe('GB');
  });
  it('writes only the preference when the session is not writable or absent', () => {
    for (const target of [{ vault, vaultWritable: false }, { vault: null, vaultWritable: true }]) {
      const r = applyCountryChoice('UA', target);
      expect(r.ok && r.nextVault).toBeNull();
    }
  });
  it.each(['', 'G', 'GBR', 'G1', 42, null])('rejects %p with INVALID_COUNTRY', (raw) => {
    expect(applyCountryChoice(raw, { vault, vaultWritable: true })).toEqual({ ok: false, code: 'INVALID_COUNTRY' });
  });
  it('stores the suggestion switch as text and in the vault', () => {
    const r = applySuggestionToggle(true, { vault, vaultWritable: true });
    expect(r.ok && r.prefWrite).toEqual({ key: NEWS_SUGGESTION_DISABLED_PREF, value: 'true' });
    expect(r.ok && r.nextVault?.settings.newsSuggestionDisabled).toBe(true);
  });
});

describe('news settings: model', () => {
  it('ignores an invalid stored value and the vault wins over the preference', () => {
    expect(buildNewsSettingsModel({ vault: null, storedCountry: 'nope', storedSuggestionDisabled: null }).explicit).toBeNull();
    expect(buildNewsSettingsModel({ vault: null, storedCountry: 'ua', storedSuggestionDisabled: 'true' })).toEqual({
      explicit: 'UA',
      suggestionsDisabled: true,
    });
    const v = { ...vault, settings: { ...vault.settings, newsCountry: 'GB', newsSuggestionDisabled: false } };
    expect(buildNewsSettingsModel({ vault: v, storedCountry: 'UA', storedSuggestionDisabled: 'true' })).toEqual({
      explicit: 'GB',
      suggestionsDisabled: false,
    });
  });
});

describe('news /api/where: at most once per page load', () => {
  it('sends exactly one request however many panels ask, and reads the code', async () => {
    const urls: string[] = [];
    setFetchFake(async (input) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ suggestedCountry: 'gb' }), { status: 200 });
    });
    const [a, b] = await Promise.all([loadSuggestedCountry(), loadSuggestedCountry()]);
    await loadSuggestedCountry();
    expect([a, b]).toEqual(['GB', 'GB']);
    expect(urls).toEqual(['/api/where']);
  });
  it('degrades to null on failure or a bad body, still one request', async () => {
    let calls = 0;
    setFetchFake(async () => {
      calls += 1;
      return new Response('{"suggestedCountry":"GBR"}', { status: 200 });
    });
    expect(await loadSuggestedCountry()).toBeNull();
    expect(await loadSuggestedCountry()).toBeNull();
    expect(calls).toBe(1);
  });
  it('makes no request when nothing asks (choice exists or suggestions disabled)', () => {
    let calls = 0;
    setFetchFake(async () => {
      calls += 1;
      return new Response('{}');
    });
    const m = buildNewsSettingsModel({ vault: null, storedCountry: 'GB', storedSuggestionDisabled: null });
    expect(m.explicit).not.toBeNull();
    expect(calls).toBe(0);
  });
});
