import fc from 'fast-check';
import { describe, it } from 'vitest';
import { findBoundaryViolation } from '@skeleton-key/kit/ui';
import en from './locales/en.json';
import uk from './locales/uk.json';
// Property 63 (app-P63). Validates: Requirements 6.1, 6.2, 6.5, 6.6.
// Finite domain: every (key, value) of this app's catalogues. The kit's own catalogue has its own guard.
const numRuns = Math.max(Number(process.env.FC_NUM_RUNS ?? 100), 1);
const enMap: Readonly<Record<string, string>> = en;
const ukEntries = Object.entries(uk as Record<string, string>);
const enEntries = Object.entries(enMap);
const RULE_SHAPED = /\d+\s*(?:days?|hours?|months?)\b/i;
function check(entries: [string, string][], locale: string): void {
  fc.assert(
    fc.property(fc.constantFrom(...entries), ([key, value]) => {
      const phrase = findBoundaryViolation(value);
      if (phrase !== undefined) {
        throw new Error(`${locale} key "${key}" matches boundary phrase ${phrase}`);
      }
      // Rule-shaped values are judged on their English form (the uk key's en counterpart).
      const english = enMap[key] ?? (locale === 'en' ? value : '');
      if (RULE_SHAPED.test(english) && !english.includes('GOV.UK:')) {
        throw new Error(`${locale} key "${key}" is rule-shaped but its English form lacks "GOV.UK:"`);
      }
    }),
    // `examples` visits every entry exactly once (exhaustive); the random runs add nothing beyond them.
    { numRuns, examples: entries.map((e) => [e] as [[string, string]]) },
  );
}
describe('app-P63 locales: no boundary phrases', () => {
  it('en values have no boundary phrase and rule-shaped values are attributed', () => {
    check(enEntries, 'en');
  });
  it('uk values have no boundary phrase and rule-shaped keys are attributed in English', () => {
    check(ukEntries, 'uk');
  });
});
