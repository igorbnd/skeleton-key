import { describe, expect, it } from 'vitest';
import { parseNewsSources } from '../src/news/index';

const feed = { id: 'a', url: 'https://feeds.example.test/a.atom' };
const valid = () => ({ XX: { label: 'Testland', attribution: 'Attr', feeds: [feed] } });

const pointerOf = (input: unknown): string | undefined => {
  const r = parseNewsSources(input);
  expect(r.ok).toBe(false);
  if (r.ok) return undefined;
  expect(r.error.code).toBe('INVALID_SOURCES_CONFIG');
  return r.error.pointer;
};

describe('news parseNewsSources', () => {
  it('accepts a valid config and defaults allowedHosts from feed hosts', () => {
    const r = parseNewsSources({
      XX: {
        ...valid().XX,
        feeds: [feed, { id: 'b', url: 'https://Other.Example.test/b', include: ['x'], exclude: ['y'] }],
        watchedPages: ['/p'],
      },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value['XX']?.allowedHosts).toEqual(['feeds.example.test', 'other.example.test']);
    expect(r.value['XX']?.feeds[1]).toEqual({ id: 'b', url: 'https://Other.Example.test/b', include: ['x'], exclude: ['y'] });
    expect(r.value['XX']?.watchedPages).toEqual(['/p']);
  });

  it('re-keys a lower-case country key to upper case', () => {
    const r = parseNewsSources({ xx: valid().XX });
    expect(r.ok && Object.keys(r.value)).toEqual(['XX']);
  });

  it('lower-cases explicit allowedHosts', () => {
    const r = parseNewsSources({ XX: { ...valid().XX, allowedHosts: ['Feeds.Example.test'] } });
    expect(r.ok && r.value['XX']?.allowedHosts).toEqual(['feeds.example.test']);
  });

  it.each([null, 'text', 42, [], undefined])('rejects non-object %j', (v) => {
    expect(pointerOf(v)).toBe('');
  });

  it.each(['G', 'GBR', 'G1', ''])('rejects bad country key %j', (key) => {
    expect(pointerOf({ [key]: valid().XX })).toBe('');
  });

  it('rejects a duplicate country key after upper-casing', () => {
    expect(pointerOf({ xx: valid().XX, XX: valid().XX })).toBe('/XX');
  });

  it('rejects an http: feed URL', () => {
    const c = valid();
    c.XX.feeds = [{ id: 'a', url: 'http://feeds.example.test/a' }];
    expect(pointerOf(c)).toBe('/XX/feeds/0/url');
  });

  it('rejects a duplicate feed id', () => {
    const c = valid();
    c.XX.feeds = [feed, { id: 'a', url: 'https://feeds.example.test/b' }];
    expect(pointerOf(c)).toBe('/XX/feeds/1/id');
  });

  it('rejects a bad watched path', () => {
    expect(pointerOf({ XX: { ...valid().XX, watchedPages: ['/ok', 'nope'] } })).toBe('/XX/watchedPages/1');
  });

  it('rejects a feed host missing from explicit allowedHosts, with the exact pointer', () => {
    const c = {
      XX: { ...valid().XX, feeds: [feed, { id: 'b', url: 'https://bad.example.test/b' }], allowedHosts: ['feeds.example.test'] },
    };
    expect(pointerOf(c)).toBe('/XX/feeds/1/url');
  });

  it('never echoes offending values in the error', () => {
    const secret = 'SECRET-http://leak.example.test/zz';
    const inputs: unknown[] = [
      { XX: { ...valid().XX, feeds: [{ id: 'a', url: secret }] } },
      { XX: { ...valid().XX, watchedPages: [secret] } },
      { [secret]: valid().XX },
      { XX: { ...valid().XX, label: 5, attribution: secret } },
    ];
    for (const i of inputs) {
      const r = parseNewsSources(i);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(JSON.stringify(r.error)).not.toContain('SECRET');
    }
  });
});
