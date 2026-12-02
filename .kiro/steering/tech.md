---
inclusion: always
---
# Tech

## Stack
TypeScript strict with `noUncheckedIndexedAccess`; pnpm workspaces; Vite; React; Tailwind v4; Radix/shadcn primitives; Zod; Vitest; fast-check; Cloudflare Workers (Static Assets) via wrangler. Architecture: #[[file:planning/architecture.md]] §7.

## Commands
- Install: `pnpm install`
- Dev: `pnpm --filter openimmi dev`
- Test all: `pnpm test` (Vitest, includes fast-check)
- Single test: `pnpm test -- -t "P5 reconcile"` or `pnpm vitest run path/to/file.test.ts`
- Lint: `pnpm lint`. Types: `pnpm typecheck`
- Build: `pnpm build`
- Deploy: `pnpm --filter openimmi run deploy` (`wrangler deploy`). Plain `pnpm --filter openimmi deploy` is pnpm's built-in command and fails, so `run` is required. The script first checks `wrangler whoami` and exits with `WRANGLER_NOT_LOGGED_IN` if you are not logged in.
- OpenImmi app: `pnpm --filter openimmi dev`, `pnpm --filter openimmi build` (style-hash check, `_headers`, demo vault, then `vite build`), `pnpm --filter openimmi typecheck`. App tests run from the repo root.
- Demo vault: every build rewrites `public/demo-vault/{manifest.json,_openimmi/vault.json}` with dates relative to today. Binary specimens are rewritten only by `pnpm --filter openimmi exec tsx scripts/write-demo-vault.ts --regenerate-media` (needs `heif-enc` from libheif; `.demo-vault.lock.json` records the encoder output so normal builds do not need it).
- Create an app: `pnpm create-app <name>` (name `^[a-z][a-z0-9-]{1,30}$`, copies `templates/starter` to `apps/<name>`). Line counts: `pnpm foundation:stats` (prints `Skeleton Key: N lines · Glovebox: N · Openimmi: N`).
- Glovebox: `pnpm --filter glovebox dev|build|typecheck`, deploy `pnpm --filter glovebox run deploy` (assets-only; the shared `scripts/check-deploy.ts` checks KV only when `wrangler.jsonc` declares `kv_namespaces`). Root `pnpm build` uses `--filter '!starter'` because the starter config holds unreplaced tokens; the generated-app build is covered by `scripts/create-app.integration.test.ts` (900 s timeout).
- Demo-vault generator is shared in `scripts/demo-vault/`, parameterised by `{ config, template, outDir }`. Glovebox has no HEIC, so it needs no `heif-enc`.
- CI-strength properties: `FC_NUM_RUNS=1000 pnpm test`
- Storage playground (dev only): `pnpm --filter @skeleton-key/kit playground`
- UI harness (dev only, not shipped): `pnpm --filter @skeleton-key/kit harness`
- jsdom smoke tests are `*.test.tsx`. Run them from the repo root (`pnpm vitest run <path>`), where the `dom` Vitest project lives. Other tests run under the `node` project.

## Property-based testing conventions
- Name tests by property ID: `P5 reconcile: no metadata loss`. Where numbers collide across specs, prefix the spec (`core-P13 reconcile: no metadata loss`); the mapping lives in the spec's design.md.
- Storage and platform properties use `storage-P<n> <module>: <property>`. Shared test stubs (`stubHasher`, `fixedClock`, `counterIds`, `testConfig`) and `FakeDirectoryHandle` live in `packages/skeleton-key/test/support/`. Tests never touch the clock, random ids or the network.
- UI properties use `ui-P<n> <module>: <property>` (ui-P41 to ui-P59). The network-monitor property is named `ui-P43` but lives in `platform.network-monitor.property.test.ts`.
- App properties use `app-P<n> <module>: <property>` (app-P60 to app-P64, in `apps/openimmi`; app-P61 to P64 are reused with the same names in `apps/glovebox`): P60 config date kinds, P61 demo-vault generator (`FC_NUM_RUNS` capped at 200 because each run renders media), P62 locale completeness, P63 no boundary phrases, P64 theme AA contrast. Root `scripts/` adds app-P66 create-app (identical trees, `dataDir` is `_<name>`, rewritten config passes `defineApp`) and app-P67 foundation-stats (total equals the sum of non-blank lines, order and line endings do not matter).
- News properties keep the architecture names `P24 news: …` to `P27 news: …`; new ones use `news-P65 country: …`, `news-P66 worker: …`, `news-P67 snapshot: …` and unnumbered ones `news <module>: <property>`. Files are `test/news.*.property.test.ts`.
- Shared arbitraries live in `packages/skeleton-key/test/arbitraries.ts`.
- `numRuns`: 100 locally, 1000 in CI and at spec end (read from `FC_NUM_RUNS`).
- When a property fails: record the shrunk counterexample, decide whether code or property is wrong, fix, log under "PBT findings". Never weaken a property without saying why.
- Core functions take `today` as a parameter. Tests never read the clock.

## UI conventions
- Hash routing is hand-written (`src/ui/app/route.ts`, `parseHash`/`serializeHash`); no router dependency.
- `z.config({ jitless: true })` is set in `core/schema/index.ts` so Zod never probes `eval` (CSP has no `unsafe-eval`).
- CSP exception: one pinned `style-src-elem 'sha256-…'` hash for the react-remove-scroll stylesheet. `scripts/check-style-hash.ts` fails when the installed stylesheet changes. The hash assumes a 0 scrollbar gap. Each app's `_headers` carries it; `apps/openimmi/scripts/write-headers.ts` generates `public/_headers` from the harness `buildCsp()` and `STYLE_HASH`.
- App theming: `config.theme` stays `{}` and the colours live in `apps/<name>/src/theme.css`. The kit's `applyTheme` writes inline root styles that beat the CSS dark-mode overrides.
- Assets-only Workers must not declare an `ASSETS` binding without `main` (wrangler rejects it). `apps/openimmi` has `main`, `ASSETS`, KV `NEWS` and the cron; Glovebox stays assets-only.
- Visual refresh dependencies (both self-hosted, no network calls, checked in the usage log): `@fontsource-variable/source-serif-4` (OFL-1.1, display font, weight axis, latin/cyrillic subsets) and `country-flag-icons` (MIT, `react/3x2` flags via `flagsForCountries`). Both are listed in `THIRD_PARTY_LICENSES.md`. No other new dependency.
- UI refresh property tests are `ui-P60` to `ui-P66` (kit numbering; separate from `app-P60` to `app-P64`): P60 contrast symmetric and bounded, P61 contrast matrix, P62 failing override reported, P63 `FlagIcon` never throws, P64 `FlagIcon` no network, P65 `flagsForCountries` pure projection, P66 Ukrainian headings in the display font.
- Visual checks: evidence goes in `docs/visual-check/` (`welcome-vs-reference.md`, `issues.md`, screenshots) from the Chrome DevTools MCP at 1280 and 390 px, light and dark, `en` and `uk`. The human runs the dev server; never start it in the agent shell.
- Flags: `flagsForCountries(codes)` is async and lazy-loads the `country-flag-icons` namespace as its own chunk only when `codes` is non-empty (returns `{}` with no import otherwise). `projectFlags(namespace, codes)` is the pure projection (ui-P65). `FlagProvider` starts empty and fills after the promise resolves; tests settle it with `await act`.
- Optional `DateKind` fields: `followUp { label, afterMonths }` and `officialStaleNote` (message key).
- Guide (`#/guide`, `src/ui/screens/guide/`): static, domain-free, reads `AppConfig` (`dataDir`, `categories`, `folderTemplates`, optional `repositoryUrl`, https only, `INVALID_CONFIG` at `/repositoryUrl`). Property tests: `ui-P67` example vault round trip, `ui-P68` copy keys and wording guards (`ui.guide-i18n.test.ts`), `ui-P69` anchors, `ui-P70` no hard-coded names, `ui-P71` renders for any config, `ui-P72` category rows, `ui-P73` quoted limits, `ui-P74` repository link; `core-P47` repositoryUrl validation; route codec is `ui-P56`. Guide copy stays inside the claims ledger in `.kiro/specs/folder-guide/design.md`. `MAX_BACKUPS` is a public storage export.

## News conventions
- Commands: news tests `pnpm vitest run packages/skeleton-key/test/news`; run the Worker locally with `pnpm --filter openimmi exec wrangler dev --test-scheduled` and trigger it at `/cdn-cgi/handler/scheduled` (`/__scheduled` goes to assets). Create the KV namespace with `pnpm --filter openimmi exec wrangler kv namespace create NEWS`. The deploy guard also exits with `KV_NAMESPACE_MISSING` when the `NEWS` id is the placeholder.
- Fixtures: recorded once with curl into `packages/skeleton-key/test/fixtures/news/` (README there lists URLs and dates). Never fetch them again. Loader: `test/support/news-fixtures.ts`.
- Fetch guard: `test/support/news-fetch-guard.ts` is installed by the root `vitest.setup.ts` for `news.*` test files and throws `NETWORK_FORBIDDEN` for any unmocked `fetch`. Use `KV_Fake`, `fixedNow` and `fakeSleep` from `test/support/`.
- `wrangler.jsonc` sets `assets.run_worker_first: ["/api/*"]`, so only `/api/*` and the cron run Worker code. `observability` stays off.
- **The injected `fetch` must be wrapped, never a bare reference:** pass `(input, init) => fetch(input, init)`. `refresh.ts` calls `env.fetch(...)`, so a bare global `fetch` runs with `this` set to the env object and Workers throws "Illegal invocation". Unit fakes ignore `this`, so keep the regression test in `test/news.worker.test.ts`.
- Property tests with several `fc.assert` calls need an explicit test timeout (for example 300 s) at `FC_NUM_RUNS=1000`; the shared timeout is 60 s.
## Dependencies
Every new dependency is justified in the spec design and checked for network calls and licence (MIT-compatible). Prefer none.

## News page (news-page spec)
- Headlines live on the kit screen `#/news` (`src/ui/screens/news/news-screen.tsx`, route `news`, open access, header nav item after Guide, gated by `config.news`; with `news: null` the route is not-found). `NewsPanel` is mounted only there (`hideHeading`, no cap). `NewsSlot` is deleted.
- Welcome and the Dashboard show `NewsLinkCard` (`news-link-card.tsx`, `news-link-model.ts` with `newsLinkModel`, `newsBackTarget`; `data-slot="news-link"`). The card reads the stored choice only and shows a country only after an explicit choice.
- `useNewsCountry(config, { suggest })`: default `true`; the News panel passes `true`, the card and Settings `false`. `/api/where` is requested only on the News screen, before a choice, once per page load.
- Tests: `ui-P75` (`news.route-gating.property.test.tsx`), `ui-P76` (same file, Welcome and Dashboard quiet), `ui-P77` (`ui.news-nav.test.tsx`), `ui-P78` (`ui.news-link-model.property.test.ts` and the gating file), `ui-P79` (`ui.news-page-i18n.test.ts`), `news-P68` (`news.where-scope.property.test.tsx`), plus `news.screen.test.tsx`.
- OpenImmi and Glovebox share one colour palette (human decision); each `theme.css` is its own copy.
