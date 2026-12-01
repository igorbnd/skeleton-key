import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSnapshot, runScheduledRefresh, serializeSnapshot } from '../src/news/index';
import type { NewsItem, SourcesConfig } from '../src/news/index';
import { createKvFake, fakeSleep } from './support/kv-fake';
import { loadNewsFixture } from './support/news-fixtures';

const NOW_MS = Date.parse('2026-12-01T10:00:00Z');
const now = () => new Date(NOW_MS);
const HOST = 'www.gov.uk';
const FEED = `https://${HOST}/feeds/ukvi-news.atom`;
const FEED2 = `https://${HOST}/feeds/other.atom`;
const PAGE_URL = `https://${HOST}/api/content/evisa`;
const OTHER_FEED = 'https://feeds.example.test/news.atom';

const config = (over: Partial<SourcesConfig['GB']> = {}): SourcesConfig => ({
  GB: {
    label: 'United Kingdom',
    attribution: 'attribution text',
    feeds: [{ id: 'ukvi-news', url: FEED }],
    watchedPages: ['/evisa'],
    allowedHosts: [HOST],
    ...over,
  },
});

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
function makeFetch(handler: Handler) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url, init });
    return handler(url, init);
  }) as unknown as typeof fetch;
  return { fn, calls };
}
const atom = () => new Response(loadNewsFixture('ukvi-news.atom.xml'), { status: 200 });
const page = (updated: string) => new Response(JSON.stringify({ title: 'eVisa guidance', public_updated_at: updated }));
const fail = () => new Response('nope', { status: 500 });

const item = (source: string, n: number): NewsItem => ({
  id: `id-${source}-${n}`,
  title: `Earlier ${source} ${n}`,
  url: `https://${HOST}/earlier/${source}/${n}`,
  publishedAt: '2026-11-01T00:00:00.000Z',
  source,
  kind: 'news',
  summary: 'earlier',
});
const snapshotText = (items: NewsItem[]) =>
  serializeSnapshot({ configured: true, updatedAt: '2026-11-30T00:00:00.000Z', items, sources: [...new Set(items.map((i) => i.source))], attribution: 'attribution text' });

function run(cfg: unknown, handler: Handler, kvInit: Record<string, string> = {}) {
  const kv = createKvFake(kvInit);
  const sl = fakeSleep();
  const f = makeFetch(handler);
  const result = runScheduledRefresh(cfg, { fetch: f.fn, kv, now, sleep: sl.sleep });
  return { kv, sl, f, result };
}
const router = (map: Record<string, () => Response>): Handler => (url) => (map[url] ?? fail)();

afterEach(() => vi.restoreAllMocks());

describe('news refresh: happy path and politeness', () => {
  it('writes a snapshot and page state from fixtures', async () => {
    const r = run(config(), router({ [FEED]: atom, [PAGE_URL]: () => page('2026-11-20T00:00:00Z') }));
    const summary = await r.result;
    expect(summary.countries['GB']).toMatchObject({ feedsOk: 1, feedsFailed: 0, pagesOk: 1, pagesFailed: 0 });
    const parsed = parseSnapshot(r.kv.store.get('news:GB') ?? '');
    expect(parsed.ok && parsed.value.configured && parsed.value.items.length).toBeGreaterThan(0);
    if (parsed.ok && parsed.value.configured) expect(parsed.value.updatedAt).toBe(new Date(NOW_MS).toISOString());
    expect(JSON.parse(r.kv.store.get('news:state:GB') ?? '{}')).toEqual({
      '/evisa': { publicUpdatedAt: '2026-11-20T00:00:00Z', checkedAt: new Date(NOW_MS).toISOString() },
    });
  });

  it('sleeps at least 1000 ms between requests, globally across countries', async () => {
    const cfg = {
      ...config(),
      DE: { label: 'Germany', attribution: 'a', feeds: [{ id: 'de', url: OTHER_FEED }], allowedHosts: ['feeds.example.test'] },
    };
    const r = run(cfg, router({ [FEED]: atom, [PAGE_URL]: () => page('2026-11-20T00:00:00Z'), [OTHER_FEED]: atom }));
    await r.result;
    expect(r.f.calls).toHaveLength(3);
    expect(r.sl.delays).toHaveLength(2);
    expect(r.sl.delays.every((d) => d >= 1000)).toBe(true);
  });

  it('sends a generic User-Agent and wires a 10 s timeout signal', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    const r = run(config(), router({ [FEED]: atom, [PAGE_URL]: () => page('2026-11-20T00:00:00Z') }));
    await r.result;
    expect(spy).toHaveBeenCalledWith(10_000);
    for (const c of r.f.calls) {
      expect(c.init?.signal).toBeInstanceOf(AbortSignal);
      expect((c.init?.headers as Record<string, string>)['User-Agent']).toMatch(/\S/);
    }
  });

  it('maps a timeout rejection to SOURCE_TIMEOUT', async () => {
    const r = run(config({ watchedPages: [] }), () => {
      throw new DOMException('t', 'TimeoutError');
    });
    const s = await r.result;
    expect(s.countries['GB']?.codes).toEqual(['SOURCE_TIMEOUT']);
  });
});

describe('news refresh: failures keep data', () => {
  it('invalid config writes nothing and makes no request', async () => {
    const r = run({ GB: { feeds: 'x' } }, () => atom());
    const s = await r.result;
    expect(s.configError?.code).toBe('INVALID_SOURCES_CONFIG');
    expect(r.kv.calls).toHaveLength(0);
    expect(r.f.calls).toHaveLength(0);
  });

  it('all sources failing leaves the KV snapshot byte-identical', async () => {
    const before = snapshotText([item('ukvi-news', 1)]);
    const r = run(config(), () => fail(), { 'news:GB': before });
    await r.result;
    expect(r.kv.store.get('news:GB')).toBe(before);
  });

  it('partial failure keeps the failed feed earlier items', async () => {
    const cfg = config({ watchedPages: [], feeds: [{ id: 'ukvi-news', url: FEED }, { id: 'other', url: FEED2 }] });
    const before = snapshotText([item('other', 1)]);
    const r = run(cfg, router({ [FEED]: atom }), { 'news:GB': before });
    const s = await r.result;
    expect(s.countries['GB']).toMatchObject({ feedsOk: 1, feedsFailed: 1 });
    const parsed = parseSnapshot(r.kv.store.get('news:GB') ?? '');
    const sources = parsed.ok && parsed.value.configured ? parsed.value.items.map((i) => i.source) : [];
    expect(sources).toContain('other');
    expect(sources).toContain('ukvi-news');
  });

  it('a redirect to an off-host URL is not followed', async () => {
    const r = run(config({ watchedPages: [] }), (url) =>
      url === FEED ? new Response(null, { status: 302, headers: { Location: 'https://evil.example.test/x' } }) : fail(),
    );
    const s = await r.result;
    expect(r.f.calls.map((c) => c.url)).toEqual([FEED]);
    expect(s.countries['GB']?.feedsFailed).toBe(1);
    expect(r.kv.store.has('news:GB')).toBe(false);
  });

  it('a redirect to an allowed host is followed', async () => {
    const r = run(config({ watchedPages: [] }), (url) =>
      url === FEED ? new Response(null, { status: 301, headers: { Location: FEED2 } }) : url === FEED2 ? atom() : fail(),
    );
    const s = await r.result;
    expect(s.countries['GB']?.feedsOk).toBe(1);
  });
});

describe('news refresh: watched pages', () => {
  const failFeed = (extra: Record<string, () => Response>) => router({ ...extra });
  const state = (updated: string, checkedMs: number) =>
    JSON.stringify({ '/evisa': { publicUpdatedAt: updated, checkedAt: new Date(checkedMs).toISOString() } });
  const DAY = 24 * 60 * 60 * 1000;

  it('first sight stores state and emits no item', async () => {
    const r = run(config(), failFeed({ [PAGE_URL]: () => page('2026-11-20T00:00:00Z') }));
    await r.result;
    const parsed = parseSnapshot(r.kv.store.get('news:GB') ?? '');
    expect(parsed.ok && parsed.value.configured && parsed.value.items).toEqual([]);
    expect(r.kv.store.get('news:state:GB')).toContain('2026-11-20T00:00:00Z');
  });

  it('a changed date emits exactly one page-updated item', async () => {
    const r = run(config(), failFeed({ [PAGE_URL]: () => page('2026-11-25T00:00:00Z') }), {
      'news:state:GB': state('2026-11-20T00:00:00Z', NOW_MS - 2 * DAY),
    });
    await r.result;
    const parsed = parseSnapshot(r.kv.store.get('news:GB') ?? '');
    const items = parsed.ok && parsed.value.configured ? parsed.value.items : [];
    expect(items.filter((i) => i.kind === 'page-updated')).toHaveLength(1);
    expect(items[0]?.url).toBe(`https://${HOST}/evisa`);
  });

  it('an unchanged date emits nothing, and a page checked within 24 h is not fetched', async () => {
    const r1 = run(config(), failFeed({ [PAGE_URL]: () => page('2026-11-20T00:00:00Z') }), {
      'news:state:GB': state('2026-11-20T00:00:00Z', NOW_MS - 2 * DAY),
    });
    await r1.result;
    expect(r1.kv.store.get('news:GB')).toContain('"items": []');
    const r2 = run(config(), failFeed({}), { 'news:state:GB': state('2026-11-20T00:00:00Z', NOW_MS - DAY / 2) });
    await r2.result;
    expect(r2.f.calls.map((c) => c.url)).toEqual([FEED]);
  });

  it('a 404 keeps the stored state', async () => {
    const stored = state('2026-11-20T00:00:00Z', NOW_MS - 2 * DAY);
    const r = run(config(), () => new Response('gone', { status: 404 }), { 'news:state:GB': stored });
    const s = await r.result;
    expect(s.countries['GB']?.pagesFailed).toBe(1);
    expect(JSON.parse(r.kv.store.get('news:state:GB') ?? '{}')).toEqual(JSON.parse(stored));
  });
});

describe('news refresh: no logging', () => {
  it('never calls console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await run(config(), router({ [FEED]: atom, [PAGE_URL]: fail })).result;
    await run({ bad: 1 }, () => fail()).result;
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});
