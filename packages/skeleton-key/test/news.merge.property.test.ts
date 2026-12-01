import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { canonicalUrl, merge } from '../src/news';
import { normaliseTitleForId } from '../src/news/text';
import { arbNewsItem, numRuns } from './arbitraries';

const keyOf = (i: { kind: string; url: string; title: string }): string =>
  `${i.kind}\u0000${canonicalUrl(i.url)}\u0000${normaliseTitleForId(i.title)}`;

describe('news merge property', () => {
  // Feature: news-feed, Property 4: merge is well-formed (unique keys, sorted, capped) and idempotent.
  // **Validates: Requirements 5.4, 5.5, 5.6, 5.7**
  it('P25 news: merge well-formed and idempotent', () => {
    fc.assert(
      fc.property(
        fc.array(arbNewsItem, { maxLength: 120 }),
        fc.array(arbNewsItem, { maxLength: 120 }),
        (a, b) => {
          const out = merge(a, b);

          // no two items share a (kind, canonical URL, normalised title) key
          const keys = out.map(keyOf);
          expect(new Set(keys).size).toBe(keys.length);

          // sorted by publishedAt descending, ties by id ascending
          for (let i = 1; i < out.length; i++) {
            const p = out[i - 1]!;
            const c = out[i]!;
            expect(p.publishedAt > c.publishedAt || (p.publishedAt === c.publishedAt && p.id <= c.id)).toBe(true);
          }

          // capped at 100; only the oldest are removed
          const distinct = new Set([...a, ...b].map(keyOf)).size;
          expect(out.length).toBe(Math.min(100, distinct));
          expect(out.length).toBeLessThanOrEqual(100);

          // kind is part of the key: every output (kind, url, title) came from the inputs
          for (const o of out) expect([...a, ...b]).toContainEqual(o);

          // idempotent
          expect(merge(out, b)).toEqual(out);
        },
      ),
      { numRuns },
    );
  });
});

const arbHost = fc.stringMatching(/^[a-z][a-z0-9]{0,8}\.example\.test$/);
const arbSeg = fc.stringMatching(/^[a-z0-9-]{1,8}$/);
const arbParam = fc.tuple(fc.stringMatching(/^[a-z]{1,6}$/), fc.stringMatching(/^[a-z0-9]{0,6}$/));

describe('news canonicalUrl property', () => {
  // Feature: news-feed, Property 5: canonical URL normalisation is a stable equivalence.
  // **Validates: Requirements 5.2**
  it('news canonicalUrl: stable equivalence', () => {
    fc.assert(
      fc.property(
        arbHost,
        fc.array(arbSeg, { maxLength: 3 }),
        fc.array(arbParam, { maxLength: 3 }),
        fc.array(arbParam, { maxLength: 3 }),
        fc.stringMatching(/^[a-z0-9]{0,8}$/),
        (host, segs, params, utmRaw, frag) => {
          const path = segs.length === 0 ? '/' : `/${segs.join('/')}`;
          const query = (ps: readonly (readonly [string, string])[]): string =>
            ps.length === 0 ? '' : `?${ps.map(([k, v]) => `${k}=${v}`).join('&')}`;
          // non-utm_ params only in the base URL (arbParam keys are letters only, so never start with utm_ + underscore)
          const base = `https://${host}${path}${query(params)}`;
          const c = canonicalUrl(base);

          // fragment
          expect(canonicalUrl(`${base}#${frag}`)).toBe(c);
          // utm_ params, added anywhere
          const utm = utmRaw.map(([k, v]) => `utm_${k}=${v}`);
          const sep = params.length === 0 ? '?' : '&';
          if (utm.length > 0) expect(canonicalUrl(`${base}${sep}${utm.join('&')}`)).toBe(c);
          // host letter case
          expect(canonicalUrl(`https://${host.toUpperCase()}${path}${query(params)}`)).toBe(c);
          // one trailing slash on the path
          const slashed = path === '/' ? path : `${path}/`;
          expect(canonicalUrl(`https://${host}${slashed}${query(params)}`)).toBe(c);
          // idempotent
          expect(canonicalUrl(c)).toBe(c);
        },
      ),
      { numRuns },
    );
  });
});
