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
- CI-strength properties: `FC_NUM_RUNS=1000 pnpm test`
- Storage playground (dev only): `pnpm --filter @skeleton-key/kit playground`
- UI harness (dev only, not shipped): `pnpm --filter @skeleton-key/kit harness`
- jsdom smoke tests are `*.test.tsx`. Run them from the repo root (`pnpm vitest run <path>`), where the `dom` Vitest project lives. Other tests run under the `node` project.

## Property-based testing conventions
- Name tests by property ID: `P5 reconcile: no metadata loss`. Where numbers collide across specs, prefix the spec (`core-P13 reconcile: no metadata loss`); the mapping lives in the spec's design.md.
- Storage and platform properties use `storage-P<n> <module>: <property>`. Shared test stubs (`stubHasher`, `fixedClock`, `counterIds`, `testConfig`) and `FakeDirectoryHandle` live in `packages/skeleton-key/test/support/`. Tests never touch the clock, random ids or the network.
- UI properties use `ui-P<n> <module>: <property>` (ui-P41 to ui-P59). The network-monitor property is named `ui-P43` but lives in `platform.network-monitor.property.test.ts`.
- App properties use `app-P<n> <module>: <property>` (app-P60 to app-P64, in `apps/openimmi`): P60 config date kinds, P61 demo-vault generator (`FC_NUM_RUNS` capped at 200 because each run renders media), P62 locale completeness, P63 no boundary phrases, P64 theme AA contrast.
- Shared arbitraries live in `packages/skeleton-key/test/arbitraries.ts`.
- `numRuns`: 100 locally, 1000 in CI and at spec end (read from `FC_NUM_RUNS`).
- When a property fails: record the shrunk counterexample, decide whether code or property is wrong, fix, log under "PBT findings". Never weaken a property without saying why.
- Core functions take `today` as a parameter. Tests never read the clock.

## UI conventions
- Hash routing is hand-written (`src/ui/app/route.ts`, `parseHash`/`serializeHash`); no router dependency.
- `z.config({ jitless: true })` is set in `core/schema/index.ts` so Zod never probes `eval` (CSP has no `unsafe-eval`).
- CSP exception: one pinned `style-src-elem 'sha256-…'` hash for the react-remove-scroll stylesheet. `scripts/check-style-hash.ts` fails when the installed stylesheet changes. The hash assumes a 0 scrollbar gap. Each app's `_headers` carries it; `apps/openimmi/scripts/write-headers.ts` generates `public/_headers` from the harness `buildCsp()` and `STYLE_HASH`.
- App theming: `config.theme` stays `{}` and the colours live in `apps/<name>/src/theme.css`. The kit's `applyTheme` writes inline root styles that beat the CSS dark-mode overrides.
- Assets-only Workers must not declare an `ASSETS` binding without `main` (wrangler rejects it). The news spec re-adds it together with the Worker.
- Optional `DateKind` fields: `followUp { label, afterMonths }` and `officialStaleNote` (message key).

## Dependencies
Every new dependency is justified in the spec design and checked for network calls and licence (MIT-compatible). Prefer none.
