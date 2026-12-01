// Snapshot (de)serialisation. Pure, never throws. Parsing re-checks every item defensively,
// because KV content is data, not trusted code.
import { err, ok } from '../core';
import type { Result } from '../core';

import type { NewsError, NewsItem, NewsSnapshot, UnconfiguredSnapshot } from './types';

const invalid = (): Result<never, NewsError> => err({ code: 'INVALID_SNAPSHOT' });

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const stripAngles = (s: string): string => s.replace(/[<>]/g, '');

function orderedItem(item: NewsItem): NewsItem {
  return {
    id: item.id,
    title: item.title,
    url: item.url,
    publishedAt: item.publishedAt,
    source: item.source,
    kind: item.kind,
    summary: item.summary,
  };
}

/** Fixed key order, 2-space indent, trailing newline. Byte-stable. */
export function serializeSnapshot(snapshot: NewsSnapshot | UnconfiguredSnapshot): string {
  if (!snapshot.configured) {
    return `${JSON.stringify({ configured: false, items: [] }, null, 2)}\n`;
  }
  const ordered = {
    configured: true,
    updatedAt: snapshot.updatedAt,
    items: snapshot.items.map(orderedItem),
    sources: [...snapshot.sources],
    attribution: snapshot.attribution,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

function isHttpsUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && url.hostname !== '';
  } catch {
    return false;
  }
}

/** Returns the cleaned item, null to drop it, or undefined when the shape is wrong. */
function checkItem(raw: unknown): NewsItem | null | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, title, url, publishedAt, source, kind, summary } = raw;
  if (
    typeof id !== 'string' ||
    typeof title !== 'string' ||
    typeof url !== 'string' ||
    typeof publishedAt !== 'string' ||
    typeof source !== 'string' ||
    (kind !== 'news' && kind !== 'page-updated') ||
    typeof summary !== 'string'
  ) {
    return undefined;
  }
  if (!isHttpsUrl(url)) return null;
  return {
    id,
    title: stripAngles(title),
    url,
    publishedAt,
    source,
    kind,
    summary: stripAngles(summary),
  };
}

const hasOnlyKeys = (o: Record<string, unknown>, keys: string[]): boolean =>
  Object.keys(o).every((k) => keys.includes(k));

export function parseSnapshot(text: string): Result<NewsSnapshot | UnconfiguredSnapshot, NewsError> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return invalid();
  }
  if (!isRecord(json)) return invalid();

  if (json.configured === false) {
    if (!hasOnlyKeys(json, ['configured', 'items'])) return invalid();
    if (!Array.isArray(json.items) || json.items.length !== 0) return invalid();
    return ok({ configured: false, items: [] });
  }

  if (json.configured !== true) return invalid();
  if (!hasOnlyKeys(json, ['configured', 'updatedAt', 'items', 'sources', 'attribution'])) {
    return invalid();
  }
  const { updatedAt, items, sources, attribution } = json;
  if (updatedAt !== null && typeof updatedAt !== 'string') return invalid();
  if (typeof attribution !== 'string') return invalid();
  if (!Array.isArray(items)) return invalid();
  if (!Array.isArray(sources) || !sources.every((s): s is string => typeof s === 'string')) {
    return invalid();
  }

  const kept: NewsItem[] = [];
  for (const raw of items) {
    const checked = checkItem(raw);
    if (checked === undefined) return invalid();
    if (checked !== null) kept.push(checked);
  }
  return ok({ configured: true, updatedAt, items: kept, sources: [...sources], attribution });
}
