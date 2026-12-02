import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Status } from '../src/core';
import { parseHash, serializeHash, type Route } from '../src/ui/app/route';
import { numRuns } from './arbitraries';

const KNOWN_PATHS = [
  '',
  '/',
  '/welcome',
  '/dashboard',
  '/members',
  '/settings',
  '/privacy',
  '/guide',
  '/news',
  '/timeline',
  '/library',
];

// Strings include non-ASCII, reserved URL characters and emoji (well-formed code points only).
const text = fc.oneof(
  fc.string({ unit: 'grapheme', maxLength: 20 }),
  fc.string({ unit: 'binary', maxLength: 20 }),
  fc.constantFrom('', 'a&b=c', '?#%', '%E0%A4%A', 'Олена', '😀', ' ', '='),
);
const status = fc.constantFrom<Status>('overdue', 'due-soon', 'upcoming', 'done');

const libraryFilter = fc
  .record(
    {
      query: text,
      memberId: text,
      category: text,
      status,
      documentId: text,
      missingExpiry: fc.constant(true as const),
      missingFiles: fc.constant(true as const),
    },
    { requiredKeys: [] },
  )
  .filter((f) => Object.keys(f).length > 0);
const timelineFilter = fc
  .record({ memberId: text })
  .map((f) => f);

const route: fc.Arbitrary<Route> = fc.oneof(
  fc.constantFrom<Route>(
    { screen: 'welcome' },
    { screen: 'dashboard' },
    { screen: 'members' },
    { screen: 'settings' },
    { screen: 'privacy' },
    { screen: 'guide' },
    { screen: 'news' },
    { screen: 'not-found' },
    { screen: 'timeline' },
    { screen: 'library' },
  ),
  timelineFilter.map((filter): Route => ({ screen: 'timeline', filter })),
  libraryFilter.map((filter): Route => ({ screen: 'library', filter })),
);

describe('ui-P56 route: hash codec round-trips and is total', () => {
  it('ui-P56 route: parseHash(serializeHash(r)) deep-equals r', () => {
    // **Validates: Requirements 5.3, 10.8**
    fc.assert(
      fc.property(route, (r) => {
        expect(parseHash(serializeHash(r))).toEqual(r);
      }),
      { numRuns },
    );
  });

  it('ui-P56 route: serialised hash is stable and starts with #/', () => {
    // **Validates: Requirements 5.3**
    fc.assert(
      fc.property(route, (r) => {
        const h = serializeHash(r);
        expect(h.startsWith('#/')).toBe(true);
        expect(serializeHash(parseHash(h))).toBe(h);
      }),
      { numRuns },
    );
  });

  it('ui-P56 route: parseHash never throws on arbitrary strings', () => {
    // **Validates: Requirements 5.4**
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: 'binary' }), fc.string(), text), (s) => {
        const r = parseHash(s);
        expect(typeof r.screen).toBe('string');
        expect(parseHash(`#${s}`)).toBeDefined();
      }),
      { numRuns },
    );
  });

  it('ui-P56 route: unknown screens parse to not-found', () => {
    // **Validates: Requirements 5.4**
    fc.assert(
      fc.property(
        fc.string({ unit: 'binary' }),
        fc.boolean(),
        (s, hashPrefix) => {
          const input = hashPrefix ? `#${s}` : s;
          const body = input.startsWith('#') ? input.slice(1) : input;
          const qi = body.indexOf('?');
          const path = qi < 0 ? body : body.slice(0, qi);
          fc.pre(!KNOWN_PATHS.includes(path));
          expect(parseHash(input)).toEqual({ screen: 'not-found' });
        },
      ),
      { numRuns },
    );
  });

  it('empty hash, "#", "#/" and "#/welcome" parse to welcome', () => {
    for (const h of ['', '#', '#/', '#/welcome']) {
      expect(parseHash(h)).toEqual({ screen: 'welcome' });
    }
  });
  // Feature: news-page, Property 1: route codec round-trips, including news
  it('news route parses from #/news and #/news?x=1; unknown screens stay not-found', () => {
    expect(parseHash('#/news')).toEqual({ screen: 'news' });
    expect(parseHash('#/news?x=1')).toEqual({ screen: 'news' });
    expect(serializeHash({ screen: 'news' })).toBe('#/news');
    expect(parseHash('#/newsx')).toEqual({ screen: 'not-found' });
  });

  // Feature: folder-guide, Property 1: route codec round-trips, including guide
  it('guide route parses from #/guide and #/guide?x=1; unknown screens stay not-found', () => {
    expect(parseHash('#/guide')).toEqual({ screen: 'guide' });
    expect(parseHash('#/guide?x=1')).toEqual({ screen: 'guide' });
    expect(serializeHash({ screen: 'guide' })).toBe('#/guide');
    expect(parseHash('#/guides')).toEqual({ screen: 'not-found' });
  });
});
