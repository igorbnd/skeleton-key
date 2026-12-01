import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseNewsSources } from '../src/news';
import { arbSourcesConfigInvalid, arbSourcesConfigValid, newsLeakSentinel, numRuns } from './arbitraries';

describe('news sources property', () => {
  // Feature: news-feed, Property 8: parseNewsSources never throws, rejects every invalid input
  // and never leaks the offending value in its error.
  // **Validates: Requirements 2.1, 2.2, 2.4, 2.5**
  it('news sources: never throws, rejects invalid, no leak', () => {
    fc.assert(
      fc.property(arbSourcesConfigValid, (valid) => {
        const r = parseNewsSources(valid);
        expect(r.ok).toBe(true);
        if (r.ok) {
          for (const [code, c] of Object.entries(r.value)) {
            expect(code).toBe(code.toUpperCase());
            expect(c.allowedHosts.length).toBeGreaterThan(0);
            for (const f of c.feeds) expect(c.allowedHosts).toContain(new URL(f.url).hostname);
          }
        }
      }),
      { numRuns },
    );
    fc.assert(
      fc.property(arbSourcesConfigInvalid, ({ input }) => {
        const r = parseNewsSources(input);
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.error.code).toBe('INVALID_SOURCES_CONFIG');
          expect(JSON.stringify(r.error)).not.toContain(newsLeakSentinel);
        }
      }),
      { numRuns },
    );
    fc.assert(
      fc.property(fc.anything(), (anything) => {
        expect(() => parseNewsSources(anything)).not.toThrow();
      }),
      { numRuns },
    );
    fc.assert(
      fc.property(fc.jsonValue(), (j) => {
        const r = parseNewsSources(j);
        if (!r.ok) expect(JSON.stringify(r.error)).not.toMatch(/[^\x20-\x7e]/);
      }),
      { numRuns },
    );
    // Four assertions share this test; at FC_NUM_RUNS=1000 they take over 60 s, so the timeout is raised.
  }, 300_000);
});
