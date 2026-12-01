import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { canonicalUrl, parseSnapshot, runScheduledRefresh, serializeSnapshot } from '../src/news';
import type { NewsItem, SourcesConfig } from '../src/news';
import { normaliseTitleForId } from '../src/news/text';
import { arbNewsSnapshot, numRuns } from './arbitraries';
import { createKvFake, fakeSleep, fixedNow } from './support/kv-fake';

const HOST = 'www.example.test';
const FEED_IDS = ['main-news', 'home-office-news', 'extra-feed'] as const;
const PAGES = ['/a', '/b'] as const;
const KEY = 'news:ZZ';

const config: SourcesConfig = {
  ZZ: {
    label: 'Neutral',
    attribution: 'Neutral attribution',
    allowedHosts: [HOST],
    feeds: FEED_IDS.map((id) => ({ id, url: `https://${HOST}/feeds/${id}.atom` })),
    watchedPages: [...PAGES],
  },
};

type Mode = 'ok' | 'throw' | 'timeout' | 'non2xx';
const arbModes = fc.array(fc.constantFrom<Mode>('ok', 'throw', 'timeout', 'non2xx'), {
  minLength: FEED_IDS.length + PAGES.length,
  maxLength: FEED_IDS.length + PAGES.length,
});

function atomFor(id: string): string {
  return `<feed><entry><title>Fresh ${id}</title><link rel="alternate" href="https://${HOST}/fresh/${id}"/><updated>2026-01-02T00:00:00Z</updated><summary>s</summary></entry></feed>`;
}

function makeFetch(modes: readonly Mode[]): typeof fetch {
  const f = async (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    let idx = -1;
    if (url.pathname.startsWith('/feeds/')) {
      idx = FEED_IDS.findIndex((id) => url.pathname === `/feeds/${id}.atom`);
    } else if (url.pathname.startsWith('/api/content/')) {
      const i = PAGES.findIndex((p) => url.pathname === `/api/content${p}`);
      idx = i < 0 ? -1 : FEED_IDS.length + i;
    }
    const mode = modes[idx];
    if (mode === undefined || mode === 'throw') throw new Error('NETWORK_DOWN');
    if (mode === 'timeout') throw new DOMException('timed out', 'TimeoutError');
    if (mode === 'non2xx') return new Response('', { status: 503 });
    if (idx < FEED_IDS.length) return new Response(atomFor(FEED_IDS[idx] as string), { status: 200 });
    return new Response(JSON.stringify({ title: 'Page', public_updated_at: '2026-01-01T00:00:00Z' }), { status: 200 });
  };
  return f as typeof fetch;
}

const keyOf = (i: NewsItem): string => `${i.kind}|${canonicalUrl(i.url)}|${normaliseTitleForId(i.title)}`;

async function run(modes: readonly Mode[], initial: Record<string, string>) {
  const kv = createKvFake(initial);
  const clock = fixedNow();
  const sleeper = fakeSleep();
  const summary = await runScheduledRefresh(config, {
    fetch: makeFetch(modes),
    kv,
    now: () => new Date(clock()),
    sleep: sleeper.sleep,
  });
  return { kv, summary };
}

describe('news refresh properties', () => {
  // Feature: news-feed, Property 11: refresh failure never loses or corrupts existing data
  // **Validates: Requirements 7.4, 7.5, 7.9**
  it('news refresh: failure preserves existing data', async () => {
    await fc.assert(
      fc.asyncProperty(arbNewsSnapshot, arbModes, async (prev, modes) => {
        const initial = { [KEY]: serializeSnapshot(prev) };
        const { kv } = await run(modes, initial);
        const after = kv.store.get(KEY);

        if (modes.every((m) => m !== 'ok')) {
          // Every source failed: the stored snapshot is byte-identical.
          expect(after).toBe(initial[KEY]);
          return;
        }

        // At least one source succeeded: the result parses and keeps every earlier item.
        expect(after).toBeDefined();
        const parsed = parseSnapshot(after as string);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok || !parsed.value.configured) throw new Error('snapshot not configured');
        const kept = new Set(parsed.value.items.map(keyOf));
        if (prev.configured) {
          for (const item of prev.items) expect(kept.has(keyOf(item))).toBe(true);
        }
        // A failed feed contributes no fresh item.
        FEED_IDS.forEach((id, i) => {
          if (modes[i] !== 'ok') {
            expect(parsed.value.items.some((it) => it.url === `https://${HOST}/fresh/${id}`)).toBe(false);
          }
        });
      }),
      { numRuns },
    );
  });

  it('news refresh: failure with no previous snapshot writes no snapshot', async () => {
    const { kv } = await run(['throw', 'timeout', 'non2xx', 'throw', 'non2xx'], {});
    expect(kv.store.has(KEY)).toBe(false);
  });
});
