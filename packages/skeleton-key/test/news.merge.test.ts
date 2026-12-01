import { describe, expect, it } from 'vitest';
import { canonicalUrl, merge } from '../src/news/index';
import type { NewsItem } from '../src/news/index';

const mk = (over: Partial<NewsItem> & { id: string }): NewsItem => ({
  title: `Title ${over.id}`,
  url: `https://example.test/${over.id}`,
  publishedAt: '2026-11-01T00:00:00Z',
  source: 's',
  kind: 'news',
  summary: '',
  ...over,
});

describe('news merge: keys', () => {
  it('incoming replaces previous on the same key', () => {
    const prev = mk({ id: 'old', title: 'Same', url: 'https://example.test/a', summary: 'old' });
    const next = mk({ id: 'new', title: 'Same', url: 'https://example.test/a', summary: 'new' });
    const out = merge([prev], [next]);
    expect(out).toEqual([next]);
  });

  it('utm_ and fragment variants collapse', () => {
    const a = mk({ id: 'a', title: 'T', url: 'https://example.test/p?utm_source=x#top' });
    const b = mk({ id: 'b', title: 'T', url: 'https://EXAMPLE.test/p/' });
    const out = merge([a], [b]);
    expect(out.map((i) => i.id)).toEqual(['b']);
    expect(canonicalUrl(a.url)).toBe(canonicalUrl(b.url));
  });

  it('same URL with different titles stays distinct', () => {
    const a = mk({ id: 'a', title: 'One', url: 'https://example.test/p' });
    const b = mk({ id: 'b', title: 'Two', url: 'https://example.test/p' });
    expect(merge([a], [b])).toHaveLength(2);
  });

  it('page-updated and news with same URL and different titles stay distinct', () => {
    const a = mk({ id: 'a', title: 'Page', url: 'https://example.test/p', kind: 'news' });
    const b = mk({ id: 'b', title: 'Page changed', url: 'https://example.test/p', kind: 'page-updated' });
    expect(merge([a], [b]).map((i) => i.id).sort()).toEqual(['a', 'b']);
  });
});

describe('news merge: order and cap', () => {
  it('sorts newest first and breaks ties by id ascending', () => {
    const t = '2026-11-02T00:00:00Z';
    const items = [
      mk({ id: 'c', publishedAt: t }),
      mk({ id: 'a', publishedAt: t }),
      mk({ id: 'z', publishedAt: '2026-12-01T00:00:00Z' }),
      mk({ id: 'b', publishedAt: t }),
    ];
    expect(merge([], items).map((i) => i.id)).toEqual(['z', 'a', 'b', 'c']);
  });

  it('caps at 100 and removes the oldest', () => {
    const items = Array.from({ length: 105 }, (_, n) =>
      mk({ id: `i${String(n).padStart(3, '0')}`, publishedAt: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString() }),
    );
    const out = merge([], items);
    expect(out).toHaveLength(100);
    const ids = new Set(out.map((i) => i.id));
    for (let n = 0; n < 5; n++) expect(ids.has(`i${String(n).padStart(3, '0')}`)).toBe(false);
    expect(ids.has('i104')).toBe(true);
  });
});
