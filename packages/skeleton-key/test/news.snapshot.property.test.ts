import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { parseSnapshot, serializeSnapshot } from '../src/news';
import { arbHostileText, arbNewsSnapshot, numRuns } from './arbitraries';

describe('news snapshot properties', () => {
  // Feature: news-feed, Property 67: snapshot round trip and byte-stability
  // **Validates: Requirements 6.2, 6.3**
  it('news-P67 snapshot: round trip and byte-stable', () => {
    fc.assert(
      fc.property(arbNewsSnapshot, (snap) => {
        const text = serializeSnapshot(snap);
        const parsed = parseSnapshot(text);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;
        expect(parsed.value).toEqual(snap);
        expect(serializeSnapshot(parsed.value)).toBe(text);
        expect(serializeSnapshot(snap)).toBe(text);
      }),
      { numRuns },
    );
  });

  // Feature: news-feed, Property 7: parseSnapshot never throws; shape mismatch is INVALID_SNAPSHOT
  // **Validates: Requirements 6.4**
  it('news snapshot: parseSnapshot never throws', () => {
    const arbJson = fc.oneof(fc.string(), fc.json(), fc.jsonValue().map((v) => JSON.stringify(v)), arbHostileText);
    fc.assert(
      fc.property(arbJson, (text) => {
        const r = parseSnapshot(text);
        if (!r.ok) expect(r.error.code).toBe('INVALID_SNAPSHOT');
      }),
      { numRuns },
    );
    // Shape mismatches derived from a valid snapshot.
    fc.assert(
      fc.property(arbNewsSnapshot, fc.constantFrom('extra', 'dropItems', 'badKind', 'badUpdated'), (snap, m) => {
        const o: Record<string, unknown> = JSON.parse(serializeSnapshot(snap));
        if (m === 'extra') o['extra'] = 1;
        else if (m === 'dropItems') delete o['items'];
        else if (m === 'badUpdated') {
          if (!snap.configured) return;
          o['updatedAt'] = 5;
        } else {
          if (!snap.configured || snap.items.length === 0) return;
          (o['items'] as Record<string, unknown>[])[0]!['kind'] = 'other';
        }
        const r = parseSnapshot(JSON.stringify(o));
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe('INVALID_SNAPSHOT');
      }),
      { numRuns },
    );
  });

  // Feature: news-feed, Property 27: parseSnapshot output URLs are https, text is plain
  // **Validates: Requirements 6.5, 3.8**
  it('P27 news: parseSnapshot output is https and plain text', () => {
    fc.assert(
      fc.property(
        arbNewsSnapshot,
        arbHostileText,
        fc.constantFrom('https://www.example.test/a', 'http://x.test/', 'javascript:alert(1)', 'data:text/html,1', 'nope', ''),
        (snap, hostile, url) => {
          if (!snap.configured || snap.items.length === 0) return;
          const o = JSON.parse(serializeSnapshot(snap)) as { items: Record<string, unknown>[] };
          o.items[0]!['title'] = hostile;
          o.items[0]!['summary'] = hostile;
          o.items[0]!['url'] = url;
          const r = parseSnapshot(JSON.stringify(o));
          expect(r.ok).toBe(true);
          if (!r.ok || !r.value.configured) return;
          for (const item of r.value.items) {
            expect(new URL(item.url).protocol).toBe('https:');
            expect(/[<>]/.test(item.title + item.summary)).toBe(false);
          }
        },
      ),
      { numRuns },
    );
  });
});
