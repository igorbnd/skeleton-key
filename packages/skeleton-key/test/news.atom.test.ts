import { describe, expect, it } from 'vitest';
import { normalise } from '../src/news/index';
import { loadNewsFixture } from './support/news-fixtures';

const HOSTS = ['www.gov.uk'];
const src = (id: string) => ({ id, url: 'https://www.gov.uk/feed.atom' });
const entry = (inner: string) => `<feed><entry>${inner}</entry></feed>`;
const ok = (extra = '') =>
  `<title>T</title><link rel="alternate" href="https://www.gov.uk/a"/><updated>2026-11-30T09:00:00Z</updated>${extra}`;

describe('news normalise: recorded fixtures', () => {
  for (const id of ['ukvi-news', 'ukvi-activity', 'home-office-news']) {
    it(`${id}: counts, ISO dates, plain text, stable ids`, () => {
      const xml = loadNewsFixture(`${id}.atom.xml`);
      const a = normalise(xml, src(id), HOSTS);
      const b = normalise(xml, src(id), HOSTS);
      expect(a.length).toBe(10);
      expect(b).toEqual(a);
      expect(new Set(a.map((i) => i.id)).size).toBe(a.length);
      for (const i of a) {
        expect(i.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
        expect(i.title).not.toMatch(/[<>]/);
        expect(i.summary).not.toMatch(/[<>]/);
        expect(i.url.startsWith('https://www.gov.uk/')).toBe(true);
        expect(i.source).toBe(id);
        expect(i.kind).toBe('news');
        expect(Array.from(i.title).length).toBeLessThanOrEqual(200);
        expect(Array.from(i.summary).length).toBeLessThanOrEqual(300);
      }
    });
  }
});

describe('news normalise: hostile fixture', () => {
  const items = normalise(loadNewsFixture('hostile.atom.xml'), src('h'), HOSTS);
  const byUrl = (s: string) => items.find((i) => i.url.endsWith(s));

  it('keeps only the safe on-host entries with all fields', () => {
    expect(items.map((i) => i.url.split('/').pop())).toEqual([
      'script-entry',
      'handler-entry',
      'cdata-entry',
      'nested-entities',
    ]);
  });
  it('leaves no script text or markup', () => {
    for (const i of items) {
      expect(`${i.title} ${i.summary}`).not.toMatch(/[<>]/);
    }
    expect(JSON.stringify(items)).not.toMatch(/alert\((1|2|3|6)\)|onclick|onerror|steal/);
  });
  it('omits javascript:, data: and off-host links', () => {
    for (const i of items) expect(i.url.startsWith('https://www.gov.uk/')).toBe(true);
    expect(items.some((i) => i.title.includes('javascript'))).toBe(false);
    expect(items.some((i) => i.title.includes('data:'))).toBe(false);
    expect(items.some((i) => i.title.includes('Off-host'))).toBe(false);
  });
  it('unwraps CDATA', () => {
    const i = byUrl('cdata-entry');
    expect(i?.title).toContain('CDATA');
    expect(i?.title).toContain('title');
    expect(i?.title).not.toContain('CDATA[');
  });
  it('double-encoded entities leave no angle bracket', () => {
    const i = byUrl('nested-entities');
    expect(i?.title).not.toMatch(/[<>]/);
    expect(i?.summary).not.toMatch(/[<>]/);
    expect(i?.title).toContain('entities');
  });
});

describe('news normalise: missing fields and edge input', () => {
  it('omits an entry without title', () => {
    expect(normalise(entry('<link href="https://www.gov.uk/a"/><updated>2026-11-30T09:00:00Z</updated>'), src('x'), HOSTS)).toEqual([]);
  });
  it('omits an entry without link', () => {
    expect(normalise(entry('<title>T</title><updated>2026-11-30T09:00:00Z</updated>'), src('x'), HOSTS)).toEqual([]);
  });
  it('omits an entry without date', () => {
    expect(normalise(entry('<title>T</title><link href="https://www.gov.uk/a"/>'), src('x'), HOSTS)).toEqual([]);
  });
  it('keeps a valid entry with empty summary', () => {
    const r = normalise(entry(ok()), src('x'), HOSTS);
    expect(r).toHaveLength(1);
    expect(r[0]?.summary).toBe('');
  });
  it('truncates at a code point boundary (astral characters)', () => {
    const long = '😀'.repeat(400);
    const r = normalise(entry(ok(`<summary>${long}</summary>`).replace('<title>T</title>', `<title>${long}</title>`)), src('x'), HOSTS);
    const item = r[0];
    expect(Array.from(item?.title ?? '')).toHaveLength(200);
    expect(Array.from(item?.summary ?? '')).toHaveLength(300);
    // No lone surrogates: encoding round-trips.
    expect(new TextDecoder().decode(new TextEncoder().encode(item?.summary))).toBe(item?.summary);
    expect(item?.summary).toBe('😀'.repeat(300));
  });
  it('returns [] for empty string and non-XML', () => {
    expect(normalise('', src('x'), HOSTS)).toEqual([]);
    expect(normalise('not xml at all {"a":1}', src('x'), HOSTS)).toEqual([]);
  });
});
