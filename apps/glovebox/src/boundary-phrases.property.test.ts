import fc from 'fast-check';
import { describe, it } from 'vitest';
import { findBoundaryViolation } from '@skeleton-key/kit/ui';
import en from './locales/en.json';
import uk from './locales/uk.json';
// Property app-P63. Validates: Requirements 2.3, 2.4, 2.5.
// Finite domain: every (key, value) of this app's catalogues. The kit's own catalogue has its own guard.
const numRuns = Math.max(Number(process.env.FC_NUM_RUNS ?? 100), 1);
const enEntries = Object.entries(en as Record<string, string>);
const ukEntries = Object.entries(uk as Record<string, string>);

function check(entries: [string, string][], locale: string): void {
  fc.assert(
    fc.property(fc.constantFrom(...entries), ([key, value]) => {
      const phrase = findBoundaryViolation(value);
      if (phrase !== undefined) {
        throw new Error(`${locale} key "${key}" matches boundary phrase ${phrase}`);
      }
    }),
    // `examples` visits every entry exactly once; the random runs add nothing beyond them.
    { numRuns, examples: entries.map((e) => [e] as [[string, string]]) },
  );
}

describe('app-P63 locales: no boundary phrases', () => {
  it('en values have no boundary phrase', () => {
    check(enEntries, 'en');
  });
  it('uk values have no boundary phrase', () => {
    check(ukEntries, 'uk');
  });
});
