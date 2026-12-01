// Pure logic for the News_Panel (Req 12): response parsing, item cap, source labels, date formatting.
// The server already strips markup; the client still validates the shape and renders text only.
import type { NewsItem } from '../../../news';

export type NewsView =
  | { kind: 'unconfigured' }
  | { kind: 'empty'; updatedAt: string | null; attribution: string | null }
  | { kind: 'items'; items: NewsItem[]; updatedAt: string | null; attribution: string | null };

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function toItem(raw: unknown): NewsItem | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const { id, title, url, publishedAt, source, kind, summary } = r;
  if (
    typeof id !== 'string' ||
    typeof title !== 'string' ||
    typeof url !== 'string' ||
    typeof publishedAt !== 'string' ||
    typeof source !== 'string' ||
    typeof summary !== 'string' ||
    (kind !== 'news' && kind !== 'page-updated') ||
    !isHttps(url)
  ) {
    return null;
  }
  return { id, title, url, publishedAt, source, kind, summary };
}

/** Returns null when the body is not a news response. Tolerates the no-snapshot shape (no sources or attribution). */
export function parseNewsResponse(body: unknown): NewsView | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Record<string, unknown>;
  if (b.configured === false) return { kind: 'unconfigured' };
  if (!Array.isArray(b.items)) return null;
  const items: NewsItem[] = [];
  for (const raw of b.items) {
    const item = toItem(raw);
    if (item !== null) items.push(item);
  }
  const updatedAt = typeof b.updatedAt === 'string' ? b.updatedAt : null;
  const attribution = typeof b.attribution === 'string' && b.attribution !== '' ? b.attribution : null;
  return items.length === 0 ? { kind: 'empty', updatedAt, attribution } : { kind: 'items', items, updatedAt, attribution };
}

export function capItems(items: readonly NewsItem[], maxItems: number): NewsItem[] {
  return items.slice(0, Math.max(0, Math.trunc(maxItems)));
}

/** Message key for a source label. Watched pages share one label. */
export function sourceLabelKey(source: string): string {
  return source.startsWith('watched:') ? 'c.news.source.watched' : `c.news.source.${source}`;
}

export function formatNewsDate(iso: string, locale: string, withTime = false): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      ...(withTime ? { timeStyle: 'short' } : {}),
      timeZone: 'UTC',
    }).format(new Date(t));
  } catch {
    return iso;
  }
}
