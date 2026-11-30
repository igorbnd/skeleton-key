import enKit from './locales/en.json';
import ukKit from './locales/uk.json';
import { interpolate } from './interpolate';
import { pluralCategoriesFor, pluralCategory } from './plural';
import type { Catalogue, I18nDeps, LocaleCode, MessageKey, MessageParams, Messages, PluralKey } from './types';

const KIT: Readonly<Record<LocaleCode, Messages>> = { en: enKit, uk: ukKit };

function merged(locale: LocaleCode, app: Record<LocaleCode, Messages> | undefined): Messages {
  return { ...(KIT[locale] ?? {}), ...(app?.[locale] ?? {}) };
}

export function buildCatalogue(
  locale: LocaleCode,
  appMessages: Record<LocaleCode, Messages> | undefined,
  deps?: I18nDeps,
): Catalogue {
  const primary = merged(locale, appMessages);
  const english = locale === 'en' ? primary : merged('en', appMessages);

  const lookup = (key: string): string | undefined => {
    if (Object.prototype.hasOwnProperty.call(primary, key)) return primary[key];
    if (Object.prototype.hasOwnProperty.call(english, key)) return english[key];
    return undefined;
  };
  const resolve = (key: string, params?: MessageParams): string => {
    const found = lookup(key);
    if (found === undefined) {
      deps?.onMissingKey?.(key, locale);
      return key;
    }
    return interpolate(found, params);
  };

  return {
    locale,
    pluralCategories: pluralCategoriesFor(locale),
    t: (key: MessageKey, params?: MessageParams) => resolve(key, params),
    tPlural: (key: PluralKey, n: number, params?: MessageParams) => {
      const exact = `${key}.${pluralCategory(locale, n)}`;
      const chosen = lookup(exact) !== undefined ? exact : `${key}.other`;
      return resolve(chosen, params);
    },
  };
}
