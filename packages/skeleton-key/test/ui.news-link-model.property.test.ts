import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toCountryCode } from '../src/news';
import { serializeHash } from '../src/ui/app/route';
import { newsBackTarget, newsLinkModel } from '../src/ui/screens/news/news-link-model';
import { arbCountryCode } from './arbitraries';

const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);

describe('news-link-model', () => {
  it('newsBackTarget: dashboard with a session, welcome without', () => {
    expect(newsBackTarget(true)).toEqual({ screen: 'dashboard' });
    expect(newsBackTarget(false)).toEqual({ screen: 'welcome' });
  });

  // Feature: news-page, Property 5: the card shows a country only after an explicit choice (pure half)
  it('ui-P78 news-link-model: country shown only when chosen', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          arbCountryCode,
          fc.constantFrom('gb', 'GBR', '', 'G1'),
          fc.string(),
          fc.integer(),
          fc.constant(null),
          fc.constant(undefined),
        ),
        fc.oneof(fc.constantFrom('en', 'uk'), fc.string()),
        (explicitCountry, locale) => {
          const m = newsLinkModel({ explicitCountry, locale });
          expect(m.href).toBe(serializeHash({ screen: 'news' }));
          expect(m.countryCode).toBe(toCountryCode(explicitCountry));
          expect(m.countryName === null).toBe(m.countryCode === null);
          expect(newsLinkModel({ explicitCountry, locale })).toEqual(m);
        },
      ),
      { numRuns },
    );
  });
});
