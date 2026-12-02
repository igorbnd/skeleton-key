// The country the news panels show (Req 11). Explicit choice, then the edge suggestion, then the default.
// `/api/where` is asked at most once per page load, only before an explicit choice exists, only while
// suggestions are enabled, and never when the app has no news (Req 11.7, 11.8, 11.9).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveNewsCountry, toCountryCode } from '../../../news';
import type { CountryCode } from '../../../news';
import type { AppConfig } from '../../../core';
import { useSession } from '../../app/session-provider';
import {
  NEWS_COUNTRY_PREF,
  NEWS_SUGGESTION_DISABLED_PREF,
  applyCountryChoice,
  applySuggestionToggle,
  buildNewsSettingsModel,
} from '../../forms/news-settings';
import type { NewsChange, NewsSettingsErrorCode } from '../../forms/news-settings';
const WHERE_PATH = '/api/where';
let whereRequest: Promise<CountryCode | null> | null = null;
/** One request per page load, shared by every panel. Never rejects. */
export function loadSuggestedCountry(): Promise<CountryCode | null> {
  if (whereRequest === null) {
    whereRequest = (async () => {
      try {
        const res = await globalThis.fetch(WHERE_PATH, {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        });
        if (!res.ok) return null;
        const body: unknown = await res.json();
        if (typeof body !== 'object' || body === null) return null;
        return toCountryCode((body as { suggestedCountry?: unknown }).suggestedCountry);
      } catch {
        return null;
      }
    })();
  }
  return whereRequest;
}
/** Test hook: forgets the page-load memo. */
export function resetSuggestedCountryForTest(): void {
  whereRequest = null;
}
/** A change plus the storage error when the vault save failed (the preference was still kept). */
export type NewsCommit = NewsChange & { saveError?: SaveError };
type SaveError = Extract<Awaited<ReturnType<ReturnType<typeof useSession>['save']>>, { ok: false }>['error'];
export interface NewsCountryState {
  /** Null when the app has no news. */
  country: CountryCode | null;
  source: 'explicit' | 'suggested' | 'default' | null;
  suggestionsDisabled: boolean;
  /** False until the stored preferences were read. */
  ready: boolean;
  choose(raw: unknown): Promise<NewsCommit>;
  setSuggestionsDisabled(disabled: boolean): Promise<NewsCommit>;
}
export type { NewsSettingsErrorCode };
export interface UseNewsCountryOptions {
  /** Default true. When false the hook never calls `loadSuggestedCountry`, so `source` is 'explicit' or 'default'. */
  suggest?: boolean;
}
export function useNewsCountry(config: AppConfig, options: UseNewsCountryOptions = {}): NewsCountryState {
  const suggest = options.suggest ?? true;
  const { session, revision, save, getPreference, setPreference } = useSession();
  void revision;
  const news = config.news;
  const vault = session?.vault ?? null;
  const [stored, setStored] = useState<{ country: string | null; disabled: string | null } | null>(null);
  const [suggestion, setSuggestion] = useState<CountryCode | null>(null);
  useEffect(() => {
    if (news === null) return;
    let live = true;
    void Promise.all([getPreference(NEWS_COUNTRY_PREF), getPreference(NEWS_SUGGESTION_DISABLED_PREF)]).then(
      ([country, disabled]) => {
        if (live) setStored({ country, disabled });
      },
    );
    return () => {
      live = false;
    };
  }, [news, getPreference]);
  const model = useMemo(
    () =>
      buildNewsSettingsModel({
        vault,
        storedCountry: stored?.country ?? null,
        storedSuggestionDisabled: stored?.disabled ?? null,
      }),
    [vault, stored],
  );
  const needSuggestion = suggest && news !== null && stored !== null && model.explicit === null && !model.suggestionsDisabled;
  useEffect(() => {
    if (!needSuggestion) return;
    let live = true;
    void loadSuggestedCountry().then((c) => {
      if (live) setSuggestion(c);
    });
    return () => {
      live = false;
    };
  }, [needSuggestion]);
  const target = useMemo(
    () => ({
      vault,
      vaultWritable: session !== null && (session.capabilities.write === 'direct' || session.capabilities.write === 'memory'),
    }),
    [vault, session],
  );
  const commit = useCallback(
    async (change: NewsChange): Promise<NewsCommit> => {
      if (!change.ok) return change;
      await setPreference(change.prefWrite.key, change.prefWrite.value);
      setStored((s) => ({
        country: s?.country ?? null,
        disabled: s?.disabled ?? null,
        ...(change.prefWrite.key === NEWS_COUNTRY_PREF
          ? { country: change.prefWrite.value }
          : { disabled: change.prefWrite.value }),
      }));
      if (change.nextVault !== null) {
        const res = await save(change.nextVault);
        if (!res.ok) return { ...change, saveError: res.error };
      }
      return change;
    },
    [setPreference, save],
  );
  const choose = useCallback((raw: unknown) => commit(applyCountryChoice(raw, target)), [commit, target]);
  const setSuggestionsDisabled = useCallback(
    (disabled: boolean) => commit(applySuggestionToggle(disabled, target)),
    [commit, target],
  );
  if (news === null) {
    return { country: null, source: null, suggestionsDisabled: false, ready: true, choose, setSuggestionsDisabled };
  }
  const defaultCountry = toCountryCode(news.defaultCountry);
  const resolved =
    defaultCountry === null
      ? null
      : resolveNewsCountry({
          explicit: model.explicit,
          suggestion: suggest ? suggestion : null,
          suggestionsDisabled: model.suggestionsDisabled,
          defaultCountry,
        });
  return {
    country: resolved?.country ?? null,
    source: resolved?.source ?? null,
    suggestionsDisabled: model.suggestionsDisabled,
    ready: stored !== null,
    choose,
    setSuggestionsDisabled,
  };
}
