// Tolerant Atom normaliser. Hand-written scan (no XML/DOM dependency: Workers have no DOMParser).
import { foldId } from './types';
import type { FeedSource, NewsItem } from './types';

const MAX_ENTRIES = 500;
export const TITLE_MAX = 200;
export const SUMMARY_MAX = 300;

const NAMED: Record<string, string> = { lt: '<', gt: '>', amp: '&', apos: "'", quot: '"' };

function fromCodePointSafe(cp: number): string {
  if (!Number.isInteger(cp) || cp <= 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '';
  return String.fromCodePoint(cp);
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]{1,8}|#[0-9]{1,8}|lt|gt|amp|apos|quot);/g, (_m, body: string) => {
    if (body.startsWith('#x')) return fromCodePointSafe(parseInt(body.slice(2), 16));
    if (body.startsWith('#')) return fromCodePointSafe(parseInt(body.slice(1), 10));
    return NAMED[body] ?? '';
  });
}

function stripTags(s: string): string {
  // Drop script/style elements together with their text, then every remaining tag.
  return s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^>]*>/g, ' ');
}

/**
 * Shared plain-text cleaner: unwrap one CDATA, strip tags, decode entities once,
 * collapse whitespace, remove every remaining '<' and '>', truncate by code points.
 */
export function cleanText(raw: string, maxCodePoints: number): string {
  let s = raw.trim();
  if (s.startsWith('<![CDATA[') && s.endsWith(']]>')) s = s.slice(9, -3);
  s = stripTags(s);
  s = decodeEntities(s);
  s = stripTags(s);
  s = s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  const points = Array.from(s);
  return points.length > maxCodePoints ? points.slice(0, maxCodePoints).join('').trim() : s;
}

/** NFC, case-fold, collapse whitespace. Used for ids and de-duplication. */
export function normaliseTitleForId(title: string): string {
  return title.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Placeholder: task 6.1 moves the real implementation into merge.ts and replaces this. */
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

function isTagBoundary(ch: string | undefined): boolean {
  return ch === undefined || ch === '>' || ch === '/' || /\s/.test(ch);
}

/** Finds the next `<name ...>` open tag at or after `from`. Returns indexes of the tag start and its '>' end. */
function findOpenTag(text: string, name: string, from: number): { start: number; end: number } | null {
  const needle = `<${name}`;
  let at = text.indexOf(needle, from);
  while (at !== -1) {
    if (isTagBoundary(text[at + needle.length])) {
      const end = text.indexOf('>', at);
      return end === -1 ? null : { start: at, end };
    }
    at = text.indexOf(needle, at + needle.length);
  }
  return null;
}

function elementText(span: string, name: string): string | null {
  const open = findOpenTag(span, name, 0);
  if (!open) return null;
  if (span[open.end - 1] === '/') return '';
  const close = span.indexOf(`</${name}>`, open.end + 1);
  if (close === -1) return null;
  return span.slice(open.end + 1, close);
}

function linkHref(span: string): string | null {
  let first: string | null = null;
  let from = 0;
  for (let i = 0; i < 50; i++) {
    const open = findOpenTag(span, 'link', from);
    if (!open) break;
    const tag = span.slice(open.start, open.end + 1);
    from = open.end + 1;
    const attrs: Record<string, string> = {};
    for (const m of tag.matchAll(/\b(href|rel)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attrs[m[1] ?? ''] = m[2] ?? m[3] ?? '';
    }
    if (attrs.href === undefined) continue;
    const href = decodeEntities(attrs.href).trim();
    if (attrs.rel === undefined || attrs.rel === 'alternate') {
      if (attrs.rel === 'alternate') return href;
      first ??= href;
    } else {
      first ??= null;
    }
  }
  return first;
}

function validLink(href: string, allowedHosts: readonly string[]): string | null {
  try {
    const u = new URL(href);
    if (u.protocol !== 'https:') return null;
    if (!allowedHosts.includes(u.hostname.toLowerCase())) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function buildItem(span: string, source: FeedSource, allowedHosts: readonly string[]): NewsItem | null {
  const rawTitle = elementText(span, 'title');
  const href = linkHref(span);
  const rawDate = elementText(span, 'updated') ?? elementText(span, 'published');
  if (rawTitle === null || href === null || rawDate === null) return null;
  const title = cleanText(rawTitle, TITLE_MAX);
  const url = validLink(href, allowedHosts);
  const ms = Date.parse(cleanText(rawDate, 64));
  if (title === '' || url === null || Number.isNaN(ms)) return null;
  const rawSummary = elementText(span, 'summary') ?? elementText(span, 'content') ?? '';
  return {
    id: foldId(`${canonicalUrl(url)}\u0000${normaliseTitleForId(title)}`),
    title,
    url,
    publishedAt: new Date(ms).toISOString(),
    source: source.id,
    kind: 'news',
    summary: cleanText(rawSummary, SUMMARY_MAX),
  };
}

export function normalise(feedXml: string, source: FeedSource, allowedHosts: readonly string[]): NewsItem[] {
  const items: NewsItem[] = [];
  try {
    if (typeof feedXml !== 'string') return items;
    let from = 0;
    for (let n = 0; n < MAX_ENTRIES; n++) {
      const open = findOpenTag(feedXml, 'entry', from);
      if (!open) break;
      const close = feedXml.indexOf('</entry>', open.end + 1);
      if (close === -1) break;
      const item = buildItem(feedXml.slice(open.end + 1, close), source, allowedHosts);
      if (item) items.push(item);
      from = close + 8;
    }
  } catch {
    // Never throw: return what was collected.
  }
  return items;
}
