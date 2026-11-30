import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildCatalogue } from '../src/i18n/catalogue';
import { pluralCategory } from '../src/i18n/plural';
import enKit from '../src/i18n/locales/en.json';
import ukKit from '../src/i18n/locales/uk.json';
import type { PluralKey } from '../src/i18n/types';
import { numRuns } from './arbitraries';

const CATALOGUES: Record<string, Record<string, string>> = { en: enKit, uk: ukKit };
const LOCALES = ['en', 'uk'] as const;

const pluralKeys = Object.keys(enKit)
  .filter((k) => k.endsWith('.other'))
  .map((k) => k.slice(0, -'.other'.length));

describe('ui-P46 i18n: plural category selection', () => {
  it('has at least one plural key to exercise', () => {
    expect(pluralKeys.length).toBeGreaterThan(0);
  });

  /** **Validates: Requirements 2.6, 2.9** */
  it('ui-P46 i18n: category is total, deterministic and resolvable in the catalogue', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LOCALES),
        fc.oneof(fc.nat(), fc.integer({ min: 0, max: 1000 })),
        fc.constantFrom(...pluralKeys),
        (locale, n, key) => {
          const category = pluralCategory(locale, n);
          expect(['zero', 'one', 'two', 'few', 'many', 'other']).toContain(category);
          expect(pluralCategory(locale, n)).toBe(category);

          const messages = CATALOGUES[locale] ?? {};
          const resolvedKey =
            `${key}.${category}` in messages ? `${key}.${category}` : `${key}.other`;
          expect(typeof messages[resolvedKey]).toBe('string');

          const catalogue = buildCatalogue(locale, undefined);
          const text = catalogue.tPlural(key as PluralKey, n, { n: String(n) });
          expect(text).not.toBe(key);
          expect(text).not.toBe(`${key}.other`);
          expect(catalogue.tPlural(key as PluralKey, n, { n: String(n) })).toBe(text);
        },
      ),
      { numRuns },
    );
  });

  /** **Validates: Requirements 2.6, 2.9** */
  it('ui-P46 i18n: uk plural keys define one, few, many and other', () => {
    for (const key of pluralKeys) {
      for (const c of ['one', 'few', 'many', 'other']) {
        expect(ukKit as Record<string, string>).toHaveProperty([`${key}.${c}`]);
      }
    }
  });
});
