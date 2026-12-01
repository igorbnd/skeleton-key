// Watched pages: build a "page updated" item and fetch a Content API record. Never throws.
import { err, ok } from '../core';
import type { Result } from '../core';

import { TITLE_MAX, cleanText } from './atom';
import { canonicalUrl } from './merge';
import { normaliseTitleForId } from './text';
import { foldId } from './types';
import type { NewsError, NewsItem } from './types';

export interface ContentApiRecord {
  title: string;
  public_updated_at: string;
}

/** Builds a page-updated item, or null unless the URL is https on exactly `host`. */
export function buildPageUpdatedItem(
  path: string,
  contentApiResponse: ContentApiRecord,
  host: string,
): NewsItem | null {
  try {
    if (!path.startsWith('/')) return null;
    const url = `https://${host}${path}`;
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== host.toLowerCase()) return null;
    const title = cleanText(contentApiResponse.title, TITLE_MAX);
    const ms = Date.parse(cleanText(contentApiResponse.public_updated_at, 64));
    if (title === '' || Number.isNaN(ms)) return null;
    return {
      id: foldId(`${canonicalUrl(url)}\u0000${normaliseTitleForId(title)}`),
      title,
      url,
      publishedAt: new Date(ms).toISOString(),
      source: `watched:${path}`,
      kind: 'page-updated',
      summary: '',
    };
  } catch {
    return null;
  }
}

const failed = (code: 'FETCH_FAILED' | 'SOURCE_TIMEOUT'): Result<never, NewsError> => err({ code });

/** Fetches `https://<host>/api/content<path>`. Never throws; errors are codes only. */
export async function fetchWatchedPage(
  fetchFn: typeof fetch,
  host: string,
  path: string,
  timeoutMs: number,
): Promise<Result<ContentApiRecord, NewsError>> {
  try {
    const response = await fetchFn(`https://${host}/api/content${path}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return failed('FETCH_FAILED');
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) return failed('FETCH_FAILED');
    const record = body as Record<string, unknown>;
    const title = record['title'];
    const updated = record['public_updated_at'];
    if (typeof title !== 'string' || typeof updated !== 'string' || title === '' || updated === '') {
      return failed('FETCH_FAILED');
    }
    return ok({ title, public_updated_at: updated });
  } catch (e) {
    const name = typeof e === 'object' && e !== null ? (e as { name?: unknown }).name : undefined;
    return failed(name === 'TimeoutError' || name === 'AbortError' ? 'SOURCE_TIMEOUT' : 'FETCH_FAILED');
  }
}
