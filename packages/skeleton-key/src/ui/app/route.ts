import type { Status } from '../../core';

/** Filters the Library screen can carry in the URL hash. Never holds titles, numbers or paths. */
export interface LibraryFilterState {
  query?: string;
  memberId?: string;
  category?: string;
  /** Expiry status of the document's `expiresOn`; `none` means no expiry date. */
  status?: Status | 'none';
  /** Only documents still unreviewed. Serialised as `unreviewed=1`. */
  unreviewed?: true;
  /** Only documents without an expiry date. Serialised as `missingExpiry=1`. */
  missingExpiry?: true;
  /** Only documents with a missing file. Serialised as `missingFiles=1`. */
  missingFiles?: true;
  /** Document to open in the detail panel. Serialised as `doc=<id>`. */
  documentId?: string;
}

export interface TimelineFilterState {
  memberId?: string;
}

export type Route =
  | { screen: 'welcome' }
  | { screen: 'dashboard' }
  | { screen: 'timeline'; filter?: TimelineFilterState }
  | { screen: 'library'; filter?: LibraryFilterState }
  | { screen: 'members' }
  | { screen: 'settings' }
  | { screen: 'privacy' }
  | { screen: 'guide' }
  | { screen: 'news' }
  | { screen: 'not-found' };

const STATUSES: readonly Status[] = ['overdue', 'due-soon', 'upcoming', 'done'];

/** Hash key per filter field, in the fixed serialisation order. */
const LIBRARY_KEYS = [
  ['query', 'query'],
  ['memberId', 'member'],
  ['category', 'category'],
  ['status', 'status'],
  ['documentId', 'doc'],
] as const;
/** Boolean flags: present as `key=1` when true, anything else is dropped. */
const LIBRARY_FLAGS = [
  ['missingExpiry', 'missingExpiry'],
  ['missingFiles', 'missingFiles'],
  ['unreviewed', 'unreviewed'],
] as const;
const TIMELINE_KEYS = [['memberId', 'member']] as const;

const enc = (s: string): string =>
  encodeURIComponent(s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD'));

function dec(s: string): string | null {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

/** Reads `key=value&...`, keeping the first occurrence of each key and dropping undecodable pairs. */
function parseQuery(q: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of q.split('&')) {
    if (part === '') continue;
    const eq = part.indexOf('=');
    const k = dec(eq < 0 ? part : part.slice(0, eq));
    const v = dec(eq < 0 ? '' : part.slice(eq + 1));
    if (k === null || v === null || out.has(k)) continue;
    out.set(k, v);
  }
  return out;
}

function isStatus(v: string): v is Status | 'none' {
  return v === 'none' || (STATUSES as readonly string[]).includes(v);
}

function libraryFilter(q: Map<string, string>): LibraryFilterState | undefined {
  const f: LibraryFilterState = {};
  const query = q.get('query');
  const member = q.get('member');
  const category = q.get('category');
  const status = q.get('status');
  const doc = q.get('doc');
  if (query !== undefined) f.query = query;
  if (member !== undefined) f.memberId = member;
  if (category !== undefined) f.category = category;
  if (status !== undefined && isStatus(status)) f.status = status;
  if (doc !== undefined) f.documentId = doc;
  if (q.get('missingExpiry') === '1') f.missingExpiry = true;
  if (q.get('missingFiles') === '1') f.missingFiles = true;
  if (q.get('unreviewed') === '1') f.unreviewed = true;
  return Object.keys(f).length > 0 ? f : undefined;
}

function timelineFilter(q: Map<string, string>): TimelineFilterState | undefined {
  const member = q.get('member');
  return member !== undefined ? { memberId: member } : undefined;
}

/** Total: every string yields a Route. Unknown screens give `not-found`; bad params are dropped. */
export function parseHash(hash: string): Route {
  const body = hash.startsWith('#') ? hash.slice(1) : hash;
  const qi = body.indexOf('?');
  const path = qi < 0 ? body : body.slice(0, qi);
  const q = parseQuery(qi < 0 ? '' : body.slice(qi + 1));
  switch (path) {
    case '':
    case '/':
    case '/welcome':
      return { screen: 'welcome' };
    case '/dashboard':
      return { screen: 'dashboard' };
    case '/members':
      return { screen: 'members' };
    case '/settings':
      return { screen: 'settings' };
    case '/privacy':
      return { screen: 'privacy' };
    case '/guide':
      return { screen: 'guide' };
    case '/news':
      return { screen: 'news' };
    case '/timeline': {
      const filter = timelineFilter(q);
      return filter ? { screen: 'timeline', filter } : { screen: 'timeline' };
    }
    case '/library': {
      const filter = libraryFilter(q);
      return filter ? { screen: 'library', filter } : { screen: 'library' };
    }
    default:
      return { screen: 'not-found' };
  }
}

function withQuery(path: string, pairs: string[]): string {
  return pairs.length > 0 ? `${path}?${pairs.join('&')}` : path;
}

/** Inverse of `parseHash` for every Route. An empty or absent filter adds no query string. */
export function serializeHash(route: Route): string {
  switch (route.screen) {
    case 'timeline': {
      const f = route.filter;
      const pairs: string[] = [];
      for (const [field, key] of TIMELINE_KEYS) {
        const v = f?.[field];
        if (v !== undefined) pairs.push(`${key}=${enc(v)}`);
      }
      return withQuery('#/timeline', pairs);
    }
    case 'library': {
      const f = route.filter;
      const pairs: string[] = [];
      for (const [field, key] of LIBRARY_KEYS) {
        const v = f?.[field];
        if (v !== undefined) pairs.push(`${key}=${enc(v)}`);
      }
      for (const [field, key] of LIBRARY_FLAGS) {
        if (f?.[field] === true) pairs.push(`${key}=1`);
      }
      return withQuery('#/library', pairs);
    }
    case 'not-found':
      return '#/not-found';
    default:
      return `#/${route.screen}`;
  }
}
