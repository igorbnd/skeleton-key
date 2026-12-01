// Cloudflare Worker handler for the news service. The only server code in the kit.
// Responses depend only on the country query parameter (and, for /api/where, the edge country).
// No cookies, no logging, no per-request state.
import type { ExecutionContext, KVNamespace, ScheduledEvent } from './cf-types';
import { runScheduledRefresh } from './refresh';
import { parseSnapshot, serializeSnapshot } from './snapshot';
import { parseNewsSources } from './sources';
import { toCountryCode } from './types';

export interface NewsWorkerEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  NEWS: KVNamespace;
}

export interface NewsWorkerOptions {
  /** Generic User-Agent for source fetches, naming the project repository. */
  userAgent?: string;
}

export interface NewsWorker {
  fetch(request: Request, env: NewsWorkerEnv, ctx?: ExecutionContext): Promise<Response>;
  scheduled(event: ScheduledEvent, env: NewsWorkerEnv, ctx: ExecutionContext): Promise<void>;
}

const NEWS_CACHE = 'public, max-age=900';
const NO_STORE = 'no-store';

function json(body: string, status: number, cacheControl: string, extra?: Record<string, string>): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}

const errorBody = (code: string): string => `${JSON.stringify({ error: code })}\n`;

function hostOf(raw: string): string | null {
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function createNewsWorker(sources: unknown, options: NewsWorkerOptions = {}): NewsWorker {
  const parsed = parseNewsSources(sources);
  const config = parsed.ok ? parsed.value : {};

  async function news(url: URL, env: NewsWorkerEnv): Promise<Response> {
    const country = toCountryCode(url.searchParams.get('country'));
    const entry = country === null ? undefined : config[country];
    if (country === null || entry === undefined) {
      return json(serializeSnapshot({ configured: false, items: [] }), 200, NEWS_CACHE);
    }
    let text: string | null;
    try {
      text = await env.NEWS.get(`news:${country}`);
    } catch {
      return json(errorBody('NEWS_UNAVAILABLE'), 503, NO_STORE);
    }
    const empty = (): Response =>
      json(`${JSON.stringify({ configured: true, items: [], updatedAt: null })}\n`, 200, NEWS_CACHE);
    if (text === null) return empty();
    const snapshot = parseSnapshot(text);
    if (!snapshot.ok || !snapshot.value.configured) return empty();
    const hosts = entry.allowedHosts;
    const items = snapshot.value.items.filter((item) => {
      const host = hostOf(item.url);
      return host !== null && hosts.includes(host);
    });
    return json(serializeSnapshot({ ...snapshot.value, items }), 200, NEWS_CACHE);
  }

  function where(request: Request): Response {
    const cf = (request as Request & { cf?: { country?: unknown } }).cf;
    const code = toCountryCode(cf?.country);
    return json(`${JSON.stringify({ suggestedCountry: code })}\n`, 200, NO_STORE);
  }

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json(errorBody('METHOD_NOT_ALLOWED'), 405, NO_STORE, { Allow: 'GET, HEAD' });
      }
      if (url.pathname === '/api/where') return where(request);
      if (url.pathname === '/api/news') return news(url, env);
      return json(errorBody('NOT_FOUND'), 404, NO_STORE);
    },

    async scheduled(_event, env, ctx) {
      const run = runScheduledRefresh(sources, {
        // Wrapper, not the bare global: refresh.ts calls env.fetch(...), and Workers throws
        // "Illegal invocation" when fetch runs with `this` set to the env object.
        fetch: (input, init) => fetch(input, init),
        kv: env.NEWS,
        now: () => new Date(),
        sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
        ...(options.userAgent !== undefined ? { userAgent: options.userAgent } : {}),
      }).then(() => undefined);
      ctx.waitUntil(run);
      await run;
    },
  };
}
