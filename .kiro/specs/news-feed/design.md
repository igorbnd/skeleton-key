# Design Document: news-feed

## Overview

`news-feed` adds one optional, domain-free kit module, `@skeleton-key/kit/news`, plus the wiring that lets OpenImmi turn it on with a config file and a three-line Worker. The module has two halves: pure functions (`normalise`, `filter`, `merge`, `parseNewsSources`, `resolveNewsCountry`, `parseSnapshot`, `serializeSnapshot`) that do the real work and are unit- and property-tested with no network or clock, and a thin orchestration layer (`createNewsWorker(sources)`) that wires those pure functions to `fetch`, KV and the Cloudflare `scheduled`/`fetch` handler contract. The UI half lives in the kit's `ui` entry point (News_Panel, Country_Banner, Settings section, Privacy_Panel additions) and is driven entirely by `AppConfig.news`.

The server returns the same JSON to everyone who asks for the same country. `/api/where` is the only place a per-visitor signal (the Cloudflare-edge-derived country) is read, and it is read once, never stored, never logged, and used only until the visitor chooses explicitly. No vault data, file name, path or date ever reaches the module. This is checked structurally (no `fetch` of anything but configured URLs, no `console.*`, the foundation denylist) rather than left as a promise.

The design is organised as: workspace/entry-point wiring, data formats (Sources_Config, NewsItem, News_Snapshot, Page_State), the four pure pipeline functions and their algorithms, the Worker orchestration (scheduled refresh, watched pages, the two routes), country selection, the UI components, error handling, dependency justification, correctness properties, and deviations.

## Architecture

```
packages/skeleton-key/src/news/            @skeleton-key/kit/news (no React, no DOM, no Node-only API)
 ├─ types.ts            NewsItem, SourcesConfig, NewsSnapshot, PageState, Country_Code brand, error codes
 ├─ cf-types.ts          minimal local KVNamespace / ExecutionContext / ScheduledEvent interfaces
 ├─ sources.ts           parseNewsSources
 ├─ atom.ts              tolerant Atom tokenizer + normalise
 ├─ filter.ts            filter
 ├─ merge.ts             canonicalUrl, merge
 ├─ snapshot.ts          parseSnapshot, serializeSnapshot
 ├─ country.ts           resolveNewsCountry
 ├─ watched-pages.ts     buildPageUpdatedItem, fetchWatchedPage (pure given an injected fetch)
 ├─ refresh.ts           runScheduledRefresh(sources, { fetch, kv, now, sleep }) -> RunSummary
 ├─ worker.ts            createNewsWorker(sources) -> { fetch, scheduled }
 └─ index.ts             re-exports the public surface

packages/skeleton-key/src/ui/screens/news/  News_Panel, CountryBanner, CountryPicker (React, uses ./news pure fns + fetch)
packages/skeleton-key/src/ui/forms/news-settings.ts   pure settings-section logic (country change, suggestion toggle)

apps/openimmi/
 ├─ worker/index.ts                 export default createNewsWorker(sources)
 ├─ config/news-sources.json        GB entry
 ├─ wrangler.jsonc                  main, assets.run_worker_first, kv_namespaces, triggers.crons
 └─ src/config.ts                   news: { defaultCountry: 'GB', sources: 'config/news-sources.json' }

packages/skeleton-key/test/fixtures/news/   recorded Atom + Content API fixtures, README.md with recording date
```

```mermaid
flowchart LR
  subgraph Worker["createNewsWorker(sources)"]
    SCHED[scheduled: hourly cron] --> RS[runScheduledRefresh]
    RS -->|fetch, politeness, 10s timeout| FEEDS[Atom feeds]
    RS -->|fetch, 1/day per page| CAPI[Content API watched pages]
    RS --> NORM[normalise] --> FILT[filter] --> MERGE[merge w/ previous snapshot]
    MERGE --> KVW[("KV news:&lt;COUNTRY&gt;")]
    RS --> KVS[("KV news:state:&lt;COUNTRY&gt;")]
    FETCHH[fetch: /api/news, /api/where] --> KVW
    FETCHH --> CFPROP["request.cf?.country (where only)"]
    FETCHH --> ASSETS[env.ASSETS.fetch for non-/api/*]
  end
  BROWSER[Browser: News_Panel] -->|same-origin fetch, credentials: omit| FETCHH
```

`news/` imports only `../core` (for `IsoDate`/`Result` conventions, through `core`'s `index.ts`) — never `storage`, `platform` or `ui`. The Worker orchestration (`refresh.ts`, `worker.ts`) depends only on the minimal local Cloudflare interfaces in `cf-types.ts`, never a Cloudflare SDK. The kit never imports `apps/*`; OpenImmi's `worker/index.ts` imports only `@skeleton-key/kit/news` and its own `config/news-sources.json`.

## Components and Interfaces

### Shared types (`news/types.ts`)

```ts
export type CountryCode = string & { readonly __brand: 'CountryCode' }; // ^[A-Z]{2}$
export const toCountryCode: (raw: string) => CountryCode | null;        // upper-cases, validates, else null

export type NewsErrorCode =
  | 'INVALID_SOURCES_CONFIG' | 'INVALID_SNAPSHOT' | 'FETCH_FAILED' | 'SOURCE_TIMEOUT'
  | 'NEWS_UNAVAILABLE' | 'NOT_FOUND' | 'INVALID_COUNTRY' | 'NETWORK_FORBIDDEN'
  | 'WRANGLER_NOT_LOGGED_IN' | 'KV_NAMESPACE_MISSING';
export interface NewsError { code: NewsErrorCode; pointer?: string } // same CoreError convention as core

export interface FeedSource { id: string; url: string; include?: string[]; exclude?: string[] }
export interface CountrySources {
  label: string;
  attribution: string;
  feeds: FeedSource[];
  watchedPages?: string[];      // paths, each starting with '/'
  allowedHosts: string[];       // lower-case hostnames; filled from feed URLs when absent in raw input
}
export type SourcesConfig = Record<string, CountrySources>; // key = CountryCode

export type NewsItemKind = 'news' | 'page-updated';
export interface NewsItem {
  id: string;            // deterministic, see "Item id" below
  title: string;          // plain text, no '<' or '>', <= 200 code points
  url: string;            // https:, host in allowedHosts
  publishedAt: string;    // ISO 8601 UTC, e.g. "2026-11-30T09:00:00Z"
  source: string;         // feed id, or 'watched:<path>' for page-updated
  kind: NewsItemKind;
  summary: string;        // plain text, no '<' or '>', <= 300 code points
}

export interface NewsSnapshot {
  configured: true;
  updatedAt: string | null; // ISO 8601 UTC; null until the first successful refresh
  items: NewsItem[];
  sources: string[];         // feed ids + 'watched:<path>' ids present in this snapshot
  attribution: string;
}
export interface UnconfiguredSnapshot { configured: false; items: [] }

export interface PageState { [path: string]: { publicUpdatedAt: string; checkedAt: string } }
```

**Item id.** `id = base64url(sha256-like-fold(canonicalUrl(url) + '\u0000' + normaliseTitleForId(title)))`, truncated to 16 hex-ish characters. No `crypto` dependency: the kit forbids it in `core`, and `news` is domain-free pure TS, so the digest uses the same small, dependency-free string-folding approach as `storage`'s test `stubHasher` pattern (FNV-1a over UTF-8 bytes, hex-encoded) — deterministic, not cryptographic, and ids are never used for security, only for de-duplication and React keys. `normaliseTitleForId` = NFC, case-fold, collapse whitespace.

### `sources.ts`

```ts
export function parseNewsSources(json: unknown): Result<SourcesConfig, NewsError>;
```
Algorithm: structural walk (no schema library — the shape is small and this keeps `news` dependency-free). For each top-level key: must match `/^[A-Za-z]{2}$/`, re-keyed upper-case; value must be an object with string `label`, string `attribution`, array `feeds` (each `{ id: string (unique within country), url: string starting 'https://' and URL-parseable, include?: string[], exclude?: string[] }`), optional array `watchedPages` (each starting with `/`), optional array `allowedHosts` (lower-cased; when absent, computed as the deduplicated, lower-cased hostnames of every feed URL). After building the host set, every feed URL's host must be in `allowedHosts` — this is checked **after** defaulting, so an explicit (non-default) `allowedHosts` that omits a feed's own host is the failure path in Requirement 2.3. On any structural failure, return `err({ code: 'INVALID_SOURCES_CONFIG', pointer })` with an RFC 6901 pointer built during the walk (e.g. `/GB/feeds/1/url`); the error never embeds the offending value, only the pointer and code. The function never throws — the walk uses `typeof`/`Array.isArray` guards, not destructuring that could throw on `null`.

### `atom.ts`

```ts
export function normalise(feedXml: string, source: FeedSource, allowedHosts: readonly string[]): NewsItem[];
```
Algorithm (hand-written tolerant tokenizer, no XML/DOM dependency — Workers have no `DOMParser`):
1. Find each `<entry ...>...</entry>` span with a non-backtracking scan (indexOf-based, not a catastrophic regex): scan for literal `<entry` tags and their matching `</entry>` tags, ignoring nesting (Atom entries do not nest). Cap the number of entries scanned at 500 to bound work on hostile input.
2. Within a span, extract the first `<title...>...</title>` or `<title.../>`, the first `<link ... rel="alternate" href="...">` (or, absent that, the first `<link ... href="...">`), the first of `<updated>`/`<published>`, and the first of `<summary>`/`<content>`.
3. **Text decoding** (shared by title/summary): unwrap a single `<![CDATA[ ... ]]>` wrapper if present; strip every `<...>` tag (a simple `<[^>]*>` removal — safe here because the *input* to this step is already the narrowly-matched inner text of a known element, not attacker-controlled structure); decode the five predefined XML entities (`&lt; &gt; &amp; &apos; &quot;`) and numeric character references (`&#NN;`, `&#xHH;`) with a `String.fromCodePoint` guard that drops invalid code points rather than throwing; collapse runs of whitespace to a single space and trim; finally, strip any `<` or `>` that survived (defence in depth — guarantees Requirement 3.5/P24 even if a decoded entity reintroduces one, e.g. `&amp;lt;`). Truncate to 200 (title) or 300 (summary) Unicode code points by iterating code points, never cutting one in half.
4. **Link validation**: `new URL(href)` in a try/catch (catch -> omit entry); must have `protocol === 'https:'`; host (lower-cased) must be in `allowedHosts`; reject `javascript:`/`data:` implicitly since they fail the `https:` check.
5. **Date parsing**: `Date.parse` the raw text; if `NaN`, omit the entry; else format as `new Date(ms).toISOString()`.
6. If title, link or date is missing/invalid, omit the entry (Requirement 3.6) — no partial item is emitted.
7. Build `NewsItem` with `kind: 'news'`, `source: source.id`, `id` per the Item id algorithm above.

```ts
export function filter(items: readonly NewsItem[], rules: { include?: string[]; exclude?: string[] }): NewsItem[];
```
Algorithm: `matches(item, term)` = `(NFC+casefold(item.title) + ' ' + NFC+casefold(item.summary)).includes(NFC+casefold(term))`. An item is kept iff `(rules.include is empty/absent OR some include term matches) AND no exclude term matches`. Implemented as a single `.filter()` pass preserving input order — this directly yields the subset-and-order property and the include/exclude-precedence property from the same code path, so no separate "exclude wins" branch is needed (the `AND NOT excluded` clause already dominates).

### `merge.ts`

```ts
export function canonicalUrl(url: string): string; // lower-case host, no fragment, no utm_* query params, no trailing slash on path
export function merge(previous: readonly NewsItem[], incoming: readonly NewsItem[]): NewsItem[];
```
`canonicalUrl`: parse with `URL`, set `hash = ''`, delete every search param whose name starts with `utm_`, lower-case `hostname`, strip one trailing `/` from `pathname` (unless pathname is exactly `/`), reassemble with `toString()`. Pure string transform, no network.

`merge` algorithm:
1. Build a `Map` keyed by `` `${kind}\u0000${canonicalUrl(item.url)}\u0000${normaliseTitleForId(item.title)}` `` (the `kind` segment implements Requirement 5.7 directly as part of the key, rather than as a separate rule). Walk `previous` first, then `incoming`, each time `map.set(key, item)` — because `Map.set` on an existing key replaces the value, the item from `incoming` wins on a collision (Requirement 5.1) with no extra branch.
2. Take `[...map.values()]`, sort by `publishedAt` descending; where equal, by `id` ascending (`Array.prototype.sort` is stable in all supported engines, but the explicit tie-break makes the order total regardless).
3. Cap to the newest 100 by slicing after the sort (oldest-first are the ones cut, satisfying Requirement 5.6).

### `snapshot.ts`

```ts
export function serializeSnapshot(s: NewsSnapshot): string;   // JSON.stringify with a fixed key order, 2-space indent
export function parseSnapshot(text: string): Result<NewsSnapshot | UnconfiguredSnapshot, NewsError>;
```
`serializeSnapshot` builds a plain object literal in the fixed order `{ configured, updatedAt, items: items.map(fixedItemOrder), sources, attribution }` (same stable-key-order approach as core's `serializeVault`, D-7) and calls `JSON.stringify(obj, null, 2)` — deterministic because object literal key order is preserved by `JSON.stringify` and no key is ever inserted dynamically.

`parseSnapshot`: `JSON.parse` in a try/catch (catch → `err({ code: 'INVALID_SNAPSHOT' })`); structural check of the shape (same style as `parseNewsSources`, no schema library); on any mismatch → `err({ code: 'INVALID_SNAPSHOT' })`. On a structurally valid shape, **re-run the normaliser's safety checks on every item** (Requirement 6.5): strip `<`/`>` from `title`/`summary` again (idempotent if already clean) and drop any item whose `url` is not `https:` with an allowlisted-shaped host — but `parseSnapshot` has no `allowedHosts` context (it is called generically by the Worker route, not per-country at the type level), so the check here is kind-agnostic: reject only items whose URL is not `https:` or is not a well-formed absolute URL. The **per-country** allowlist re-check happens one layer up, in `worker.ts`'s `/api/news` handler, which has the `SourcesConfig` in scope and filters the parsed snapshot's items against that country's `allowedHosts` before responding. This split is recorded under Deviations.

### `country.ts`

```ts
export function resolveNewsCountry(input: {
  explicit: CountryCode | null;
  suggestion: CountryCode | null;
  suggestionsDisabled: boolean;
  defaultCountry: CountryCode;
}): { country: CountryCode; source: 'explicit' | 'suggested' | 'default' };
```
Algorithm: `if (explicit) return { country: explicit, source: 'explicit' }; if (!suggestionsDisabled && suggestion) return { country: suggestion, source: 'suggested' }; return { country: defaultCountry, source: 'default' };` — a direct three-branch priority chain with no hidden state, matching Requirement 11.1/11.2 exactly.

### `watched-pages.ts`

```ts
export function buildPageUpdatedItem(path: string, contentApiResponse: { title: string; public_updated_at: string }, host: string): NewsItem | null;
export async function fetchWatchedPage(fetchFn: typeof fetch, host: string, path: string, timeoutMs: number): Promise<Result<{ title: string; public_updated_at: string }, NewsError>>;
```
`buildPageUpdatedItem` reuses the same text-cleaning step as `atom.ts` (exported as an internal `cleanText` helper shared by both modules) on `title`, builds `url = https://${host}${path}`, validates it is `https:` with `host` matching, and returns `null` if the url check fails — this is how Requirement 3.8's "watched-page item builder" shares the P27 guarantee without duplicating logic. `fetchWatchedPage` does one `fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) })`, parses JSON, returns `FETCH_FAILED` on a non-2xx status, invalid JSON, or a missing `public_updated_at`/`title` field; never throws past this boundary (wrapped in try/catch).

### `refresh.ts`

```ts
export interface RefreshEnv {
  fetch: typeof fetch;
  kv: KVNamespace;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
}
export interface RunSummary {
  countries: Record<string, { feedsOk: number; feedsFailed: number; pagesOk: number; pagesFailed: number; codes: NewsErrorCode[] }>;
  configError?: NewsError;
}
export async function runScheduledRefresh(sources: SourcesConfig | unknown, env: RefreshEnv): Promise<RunSummary>;
```
Algorithm:
1. `parseNewsSources(sources)` (accepting either an already-parsed `SourcesConfig` or raw JSON, so the Worker can parse once at module load and re-validate defensively here too); on failure, return `{ countries: {}, configError: error }` and touch no KV key (Requirement 7.9).
2. For each country, sequentially (not in parallel, to keep the global politeness budget simple and predictable):
   a. For each feed: `await env.sleep(1000)` *before* every request after the first global request (a single counter shared across the whole run, not per-country, so the "at most one request per second" budget in Requirement 7.2/9's "10/s GOV.UK limit, 1/s self-imposed" is honoured across the whole run, not reset per country); `fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) })`; on throw, timeout or non-2xx, record `FETCH_FAILED`/`SOURCE_TIMEOUT` in the summary and **keep that feed's previously-merged items untouched** by simply not including new items from that feed in this round's `normalise`+`filter` batch — the merge step (next) only ever adds to or replaces within the previous snapshot, so a feed that contributes nothing this round leaves its earlier contributions exactly as they were (Requirement 7.4). On success, `normalise` then `filter` (using that feed's `include`/`exclude`).
   b. For each `watchedPages` entry whose `Page_State.checkedAt` is absent or more than 24h before `now()`: `fetchWatchedPage`; on failure, record `FETCH_FAILED`, leave `Page_State` untouched (Requirement 8.4); on success, compare `public_updated_at` to the stored value — first sight stores it and emits nothing (Requirement 8.2); a change emits one `buildPageUpdatedItem` result and updates `Page_State`; an unchanged value updates only `checkedAt`.
   c. Collect all items produced for the country across (a) and (b) into one `incoming` list; read the previous snapshot from KV (`kv.get('news:' + country)`, `parseSnapshot`-parsed, defaulting to `[]` items if absent or unreadable); `merge(previous.items, incoming)`.
   d. If at least one feed or page succeeded this round, write `serializeSnapshot({ configured: true, updatedAt: now().toISOString(), items: merged, sources: [...feed ids that have ever contributed + 'watched:'+path for pages with ever-seen items], attribution })` to `kv.put('news:' + country, text)`. If every source for the country failed, write nothing (Requirement 7.5) — the previous KV value stands.
   e. Write the updated `Page_State` to `kv.put('news:state:' + country, JSON.stringify(state))` regardless of whether the snapshot changed (state tracking is independent of whether an item was emitted).
3. Return the `RunSummary` (returned to the caller — e.g. `wrangler tail` during manual debugging — never logged with `console.*`, satisfying Requirement 7.8).

### `worker.ts`

```ts
export function createNewsWorker(sources: SourcesConfig): {
  fetch(request: Request, env: { ASSETS: { fetch(req: Request): Promise<Response> }; NEWS: KVNamespace }, ctx: ExecutionContext): Promise<Response>;
  scheduled(event: ScheduledEvent, env: { NEWS: KVNamespace }, ctx: ExecutionContext): Promise<void>;
};
```
`scheduled`: `await runScheduledRefresh(sources, { fetch, kv: env.NEWS, now: () => new Date(), sleep: (ms) => new Promise(r => setTimeout(r, ms)) })`, result discarded (not logged).

`fetch` routing (checked in this order):
1. Not `/api/*` → `env.ASSETS.fetch(request)` unchanged, no header added (Requirement 9.12).
2. Method not `GET`/`HEAD` → `405` with `Allow: GET, HEAD`, `{ error: 'METHOD_NOT_ALLOWED' }`.
3. `GET|HEAD /api/where` → `{ suggestedCountry: toCountryCode(String((request as { cf?: { country?: unknown } }).cf?.country ?? '')) }`, `Cache-Control: no-store`. Reads **only** `request.cf?.country`; no other property of `request` is read on this path (Requirement 9.7–9.9).
4. `GET|HEAD /api/news`: read `url.searchParams.get('country')`; `const code = toCountryCode(raw ?? '')`; if `code === null` or `!(code in sources)` → `200 { items: [], configured: false }`. Else `const text = await env.NEWS.get('news:' + code)`; wrapped in try/catch — a KV throw → `503 { error: 'NEWS_UNAVAILABLE' }`, `Cache-Control: no-store`. If `text === null` → `200 { configured: true, items: [], updatedAt: null }`. Else `parseSnapshot(text)`; on parse failure, treat as absent (`{ configured: true, items: [], updatedAt: null }`) rather than erroring the request — a corrupt KV value should degrade, not break the page. On success, filter `items` to those whose URL host is in `sources[code].allowedHosts` (the per-country re-check noted under `snapshot.ts`), and respond `200` with the snapshot JSON, `Cache-Control: public, max-age=900`, `Content-Type: application/json; charset=utf-8`, `X-Content-Type-Options: nosniff`. No `Set-Cookie` is ever set; no request header is read on this path beyond the `country` query parameter (Requirement 9.6).
5. Anything else under `/api/` → `404 { error: 'NOT_FOUND' }`.

Every response from this handler sets no cookie and reads no header; the only two inputs the function body touches are the request method, the request URL (pathname + the single `country` query param), and — on the `/api/where` path only — `request.cf?.country`. This makes Requirement 9.5/news-P66 true by construction rather than by a runtime check, but the property test still exercises it mechanically (see Correctness Properties).

### UI: News_Panel, Country_Banner, Settings

`packages/skeleton-key/src/ui/screens/news/news-panel.tsx` (`NewsPanel`, replaces the inert `NewsSlot` body): on mount, if `config.news` is null render nothing and fetch nothing (unchanged from the existing `NewsSlot` guard — `NewsSlot` now renders `<NewsPanel config .../>` instead of an empty `div` only when `config.news !== null`). Otherwise:
- Resolve the country via `useNewsCountry()` (a small hook wrapping `resolveNewsCountry` plus the preference/vault-settings reads and the one-shot `/api/where` call), `fetch('/api/news?country=' + code, { credentials: 'omit', referrerPolicy: 'no-referrer' })`, render loading (`aria-busy="true"`) / error (`NEWS_UNAVAILABLE` message + "Try again") / `configured:false` ("No sources yet" naming `news-sources.json`) / empty / populated states.
- Each item: title + date (locale-formatted) + source label + plain-text summary (JSX text children only, never `dangerouslySetInnerHTML`) + "Page updated" badge when `kind === 'page-updated'`, anchor `rel="noopener noreferrer" target="_blank"` with visible "Opens an external site" text, capped at the slot's `maxItems` prop (5 on Dashboard, 10 on Welcome).
- `CountryBanner` ("Showing news for <name> · Change") uses `Intl.DisplayNames(locale, { type: 'region' }).of(code)` with a fallback to the bare code; "Change" opens `CountryPicker` (Radix `Dialog` + `RadioGroup`, focus moves in, returns to the trigger on close, selection list comes **from the `/api/news` response's `sources` plus the current code** — Requirement 13.3 — not from any list baked into the kit).
- `packages/skeleton-key/src/ui/forms/news-settings.ts`: pure `buildNewsSettingsModel`, `applyCountryChoice`, `applySuggestionToggle` — Settings' news section (`screens/settings/news-section.tsx`) calls these and then the same `getPreference`/`setPreference`/`session.save` plumbing Settings already uses for locale/colour-scheme (task 12.1 of spec 3a), writing `newsCountry`/`newsSuggestionDisabled` to both the Preferences_Store and, when a session is open and writable, `vault.settings`.
- Privacy_Panel gains one more explanatory block (only when `config.news !== null`), and its existing live network-monitor list naturally shows `/api/news` as a same-origin entry once the panel has fetched — no special-casing needed there.

## Data Models

**`vault.json` `settings` extension** (optional, no `schemaVersion` bump — Requirement 11.6):
```ts
settings: {
  discreetCalendarTitles?: boolean;
  locale?: string;
  leadDaysByKind?: Record<string, number>;
  newsCountry?: string;            // new: CountryCode-shaped string, validated loosely by the Zod schema (regex), semantically by CountryCode brand in UI code
  newsSuggestionDisabled?: boolean; // new
}
```
Both fields are `z.string().regex(/^[A-Z]{2}$/).optional()` and `z.boolean().optional()` respectively in `core/schema/index.ts`'s settings object, following the existing `.optional()` pattern for every field in that object (see `discreetCalendarTitles`). Because every new field is optional with no default required, `schemaVersion` stays `1` and no migration is added; `serializeVault`'s field order gains the two keys at the end of the `settings` object. Core round-trip properties P1 (`parseVault(serializeVault(v))` deep-equals `v`) and P4 (migration) are re-run against the extended arbitrary (Requirement 11.10) — this is a re-check of existing properties, not a new one.

**Preferences_Store** (IndexedDB, unchanged schema — string/boolean values only): two new keys, `newsCountry` (string) and `newsSuggestionDisabled` (boolean), alongside the existing `locale` and `colorScheme`.

**KV layout**: `news:<COUNTRY>` → `serializeSnapshot` output (`NewsSnapshot` JSON). `news:state:<COUNTRY>` → `PageState` JSON (paths and timestamps only, Requirement 8.7).

**Sources_Config file** (`apps/openimmi/config/news-sources.json`): shape = `SourcesConfig`, one `GB` entry, built in task work from `planning/research/news-sources.md` (feeds, `include`/`exclude`, confirmed `watchedPages`, `allowedHosts: ["www.gov.uk"]`, verified `attribution` — the confirmation and verification steps are executed as spec tasks, not assumed here; see Deviations item 9).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Arbitraries added to `packages/skeleton-key/test/arbitraries.ts`: `countryCode` (`fc.constantFrom` over a small fixed set of two-letter codes, biased to also generate arbitrary two-letter strings so invalid shapes occur), `feedSourceConfig`, `sourcesConfigValid` (always-valid `SourcesConfig`), `newsItem`, `atomEntryModel` (`{ title, link, updated, summary, cdata: boolean, hostile: boolean }`) with a renderer `renderAtomEntry(model) → string` that wraps it in a minimal `<feed><entry>...</entry></feed>` document, and `hostileText` (strings containing `<script>`, `javascript:`, raw `&`, unterminated entities, emoji/Cyrillic, and surrogate-pair-adjacent slices for truncation testing).

### Property 1: normalise never throws and strips markup (P24)

*For any* string `s` (arbitrary, including non-XML, truncated XML, and hostile fragments) and *for any* valid `FeedSource`/`allowedHosts`, `normalise(s, source, allowedHosts)` returns an array (never throws), and *for any* `atomEntryModel` rendered to Atom text and normalised, every resulting item's `title` and `summary` contain no `<` and no `>` character and are each within their code-point length cap without splitting a surrogate pair.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**
**Test file:** `packages/skeleton-key/test/news.atom.property.test.ts`

### Property 2: every output URL is https and host-allowlisted (P27)

*For any* `atomEntryModel` whose `link` is varied across allowlisted-https, non-allowlisted-https, http, `javascript:` and `data:` forms, rendered and passed through `normalise`, the resulting items (zero or one) satisfy: if present, the item's `url` is `https:` and its host is in `allowedHosts`; if the link was not allowlisted-https, no item is produced for that entry. The same check is re-applied, over *any* generated `NewsItem[]`, to the outputs of `filter`, `merge`, `buildPageUpdatedItem`, and `parseSnapshot` (given the country's `allowedHosts`): every item in every one of these outputs has an `https:` url on an allowlisted host.

**Validates: Requirements 3.7, 3.8, 6.5**
**Test file:** `packages/skeleton-key/test/news.atom.property.test.ts` (normalise/filter/merge/page-item clauses), `packages/skeleton-key/test/news.snapshot.property.test.ts` (parseSnapshot clause)

### Property 3: filter is a rule-consistent subset, in order, and idempotent (P26)

*For any* `NewsItem[]` and *for any* `{ include?, exclude? }` rule set, `filter(items, rules)` returns a subsequence of `items` (every element present in input order, no element invented), and an item appears in the output if and only if it matches at least one `include` term (or `include` is empty/absent) and matches no `exclude` term. *For any* such `items` and `rules`, `filter(filter(items, rules), rules)` deep-equals `filter(items, rules)`.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**
**Test file:** `packages/skeleton-key/test/news.filter.property.test.ts`

### Property 4: merge is well-formed and idempotent (P25)

*For any* two `NewsItem[]` lists `previous` and `incoming`, `merge(previous, incoming)` contains no two items with the same `(kind, canonicalUrl, normalisedTitle)` key, is sorted by `publishedAt` descending with ties broken by `id` ascending, and has at most 100 items (the oldest removed first when more were available). *For any* `a` and `b`, `merge(merge(a, b), b)` deep-equals `merge(a, b)`.

**Validates: Requirements 5.1, 5.3, 5.4, 5.5, 5.6, 5.7**
**Test file:** `packages/skeleton-key/test/news.merge.property.test.ts`

### Property 5: canonical URL normalisation is a stable equivalence

*For any* URL, adding a fragment, adding or removing query parameters whose names start with `utm_`, changing the host's letter case, or adding/removing one trailing slash from the path yields a URL whose `canonicalUrl` is unchanged; *for any* URL, `canonicalUrl(canonicalUrl(url)) === canonicalUrl(url)`.

**Validates: Requirements 5.2**
**Test file:** `packages/skeleton-key/test/news.merge.property.test.ts`

### Property 6: snapshot round trip and byte-stability (news-P67)

*For any* `NewsSnapshot`, `parseSnapshot(serializeSnapshot(s))` returns `{ ok: true, value }` with `value` deep-equal to `s`. *For any* `NewsSnapshot`, calling `serializeSnapshot` on it twice produces identical strings.

**Validates: Requirements 6.2, 6.3**
**Test file:** `packages/skeleton-key/test/news.snapshot.property.test.ts`

### Property 7: parseSnapshot never throws

*For any* string (arbitrary, including non-JSON, JSON of the wrong shape, and JSON with extra/missing fields), `parseSnapshot` returns a `Result` and never throws; on a shape mismatch, the result is `{ ok: false, error: { code: 'INVALID_SNAPSHOT' } }`.

**Validates: Requirements 6.4**
**Test file:** `packages/skeleton-key/test/news.snapshot.property.test.ts`

### Property 8: parseNewsSources never throws and rejects every structurally invalid input without leaking it

*For any* JSON value (arbitrary) and *for any* structurally invalid mutation of a valid `SourcesConfig` (bad country key casing, non-https feed URL, duplicate feed id within a country, a `watchedPages` entry not starting with `/`, or a feed host absent from an explicit `allowedHosts`), `parseNewsSources` returns a `Result` and never throws; every rejection has `error.code === 'INVALID_SOURCES_CONFIG'` and an `error.pointer` string, and the serialised error object never contains the distinguishing marker value injected into the mutation.

**Validates: Requirements 2.1, 2.2, 2.4, 2.5**
**Test file:** `packages/skeleton-key/test/news.sources.property.test.ts`

### Property 9: the country resolver's priority is total and explicit-wins (news-P65)

*For all* combinations of `explicit: CountryCode | null`, `suggestion: CountryCode | null`, `suggestionsDisabled: boolean` and `defaultCountry: CountryCode`, `resolveNewsCountry` returns exactly one of `('explicit', explicit)`, `('suggested', suggestion)` or `('default', defaultCountry)` following the stated priority, and whenever `explicit` is non-null the result's `source` is always `'explicit'` regardless of the other three inputs.

**Validates: Requirements 11.1, 11.2**
**Test file:** `packages/skeleton-key/test/news.country.property.test.ts`

### Property 10: the `/api/news` and `/api/where` response bodies depend only on the declared input (news-P66)

*For any* two requests to `/api/news` carrying the same `country` query value but arbitrary, independently generated other headers (`Cookie`, `Authorization`, `Accept-Language`, `User-Agent`) and, within the Worker's view of `request.cf`, arbitrary unrelated `cf` properties, the two responses have byte-identical bodies and identical `Cache-Control` values, and neither response carries a `Set-Cookie` header. *For any* two requests to `/api/where` with the same `request.cf?.country` but arbitrary other headers, the two response bodies are byte-identical.

**Validates: Requirements 9.5, 9.6**
**Test file:** `packages/skeleton-key/test/news.worker.property.test.ts` (using an in-memory `KVNamespace` fake and a hand-built `Request`, asserting through `createNewsWorker(fixtureSources).fetch`)

### Property 11: refresh failure never loses or corrupts existing data

*For any* previous per-country snapshot and *for any* subset of that country's feeds and watched pages marked as failing in a given refresh run (via an injected `fetch` that throws, times out, or returns non-2xx for exactly that subset), `runScheduledRefresh` leaves the succeeding sources' contributions merged in, leaves the failing sources' previously-merged items unchanged, and — when every source for the country fails — writes nothing to `news:<COUNTRY>` for that country (the KV value before and after the run is identical).

**Validates: Requirements 7.4, 7.5, 7.9**
**Test file:** `packages/skeleton-key/test/news.refresh.property.test.ts` (fixture Atom/Content-API bodies from `test/fixtures/news/`, an injected `fetch` keyed by URL to a success/failure/timeout outcome generated by fast-check, a `KV_Fake`, fixed `now`/`sleep`)

### Reflection: redundancy and consolidation

The prework identified far more candidate properties than are listed above. Several were consolidated or dropped as redundant, per the reflection step:
- Filter's four separate clauses (include-keeps-matches, include-absent-keeps-all-unexcluded, exclude-wins, subset-and-order) are one property (3): membership-iff-passes-rules already implies the include/exclude behaviour, and is tested alongside the subset/order and idempotence clauses in the same property.
- Merge's three structural clauses (dedup key, sort order, cap) are one property (4)'s first half; idempotence is the second half, kept distinct because it is a different pattern (doing it twice) than a structural invariant on one call.
- The "page-updated and news items with the same URL but different titles are distinct" criterion (5.7) is folded into Property 4's dedup-key definition (`kind` is part of the key) rather than stated separately — it follows directly from the key shape, not from new logic.
- The snapshot round-trip and byte-stability criteria (6.2, 6.3) share one property id, news-P67, as the spec's own property list already names them together; they remain two assertions within one property/test file rather than two property ids.
- `parseNewsSources`'s "never throws on arbitrary JSON" (2.5) and "rejects invalid shapes with a code and pointer" (2.1, 2.2) are one property (8): both are exercised by the same generator (arbitrary JSON unioned with structurally-mutated-valid configs), and "never throws" is the trivial case of "returns a well-formed Result" when the input happens to be valid.
- Sections 7 and 8 (scheduled refresh, watched pages) contain mostly orchestration/integration behaviour unsuited to PBT (HTTP call sequencing, 24-hour gating, exact header values) — these become example/integration tests against fixtures (listed under Testing Strategy), except the failure-preservation invariant (Property 11), which has genuine combinatorial value (which subset of sources failed) and a pure-enough shape (given injected `fetch`/`kv`/`now`/`sleep`) to generate against meaningfully.
- Sections 9–15 (HTTP route contract details beyond P66, OpenImmi config/deploy, country banner/picker UI, settings UI, privacy panel text, attribution research) are deterministic, finite-shaped, or one-off by nature; they are covered by example-based unit/integration/component tests and existing generic guards (boundary-phrase check, foundation guard, ui-guard), not new properties.

## Error Handling

Every function that can fail on bad input returns a `Result<T, NewsError>` and never throws past its own boundary; `NewsError` carries only `code` and an optional RFC 6901 `pointer`, matching the `CoreError` convention already used by `core`/`storage` — no value, URL, title or path is ever placed in an error. Codes: `INVALID_SOURCES_CONFIG`, `INVALID_SNAPSHOT`, `FETCH_FAILED`, `SOURCE_TIMEOUT`, `NEWS_UNAVAILABLE`, `NOT_FOUND`, `INVALID_COUNTRY` (surfaced only in the Settings control when a stored `newsCountry` preference/vault value fails `toCountryCode`), `NETWORK_FORBIDDEN` (test-harness only — the fetch-guard in `test/support` throws this when a test's code calls the real global `fetch`), `WRANGLER_NOT_LOGGED_IN`, `KV_NAMESPACE_MISSING` (both from the OpenImmi deploy script, reused from the existing `check-wrangler-login.ts` pattern in spec 3b). The Worker's `fetch` handler never leaks an internal error's detail to the HTTP response body beyond the fixed code string (`{ error: 'NEWS_UNAVAILABLE' }`, etc.), and `runScheduledRefresh` returns its `RunSummary` to the caller rather than printing it — `wrangler tail` can show it only because the platform surfaces the function's return/throw path for debugging, not because the code calls `console.*` (there are zero `console.*` calls in `src/news/`, checked by the foundation/ui guard extension in Requirement 18).

## Testing Strategy

**Unit and integration tests** (fixtures only, no live network — Requirement 16):
- `news.sources.test.ts`: concrete valid/invalid `news-sources.json`-shaped examples, including the real OpenImmi file (Requirement 2.6).
- `news.atom.test.ts`: the three recorded feed fixtures, the one hostile fixture (script tags, event-handler attribute, `javascript:` link, CDATA, nested entities, off-host link), and the three "missing title/link/date" edge cases (Requirement 3.6).
- `news.watched-pages.test.ts`: recorded Content API fixtures for each confirmed watched path; first-sight-emits-nothing, change-emits-one-item, 404-keeps-state (Requirement 8).
- `news.refresh.test.ts`: `runScheduledRefresh` orchestration — politeness interval (`sleep` called with ≥1000 between requests), `AbortSignal.timeout` wiring, `INVALID_SOURCES_CONFIG` short-circuits with no KV write, a fully-fixtured happy path that writes a snapshot `/api/news` then returns.
- `news.worker.test.ts`: route contract examples for every status/response-shape branch in Requirement 9 (missing/invalid/unknown country, no snapshot yet, KV throw, wrong method, unknown `/api/` path, non-`/api/` passthrough to a stub `ASSETS`).
- `news.country-ui.test.tsx`, `news.panel.test.tsx`, `news.settings.test.tsx`, `news.privacy.test.tsx` (jsdom/component): loading/error/empty/populated/unconfigured panel states, link attributes and text-only rendering, banner suggestion vs. explicit wording, focus management on picker open/close, settings persistence to both stores, zero `/api/where` calls once a choice exists or suggestions are disabled, privacy panel text and same-origin network-list entry.
- Test-infrastructure guard: a `test/support/news-fetch-guard.ts` wraps the global `fetch` in every `news`/`ui news` test file and throws `NETWORK_FORBIDDEN` for any call not satisfied by an injected fake (Requirement 16.3).
- Deploy/config checks (OpenImmi, Requirement 10): `wrangler.jsonc` field assertions, `worker/index.ts` line-count and import-source assertions (reusing the `main.tsx` line-count/AST pattern from spec 3b), a test that the `_headers` file is byte-identical to its pre-spec committed copy (Requirement 10.8).

**Property tests**: as listed in Correctness Properties, each in its own `*.property.test.ts` file, `numRuns` from `FC_NUM_RUNS` (default 100, 1000 in CI/at spec end), named `news-P<n> <module>: <property>` per the steering convention (P24–P27 keep their architecture numbers; the new ones are news-P65/66/67, plus two unnumbered small properties — canonical-URL equivalence and the sources-config validator — named descriptively, consistent with how `skeleton-key-ui` named ui-P-adjacent helper properties).

Full-suite gates at spec end: `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint`, `pnpm typecheck`, the foundation guard (now covering `src/news/`), the `ui-guard` test (now covering the News UI files), and the privacy-auditor checklist applied to the spec diff.

## Dependencies and Licences

No new runtime dependency is added. Justification for each capability the module needs:
- **Atom parsing**: hand-written tokenizer in `atom.ts` (see Deviation 3) — Workers have no `DOMParser`/`xmldom`, and a dependency would need auditing for network calls and licence; a few hundred lines of tolerant string scanning, fully covered by fixtures and the hostile-input property, is cheaper and keeps the kit dependency-free.
- **Cloudflare types**: minimal local interfaces in `cf-types.ts` (see Deviation 2) instead of `@cloudflare/workers-types`, avoiding a devDependency entirely (the three interfaces used — `KVNamespace.get/put/list`, `ExecutionContext`, `ScheduledEvent` — are small and stable).
- **Hashing for item ids**: the existing dependency-free FNV-1a-style fold already used by `test/support/stubHasher` (test-only today); `news` gets its own tiny production copy in `types.ts` since `core` forbids importing `crypto`/`SubtleCrypto` and the id has no security requirement (collision risk is irrelevant to de-duplication correctness, which is enforced by the explicit key, not the id).
- **Date/URL handling**: native `Date`, `URL`, `AbortSignal.timeout` — all available in both the browser and the Cloudflare Workers runtime, no polyfill.
- **UI**: existing kit dependencies only (React, Radix `Dialog`/`RadioGroup` already used by `Modal`/pickers elsewhere in `ui`, `Intl.DisplayNames`). No new package.

No dependency in this spec makes a network call beyond the ones the design explicitly describes (feed/Content-API fetches inside the Worker, same-origin `/api/news`/`/api/where` fetches inside the browser).

## Deviations from planning

1. **`/api/*` runs the Worker first.** Architecture §2 states static assets never invoke the Worker script. With a `main` entry present, `assets.run_worker_first: ['/api/*']` is required so that only `/api/*` (and the cron) execute Worker code, keeping that guarantee true for every other path. No impact on CSP or asset delivery.
2. **Minimal local Cloudflare types**, not `@cloudflare/workers-types` — zero new dependency, three small interfaces (`KVNamespace`, `ExecutionContext`, `ScheduledEvent`) defined in `cf-types.ts`.
3. **Hand-written Atom tokenizer**, not an XML/DOM library — Workers have no `DOMParser`; the tokenizer is a few hundred lines, fully exercised by fixtures and the hostile-input property (Property 1/2), and keeps `news/` free of a new dependency to audit.
4. **Property numbering**: P24–P27 keep the architecture's numbers; the spec's three new properties keep their `news-P65`/`news-P66`/`news-P67` names. Atom parsing is parse-only (no printer for Atom), so the round-trip pattern applies to the snapshot JSON format (news-P67) instead.
5. **`allowedHosts` lives in data, not code.** The architecture names `www.gov.uk` in prose; because the kit must stay domain-free (D-13), the allowlist is a field of `SourcesConfig`, defaulted from the feed URLs' own hosts when the app config omits it.
6. **First sight of a watched page emits no item** (Requirement 8.2) — a fresh deploy or a newly-added watched path does not manufacture a fake "updated" headline on its first check.
7. **Vault settings grow two optional fields with no schema-version bump.** `newsCountry` and `newsSuggestionDisabled` are both `.optional()`, so `schemaVersion` stays `1`; core properties P1 and P4 are re-run (not newly written) against the extended `Vault` arbitrary to confirm the round trip and migration still hold.
8. **Unconfigured and not-yet-populated countries both return HTTP 200**, not 404, with `configured: false` or `{ items: [], updatedAt: null }` respectively, so that every `/api/news?country=X` response for the same `X` has the same status and the response depends only on the country string, never on server-side history.
9. **Attribution wording is verified, not assumed.** `planning/research/news-sources.md` marks the OGL attribution statement as unconfirmed. A spec task fetches the two official pages and records the final wording and source URLs in the usage log; `Sources_Config.attribution` is data, so no code change is needed regardless of the outcome (Requirement 17).
10. **Deploy guard gains `KV_NAMESPACE_MISSING`** alongside the existing `WRANGLER_NOT_LOGGED_IN` check (from spec 3b's `check-wrangler-login.ts` pattern), because the first deploy of this spec needs a human to create the KV namespace before `wrangler.jsonc` can reference a real id.
11. **`parseSnapshot`'s allowlist re-check is split across two layers.** The pure function (`snapshot.ts`) can only check "is this URL `https:` and well-formed" because it has no per-country `allowedHosts` in scope at that call site; the Worker's `/api/news` handler (which does have the `SourcesConfig` in scope) performs the second, per-country allowlist filter on the parsed items before responding. Both layers together satisfy Requirement 6.5/Property 2's "parseSnapshot re-applies the allowlist check" in substance; the design states this explicitly so the two test files (`news.snapshot.property.test.ts` and `news.worker.property.test.ts`) are not mistaken for duplicating each other.
12. **Item ids use a dependency-free string fold, not SHA-256.** `core` forbids importing `crypto`; the id has no security role (de-duplication correctness comes from the explicit `(kind, canonicalUrl, normalisedTitle)` key, not from the id), so a small FNV-1a-style fold (the same pattern already used by the test-only `stubHasher`) is used in production code here, and is documented as non-cryptographic in the `types.ts` comment.
