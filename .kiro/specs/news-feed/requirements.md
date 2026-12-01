# Requirements Document

## Introduction

The `news-feed` spec adds an optional, public news service to Skeleton Key and enables it in OpenImmi. A Cloudflare Worker polls official feeds once an hour, normalises and filters the items, and stores them in KV per country. The browser reads them from the same origin. The service receives only a country code and never any vault data.

The work has four parts:

1. The kit `news/` module (`@skeleton-key/kit/news`): pure `normalise`, `filter` and `merge` functions, a sources-config parser, and `createNewsWorker(sources)` with an hourly cron, `GET /api/news?country=` and `GET /api/where`. It is domain-free: GOV.UK hosts and topic words appear only in the app's `news-sources.json`.
2. The OpenImmi app: `worker/index.ts`, `config/news-sources.json`, and the KV binding, cron and `main` in `wrangler.jsonc`.
3. The kit UI: the news panel in the Welcome and Dashboard News_Slot, the "Showing news for … · Change" banner and country picker, the "Don't suggest my country" setting, and privacy-panel text.
4. Fixtures and verification: recorded Atom and Content API fixtures, confirmed watched-page paths, and a verified attribution statement.

Properties: P24 to P27 from architecture §6a, plus `news-P65` (country resolver), `news-P66` (response independence) and `news-P67` (snapshot round trip), proposed in the planning pass.

Constraints that apply to every requirement: the CSP keeps `connect-src 'self'`; the Worker never logs and `observability.enabled` stays `false`; the kit contains no domain words (D-13); nothing outside `@skeleton-key/kit` public entry points is imported by apps (D-14); the product organises records and gives no legal advice.

## Glossary

- **News_Module**: the kit module at `packages/skeleton-key/src/news/`, exported as `@skeleton-key/kit/news`. It has no React and no DOM dependency.
- **News_Worker**: the Cloudflare Worker handler produced by `createNewsWorker(sources)`. It handles `fetch` for `/api/*` and `scheduled`.
- **Sources_Config**: the JSON file `apps/openimmi/config/news-sources.json`, keyed by uppercase ISO 3166-1 alpha-2 country code. Each entry has `label`, `attribution`, `feeds[]` (`id`, `url`, optional `include[]`, optional `exclude[]`), optional `watchedPages[]` (URL paths) and an allowlist of hosts (`allowedHosts`, defaulting to the hosts of the feed URLs).
- **Normaliser**: the pure function `normalise(feedXml, source) → NewsItem[]` that parses Atom text.
- **Filter**: the pure function `filter(items, rules) → NewsItem[]` applying case-insensitive `include` and `exclude` keyword rules.
- **Merger**: the pure function `merge(old, incoming) → NewsItem[]`.
- **NewsItem**: `{ id, title, url, publishedAt, source, kind: 'news' | 'page-updated', summary }` where `title` and `summary` are plain text.
- **News_Snapshot**: the JSON value stored in KV under `news:<COUNTRY>`: `{ updatedAt, items[], sources[], attribution, configured: true }`.
- **Page_State**: the JSON value stored in KV under `news:state:<COUNTRY>`: the last seen `public_updated_at` per watched page path.
- **Content_API**: the public GOV.UK endpoint `https://www.gov.uk/api/content/<path>`, used only by the News_Worker.
- **Country_Code**: two uppercase ASCII letters.
- **News_Panel**: the kit UI component rendered inside the News_Slot on Welcome and Dashboard.
- **News_Slot**: the existing container `ui/app/news-slot.tsx`, rendered only when `AppConfig.news` is not null.
- **Country_Resolver**: the pure function `resolveNewsCountry({ explicit, suggestion, suggestionsDisabled, defaultCountry })` that returns `{ country, source: 'explicit' | 'suggested' | 'default' }`.
- **Country_Banner**: the line "Showing news for <country name> · Change" with its picker.
- **Preferences_Store**: the IndexedDB `preferences` store of the kit (strings and booleans only).
- **Vault_Settings**: the `settings` object of `vault.json`.
- **Privacy_Panel**: the kit's "Where is my data?" screen.
- **KV_Fake**: an in-memory implementation of the minimal KV interface used in tests.
- **Fixtures**: recorded public GOV.UK Atom and Content API responses committed under `packages/skeleton-key/test/fixtures/news/`.
- **OpenImmi**: the app at `apps/openimmi`.

## Requirements

### Requirement 1: Kit news module and entry point

**User Story:** As a template author, I want news as an optional kit module with its own entry point, so that any app can enable it with a config file.

#### Acceptance Criteria

1. THE kit `package.json` SHALL declare an `exports` entry `./news` that resolves to `src/news/index.ts`.
2. THE News_Module SHALL export `normalise`, `filter`, `merge`, `parseNewsSources`, `resolveNewsCountry`, `parseSnapshot`, `serializeSnapshot` and `createNewsWorker` from its `index.ts`.
3. THE News_Module SHALL import no React, DOM, Node-only or Cloudflare runtime package; Cloudflare types SHALL be declared as minimal local interfaces (`KVNamespace`, `ExecutionContext`, `ScheduledEvent`).
4. THE foundation guard SHALL scan `src/news/` and pass, so that no word from `foundation.denylist.json` and no host name such as a government domain appears in News_Module source.
5. WHEN the kit exposes the `news` entry point, THE `public-api` test SHALL pin its export names.
6. THE News_Module SHALL import other kit modules only through their `index.ts` files.

### Requirement 2: Sources config parsing

**User Story:** As an app author, I want a typed, validated sources file, so that a typo fails at build time instead of at the hourly cron.

#### Acceptance Criteria

1. WHEN `parseNewsSources(json)` receives a value matching the Sources_Config shape, THE News_Module SHALL return `{ ok: true, value }` with country keys upper-cased and each `allowedHosts` set filled from the feed URLs when absent.
2. IF the input is not an object, a key is not a Country_Code, a feed URL is not `https:`, a feed `id` repeats within a country, or a `watchedPages` entry does not start with `/`, THEN THE News_Module SHALL return `{ ok: false, error }` with code `INVALID_SOURCES_CONFIG` and a JSON pointer to the field.
3. IF a feed URL host is missing from the country's `allowedHosts`, THEN THE News_Module SHALL return `INVALID_SOURCES_CONFIG` with the pointer `/<COUNTRY>/feeds/<index>/url`.
4. THE `INVALID_SOURCES_CONFIG` error SHALL carry codes and pointers only, never the offending value.
5. WHEN `parseNewsSources` receives arbitrary JSON values, THE News_Module SHALL return a Result and never throw.
6. THE OpenImmi `config/news-sources.json` SHALL pass `parseNewsSources` in a test.

### Requirement 3: Atom normalisation

**User Story:** As a reader, I want headlines as clean plain text, so that no markup or script from a feed reaches the page.

#### Acceptance Criteria

1. WHEN `normalise(feedXml, source)` receives Atom text, THE Normaliser SHALL return one NewsItem per `<entry>` with `title`, `url` (the `rel="alternate"` or first `<link href>`), `publishedAt` (from `<updated>` or `<published>`, as an ISO 8601 UTC string), `summary` (from `<summary>` or `<content>`), `source` (the feed `id`) and `kind: 'news'`.
2. THE Normaliser SHALL decode the five predefined XML entities and numeric character references, unwrap CDATA, strip every tag from `title` and `summary`, collapse whitespace, and remove every remaining `<` and `>` character.
3. THE Normaliser SHALL truncate `title` to 200 and `summary` to 300 Unicode code points without splitting a code point.
4. WHEN `normalise` receives arbitrary strings, including empty, truncated, non-XML or hostile input, THE Normaliser SHALL return an array and never throw [P24].
5. FOR ALL inputs, every returned `title` and `summary` SHALL contain no `<` and no `>` character [P24].
6. IF an entry lacks a title, a link or a parseable date, THEN THE Normaliser SHALL omit that entry and add nothing to the output.
7. IF a link is not an absolute `https:` URL whose host is in the source's allowlist, THEN THE Normaliser SHALL omit the entry, so that `javascript:`, `data:` and off-host links never reach a NewsItem [P27].
8. FOR ALL outputs of `normalise`, `filter`, `merge` and of the watched-page item builder, every `url` SHALL be an `https:` URL whose host is in the source allowlist [P27].
9. THE Normaliser SHALL derive each `id` deterministically from the canonical URL and the normalised title, so that the same entry yields the same `id` on every run.

### Requirement 4: Keyword filter

**User Story:** As a maintainer, I want noisy feeds filtered by keyword, so that only migration-related items appear.

#### Acceptance Criteria

1. WHEN `filter(items, rules)` is given a non-empty `include` list, THE Filter SHALL keep only items whose `title` or `summary` contains at least one `include` term, compared case-insensitively after NFC normalisation.
2. WHEN `rules.include` is absent or empty, THE Filter SHALL keep every item that no `exclude` term matches.
3. THE Filter SHALL drop every item whose `title` or `summary` contains any `exclude` term, even when an `include` term also matches [P26].
4. FOR ALL items and rules, the output of `filter` SHALL be a subset of the input, in the input order [P26].
5. WHEN `filter` is applied twice with the same rules, THE Filter SHALL return the same result as applying it once.

### Requirement 5: Merge and de-duplication

**User Story:** As a reader, I want one entry per story in newest-first order, so that repeated polls do not duplicate headlines.

#### Acceptance Criteria

1. THE Merger SHALL de-duplicate items by the pair (canonical URL, normalised title), keeping the item from `incoming` when both lists contain the pair.
2. THE canonical URL SHALL drop the fragment, drop query parameters whose names start with `utm_`, lower-case the host and remove a trailing slash from the path.
3. THE Merger SHALL sort by `publishedAt` descending, breaking ties by `id` ascending, so that the order is total.
4. WHEN `merge(merge(a, b), b)` is evaluated for any lists `a` and `b`, THE Merger SHALL return a value equal to `merge(a, b)` [P25].
5. FOR ALL lists, THE Merger SHALL return no two items with the same canonical URL and normalised title [P25].
6. THE Merger SHALL cap the output at 100 items, removing the oldest first.
7. THE Merger SHALL treat a `page-updated` item and a `news` item with the same canonical URL as distinct when their titles differ.

### Requirement 6: Snapshot format

**User Story:** As a maintainer, I want one stable, validated JSON shape in KV, so that the API and the UI agree on it.

#### Acceptance Criteria

1. THE News_Module SHALL define `News_Snapshot` as `{ configured: true, updatedAt, items[], sources[], attribution }` and the unconfigured response as `{ configured: false, items: [] }`.
2. WHEN `parseSnapshot(text)` receives text produced by `serializeSnapshot`, THE News_Module SHALL return a value deep-equal to the serialised snapshot [news-P67].
3. THE `serializeSnapshot` function SHALL produce byte-stable output with a fixed key order [news-P67].
4. IF `parseSnapshot` receives text that is not valid JSON or does not match the snapshot shape, THEN THE News_Module SHALL return `{ ok: false, error }` with code `INVALID_SNAPSHOT` and never throw.
5. THE `parseSnapshot` function SHALL re-apply the Normaliser's plain-text and host-allowlist checks to every item, so that a tampered KV value cannot inject markup or an off-host URL [P24][P27].

### Requirement 7: Scheduled refresh

**User Story:** As a maintainer, I want an hourly refresh that is polite and never destroys good data, so that the page always has headlines.

#### Acceptance Criteria

1. WHEN the cron fires, THE News_Worker SHALL read the Sources_Config, and for each configured country fetch each feed once, normalise, filter, merge into the previous snapshot, and write `news:<COUNTRY>` to KV.
2. THE News_Worker SHALL wait at least 1000 ms between consecutive outbound requests, send a generic `User-Agent` that names the project repository, and abort each request after 10 seconds.
3. THE News_Worker SHALL fetch only URLs from the parsed Sources_Config and the Content_API paths in `watchedPages`, and SHALL follow no redirect to a host outside `allowedHosts`.
4. IF a feed request fails, times out or returns a non-2xx status, THEN THE News_Worker SHALL keep that source's previous items, record the code `FETCH_FAILED` or `SOURCE_TIMEOUT` in a returned (not logged) run summary, and continue with the next source.
5. IF every source for a country fails, THEN THE News_Worker SHALL leave the existing `news:<COUNTRY>` value unchanged.
6. WHEN a refresh completes with at least one successful source, THE News_Worker SHALL set `updatedAt` to the run's `now` parameter.
7. THE scheduled orchestration function SHALL take `fetch`, `kv`, `now` and `sleep` as parameters, so that tests use fixtures and fake time and never open a network connection.
8. THE News_Worker SHALL write nothing to `console` and SHALL NOT store any request metadata.
9. IF the Sources_Config is invalid when the cron fires, THEN THE News_Worker SHALL return `INVALID_SOURCES_CONFIG` in the run summary and write nothing to KV.

### Requirement 8: Watched pages

**User Story:** As a reader, I want to see when an official guidance page changes, so that I notice updates that never appear in a feed.

#### Acceptance Criteria

1. WHEN the News_Worker has not checked a watched page in the last 24 hours (by Page_State `checkedAt`), THE News_Worker SHALL fetch `/api/content/<path>` from the Content_API and read `public_updated_at` and `title`.
2. WHEN a watched page is seen for the first time, THE News_Worker SHALL store its `public_updated_at` in Page_State and emit no item.
3. WHEN a later `public_updated_at` differs from the stored value, THE News_Worker SHALL emit one NewsItem with `kind: 'page-updated'`, `publishedAt` equal to the new `public_updated_at`, the page `title` as title, a canonical `https://www.gov.uk<path>` style URL on an allowlisted host, and update Page_State.
4. IF the Content_API returns 404 or invalid JSON for a watched path, THEN THE News_Worker SHALL keep the previous Page_State, add `FETCH_FAILED` to the run summary, and emit no item.
5. THE News_Worker SHALL fetch at most one Content_API request per second and at most the number of paths in `watchedPages`.
6. THE OpenImmi Sources_Config SHALL list only watched-page paths that returned HTTP 200 with a `public_updated_at` field when checked with curl during this spec, and the usage log SHALL record each path and its result.
7. THE Page_State SHALL contain paths and timestamps only, never user data.

### Requirement 9: Public API

**User Story:** As a visitor, I want news by country from the same origin, so that the browser never contacts a government site and the server never learns who I am.

#### Acceptance Criteria

1. WHEN `GET /api/news?country=<code>` is received with a Country_Code (case-insensitive) that is configured and has a snapshot, THE News_Worker SHALL respond 200 with the snapshot JSON, `Content-Type: application/json; charset=utf-8`, `Cache-Control: public, max-age=900` and `X-Content-Type-Options: nosniff`.
2. IF the `country` parameter is missing, is not a Country_Code, or names a country with no entry in the Sources_Config, THEN THE News_Worker SHALL respond 200 with `{ "items": [], "configured": false }` and the same cache header.
3. IF the country is configured but KV holds no snapshot yet, THEN THE News_Worker SHALL respond 200 with `{ "configured": true, "items": [], "updatedAt": null }`.
4. IF the KV read throws, THEN THE News_Worker SHALL respond 503 with `{ "error": "NEWS_UNAVAILABLE" }` and `Cache-Control: no-store`.
5. FOR ALL pairs of requests with the same `country` value and arbitrary other headers (cookies, `Authorization`, `Accept-Language`, `User-Agent`, IP, `cf` properties), THE News_Worker SHALL return byte-identical bodies and identical `Cache-Control` values [news-P66].
6. THE News_Worker SHALL set no cookie and echo no request header or request value other than the upper-cased Country_Code lookup [news-P66].
7. WHEN `GET /api/where` is received, THE News_Worker SHALL respond 200 with `{ "suggestedCountry": <Country_Code or null> }` taken from `request.cf?.country`, with `Cache-Control: no-store`, and SHALL read no other request property.
8. IF `request.cf?.country` is absent or not a Country_Code, THEN THE News_Worker SHALL return `{ "suggestedCountry": null }`.
9. THE News_Worker SHALL store and log neither the `/api/where` country nor any request detail.
10. IF the method is not `GET` or `HEAD`, THEN THE News_Worker SHALL respond 405 with `Allow: GET, HEAD`.
11. IF the path is under `/api/` and matches no route, THEN THE News_Worker SHALL respond 404 with `{ "error": "NOT_FOUND" }`.
12. THE News_Worker SHALL pass all non-`/api/` requests to `env.ASSETS.fetch` and SHALL NOT add a response header to them, so that the `_headers` CSP applies unchanged.

### Requirement 10: OpenImmi Worker and deployment

**User Story:** As the maintainer, I want OpenImmi to enable news with a config file and a three-line Worker, so that the template claim holds.

#### Acceptance Criteria

1. THE OpenImmi file `worker/index.ts` SHALL contain only imports from `@skeleton-key/kit/news` and the Sources_Config, and a default export of `createNewsWorker(sources)`, in fewer than 15 lines.
2. THE OpenImmi `config/news-sources.json` SHALL define the `GB` entry from `planning/research/news-sources.md`: the three feeds with their `include` and `exclude` rules, the confirmed `watchedPages`, `allowedHosts: ["www.gov.uk"]`, and the verified `attribution`.
3. THE OpenImmi `wrangler.jsonc` SHALL set `main` to `./worker/index.ts`, set `assets.binding` to `ASSETS`, set `assets.run_worker_first` to `["/api/*"]`, bind KV as `NEWS`, set `triggers.crons` to `["7 * * * *"]`, and keep `observability.enabled` false.
4. THE OpenImmi `config.ts` SHALL set `news` to `{ defaultCountry: 'GB', sources: 'config/news-sources.json' }`.
5. WHEN the human has created the KV namespace, THE deploy task SHALL write its id into `wrangler.jsonc` and deploy with `pnpm --filter openimmi run deploy`.
6. IF `wrangler whoami` fails or the KV namespace id is a placeholder, THEN THE deploy script SHALL exit with `WRANGLER_NOT_LOGGED_IN` or `KV_NAMESPACE_MISSING` respectively and deploy nothing.
7. WHEN the deployed site serves `/` and a static asset, THE response SHALL carry the `_headers` CSP with `connect-src 'self'` unchanged.
8. THE `_headers` file SHALL be byte-identical before and after this spec.
9. WHEN `scheduled` is triggered locally with `wrangler dev --test-scheduled` against Fixtures, THE News_Worker SHALL write a snapshot that `/api/news?country=GB` then returns.
10. THE Glovebox app, which sets `news: null`, SHALL require no change from this spec.

### Requirement 11: Country selection

**User Story:** As a visitor, I want news for my country of residence, chosen by me first, so that I stay in control.

#### Acceptance Criteria

1. THE Country_Resolver SHALL return the explicit choice when one is stored, else the suggestion when suggestions are enabled and a suggestion exists, else `defaultCountry`, and SHALL name which one it used [news-P65].
2. FOR ALL combinations of explicit, suggestion, `suggestionsDisabled` and default, THE Country_Resolver SHALL return a Country_Code and a `source` that matches the rule in criterion 1, and a stored explicit choice SHALL win over every suggestion [news-P65].
3. WHILE an explicit choice exists or `newsSuggestionDisabled` is true, THE News_Panel SHALL make no request to `/api/where`.
4. WHEN no explicit choice exists and suggestions are enabled, THE News_Panel SHALL call `/api/where` at most once per page load, before showing the banner.
5. WHEN the user chooses a country in the picker, THE kit SHALL store it as the `newsCountry` preference in the Preferences_Store and, WHILE a vault session is open and writable, also in `Vault_Settings.newsCountry` through `session.save`.
6. THE `Vault_Settings` schema SHALL accept an optional `newsCountry` Country_Code and optional `newsSuggestionDisabled` boolean, so that `schemaVersion` stays 1 and no migration is added.
7. IF a stored `newsCountry` is not a Country_Code, THEN THE kit SHALL ignore it, return the next choice in the resolver order, and surface `INVALID_COUNTRY` only in the Settings control.
8. WHEN the user turns on "Don't suggest my country" in Settings, THE kit SHALL store `newsSuggestionDisabled` as true in the Preferences_Store (and Vault_Settings when writable) and make no `/api/where` call afterwards.
9. THE Preferences_Store SHALL hold only `newsCountry` and `newsSuggestionDisabled` as new keys, never a vault value.
10. THE kit's core `parseVault` round-trip properties P1 and P4 SHALL still pass with the extended settings.

### Requirement 12: News panel

**User Story:** As a reader, I want a calm list of official headlines on the welcome page and dashboard, so that I see changes without leaving the app unprepared.

#### Acceptance Criteria

1. WHERE `AppConfig.news` is not null, THE News_Panel SHALL render in the News_Slot on Welcome and Dashboard, and WHERE `AppConfig.news` is null, THE kit SHALL render no panel and make no `/api/news` or `/api/where` request.
2. WHEN the News_Panel mounts, THE kit SHALL request exactly `/api/news?country=<code>` from the same origin using `fetch` with `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`.
3. THE News_Panel SHALL show for each item its title, the date formatted for the active locale, the source label, the plain-text summary, and a "Page updated" label when `kind` is `page-updated`.
4. THE News_Panel SHALL render titles and summaries as React text children and SHALL NOT use `dangerouslySetInnerHTML` or `innerHTML`.
5. THE News_Panel SHALL render each headline as an anchor with `rel="noopener noreferrer"`, `target="_blank"`, an `https:` href, and visible text that says the link opens an external site.
6. THE News_Panel SHALL show the snapshot `attribution` text and the `updatedAt` time.
7. WHILE the request is pending, THE News_Panel SHALL show a loading state with `aria-busy="true"`.
8. IF the response has `configured: false`, THEN THE News_Panel SHALL show "No sources yet" text that names `news-sources.json`.
9. IF the response has no items, THEN THE News_Panel SHALL show an empty state.
10. IF the request fails, returns a non-2xx status or invalid JSON, or the browser is offline, THEN THE News_Panel SHALL show the message for `NEWS_UNAVAILABLE`, keep the rest of the page usable, and offer "Try again".
11. THE News_Panel SHALL show at most 5 items on Dashboard and at most 10 on Welcome.
12. THE News_Panel SHALL pass the same checks as other kit screens: keyboard access, visible focus, AA contrast in light and dark, text plus icon for state, all strings through i18n in `en` and `uk` with plural forms, no hard-coded colours.
13. THE News_Panel SHALL carry the sentence that the headlines are official text, not advice, in the kit locale files, with no "you must" or eligibility wording.
14. WHEN `Intl.DisplayNames` is available, THE News_Panel SHALL show the country name from it for the active locale, and the Country_Code otherwise.

### Requirement 13: Country banner and picker

**User Story:** As a visitor, I want to see which country the news is for and change it in one step, so that I am never surprised.

#### Acceptance Criteria

1. THE Country_Banner SHALL read "Showing news for <country name> · Change" in the active locale, with "Change" as a button.
2. WHEN the user activates "Change", THE kit SHALL open an accessible Radix-based picker listing the countries present in the Sources_Config response, plus the current one.
3. WHERE the News_Worker has more than one configured country, THE `/api/news` response SHALL be the only source of the list, so that the kit holds no country list.
4. WHEN the country came from `/api/where`, THE Country_Banner SHALL say it is a suggestion and offer "Use this country" and "Change", and SHALL store nothing until the user chooses.
5. WHEN the user chooses "Use this country" or a country in the picker, THE kit SHALL store the choice per Requirement 11 and refetch the news.
6. THE Country_Banner SHALL move focus to the picker on open and return it to "Change" on close, and SHALL announce the new country through the polite live region.
7. IF the stored country has no Sources_Config entry, THEN THE Country_Banner SHALL still show the country name and the panel SHALL show the "No sources yet" state.

### Requirement 14: Settings control

**User Story:** As a visitor, I want to manage the news country and suggestion in Settings, so that I can turn the one geographic hint off.

#### Acceptance Criteria

1. WHERE `AppConfig.news` is not null, THE Settings screen SHALL show a news section with the current country, a "Change country" control and a "Don't suggest my country" switch.
2. WHEN the user changes either control, THE Settings screen SHALL persist it per Requirement 11 and announce "Saved" through the live region.
3. IF `session.save` fails while persisting to Vault_Settings, THEN THE Settings screen SHALL keep the Preferences_Store value and show the storage code message.
4. WHERE `AppConfig.news` is null, THE Settings screen SHALL show no news section.

### Requirement 15: Privacy panel and boundaries

**User Story:** As a privacy-conscious user, I want the panel to explain exactly what the news service sees, so that I can verify it.

#### Acceptance Criteria

1. WHERE `AppConfig.news` is not null, THE Privacy_Panel SHALL state that `/api/news` receives only a country code, that `/api/where` reads the approximate country at the edge once, only before a choice, and stores and logs nothing, and that the browser never contacts the source sites.
2. WHILE the News_Panel has fetched news, THE Privacy_Panel network list SHALL show `/api/news` as a same-origin request and "No requests to other sites".
3. THE Privacy_Panel SHALL state that the host sees standard request metadata for static files, as any website host does.
4. THE news locale strings SHALL pass the kit boundary-phrase check, so that none contains "you must", "you need to" or eligibility wording.
5. THE OpenImmi app locale files SHALL contain the domain-specific strings (source names, the attribution label, the "Opens GOV.UK" cue), and THE kit locale files SHALL contain only generic strings.

### Requirement 16: Fixtures and tests without network

**User Story:** As a maintainer, I want reproducible tests, so that CI never depends on GOV.UK.

#### Acceptance Criteria

1. THE repository SHALL contain Atom Fixtures for the three feeds and one Content_API JSON per confirmed watched page, recorded once with curl and committed, with the recording date in a `README.md` beside them.
2. THE repository SHALL contain one hostile Fixture with script tags, an event-handler attribute, a `javascript:` link, CDATA, nested entities, and an off-host link.
3. IF a test calls `fetch` that is not an injected fake, THEN THE test setup SHALL fail the test with `NETWORK_FORBIDDEN`.
4. THE test suite SHALL cover P24 to P27, news-P65, news-P66 and news-P67 with fast-check at `numRuns` from `FC_NUM_RUNS`.
5. THE tests SHALL use `KV_Fake` and a fixed clock, with no `Date.now()` or random id in News_Module code.

### Requirement 17: Attribution

**User Story:** As a maintainer, I want the correct licence statement, so that reuse of GOV.UK content is lawful.

#### Acceptance Criteria

1. WHEN this spec is executed, THE implementer SHALL fetch `https://www.gov.uk/help/reuse-govuk-content` and the National Archives OGL v3.0 page and compare their attribution wording with the planned statement.
2. WHERE the official wording differs from the planned statement, THE Sources_Config `attribution` SHALL use the official wording.
3. THE usage log SHALL record the source URLs and the final wording.
4. IF a source page cannot be fetched, THEN THE implementer SHALL keep the planned statement, mark it "unverified" in the usage log, and list it under open items.
5. THE News_Panel SHALL show the attribution on every render that shows items.

### Requirement 18: Foundation and quality gates

**User Story:** As a judge, I want the kit to stay generic and the suite green, so that the template claim is credible.

#### Acceptance Criteria

1. THE foundation guard SHALL pass with `apps/openimmi` and the new module present.
2. THE `ui-guard` test SHALL pass for the News_Panel files, with no hard-coded sentence, colour or `console.*` call.
3. THE ESLint boundary rules SHALL pass, and `apps/openimmi/worker/` SHALL import only from `@skeleton-key/kit` public entry points.
4. WHEN `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint` and `pnpm typecheck` run, THEY SHALL pass.
5. THE privacy-auditor checklist SHALL be applied to the spec diff and any violation fixed before the spec closes.

## Deviations from planning

1. **`/api/*` runs the Worker first.** Architecture §2 says static assets never invoke the Worker. With a `main` script, `assets.run_worker_first: ["/api/*"]` keeps that true for everything else. Impact: none for assets; the Worker handles only `/api/*` and the cron.
2. **Minimal local Cloudflare types** instead of `@cloudflare/workers-types` (planning-pass item 2). Impact: no new dependency.
3. **Hand-written Atom parser.** Workers have no `DOMParser`. Impact: no XML dependency; Requirement 3 pins behaviour with P24.
4. **Rename of P-numbers.** P24 to P27 keep the architecture numbering. The spec adds `news-P65`, `news-P66` and `news-P67`. Atom parsing is parse-only (a third-party format with no printer), so the round-trip requirement is applied to the snapshot JSON (`news-P67`).
5. **`allowedHosts` in the config.** The architecture hard-codes `www.gov.uk` in prose; the kit must be domain-free, so the allowlist is data in the Sources_Config.
6. **First sight of a watched page emits no item** (Requirement 8.2), so a fresh deploy does not show a fake "updated" headline.
7. **Optional vault settings fields** (`newsCountry`, `newsSuggestionDisabled`) are added without a schema version bump. Impact: core P1 and P4 are rechecked (Requirement 11.10).
8. **Unconfigured and not-yet-populated countries** return 200, not 404, so that browsers and caches treat them the same way and the body depends only on the country.
9. **Attribution wording** is treated as data and verified during the spec (Requirement 17), because the planning input marks it unconfirmed.
10. **Deploy guard.** Requirement 10.6 adds `KV_NAMESPACE_MISSING` to the existing login check, because the first deploy needs a human-created KV namespace.

## Self-review

- **Domain-free kit:** Requirements 1.4, 10.1, 15.5, 18.1.
- **Response depends only on the country:** Requirement 9.5, 9.6, [news-P66].
- **`/api/where` only before a choice:** Requirements 11.3, 11.4, 11.8.
- **Plain text and host allowlist:** Requirements 3.2, 3.7, 3.8, 6.5 [P24][P27].
- **CSP unchanged:** Requirements 10.7, 10.8 and the `_headers` byte check.
- **Every error path names a code:** `INVALID_SOURCES_CONFIG`, `INVALID_SNAPSHOT`, `FETCH_FAILED`, `SOURCE_TIMEOUT`, `NEWS_UNAVAILABLE`, `NOT_FOUND`, `INVALID_COUNTRY`, `NETWORK_FORBIDDEN`, `WRANGLER_NOT_LOGGED_IN`, `KV_NAMESPACE_MISSING`.
- **Property coverage:** P24 (3.4, 3.5, 6.5), P25 (5.4, 5.5), P26 (4.3, 4.4), P27 (3.7, 3.8, 6.5), news-P65 (11.1, 11.2), news-P66 (9.5, 9.6), news-P67 (6.2, 6.3).
