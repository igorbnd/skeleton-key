import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createNewsWorker, parseSnapshot, serializeSnapshot } from '../src/news/index';
import type { NewsItem } from '../src/news/index';
import { createKvFake } from './support/kv-fake';
import { installNewsFetchGuard, setFetchFake, uninstallNewsFetchGuard } from './support/news-fetch-guard';

const HOST = 'news.example.test';
const FEED = `https://${HOST}/feed.atom`;
const SOURCES = {
  AA: { label: 'Aland', attribution: 'attribution text', feeds: [{ id: 'f1', url: FEED }] },
  BB: { label: 'Bland', attribution: 'attribution text', feeds: [{ id: 'f2', url: 'https://other.example.test/feed.atom' }] },
};

const item = (n: number, host = HOST): NewsItem => ({
  id: `id-${n}`,
  title: `Headline ${n}`,
  url: `https://${host}/story/${n}`,
  publishedAt: `2026-11-0${n}T00:00:00.000Z`,
  source: 'f1',
  kind: 'news',
  summary: `Summary ${n}`,
});
const snapshot = (items: NewsItem[]) =>
  serializeSnapshot({ configured: true, updatedAt: '2026-11-30T00:00:00.000Z', items, sources: ['f1'], attribution: 'attribution text' });

const ASSET_BODY = 'static-asset';
function setup(kvInit: Record<string, string> = {}) {
  const kv = createKvFake(kvInit);
  const env = { NEWS: kv, ASSETS: { fetch: async () => new Response(ASSET_BODY, { status: 200 }) } };
  const worker = createNewsWorker(SOURCES);
  const call = (path: string, init?: RequestInit & { cf?: unknown }) => {
    const req = new Request(`https://app.example.test${path}`, init);
    if (init?.cf !== undefined) Object.defineProperty(req, 'cf', { value: init.cf });
    return worker.fetch(req, env);
  };
  return { kv, env, worker, call };
}

afterEach(() => setFetchFake(null));
afterAll(() => uninstallNewsFetchGuard());

describe('news worker: /api/news', () => {
  it('returns a configured snapshot with the news headers', async () => {
    const { call } = setup({ 'news:AA': snapshot([item(1), item(2)]) });
    const res = await call('/api/news?country=AA');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=900');
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Set-Cookie')).toBeNull();
    const body = (await res.json()) as { configured: boolean; items: unknown[] };
    expect(body.configured).toBe(true);
    expect(body.items).toHaveLength(2);
  });

  it('accepts a lower-case country', async () => {
    const { call } = setup({ 'news:AA': snapshot([item(1)]) });
    const res = await call('/api/news?country=aa');
    expect(((await res.json()) as { items: unknown[] }).items).toHaveLength(1);
  });

  it.each(['', '?country=', '?country=ZZZ', '?country=1', '?country=ZZ'])(
    'missing, invalid or unknown country %j returns unconfigured with the news cache header',
    async (q) => {
      const { call, kv } = setup();
      const res = await call(`/api/news${q}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=900');
      expect(await res.json()).toEqual({ configured: false, items: [] });
      expect(kv.calls).toHaveLength(0);
    },
  );

  it('returns an empty configured value when no snapshot exists yet', async () => {
    const { call } = setup();
    const res = await call('/api/news?country=AA');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=900');
    expect(await res.json()).toEqual({ configured: true, items: [], updatedAt: null });
  });

  it('degrades a corrupt snapshot to the same empty value', async () => {
    const { call } = setup({ 'news:AA': '{not json' });
    const res = await call('/api/news?country=AA');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ configured: true, items: [], updatedAt: null });
  });

  it('returns 503 NEWS_UNAVAILABLE with no-store when KV throws', async () => {
    const { call, kv } = setup();
    kv.failOn('get');
    const res = await call('/api/news?country=AA');
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'NEWS_UNAVAILABLE' });
  });

  it('answers HEAD like GET', async () => {
    const { call } = setup({ 'news:AA': snapshot([item(1)]) });
    const res = await call('/api/news?country=AA', { method: 'HEAD' });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=900');
  });

  it('removes an item whose host is not allowed for the country', async () => {
    const { call } = setup({ 'news:AA': snapshot([item(1), item(2, 'evil.example.test')]) });
    const res = await call('/api/news?country=AA');
    const body = (await res.json()) as { items: { id: string }[] };
    expect(body.items.map((i) => i.id)).toEqual(['id-1']);
  });
});

describe('news worker: methods, routes, passthrough', () => {
  it('rejects POST with 405 and an Allow header', async () => {
    const { call } = setup();
    const res = await call('/api/news?country=AA', { method: 'POST', body: 'x' });
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET, HEAD');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'METHOD_NOT_ALLOWED' });
  });

  it('returns 404 NOT_FOUND for an unknown /api/ path', async () => {
    const { call } = setup();
    const res = await call('/api/x');
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'NOT_FOUND' });
  });

  it('passes non-/api/ requests to ASSETS unchanged, adding no header', async () => {
    const { call } = setup();
    const res = await call('/library');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(ASSET_BODY);
    expect([...res.headers.keys()].filter((k) => k !== 'content-type')).toEqual([]);
  });
});

describe('news worker: /api/where', () => {
  it('returns the edge country with no-store', async () => {
    const { call } = setup();
    const res = await call('/api/where', { cf: { country: 'AA' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ suggestedCountry: 'AA' });
  });

  it('returns null without cf.country', async () => {
    const { call, kv } = setup();
    const res = await call('/api/where');
    expect(await res.json()).toEqual({ suggestedCountry: null });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(kv.calls).toHaveLength(0);
  });
});

describe('news worker: scheduled', () => {
  it('writes a snapshot that /api/news then returns', async () => {
    const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title><updated>2026-11-30T00:00:00Z</updated>
<entry><id>tag:example.test,2026:1</id><title>Hello headline</title>
<link rel="alternate" type="text/html" href="https://${HOST}/story/1"/><updated>2026-11-29T00:00:00Z</updated><summary>Short text</summary></entry></feed>`;
    installNewsFetchGuard();
    setFetchFake(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      return url === FEED ? new Response(atom, { status: 200 }) : new Response('nope', { status: 500 });
    });
    const { worker, env, kv, call } = setup();
    const waited: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void waited.push(p), passThroughOnException: () => undefined };
    await worker.scheduled({ cron: '7 * * * *', scheduledTime: 0 } as never, env, ctx as never);
    await Promise.all(waited);
    expect(parseSnapshot(kv.store.get('news:AA') ?? '').ok).toBe(true);
    const res = await call('/api/news?country=AA');
    const body = (await res.json()) as { configured: boolean; items: { title: string }[] };
    expect(body.configured).toBe(true);
    expect(body.items.map((i) => i.title)).toEqual(['Hello headline']);
  }, 15_000);
  it('calls fetch unbound-safe: Workers throws Illegal invocation when `this` is the env object', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>t</title><updated>2026-11-30T00:00:00Z</updated>
<entry><id>tag:example.test,2026:1</id><title>Hello headline</title>
<link rel="alternate" type="text/html" href="https://${HOST}/story/1"/><updated>2026-11-29T00:00:00Z</updated><summary>Short text</summary></entry></feed>`;
    installNewsFetchGuard();
    setFetchFake(null);
    // Mimics Workers: the global fetch rejects when called with any `this` other than undefined/globalThis.
    globalThis.fetch = function (this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
      return Promise.resolve(new Response(xml, { status: 200 }));
    } as typeof fetch;
    const kv = createKvFake({});
    const env = { NEWS: kv, ASSETS: { fetch: async () => new Response('x') } };
    const worker = createNewsWorker({
      GB: { label: 'Gbland', attribution: 'attribution text', feeds: [{ id: 'f1', url: FEED }] },
    });
    const waited: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void waited.push(p), passThroughOnException: () => undefined };
    await worker.scheduled({ cron: '7 * * * *', scheduledTime: 0 } as never, env, ctx as never);
    await Promise.all(waited);
    const snap = parseSnapshot(kv.store.get('news:GB') ?? '');
    expect(snap.ok).toBe(true);
    if (snap.ok && snap.value.configured) expect(snap.value.items.length).toBeGreaterThan(0);
  }, 15_000);
});
