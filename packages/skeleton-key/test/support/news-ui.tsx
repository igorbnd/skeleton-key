// Shared helpers for the news UI tests: a fake `/api/news` and `/api/where`, a fresh IndexedDB per test,
// and a way to read the stored preferences back. The global fetch guard stays installed around them.
import { IDBFactory } from 'fake-indexeddb';
import type { SessionEnv } from '../../src/ui/app/session-provider';
import { createHandleStore } from '../../src/platform/handle-store';
import type { IDBFactoryLike } from '../../src/platform/handle-store';
import { setFetchFake } from './news-fetch-guard';
export interface NewsItemFixture {
  id: string;
  title: string;
  url: string;
  publishedAt: string;
  source: string;
  kind: 'news' | 'page-updated';
  summary: string;
}
export const item = (n: number, over: Partial<NewsItemFixture> = {}): NewsItemFixture => ({
  id: `i${n}`,
  title: `Headline ${n}`,
  url: `https://news.example/a/${n}`,
  publishedAt: '2026-11-20T10:00:00Z',
  source: 'feed-a',
  kind: 'news',
  summary: `Summary ${n}`,
  ...over,
});
export interface NewsFake {
  /** Every guarded request, as `path?query`. */
  calls: string[];
  newsCalls(): string[];
  whereCalls(): string[];
}
export interface NewsFakeOptions {
  /** Body of `/api/news` per country code, or a function for a custom response. */
  news?: (country: string) => Response | Promise<Response>;
  /** `suggestedCountry` for `/api/where`, or null for no suggestion. */
  where?: string | null;
}
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
export const newsBody = (items: NewsItemFixture[], extra: Record<string, unknown> = {}): Response =>
  json({ configured: true, items, updatedAt: '2026-11-30T08:00:00Z', attribution: 'Attribution line', ...extra });
export function installNewsFake(opts: NewsFakeOptions = {}): NewsFake {
  const calls: string[] = [];
  setFetchFake((input) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'https://app.test');
    const call = `${url.pathname}${url.search}`;
    calls.push(call);
    if (url.pathname === '/api/where') return Promise.resolve(json({ suggestedCountry: opts.where ?? null }));
    if (url.pathname === '/api/news') {
      const country = url.searchParams.get('country') ?? '';
      return Promise.resolve(opts.news ? opts.news(country) : newsBody([item(1)]));
    }
    return Promise.reject(new Error('NETWORK_BLOCKED'));
  });
  return {
    calls,
    newsCalls: () => calls.filter((c) => c.startsWith('/api/news')),
    whereCalls: () => calls.filter((c) => c.startsWith('/api/where')),
  };
}
export function freshIndexedDb(): { env: Partial<SessionEnv>; read(appId: string, key: string): Promise<unknown>; write(appId: string, key: string, value: string): Promise<void> } {
  const factory = new IDBFactory() as unknown as IDBFactoryLike;
  const store = createHandleStore({ indexedDB: factory, now: () => 1 });
  return {
    env: { indexedDB: factory },
    read: async (appId, key) => {
      const r = await store.getPreference(appId, key);
      return r.ok ? r.value : undefined;
    },
    write: async (appId, key, value) => {
      await store.setPreference(appId, key, value);
    },
  };
}
