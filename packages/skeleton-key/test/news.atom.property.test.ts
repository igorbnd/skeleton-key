import fc from 'fast-check';
import { describe, it } from 'vitest';
import { filter, merge, normalise } from '../src/news';
import { arbAtomEntryModel, arbFilterRules, arbNewsItem, arbHostileText, atomAllowedHosts, numRuns, renderAtomEntry } from './arbitraries';

const source = { id: 'src', url: 'https://example.test/feed.atom' };
const feed = (entries: string[]): string => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${entries.join('')}</feed>`;

describe('news atom properties', () => {
  // Feature: news-feed, Property 24: normalise never throws and strips markup
  // **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.7**
  it('P24 news: normalise never throws and strips markup', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          arbHostileText,
          fc.array(arbAtomEntryModel, { maxLength: 6 }).map((ms) => feed(ms.map(renderAtomEntry))),
        ),
        (xml) => {
          const items = normalise(xml, source, atomAllowedHosts);
          for (const it of items) {
            if (/[<>]/.test(it.title) || /[<>]/.test(it.summary)) return false;
            if (it.title === '' || Number.isNaN(Date.parse(it.publishedAt))) return false;
          }
          return true;
        },
      ),
      { numRuns },
    );
  }, 60_000);

  // Feature: news-feed, Property 27: normalise output URLs are https and allowlisted
  // **Validates: Requirements 3.4, 3.8**
  it('P27 news: normalise output URLs are https and allowlisted', () => {
    fc.assert(
      fc.property(fc.array(arbAtomEntryModel, { maxLength: 6 }), (ms) => {
        const items = normalise(feed(ms.map(renderAtomEntry)), source, atomAllowedHosts);
        return items.every((it) => {
          const u = new URL(it.url);
          return u.protocol === 'https:' && (atomAllowedHosts as readonly string[]).includes(u.hostname);
        });
      }),
      { numRuns },
    );
  }, 60_000);
  // Feature: news-feed, Property 27: filter and merge preserve allowlisted https URLs
  // **Validates: Requirements 3.8**
  it('P27 news: filter and merge preserve allowlisted https URLs', () => {
    const arbHostItem = fc
      .tuple(arbNewsItem, fc.constantFrom(...atomAllowedHosts))
      .map(([it, host]) => ({ ...it, url: it.url.replace('www.example.test', host) }));
    const ok = (items: readonly { url: string }[]): boolean =>
      items.every((it) => {
        const u = new URL(it.url);
        return u.protocol === 'https:' && (atomAllowedHosts as readonly string[]).includes(u.hostname);
      });
    fc.assert(
      fc.property(fc.array(arbHostItem, { maxLength: 12 }), fc.array(arbHostItem, { maxLength: 12 }), arbFilterRules, (a, b, rules) => {
        return ok(a) && ok(b) && ok(filter(a, rules)) && ok(merge(a, b));
      }),
      { numRuns },
    );
  });
});
