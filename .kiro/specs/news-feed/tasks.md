# Implementation Plan: news-feed

## Overview

Implementation language: TypeScript (strict, `noUncheckedIndexedAccess`), as used in design.md. Work in `packages/skeleton-key/src/news/` (pure functions first, then the Worker orchestration), then the kit UI, then `apps/openimmi`. Build bottom-up so something is testable after every step: scaffolding and test support, recorded fixtures, config parsing, `normalise`, `filter`, `merge`, snapshot, country resolver, watched pages, scheduled refresh, the Worker handler, the core settings fields, the OpenImmi wiring, the UI, then deploy.

Conventions:

- Commit after each completed task (or after each wave when tasks run in parallel) with the message `news-feed: <task number> <summary>`. Update `docs/progress.md` after every task.
- Property tests are required tasks, never optional. Name each test as in the design: P24 to P27 keep the architecture numbers (`P24 news: ...`), the new ones are `news-P65`, `news-P66` and `news-P67`, and the unnumbered ones are named descriptively with the prefix `news `. Put a comment `Feature: news-feed, Property <n>: <text>` above each. Use `numRuns` from `test/arbitraries.ts` (100 locally, 1000 with `FC_NUM_RUNS=1000`).
- Tests never touch the network, the clock or random ids. They use `KV_Fake`, a fixed clock, injected `fetch`/`sleep`, and the committed fixtures. The news fetch guard throws `NETWORK_FORBIDDEN` for any other `fetch`.
- When a property fails, record the shrunk counterexample under "PBT findings" in `docs/kiro-usage-log.md`, decide whether the code or the property is wrong, and never weaken a property without saying why.
- No domain words, no host names, no `console.*`, no `Date.now()`, `new Date()` without arguments or `Math.random` in `src/news`. Dependencies: none new (design "Dependencies and Licences").
- Where a task touches `src/core` or `src/ui`, keep it minimal. Specs 1, 2 and 3a are closed.
- Tasks that need the human (`wrangler login`, KV namespace creation) stop and ask, per `planning/00-START-HERE.md` §2 rule 2.

## Tasks

- [x] 1. Scaffolding, test support and guards
  - [x] 1.1 Create the news module scaffolding and entry point
    - Add `src/news/{index,types,cf-types}.ts`: `CountryCode` brand and `toCountryCode`, `NewsErrorCode`, `NewsError`, `FeedSource`, `CountrySources`, `SourcesConfig`, `NewsItem`, `NewsSnapshot`, `UnconfiguredSnapshot`, `PageState`, the dependency-free FNV-1a fold used for item ids (documented as non-cryptographic), and the minimal local `KVNamespace`, `ExecutionContext` and `ScheduledEvent` interfaces
    - Add `./news` to the `exports` of `packages/skeleton-key/package.json` and to the tsconfig and Vitest path aliases; `index.ts` re-exports types now and the functions as later tasks land
    - Unit tests: `toCountryCode` accepts `gb` and `GB`, rejects `G`, `GBR`, `G1`, empty and non-strings; the id fold is deterministic
    - _Requirements: 1.1, 1.3, 1.6, 6.1_
  - [x] 1.2 Add shared news test support
    - `test/support/news-fetch-guard.ts`: wraps the global `fetch` in news tests and throws `NETWORK_FORBIDDEN` for any call not satisfied by an injected fake (installed from the Vitest setup for `news.*` files and the news UI tests)
    - `test/support/kv-fake.ts`: in-memory `KV_Fake` (`get`, `put`, `list`, with injectable throw per operation) and a `fixedNow`/`fakeSleep` pair that records requested delays
    - Add a fixture loader `test/support/news-fixtures.ts` (reads from `test/fixtures/news/`, created in task 2)
    - Unit tests: the guard fails an unmocked `fetch` with `NETWORK_FORBIDDEN`; `KV_Fake` round trip and injected failure
    - _Requirements: 16.3, 16.5_
  - [x] 1.3 Extend the Foundation_Guard and public-api test for `news/`
    - In `test/foundation.test.ts` scan `src/news/**` for denylist words, host names (any `*.gov.uk`, `gov.uk` or other domain literal), `console.`, `Date.now`, `new Date()` without arguments, `Math.random`, and imports of React, DOM, Node-only or Cloudflare packages; allow `fetch` only as an injected parameter in `refresh.ts` and `worker.ts`; check that `news` imports other kit modules only through their `index.ts` and imports nothing from `storage`, `platform` or `ui`
    - Extend `test/public-api.test.ts` to pin the `news` export names as they are added and to check the `@skeleton-key/kit/news` subpath resolves
    - Add self-tests with planted violations and clean fixtures
    - _Requirements: 1.2, 1.4, 1.5, 1.6, 7.8, 18.1_

- [x] 2. Fixtures and verification research (uses curl; needs network once)
  - [x] 2.1 Confirm the watched-page paths with the GOV.UK Content API
    - For each candidate path in `planning/research/news-sources.md` (the two paths in the architecture sample plus any Ukraine scheme paths it lists), run `curl -sS -o /dev/null -w "%{http_code}" https://www.gov.uk/api/content<path>` once, with a generic User-Agent naming the repo and at most 1 request per second
    - Keep only paths that return HTTP 200 and a JSON body with `public_updated_at` and `title`; record each path and its result (status, `public_updated_at`, date checked) in `docs/kiro-usage-log.md`
    - _Requirements: 8.6_
  - [x] 2.2 Record the Atom and Content API fixtures
    - Record each of the three feeds from the Sources_Config sample and one Content API JSON per confirmed path with curl into `packages/skeleton-key/test/fixtures/news/` (trim each Atom file to at most 10 entries, keep the bytes of those entries unchanged otherwise)
    - Write `test/fixtures/news/README.md` with the recording date, URLs, command lines and the trimming rule
    - Write one hand-made hostile fixture `hostile.atom.xml`: script tags, an event-handler attribute, a `javascript:` link, a `data:` link, CDATA, nested entities such as `&amp;lt;`, an off-host https link, plus one entry each lacking title, link and date
    - Never fetch these URLs again in any test
    - _Requirements: 16.1, 16.2_
  - [x] 2.3 Verify the attribution wording
    - Fetch `https://www.gov.uk/help/reuse-govuk-content` and the National Archives OGL v3.0 page; compare their attribution wording with the planned statement in `planning/research/news-sources.md`
    - Use the official wording for the `attribution` field when it differs (applied in task 13.1); record both source URLs and the final wording in `docs/kiro-usage-log.md`
    - If a page cannot be fetched, keep the planned statement, mark it "unverified" in the usage log and add it to the open items in `docs/progress.md`
    - _Requirements: 17.1, 17.2, 17.3, 17.4_

- [x] 3. Sources config parsing
  - [x] 3.1 Implement `parseNewsSources`
    - `src/news/sources.ts`: structural walk with `typeof`/`Array.isArray` guards, country keys upper-cased and validated, feed `id` unique per country, `https:` URL-parseable feed URLs, `watchedPages` starting with `/`, `allowedHosts` lower-cased and defaulted from the feed hosts, then the host check with pointer `/<COUNTRY>/feeds/<index>/url`; errors carry code and RFC 6901 pointer only
    - Export from `index.ts`; extend the public-api pin
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - [x] 3.2 Write unit tests for `parseNewsSources`
    - Valid example with defaulted hosts, lower-case country key re-keyed, each failure row (non-object, bad key, `http:` URL, duplicate feed id, bad watched path, host missing from explicit `allowedHosts` with the exact pointer), error object contains no offending value
    - _Requirements: 2.1, 2.2, 2.3, 2.4_
  - [x] 3.3 Write property test for the sources parser
    - **Property (unnumbered, design Property 8): `parseNewsSources` never throws and rejects every invalid input without leaking it**
    - File `test/news.sources.property.test.ts`, named `news sources: never throws, rejects invalid, no leak`; add `arbCountryCode`, `arbFeedSourceConfig`, `arbSourcesConfigValid` and a mutation arbitrary to `test/arbitraries.ts`
    - **Validates: Requirements 2.1, 2.2, 2.4, 2.5**

- [x] 4. Normaliser
  - [x] 4.1 Implement the shared text cleaner and `normalise`
    - `src/news/atom.ts`: indexOf-based entry scan capped at 500 entries, first `<title>`, alternate or first `<link href>`, `<updated>` or `<published>`, `<summary>` or `<content>`; `cleanText` (unwrap one CDATA, strip tags, decode the five entities and numeric references with a guarded `String.fromCodePoint`, collapse whitespace, remove every remaining `<` and `>`, truncate to 200 or 300 code points without splitting a code point); link must be absolute `https:` with a host in the allowlist; `Date.parse` to ISO UTC; omit an entry lacking title, link or date; deterministic `id` from canonical URL and normalised title (imports `canonicalUrl` from task 6 only after it lands, so this task defines `normaliseTitleForId` and a local placeholder `canonicalUrl` that task 6.1 replaces by moving it into `merge.ts`)
    - Export `normalise` from `index.ts`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.9_
  - [x] 4.2 Write unit tests for `normalise`
    - The three recorded feed fixtures (item counts, ISO dates, plain text, ids stable across two runs), the hostile fixture (no script text, no `javascript:`/`data:` link, off-host link omitted, CDATA unwrapped, `&amp;lt;` leaves no `<`), the three missing-field cases, truncation at an astral-plane boundary, empty string and non-XML input
    - _Requirements: 3.1, 3.2, 3.3, 3.6, 3.7, 3.9_
  - [x] 4.3 Write property tests for `normalise`
    - **Property 24: `normalise` never throws and strips markup**
    - **Property 27 (normalise clause): every output URL is `https:` on an allowlisted host**
    - File `test/news.atom.property.test.ts`, named `P24 news: normalise never throws and strips markup` and `P27 news: normalise output URLs are https and allowlisted`; add `arbAtomEntryModel`, `renderAtomEntry` and `arbHostileText` to `test/arbitraries.ts`
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 3.8**

- [x] 5. Filter
  - [x] 5.1 Implement `filter`
    - `src/news/filter.ts`: single pass keeping an item iff (include empty or some include term matches) and no exclude term matches, comparing NFC case-folded `title + ' ' + summary`; preserves input order; export from `index.ts`
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [x] 5.2 Write unit tests for `filter`
    - Include-only, exclude-only, exclude beats include, empty rule lists keep everything, case and NFC/NFD matching, Cyrillic terms, the real `ukvi-activity` and `home-office-news` rules over the recorded fixtures
    - _Requirements: 4.1, 4.2, 4.3_
  - [x] 5.3 Write property test for `filter`
    - **Property 26: `filter` is a rule-consistent ordered subset and idempotent**
    - File `test/news.filter.property.test.ts`, named `P26 news: filter subset, rules and idempotence`; add `arbNewsItem` and `arbFilterRules` to `test/arbitraries.ts`
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

- [x] 6. Merge and canonical URLs
  - [x] 6.1 Implement `canonicalUrl` and `merge`
    - `src/news/merge.ts`: `canonicalUrl` (drop fragment, drop `utm_*` params, lower-case host, strip one trailing slash unless the path is `/`); `merge` with a `Map` keyed by `kind`, canonical URL and normalised title (incoming wins), sort by `publishedAt` descending then `id` ascending, cap at 100; replace the placeholder from task 4.1 with the real import; export `merge` from `index.ts`
    - _Requirements: 5.1, 5.2, 5.3, 5.6, 5.7_
  - [x] 6.2 Write unit tests for `merge`
    - Incoming replaces previous on the same key, `utm_` and fragment variants collapse, same URL with different titles stays distinct, `page-updated` and `news` with the same URL and different titles stay distinct, tie-break by `id`, cap at 100 removes the oldest
    - _Requirements: 5.1, 5.2, 5.3, 5.6, 5.7_
  - [x] 6.3 Write property tests for `merge` and `canonicalUrl`
    - **Property 25: `merge` is well-formed and idempotent**
    - **Property (unnumbered, design Property 5): canonical URL normalisation is a stable equivalence**
    - File `test/news.merge.property.test.ts`, named `P25 news: merge well-formed and idempotent` and `news canonicalUrl: stable equivalence`
    - **Validates: Requirements 5.2, 5.4, 5.5, 5.6, 5.7**
  - [x] 6.4 Write property test for `filter` and `merge` URL allowlist
    - **Property 27 (filter and merge clauses): outputs keep every URL `https:` and allowlisted when the inputs do**
    - Add to `test/news.atom.property.test.ts`, named `P27 news: filter and merge preserve allowlisted https URLs`
    - **Validates: Requirements 3.8**

- [x] 7. Snapshot format
  - [x] 7.1 Implement `serializeSnapshot` and `parseSnapshot`
    - `src/news/snapshot.ts`: fixed key order serialiser (2-space indent); `parseSnapshot` with try/catch around `JSON.parse`, hand-written shape check returning `INVALID_SNAPSHOT`, and per-item re-check (strip `<`/`>`, drop items whose URL is not an absolute `https:` URL); the per-country host filter happens in the Worker (task 11.1, design Deviation 11); export both from `index.ts`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
  - [x] 7.2 Write unit tests for the snapshot functions
    - Round trip of a fixture-built snapshot, unconfigured shape, invalid JSON, wrong shape, extra field, tampered item with `<script>` title and `javascript:` URL is cleaned or dropped
    - _Requirements: 6.1, 6.2, 6.4, 6.5_
  - [x] 7.3 Write property tests for the snapshot
    - **Property 67 (news-P67): snapshot round trip and byte-stability**
    - **Property (unnumbered, design Property 7): `parseSnapshot` never throws and returns `INVALID_SNAPSHOT` on a shape mismatch**
    - **Property 27 (parseSnapshot clause): every parsed item has an `https:` URL and no `<` or `>` in `title` or `summary`**
    - File `test/news.snapshot.property.test.ts`, named `news-P67 snapshot: round trip and byte-stable`, `news snapshot: parseSnapshot never throws` and `P27 news: parseSnapshot output is https and plain text`; add `arbNewsSnapshot` to `test/arbitraries.ts`
    - **Validates: Requirements 6.2, 6.3, 6.4, 6.5, 3.8**

- [x] 8. Country resolver
  - [x] 8.1 Implement `resolveNewsCountry`
    - `src/news/country.ts`: explicit, else suggestion when not disabled, else default, returning `{ country, source }`; export from `index.ts`
    - _Requirements: 11.1, 11.2_
  - [x] 8.2 Write unit tests and property test for the resolver
    - Unit: the four priority rows and the disabled-suggestion row
    - **Property 65 (news-P65): the country resolver's priority is total and explicit wins**
    - File `test/news.country.property.test.ts`, named `news-P65 country: priority is total and explicit wins`
    - **Validates: Requirements 11.1, 11.2**

- [x] 9. Watched pages
  - [x] 9.1 Implement `buildPageUpdatedItem` and `fetchWatchedPage`
    - `src/news/watched-pages.ts`: reuse `cleanText`; build `https://<host><path>` and return `null` unless it is `https:` on the given allowed host; `fetchWatchedPage(fetchFn, host, path, timeoutMs)` with `AbortSignal.timeout`, non-2xx, invalid JSON or missing `public_updated_at`/`title` returning `FETCH_FAILED`, timeout returning `SOURCE_TIMEOUT`, never throwing
    - _Requirements: 3.8, 8.1, 8.3, 8.4_
  - [x] 9.2 Write unit tests for watched pages
    - The recorded Content API fixtures, 404 and invalid JSON return `FETCH_FAILED`, a timeout returns `SOURCE_TIMEOUT`, hostile title is cleaned, off-host returns `null`
    - _Requirements: 8.1, 8.3, 8.4_

- [x] 10. Scheduled refresh
  - [x] 10.1 Implement `runScheduledRefresh`
    - `src/news/refresh.ts` with `RefreshEnv { fetch, kv, now, sleep }` and `RunSummary`: parse the config first (`INVALID_SOURCES_CONFIG` returns a summary and writes nothing); one global request counter with `sleep(1000)` before every request after the first; generic `User-Agent` naming the repo (the repo name is passed in through the sources constants parameter or `RefreshEnv`, not hard-coded to an app); `AbortSignal.timeout(10_000)`; no redirect to a host outside `allowedHosts` (`redirect: 'manual'` with a host check); failed sources keep earlier items; watched pages gated by `checkedAt` older than 24 hours; first sight stores state and emits nothing; a changed `public_updated_at` emits one item; merge into the previous KV snapshot; write `news:<COUNTRY>` only when at least one source succeeded, with `updatedAt` from `now()`; always write `news:state:<COUNTRY>` (paths and timestamps only); no `console.*`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 8.1, 8.2, 8.3, 8.4, 8.5, 8.7_
  - [x] 10.2 Write unit tests for the refresh
    - Happy path from fixtures writes a snapshot, `sleep` called with at least 1000 between requests (global across countries), timeout wiring, invalid config writes nothing, all sources failing leaves the KV value byte-identical, partial failure keeps the failed feed's earlier items, first sight emits no item, a changed date emits one `page-updated` item, a 404 keeps state, redirect to an off-host URL is not followed, no `console` call (spy)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 8.1, 8.2, 8.3, 8.4, 8.5_
  - [x] 10.3 Write property test for refresh failure safety
    - **Property (unnumbered, design Property 11): refresh failure never loses or corrupts existing data**
    - File `test/news.refresh.property.test.ts`, named `news refresh: failure preserves existing data`; fast-check chooses which feeds and pages fail (throw, timeout, non-2xx), previous snapshot from `arbNewsSnapshot`
    - **Validates: Requirements 7.4, 7.5, 7.9**

- [x] 11. Worker handler
  - [x] 11.1 Implement `createNewsWorker`
    - `src/news/worker.ts`: `scheduled` calls `runScheduledRefresh` with the real `fetch`, `env.NEWS`, `new Date()` and a `setTimeout` sleep, discarding the summary; `fetch` routing in the order of design: non-`/api/` to `env.ASSETS.fetch` unchanged; 405 with `Allow: GET, HEAD`; `/api/where` reads only `request.cf?.country` and answers `no-store`; `/api/news` with unknown or invalid country returns 200 `{ items: [], configured: false }` with the same cache header, no snapshot returns `{ configured: true, items: [], updatedAt: null }`, a corrupt snapshot degrades to that same value, a KV throw returns 503 `NEWS_UNAVAILABLE` with `no-store`, success filters items to the country's `allowedHosts` and returns `public, max-age=900`, `application/json; charset=utf-8` and `nosniff`; other `/api/` paths return 404 `NOT_FOUND`; no cookie, no logging; export from `index.ts`
    - _Requirements: 7.8, 9.1, 9.2, 9.3, 9.4, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12_
  - [x] 11.2 Write unit tests for the Worker routes
    - One example per branch of Requirement 9: configured with snapshot, lower-case country, missing, invalid and unknown country, no snapshot yet, corrupt snapshot, KV throw, `HEAD`, `POST`, unknown `/api/x`, `/api/where` with and without `cf.country`, non-`/api/` passthrough with no added header, per-country host filter removes a tampered item, `scheduled` writes a snapshot that `/api/news?country=GB` then returns
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.7, 9.8, 9.10, 9.11, 9.12, 7.1_
  - [x] 11.3 Write property test for response independence
    - **Property 66 (news-P66): `/api/news` and `/api/where` bodies depend only on the declared input**
    - File `test/news.worker.property.test.ts`, named `news-P66 worker: response depends only on country`; arbitrary `Cookie`, `Authorization`, `Accept-Language`, `User-Agent` and unrelated `cf` properties; assert byte-identical bodies, identical `Cache-Control`, no `Set-Cookie`
    - **Validates: Requirements 9.5, 9.6**

- [x] 12. Checkpoint: kit news module
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 13. Core settings fields
  - [x] 13.1 Extend the vault settings schema
    - In `src/core/schema/index.ts` add optional `newsCountry` (`^[A-Z]{2}$`) and optional `newsSuggestionDisabled` (boolean) to `settings`, appended at the end of the stable key order; no `schemaVersion` bump and no migration; extend the `Vault` arbitrary in `test/arbitraries.ts` to generate both fields
    - _Requirements: 11.6_
  - [x] 13.2 Re-run the core round-trip and migration properties
    - Run core-P1 (`parseVault`/`serializeVault` round trip), core-P3 (byte-stable) and core-P4 (migration) against the extended arbitrary; add unit tests that a vault without the new fields still parses and serialises unchanged, and that a bad `newsCountry` is rejected; log the result in the usage log (a re-check, no new property)
    - _Requirements: 11.6, 11.10_

- [x] 14. OpenImmi wiring (everything in `apps/openimmi`)
  - [x] 14.1 Add the Sources_Config and enable news in `config.ts`
    - `apps/openimmi/config/news-sources.json`: the `GB` entry from `planning/research/news-sources.md` and the architecture sample (three feeds with `include`/`exclude`, only the watched paths confirmed in task 2.1, `allowedHosts: ["www.gov.uk"]`, the attribution from task 2.3)
    - In `src/config.ts` set `news` to `{ defaultCountry: 'GB', sources: 'config/news-sources.json' }`
    - Test (app test, run from the repo root): the real file passes `parseNewsSources`; `config.news` matches
    - _Requirements: 10.2, 10.4, 2.6_
  - [x] 14.2 Add `worker/index.ts` and the Wrangler config
    - `apps/openimmi/worker/index.ts`: imports only from `@skeleton-key/kit/news` and the JSON file, `export default createNewsWorker(sources)`, under 15 lines
    - `wrangler.jsonc`: `main: "./worker/index.ts"`, `assets.binding: "ASSETS"`, `assets.run_worker_first: ["/api/*"]`, `kv_namespaces: [{ binding: "NEWS", id: "<placeholder>" }]` with an obvious placeholder string, `triggers.crons: ["7 * * * *"]`, `observability.enabled: false`; keep `not_found_handling: "single-page-application"`
    - Add the `worker` directory to the app's tsconfig and typecheck script; do not touch `public/_headers`
    - Tests: `wrangler.jsonc` field assertions; `worker/index.ts` line count and import-source check (reuse the `main.tsx` pattern from the openimmi-app spec); `_headers` is byte-identical to its committed pre-spec copy (compare against a hash recorded in the test from `git show HEAD:apps/openimmi/public/_headers`)
    - _Requirements: 10.1, 10.3, 10.7, 10.8, 18.3_
  - [x] 14.3 Extend the deploy guard with `KV_NAMESPACE_MISSING`
    - In the existing deploy guard script (`check-wrangler-login` pattern), exit with `WRANGLER_NOT_LOGGED_IN` when `wrangler whoami` fails and with `KV_NAMESPACE_MISSING` when the `NEWS` namespace id is the placeholder; deploy nothing in either case
    - Unit tests with a stubbed `wrangler` runner for both codes and the success path
    - _Requirements: 10.5, 10.6_
  - [x] 14.4 Run the scheduled handler locally against fixtures
    - With `wrangler dev --test-scheduled` and a local fetch stub bound only for this check (no live GOV.UK), trigger `/__scheduled`, then request `/api/news?country=GB`; confirm the snapshot is returned and `/` still serves the static app with the unchanged CSP headers
    - Record the commands and result in the usage log; if the local run cannot avoid live fetches, run the same check through the Worker unit test from task 11.2 and note why
    - _Requirements: 10.7, 10.9_
  - [x] 14.5 Confirm Glovebox needs no change
    - Run the Glovebox typecheck and tests (if present) and assert in a test that no file under `apps/glovebox` is modified by this spec (`git diff --stat` check recorded in the usage log)
    - _Requirements: 10.10_

- [x] 15. News UI: pure logic and hooks
  - [x] 15.1 Implement the settings logic and the country hook
    - `src/ui/forms/news-settings.ts`: pure `buildNewsSettingsModel`, `applyCountryChoice`, `applySuggestionToggle` (validate with `toCountryCode`, `INVALID_COUNTRY` only for the Settings control, write to Preferences_Store keys `newsCountry` and `newsSuggestionDisabled` and to `vault.settings` when the session is writable)
    - `src/ui/screens/news/use-news-country.ts`: wraps `resolveNewsCountry`, reads preferences and vault settings, calls `/api/where` at most once per page load and only when no explicit choice exists and suggestions are enabled, never when `config.news` is null
    - Add the `newsCountry` and `newsSuggestionDisabled` preference keys to the handle store's allowed string/boolean preferences if a key allowlist exists
    - Unit tests: choice validation, invalid stored value ignored, zero `/api/where` calls once a choice exists or suggestions are disabled, exactly one call otherwise
    - _Requirements: 11.3, 11.4, 11.5, 11.7, 11.8, 11.9, 14.2_
  - [x] 15.2 Add kit and OpenImmi locale strings
    - Kit `en`/`uk` catalogues: generic news strings (title, loading, error with "Try again", empty, "No sources yet" naming `news-sources.json`, "Page updated", "Opens an external site", updated-at label, "official text, not advice" sentence, banner and suggestion wording, picker title and actions, Settings labels, "Saved", privacy-panel blocks) with Ukrainian plural forms where counts appear
    - OpenImmi `locales/{en,uk}.json`: the domain strings (source names, the attribution label, the "Opens GOV.UK" cue)
    - Tests: the existing catalogue completeness test passes, the boundary-phrase check passes (no "you must", "you need to", eligibility wording), kit catalogues contain no domain words
    - _Requirements: 12.12, 12.13, 15.4, 15.5_

- [ ] 16. News UI: components
  - [x] 16.1 Implement the News_Panel
    - `src/ui/screens/news/news-panel.tsx`, wired through the existing `news-slot.tsx` only when `config.news !== null` (no request and no render otherwise); fetch exactly `/api/news?country=<code>` with `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`; loading (`aria-busy="true"`), error (`NEWS_UNAVAILABLE` message, "Try again", rest of page usable, offline handled), unconfigured, empty and populated states; each item shows title, locale-formatted date, source label, plain-text summary and a "Page updated" label; anchors with `rel="noopener noreferrer"`, `target="_blank"`, `https:` href and visible external-site text; text children only, no `dangerouslySetInnerHTML` or `innerHTML`; attribution and `updatedAt` shown whenever items are shown; `maxItems` 5 on Dashboard and 10 on Welcome
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.14, 17.5_
  - [x] 16.2 Implement the Country_Banner and picker
    - `country-banner.tsx` and `country-picker.tsx`: "Showing news for <name> · Change" with `Intl.DisplayNames` (fallback to the code); Radix `Dialog` with `RadioGroup` listing the countries from the `/api/news` response plus the current one (no country list in the kit); suggested wording with "Use this country" and "Change", nothing stored until the user chooses; focus moves into the picker and returns to "Change"; polite live-region announcement; a stored country with no entry still shows its name and the "No sources yet" state; choosing stores per task 15.1 and refetches
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 11.5_
  - [x] 16.3 Implement the Settings section and the Privacy_Panel text
    - `src/ui/screens/settings/news-section.tsx` (only when `config.news !== null`): current country, "Change country" control, "Don't suggest my country" switch, "Saved" announcement, kept Preferences_Store value plus storage-code message when `session.save` fails; Privacy_Panel block (only when `config.news !== null`) saying `/api/news` receives only a country code, `/api/where` reads the approximate country at the edge once and only before a choice and stores and logs nothing, the browser never contacts the source sites, and the host sees standard request metadata for static files; the existing network list shows `/api/news` as same-origin
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 15.1, 15.2, 15.3, 11.8_
  - [x] 16.4 Write jsdom component tests for the news UI
    - Files `test/news.panel.test.tsx`, `test/news.country-ui.test.tsx`, `test/news.settings.test.tsx`, `test/news.privacy.test.tsx` (run from the repo root, using the fetch guard with injected fakes): each panel state, link attributes and text-only rendering of a hostile title, item caps per slot, no request when `config.news` is null, banner suggestion versus explicit wording, focus management, settings persistence to both stores, save-failure message, zero `/api/where` calls after a choice or with suggestions disabled, privacy text and the same-origin network entry, `ui-guard` clean for the new files (no hard-coded sentence or colour, no `console.*`)
    - _Requirements: 11.3, 11.4, 12.1, 12.2, 12.4, 12.5, 12.7, 12.8, 12.9, 12.10, 12.11, 13.1, 13.4, 13.6, 14.1, 14.3, 14.4, 15.1, 15.2, 18.2_

- [~] 17. Checkpoint: UI and app wiring
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 18. Local browser verification
  - [~] 18.1 Visual and CSP check through the browser MCP
    - Build and run the production bundle locally through `wrangler dev` with the Worker reading seeded local KV (from the fixtures through a one-off local script, never live GOV.UK); with the Chrome DevTools MCP visit Welcome and Dashboard in light and dark mode and in `en` and `uk`, take screenshots, check the banner and picker, and fix issues against `design.md`
    - Confirm in the privacy panel that the only same-origin news request is `/api/news?country=GB`, there are 0 requests to other sites, and no CSP violations appear in the console
    - Record findings in the usage log
    - _Requirements: 12.12, 15.2, 10.7_

- [ ] 19. KV namespace and deploy
  - [~] 19.1 Create the KV namespace (human step: STOP and ask)
    - Stop and ask the human to run `wrangler login` if `wrangler whoami` fails, then to create the namespace (give the exact command: `pnpm --filter openimmi exec wrangler kv namespace create NEWS`) and paste the id
    - Do not guess or invent an id; do not continue until the human supplies it
    - _Requirements: 10.5_
  - [~] 19.2 Write the namespace id and deploy
    - Replace the placeholder in `apps/openimmi/wrangler.jsonc` with the supplied id, run `pnpm --filter openimmi run deploy`, commit and push; if the deploy guard returns `WRANGLER_NOT_LOGGED_IN` or `KV_NAMESPACE_MISSING`, stop and ask again
    - _Requirements: 10.5, 10.6_
  - [~] 19.3 Trigger the first refresh and run the live check
    - Trigger the cron once (dashboard trigger or wait for the `7 * * * *` run, human step if a login is needed), then through the browser MCP check on the live URL: `/api/news?country=GB` returns items with `Cache-Control: public, max-age=900`; the welcome page shows headlines, the banner and the attribution; `/` and a static asset carry the `_headers` CSP with `connect-src 'self'`; the privacy panel shows `/api/news` as the only same-origin news request and 0 third-party requests; `/api/where` is not called after a choice; Glovebox is untouched and still loads
    - Record the live URL and results in `docs/progress.md` and the usage log
    - _Requirements: 9.1, 10.7, 10.9, 12.2, 15.2_

- [ ] 20. Spec wrap-up
  - [~] 20.1 Run the full verification
    - Run `FC_NUM_RUNS=1000 pnpm test`, then `pnpm lint`, `pnpm typecheck` and the foundation guard; confirm P24, P25, P26, P27, news-P65, news-P66, news-P67 and the unnumbered news properties run 100 runs by default and 1000 with the variable set, and that core-P1/P3/P4 still pass
    - Fix failures; for each property failure record the shrunk counterexample, the decision and the fix under "PBT findings" in `docs/kiro-usage-log.md`
    - _Requirements: 16.4, 16.5, 18.1, 18.2, 18.3, 18.4_
  - [~] 20.2 Run the privacy-auditor agent on the spec's diff
    - Review `src/news`, the news UI files, `apps/openimmi/{worker,config,wrangler.jsonc}`, `package.json` and lockfile changes against `privacy.md`, `storage.md`/`news.md` and the threat model (architecture §9): response depends only on the country, `/api/where` read once and never stored or logged, plain text and host allowlist, CSP and `_headers` unchanged, observability off, no `console.*`, IndexedDB holds only the two preference keys, no new dependency
    - Fix every violation it reports and record the result in the usage log
    - _Requirements: 18.5, 9.5, 9.6, 9.9, 10.3, 10.8_
  - [~] 20.3 Update steering, usage log and progress, then push
    - Update `.kiro/steering/tech.md` (news commands, `news-P65` to `news-P67` naming, fixtures path, fetch guard, `run_worker_first`) and `structure.md` (`src/news/` file list, `apps/openimmi/{worker,config}` now present, news UI paths)
    - Append a dated entry to `docs/kiro-usage-log.md` (features used, decisions and deviations, the confirmed watched paths, the attribution sources and final wording, PBT findings, surprises); update `docs/progress.md` with the live URL and open items
    - Run the planning pass for the next spec (`glovebox-app-and-starter`), log it, commit as `news-feed: 20.3 wrap-up`, push, and give the human the next-spec prompt from `planning/00-START-HERE.md` §2
    - _Requirements: 17.3, 18.5_

## Notes

- All tests, including unit tests, are required in this plan. Property tests are never optional.
- Each task names the requirements it covers for traceability. Property tasks carry the property ID and the matching requirement criteria.
- Task 2 is the only step besides the live deploy that uses the network (curl, once). Every test afterwards reads the committed fixtures.
- Tasks 4.3 and 6.4 share `test/news.atom.property.test.ts`; 7.3 and the P27 parseSnapshot clause share `test/news.snapshot.property.test.ts`. They are in different waves.
- `test/arbitraries.ts` is edited in tasks 3.3, 4.3, 5.3, 7.3, 10.3 and 13.1, in separate waves.
- Task 19.1 is a stop-and-ask step. Do not run the deploy tasks until the human has supplied the KV namespace id.
- Checkpoints sit after the kit module and after the UI so a failure is caught before the next stage builds on it.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1", "2.3"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "4.1", "5.1", "8.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "5.2", "5.3", "6.1", "8.2"] },
    { "id": 5, "tasks": ["6.2", "6.3", "6.4", "7.1", "9.1"] },
    { "id": 6, "tasks": ["7.2", "7.3", "9.2", "10.1"] },
    { "id": 7, "tasks": ["10.2", "10.3", "11.1"] },
    { "id": 8, "tasks": ["11.2", "11.3"] },
    { "id": 9, "tasks": ["12"] },
    { "id": 10, "tasks": ["13.1"] },
    { "id": 11, "tasks": ["13.2", "14.1", "15.1", "15.2"] },
    { "id": 12, "tasks": ["14.2", "16.1", "16.2"] },
    { "id": 13, "tasks": ["14.3", "14.4", "14.5", "16.3"] },
    { "id": 14, "tasks": ["16.4"] },
    { "id": 15, "tasks": ["17"] },
    { "id": 16, "tasks": ["18.1"] },
    { "id": 17, "tasks": ["19.1"] },
    { "id": 18, "tasks": ["19.2"] },
    { "id": 19, "tasks": ["19.3"] },
    { "id": 20, "tasks": ["20.1"] },
    { "id": 21, "tasks": ["20.2"] },
    { "id": 22, "tasks": ["20.3"] }
  ]
}
```
