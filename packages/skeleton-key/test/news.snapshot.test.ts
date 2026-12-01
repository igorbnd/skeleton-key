import { describe, expect, it } from 'vitest';
import { parseSnapshot, serializeSnapshot } from '../src/news/index';
import type { NewsSnapshot } from '../src/news/index';

const snapshot: NewsSnapshot = {
  configured: true,
  updatedAt: '2026-11-30T09:00:00Z',
  items: [
    {
      id: 'a1',
      title: 'First headline',
      url: 'https://example.test/a',
      publishedAt: '2026-11-29T10:00:00Z',
      source: 'feed-a',
      kind: 'news',
      summary: 'Plain summary.',
    },
    {
      id: 'b2',
      title: 'Page changed',
      url: 'https://example.test/b',
      publishedAt: '2026-11-28T10:00:00Z',
      source: 'watched:/b',
      kind: 'page-updated',
      summary: '',
    },
  ],
  sources: ['feed-a', 'watched:/b'],
  attribution: 'Example attribution.',
};

const parse = (v: unknown) => parseSnapshot(JSON.stringify(v));

describe('news snapshot', () => {
  it('round trips a snapshot and is byte-stable', () => {
    const text = serializeSnapshot(snapshot);
    const r = parseSnapshot(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual(snapshot);
      expect(serializeSnapshot(r.value)).toBe(text);
    }
  });

  it('round trips the unconfigured shape', () => {
    const text = serializeSnapshot({ configured: false, items: [] });
    const r = parseSnapshot(text);
    expect(r.ok && r.value).toEqual({ configured: false, items: [] });
  });

  it('rejects invalid JSON', () => {
    const r = parseSnapshot('{not json');
    expect(!r.ok && r.error.code).toBe('INVALID_SNAPSHOT');
  });

  it('rejects a wrong shape', () => {
    for (const bad of [null, [], 'x', { configured: true }, { ...snapshot, items: 'no' }]) {
      const r = parse(bad);
      expect(!r.ok && r.error.code).toBe('INVALID_SNAPSHOT');
    }
  });

  it('rejects an extra field', () => {
    const r = parse({ ...snapshot, extra: 1 });
    expect(!r.ok && r.error.code).toBe('INVALID_SNAPSHOT');
  });

  it('cleans a script title and drops a javascript: URL', () => {
    const first = snapshot.items[0]!;
    const tampered = {
      ...snapshot,
      items: [
        { ...first, title: '<script>alert(1)</script>Hi', summary: '<b>x</b>' },
        { ...first, id: 'evil', url: 'javascript:alert(1)' },
      ],
    };
    const r = parse(tampered);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.configured) {
      expect(r.value.items).toHaveLength(1);
      const item = r.value.items[0]!;
      expect(item.title).not.toMatch(/[<>]/);
      expect(item.summary).not.toMatch(/[<>]/);
    }
  });
});
