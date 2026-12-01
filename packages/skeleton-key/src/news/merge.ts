// Pure merge and canonical-URL helpers for news items.
import { normaliseTitleForId } from './text';
import type { NewsItem } from './types';

export const MAX_ITEMS = 100;

/** Drop fragment and utm_* params, lower-case host, strip one trailing slash unless the path is '/'. */
export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    for (const key of Array.from(u.searchParams.keys())) {
      if (key.startsWith('utm_')) u.searchParams.delete(key);
    }
    u.hostname = u.hostname.toLowerCase();
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.slice(0, -1);
    return u.toString();
  } catch {
    return url;
  }
}

/** Merge by (kind, canonical URL, normalised title); incoming wins; newest first, ties by id; capped. */
export function merge(previous: readonly NewsItem[], incoming: readonly NewsItem[]): NewsItem[] {
  const byKey = new Map<string, NewsItem>();
  for (const item of [...previous, ...incoming]) {
    byKey.set(`${item.kind}\u0000${canonicalUrl(item.url)}\u0000${normaliseTitleForId(item.title)}`, item);
  }
  return Array.from(byKey.values())
    .sort((a, b) =>
      a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    )
    .slice(0, MAX_ITEMS);
}
