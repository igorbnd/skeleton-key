// Sources config parser. Pure, never throws. Errors carry a code and an RFC 6901 pointer only.
import { err, ok } from '../core';
import type { Result } from '../core';

import type { CountrySources, FeedSource, NewsError, SourcesConfig } from './types';

const fail = (pointer: string): Result<never, NewsError> =>
  err({ code: 'INVALID_SOURCES_CONFIG', pointer });

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string');

function httpsHost(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && url.hostname !== '' ? url.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

function parseCountry(
  code: string,
  value: unknown,
): Result<CountrySources, NewsError> {
  const base = `/${code}`;
  if (!isRecord(value)) return fail(base);
  if (typeof value['label'] !== 'string') return fail(`${base}/label`);
  if (typeof value['attribution'] !== 'string') return fail(`${base}/attribution`);
  const rawFeeds = value['feeds'];
  if (!Array.isArray(rawFeeds)) return fail(`${base}/feeds`);

  const feeds: FeedSource[] = [];
  const hosts: string[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < rawFeeds.length; i += 1) {
    const f: unknown = rawFeeds[i];
    const p = `${base}/feeds/${i}`;
    if (!isRecord(f)) return fail(p);
    const id = f['id'];
    if (typeof id !== 'string' || id === '' || ids.has(id)) return fail(`${p}/id`);
    ids.add(id);
    const url = f['url'];
    if (typeof url !== 'string') return fail(`${p}/url`);
    const host = httpsHost(url);
    if (host === null) return fail(`${p}/url`);
    hosts.push(host);
    const feed: FeedSource = { id, url };
    if (f['include'] !== undefined) {
      if (!isStringArray(f['include'])) return fail(`${p}/include`);
      feed.include = [...f['include']];
    }
    if (f['exclude'] !== undefined) {
      if (!isStringArray(f['exclude'])) return fail(`${p}/exclude`);
      feed.exclude = [...f['exclude']];
    }
    feeds.push(feed);
  }

  const out: CountrySources = {
    label: value['label'],
    attribution: value['attribution'],
    feeds,
    allowedHosts: [],
  };

  const pages = value['watchedPages'];
  if (pages !== undefined) {
    if (!Array.isArray(pages)) return fail(`${base}/watchedPages`);
    for (let i = 0; i < pages.length; i += 1) {
      const page: unknown = pages[i];
      if (typeof page !== 'string' || !page.startsWith('/')) {
        return fail(`${base}/watchedPages/${i}`);
      }
    }
    out.watchedPages = [...(pages as string[])];
  }

  const explicit = value['allowedHosts'];
  if (explicit === undefined) {
    out.allowedHosts = [...new Set(hosts)];
  } else {
    if (!Array.isArray(explicit)) return fail(`${base}/allowedHosts`);
    for (let i = 0; i < explicit.length; i += 1) {
      const h: unknown = explicit[i];
      if (typeof h !== 'string' || h === '') return fail(`${base}/allowedHosts/${i}`);
    }
    out.allowedHosts = [...new Set((explicit as string[]).map((h) => h.toLowerCase()))];
  }

  for (let i = 0; i < hosts.length; i += 1) {
    if (!out.allowedHosts.includes(hosts[i] as string)) return fail(`${base}/feeds/${i}/url`);
  }
  return ok(out);
}

/** Validates a raw sources config. Country keys are re-keyed upper-case. Never throws. */
export function parseNewsSources(json: unknown): Result<SourcesConfig, NewsError> {
  if (!isRecord(json)) return fail('');
  const config: SourcesConfig = {};
  for (const key of Object.keys(json)) {
    // Invalid keys are reported at the root so the offending text is never echoed.
    if (!/^[A-Za-z]{2}$/.test(key)) return fail('');
    const code = key.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(config, code)) return fail(`/${code}`);
    const parsed = parseCountry(code, json[key]);
    if (!parsed.ok) return parsed;
    config[code] = parsed.value;
  }
  return ok(config);
}
