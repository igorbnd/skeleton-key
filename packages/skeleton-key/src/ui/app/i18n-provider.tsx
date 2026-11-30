// I18n context (Req 2, 5.11, 22.6). Builds the catalogue from the kit strings plus `AppConfig.locales`.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
import { buildCatalogue, resolveLocale } from '../../i18n';
import type { Catalogue, LocaleCode } from '../../i18n';
import type { UiErrorCode } from '../errors';

export interface I18nValue extends Catalogue {
  setLocale(locale: LocaleCode): void;
  /** True when a stored locale was not available and English is shown instead. */
  localeUnsupported: boolean;
  /** Locale codes the app offers: English plus every key of `AppConfig.locales`. */
  availableLocales: readonly LocaleCode[];
}

const Ctx = createContext<I18nValue | null>(null);

export function useI18n(): I18nValue {
  const v = useContext(Ctx);
  if (v === null) throw new Error('I18N_PROVIDER_MISSING');
  return v;
}

function browserLocale(): string | null {
  const lang = typeof navigator === 'undefined' ? undefined : navigator.language;
  return lang ? (lang.split('-')[0] ?? null) : null;
}

export interface I18nProviderProps {
  config: AppConfig;
  children: ReactNode;
  /** Stored choice, if any. Falls back to the browser language, then English. */
  initialLocale?: string | null;
  onUiError?: (code: UiErrorCode) => void;
}

export function I18nProvider({ config, children, initialLocale, onUiError }: I18nProviderProps): ReactNode {
  const [requested, setRequested] = useState<string | null>(initialLocale ?? browserLocale());
  const resolved = useMemo(() => resolveLocale(requested, config), [requested, config]);
  // A browser language we do not offer is not a user error: fall back silently.
  const unsupported = resolved.unsupported && initialLocale != null && requested === initialLocale;

  const catalogue = useMemo(
    () =>
      buildCatalogue(resolved.locale, config.locales, {
        onMissingKey: () => onUiError?.('I18N_MISSING_KEY'),
      }),
    [resolved.locale, config.locales, onUiError],
  );

  const setLocale = useCallback((l: LocaleCode) => setRequested(l), []);
  const availableLocales = useMemo(
    () => Array.from(new Set(['en', ...Object.keys(config.locales)])),
    [config.locales],
  );

  useEffect(() => {
    document.documentElement.lang = resolved.locale;
  }, [resolved.locale]);

  useEffect(() => {
    if (unsupported) onUiError?.('LOCALE_UNSUPPORTED');
  }, [unsupported, onUiError]);

  const value = useMemo<I18nValue>(
    () => ({ ...catalogue, setLocale, localeUnsupported: unsupported, availableLocales }),
    [catalogue, setLocale, unsupported, availableLocales],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
