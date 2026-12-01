import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { filter } from '../src/news';
import { arbFilterRules, arbNewsItem, numRuns } from './arbitraries';

const fold = (s: string): string => s.normalize('NFC').toLowerCase();

describe('news filter property', () => {
  // Feature: news-feed, Property 3: filter returns an ordered subset, keeps exactly the items
  // that satisfy the rules (no exclude match; some include match when include is non-empty),
  // and is idempotent.
  // **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**
  it('P26 news: filter subset, rules and idempotence', () => {
    fc.assert(
      fc.property(fc.array(arbNewsItem, { maxLength: 25 }), arbFilterRules, (items, rules) => {
        const out = filter(items, rules);
        const include = (rules.include ?? []).map(fold);
        const exclude = (rules.exclude ?? []).map(fold);
        const satisfies = (i: (typeof items)[number]): boolean => {
          const h = fold(`${i.title} ${i.summary}`);
          return !exclude.some((t) => h.includes(t)) && (include.length === 0 || include.some((t) => h.includes(t)));
        };

        // ordered subset (by identity, preserving input order)
        let from = 0;
        for (const o of out) {
          const idx = items.indexOf(o, from);
          expect(idx).toBeGreaterThanOrEqual(0);
          from = idx + 1;
        }
        // exactly the satisfying items
        expect(out).toEqual(items.filter(satisfies));
        // never an excluded item
        for (const o of out) {
          const h = fold(`${o.title} ${o.summary}`);
          expect(exclude.some((t) => h.includes(t))).toBe(false);
        }
        // idempotent
        expect(filter(out, rules)).toEqual(out);
        // no rules keeps everything
        expect(filter(items, {})).toEqual(items);
      }),
      { numRuns },
    );
  });
});
