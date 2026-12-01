// Scheduled refresh: fetch configured sources politely, merge into the previous KV snapshot.
// `fetch`, KV, clock and sleep are all injected. Never logs; the summary is returned to the caller.
import { normalise } from './atom';
import type { KVNamespace } from './cf-types';
import { filter } from './filter';
import { merge } from './merge';
import { parseSnapshot, serializeSnapshot } from './snapshot';
import { parseNewsSources } from './sources';
import type { NewsError, NewsErrorCode, NewsItem, PageState, SourcesConfig } from './types';
import { buildPageUpdatedItem, fetchWatchedPage } from './watched-pages';

export interface RefreshEnv {
  fetch: typeof fetch;
  kv: KVNamespace;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  /** Generic User-Agent naming the project repository. Defaults to a generic product token. */
  userAgent?: string;
}

export interface CountrySummary {
  feedsOk: number;
  feedsFailed: number;
  pagesOk: number;
  pagesFailed: number;
  codes: NewsErrorCode[];
}

export interface RunSummary {
  countries: Record<string, CountrySummary>;
  configError?: NewsError;
}

const DEFAULT_USER_AGENT = 'skeleton-key-news-refresh (open-source records kit)';
const REQUEST_GAP_MS = 1000;
const TIMEOUT_MS = 10_000;
const PAGE_RECHECK_MS = 24 * 60 * 60 * 1000;
const MAX_REDIRECTS = 3;

function errorName(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null ? (e as { name?: unknown }).name as string | undefined : undefined;
}

const isTimeout = (e: unknown): boolean => errorName(e) === 'TimeoutError' || errorName(e) === 'AbortError';

/**
 * Wraps the injected fetch: one global request counter (sleep before every request after the first),
 * generic User-Agent, manual redirects that only follow https hops to an allowed host.
 */
function makePoliteFetch(env: RefreshEnv, allowedHosts: () => readonly string[]): typeof fetch {
  let requests = 0;
  const userAgent = env.userAgent ?? DEFAULT_USER_AGENT;
  const polite = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (requests > 0) await env.sleep(REQUEST_GAP_MS);
      requests += 1;
      const response = await env.fetch(url, {
        ...init,
        headers: { 'User-Agent': userAgent },
        redirect: 'manual',
        signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status < 300 || response.status >= 400) return response;
      const location = response.headers.get('Location');
      if (location === null) return response;
      const next = new URL(location, url);
      if (next.protocol !== 'https:' || !allowedHosts().includes(next.hostname.toLowerCase())) {
        throw new Error('REDIRECT_BLOCKED');
      }
      url = next.toString();
    }
    throw new Error('REDIRECT_BLOCKED');
  };
  return polite as typeof fetch;
}

function parsePageState(text: string | null): PageState {
  if (text === null) return {};
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
    const state: PageState = {};
    for (const [path, v] of Object.entries(raw)) {
      if (typeof v !== 'object' || v === null) continue;
      const rec = v as Record<string, unknown>;
      if (typeof rec['publicUpdatedAt'] === 'string' && typeof rec['checkedAt'] === 'string') {
        state[path] = { publicUpdatedAt: rec['publicUpdatedAt'], checkedAt: rec['checkedAt'] };
      }
    }
    return state;
  } catch {
    return {};
  }
}

export async function runScheduledRefresh(sources: SourcesConfig | unknown, env: RefreshEnv): Promise<RunSummary> {
  const parsed = parseNewsSources(sources);
  if (!parsed.ok) return { countries: {}, configError: parsed.error };
  const config = parsed.value;

  let currentHosts: readonly string[] = [];
  const politeFetch = makePoliteFetch(env, () => currentHosts);
  const summary: RunSummary = { countries: {} };

  for (const [country, cfg] of Object.entries(config)) {
    const stats: CountrySummary = { feedsOk: 0, feedsFailed: 0, pagesOk: 0, pagesFailed: 0, codes: [] };
    summary.countries[country] = stats;
    currentHosts = cfg.allowedHosts;

    let previousText: string | null;
    let stateText: string | null;
    try {
      previousText = await env.kv.get(`news:${country}`);
      stateText = await env.kv.get(`news:state:${country}`);
    } catch {
      stats.codes.push('NEWS_UNAVAILABLE');
      continue;
    }
    const prevParsed = previousText === null ? null : parseSnapshot(previousText);
    const previous = prevParsed !== null && prevParsed.ok && prevParsed.value.configured ? prevParsed.value : null;
    const state = parsePageState(stateText);
    const incoming: NewsItem[] = [];

    for (const feed of cfg.feeds) {
      try {
        const response = await politeFetch(feed.url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) throw new Error('FETCH_FAILED');
        const xml = await response.text();
        incoming.push(...filter(normalise(xml, feed, cfg.allowedHosts), feed));
        stats.feedsOk += 1;
      } catch (e) {
        stats.feedsFailed += 1;
        stats.codes.push(isTimeout(e) ? 'SOURCE_TIMEOUT' : 'FETCH_FAILED');
      }
    }

    const host = cfg.allowedHosts[0];
    const nowMs = env.now().getTime();
    const nowIso = env.now().toISOString();
    for (const path of cfg.watchedPages ?? []) {
      if (host === undefined) break;
      const known = state[path];
      const checkedMs = known === undefined ? Number.NaN : Date.parse(known.checkedAt);
      if (known !== undefined && !Number.isNaN(checkedMs) && nowMs - checkedMs <= PAGE_RECHECK_MS) continue;
      const result = await fetchWatchedPage(politeFetch, host, path, TIMEOUT_MS);
      if (!result.ok) {
        stats.pagesFailed += 1;
        stats.codes.push(result.error.code);
        continue;
      }
      stats.pagesOk += 1;
      const record = result.value;
      if (known !== undefined && known.publicUpdatedAt !== record.public_updated_at) {
        const item = buildPageUpdatedItem(path, record, host);
        if (item !== null) incoming.push(item);
      }
      state[path] = { publicUpdatedAt: record.public_updated_at, checkedAt: nowIso };
    }

    try {
      if (stats.feedsOk + stats.pagesOk > 0) {
        const items = merge(previous?.items ?? [], incoming);
        const sourceIds = new Set<string>(previous?.sources ?? []);
        for (const item of items) sourceIds.add(item.source);
        const text = serializeSnapshot({
          configured: true,
          updatedAt: nowIso,
          items,
          sources: [...sourceIds].sort(),
          attribution: cfg.attribution,
        });
        await env.kv.put(`news:${country}`, text);
      }
      await env.kv.put(`news:state:${country}`, JSON.stringify(state));
    } catch {
      stats.codes.push('NEWS_UNAVAILABLE');
    }
  }
  return summary;
}
