import { describe, expect, it } from 'vitest';
import { buildPageUpdatedItem, fetchWatchedPage } from '../src/news/index';
import { loadNewsFixture, loadNewsFixtureJson } from './support/news-fixtures';

const HOST = 'www.gov.uk';
const fixtures: [string, string][] = [
  ['content-bring-pet.json', '/bring-pet-to-great-britain'],
  ['content-evisa.json', '/evisa'],
  ['content-ukraine-pet.json', '/guidance/bringing-your-pet-to-the-uk-from-ukraine'],
];
const json = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

describe('news watched pages: recorded Content API fixtures', () => {
  for (const [file, path] of fixtures) {
    it(`${file}: fetch then build gives a page-updated item`, async () => {
      const r = await fetchWatchedPage(json(loadNewsFixture(file)), HOST, path, 1000);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const item = buildPageUpdatedItem(path, r.value, HOST);
      expect(item).not.toBeNull();
      expect(item?.kind).toBe('page-updated');
      expect(item?.url).toBe(`https://${HOST}${path}`);
      expect(item?.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      expect(item?.title).not.toMatch(/[<>]/);
      expect(buildPageUpdatedItem(path, r.value, HOST)?.id).toBe(item?.id);
    });
  }
  it('requests the Content API URL', async () => {
    let seen = '';
    const f = (async (u: string) => {
      seen = u;
      return new Response(loadNewsFixture('content-evisa.json'));
    }) as unknown as typeof fetch;
    await fetchWatchedPage(f, HOST, '/evisa', 1000);
    expect(seen).toBe('https://www.gov.uk/api/content/evisa');
    expect(loadNewsFixtureJson('content-evisa.json')).toBeTypeOf('object');
  });
});

describe('news watched pages: failures', () => {
  it('404 returns FETCH_FAILED', async () => {
    const r = await fetchWatchedPage(json('{}', 404), HOST, '/x', 1000);
    expect(r).toEqual({ ok: false, error: { code: 'FETCH_FAILED' } });
  });
  it('invalid JSON returns FETCH_FAILED', async () => {
    const r = await fetchWatchedPage(json('not json'), HOST, '/x', 1000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('FETCH_FAILED');
  });
  it('missing fields return FETCH_FAILED', async () => {
    const r = await fetchWatchedPage(json('{"title":"T"}'), HOST, '/x', 1000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('FETCH_FAILED');
  });
  it('a network error returns FETCH_FAILED and never throws', async () => {
    const f = (async () => {
      throw new TypeError('boom');
    }) as unknown as typeof fetch;
    const r = await fetchWatchedPage(f, HOST, '/x', 1000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('FETCH_FAILED');
  });
  it('a timeout returns SOURCE_TIMEOUT', async () => {
    const f = ((_u: string, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(init.signal?.reason));
      })) as unknown as typeof fetch;
    const r = await fetchWatchedPage(f, HOST, '/x', 10);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('SOURCE_TIMEOUT');
  });
});

describe('news watched pages: buildPageUpdatedItem', () => {
  const rec = { title: 'Page', public_updated_at: '2026-11-30T09:00:00Z' };
  it('cleans a hostile title', () => {
    const item = buildPageUpdatedItem('/a', { ...rec, title: '<script>alert(1)</script><b>Hello</b> &lt;x&gt;' }, HOST);
    expect(item).not.toBeNull();
    expect(item?.title).not.toMatch(/[<>]/);
    expect(item?.title).toContain('Hello');
  });
  it('returns null off-host or for a bad path', () => {
    expect(buildPageUpdatedItem('@evil.example/a', rec, HOST)).toBeNull();
    expect(buildPageUpdatedItem('/a', rec, 'evil.example:bad host')).toBeNull();
    expect(buildPageUpdatedItem('a', rec, HOST)).toBeNull();
  });
  it('returns null for an unparseable date', () => {
    expect(buildPageUpdatedItem('/a', { ...rec, public_updated_at: 'nope' }, HOST)).toBeNull();
  });
});
