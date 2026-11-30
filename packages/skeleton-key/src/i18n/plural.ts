import type { LocaleCode } from './types';

const ALL: readonly Intl.LDMLPluralRule[] = ['zero', 'one', 'two', 'few', 'many', 'other'];

function rules(locale: LocaleCode): Intl.PluralRules {
  try {
    return new Intl.PluralRules(locale);
  } catch {
    return new Intl.PluralRules('en');
  }
}

/** Total plural selection. Negative, fractional and non-finite input is normalised first. */
export function pluralCategory(locale: LocaleCode, n: number): Intl.LDMLPluralRule {
  const safe = Number.isFinite(n) ? Math.trunc(Math.abs(n)) : 0;
  return rules(locale).select(safe);
}

export function pluralCategoriesFor(locale: LocaleCode): readonly Intl.LDMLPluralRule[] {
  const used = new Set(rules(locale).resolvedOptions().pluralCategories);
  return ALL.filter((c) => used.has(c));
}
