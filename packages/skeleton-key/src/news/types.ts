// Shared news types. Pure TypeScript: no DOM, no Node-only API, no clock, no network.

export type CountryCode = string & { readonly __brand: 'CountryCode' };

/** Upper-cases and validates a two-letter country code. Returns null for anything else. */
export function toCountryCode(raw: unknown): CountryCode | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.toUpperCase();
  return /^[A-Z]{2}$/.test(upper) && /^[A-Za-z]{2}$/.test(raw) ? (upper as CountryCode) : null;
}

export type NewsErrorCode =
  | 'INVALID_SOURCES_CONFIG'
  | 'INVALID_SNAPSHOT'
  | 'FETCH_FAILED'
  | 'SOURCE_TIMEOUT'
  | 'NEWS_UNAVAILABLE'
  | 'NOT_FOUND'
  | 'INVALID_COUNTRY'
  | 'NETWORK_FORBIDDEN'
  | 'WRANGLER_NOT_LOGGED_IN'
  | 'KV_NAMESPACE_MISSING';

/** Same convention as core errors: a code and an optional RFC 6901 pointer. Never carries values. */
export interface NewsError {
  code: NewsErrorCode;
  pointer?: string;
}

export interface FeedSource {
  id: string;
  url: string;
  include?: string[];
  exclude?: string[];
}

export interface CountrySources {
  label: string;
  attribution: string;
  feeds: FeedSource[];
  /** Paths, each starting with '/'. */
  watchedPages?: string[];
  /** Lower-case hostnames. */
  allowedHosts: string[];
}

/** Key = CountryCode. */
export type SourcesConfig = Record<string, CountrySources>;

export type NewsItemKind = 'news' | 'page-updated';

export interface NewsItem {
  id: string;
  /** Plain text, no '<' or '>', at most 200 code points. */
  title: string;
  /** https: URL on an allowlisted host. */
  url: string;
  /** ISO 8601 UTC, e.g. "2026-11-30T09:00:00Z". */
  publishedAt: string;
  /** Feed id, or 'watched:<path>' for page-updated items. */
  source: string;
  kind: NewsItemKind;
  /** Plain text, no '<' or '>', at most 300 code points. */
  summary: string;
}

export interface NewsSnapshot {
  configured: true;
  /** ISO 8601 UTC; null until the first successful refresh. */
  updatedAt: string | null;
  items: NewsItem[];
  sources: string[];
  attribution: string;
}

export interface UnconfiguredSnapshot {
  configured: false;
  items: [];
}

export type PageState = Record<string, { publicUpdatedAt: string; checkedAt: string }>;

/**
 * FNV-1a (32-bit) over the UTF-8 bytes of `text`, hex-encoded (8 chars).
 * NOT cryptographic. Ids are used only for de-duplication and React keys, never for security.
 */
export function fnv1aHex(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** 16 hex characters: two FNV-1a folds, the second over a salted input. Non-cryptographic. */
export function foldId(text: string): string {
  return fnv1aHex(text) + fnv1aHex(`\u0001${text}`);
}
