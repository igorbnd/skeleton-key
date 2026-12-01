import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createNewsWorker, serializeSnapshot } from '../src/news';
import type { NewsWorkerEnv } from '../src/news';
import { arbNewsSnapshot, numRuns } from './arbitraries';
import { createKvFake } from './support/kv-fake';

const HOST = 'www.example.test';
const sources = {
  ZZ: {
    label: 'Neutral',
    attribution: 'Neutral attribution',
    allowedHosts: [HOST],
    feeds: [{ id: 'main-news', url: `https://${HOST}/feeds/main-news.atom` }],
    watchedPages: ['/a'],
  },
};

const arbHeaderValue = fc.stringMatching(/^[A-Za-z0-9 ;=,._\-/]{1,60}$/);
const arbExtraCf = fc.dictionary(
  fc.constantFrom('city', 'colo', 'asn', 'region', 'timezone', 'latitude', 'httpProtocol'),
  fc.oneof(arbHeaderValue, fc.integer()),
);
const arbNoise = fc.record({
  cookie: arbHeaderValue,
  authorization: arbHeaderValue,
  acceptLanguage: arbHeaderValue,
  userAgent: arbHeaderValue,
  cf: arbExtraCf,
});
type Noise = {
  cookie: string;
  authorization: string;
  acceptLanguage: string;
  userAgent: string;
  cf: Record<string, string | number>;
};

function build(path: string, noise: Noise | null, country?: string): Request {
  const request = new Request(`https://app.example.test${path}`, {
    headers:
      noise === null
        ? {}
        : {
            Cookie: noise.cookie,
            Authorization: noise.authorization,
            'Accept-Language': noise.acceptLanguage,
            'User-Agent': noise.userAgent,
          },
  });
  const cf = { ...(noise?.cf ?? {}), ...(country !== undefined ? { country } : {}) };
  Object.defineProperty(request, 'cf', { value: cf });
  return request;
}

async function snapshotOf(res: Response): Promise<{ status: number; body: string; cache: string | null; cookie: string | null }> {
  return {
    status: res.status,
    body: await res.text(),
    cache: res.headers.get('Cache-Control'),
    cookie: res.headers.get('Set-Cookie'),
  };
}

/** **Validates: Requirements 9.5, 9.6** */
describe('news-P66 worker: response depends only on country', () => {
  it('/api/news: bodies and Cache-Control ignore cookies, auth, language, user agent and cf', async () => {
    await fc.assert(
      fc.asyncProperty(arbNewsSnapshot, arbNoise, fc.constantFrom('ZZ', 'zz', 'QQ', 'bad'), async (snap, noise, country) => {
        const kv = createKvFake({ 'news:ZZ': serializeSnapshot(snap) });
        const env: NewsWorkerEnv = { ASSETS: { fetch: async () => new Response('asset') }, NEWS: kv };
        const worker = createNewsWorker(sources);
        const path = `/api/news?country=${country}`;
        const base = await snapshotOf(await worker.fetch(build(path, null), env));
        const noisy = await snapshotOf(await worker.fetch(build(path, noise), env));
        expect(noisy.body).toBe(base.body);
        expect(noisy.cache).toBe(base.cache);
        expect(noisy.status).toBe(base.status);
        expect(base.cookie).toBeNull();
        expect(noisy.cookie).toBeNull();
      }),
      { numRuns },
    );
  });

  it('/api/where: body depends only on cf.country; no Set-Cookie; always no-store', async () => {
    await fc.assert(
      fc.asyncProperty(
        arbNoise,
        fc.option(fc.constantFrom('ZZ', 'GB', 'ua', 'xx', 'bad', ''), { nil: undefined }),
        async (noise, country) => {
          const env: NewsWorkerEnv = { ASSETS: { fetch: async () => new Response('asset') }, NEWS: createKvFake() };
          const worker = createNewsWorker(sources);
          const base = await snapshotOf(await worker.fetch(build('/api/where', null, country), env));
          const noisy = await snapshotOf(await worker.fetch(build('/api/where', noise, country), env));
          expect(noisy.body).toBe(base.body);
          expect(noisy.cache).toBe('no-store');
          expect(base.cache).toBe('no-store');
          expect(base.cookie).toBeNull();
          expect(noisy.cookie).toBeNull();
        },
      ),
      { numRuns },
    );
  });
});
