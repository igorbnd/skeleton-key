---
inclusion: always
---
# Structure

Layout (architecture §8, #[[file:planning/architecture.md]]):
```
.kiro/                 steering, specs, hooks, agents, settings (committed)
planning/              frozen input. Never edit
docs/                  progress.md, kiro-usage-log.md, foundation.md, testing/, submission/
packages/skeleton-key/ THE KIT (@skeleton-key/kit): src/{core,storage,platform,ui,i18n,news}, test/, foundation.denylist.json
apps/openimmi/         src/{main.tsx,config.ts,theme.css,locales/}, scripts/ (demo-vault generator, write-headers, PWA options, deploy guard), public/{_headers,icons,demo-vault/}, wrangler.jsonc, worker/index.ts (8 lines, `createNewsWorker`), config/news-sources.json
apps/glovebox/         same shape, no worker, no HEIC, no official notes; assets-only `wrangler.jsonc`; thin wrappers over the root scripts
templates/starter/     minimal app for `pnpm create-app` (workspace member; config holds `__APP_ID__` style tokens, so it is not built by the root build)
scripts/               shared by all apps: demo-vault/ (generator, lock, CLI runner), write-headers.ts, pwa-options.ts, check-deploy.ts, check-style-hash.ts, create-app.ts, foundation-stats.ts, ast-guard.ts (+ tests)
```

## Foundation contract (D-13 to D-17)
- **D-13 domain-free kit:** no domain words in `packages/skeleton-key`. A denylist test fails on `passport`, `visa`, `immigration`, `pet`, `rabies`, `vehicle`, `MOT`, `boiler`, etc.
- **D-14 one-way imports:** apps import only `@skeleton-key/kit` public entry points (`core`, `storage`, `platform`, `ui`, `i18n`, `news`). Enforced by ESLint `no-restricted-imports`.
- **D-15 an app is a config:** `defineApp(config)`, `<SkeletonKeyApp config/>`, `createNewsWorker(sources)`. `main.tsx` under 20 lines.
- **D-16 prove it:** `templates/starter`, `pnpm create-app`, `pnpm foundation:stats`, `docs/foundation.md`.
- **D-17 extractable apps:** everything an app needs lives in `apps/<name>/`. Kit dependency is `workspace:*`.
- Kit entry points live in `src/<module>/index.ts`. Import across modules only through those index files.
- Core modules (`src/core/`): `result`, `schema`, `migrations`, `paths`, `dates`, `recurrence`, `reconcile`, `documents`, `search`, `files`, `ics`, `config`. Public entry: `@skeleton-key/kit/core`. Property tests are named `core-P<n> <module>: <property>`; the design's numbers differ from the requirement tags.
- Storage (`src/storage/`, public entry `@skeleton-key/kit/storage`): `errors`, `types`, `hash`, `pool`, `scan`, `backup-names`, internal `file-store`, `direct-adapter`, `memory/`, `fs-access/`, `file-input/`, `session/` (`openSession`, `addDocuments`). Platform (`src/platform/`, entry `@skeleton-key/kit/platform`): `capabilities`, `handle-store`, `permissions`, `network-monitor` (`observeNetwork`, `groupByOrigin`). `storage` never imports `platform`; the app or UI wires them. `FileStore` is internal and not exported. No remove/delete/rename/overwrite exports.
- Storage and platform property tests are named `storage-P<n> <module>: <property>` (P28 to P34, P39, P40; P33 lives in `platform.permission-reducer.property.test.ts`).
- Test helpers: `test/support/{stubs,fake-directory-handle,conformance}.ts` (`stubHasher`, `fixedClock`, `counterIds`, `testConfig`, `FakeDirectoryHandle`, conformance harness).
- `packages/skeleton-key/playground/`: dev-only storage playground. It is not in `exports` or `files` and has no build script.
- UI (`src/ui/`, entry `@skeleton-key/kit/ui`: `SkeletonKeyApp`, `SessionProvider`, `useSession`, `Modal`, hooks) and i18n (`src/i18n/`, entry `@skeleton-key/kit/i18n`, no React). Pure UI logic lives in `.ts` files (`forms/`, `format/`, `app/route.ts`, `preview/`); screens are in `src/ui/screens/`.
- UI property tests are named `ui-P<n> <module>: <property>` (ui-P41 to ui-P59). jsdom smoke tests (`*.test.tsx`) use `test/support/mount-app.tsx` and run from the repo root.
- News (`src/news/`, entry `@skeleton-key/kit/news`): `types`, `cf-types`, `sources` (`parseNewsSources`), `text` (`cleanText`), `atom` (`normalise`), `filter`, `merge` (`canonicalUrl`, `merge`), `snapshot`, `country` (`resolveNewsCountry`), `watched-pages`, `refresh` (`runScheduledRefresh`), `worker` (`createNewsWorker`). Pure except `worker.ts`, the only file that may use `new Date()` and the global `fetch`. No host names in the kit.
- Guide: `src/ui/screens/guide/` (`model.ts` sections as data, `example-vault.ts` with typed `*_KEY_DOCS` records, `guide.tsx`, `toc.tsx`, `repository-link.tsx`, `field-tables.ts`, `guide.css`); welcome block `screens/welcome/where-to-start.tsx`; keys `ui.guide.*`, `ui.welcome.start.*`, `ui.privacy.guideLink`. Apps set `repositoryUrl` in `config.ts`; the starter leaves it unset.
- News UI: `src/ui/screens/news/` (`news-panel`, `country-banner`, `country-picker`, `use-news-country`, `news-model`, `country-name`, CSS), `src/ui/forms/news-settings.ts`, `src/ui/screens/settings/news-section.tsx`; privacy text in `screens/privacy/`. Rendered only when `config.news !== null`. Vault settings gained optional `newsCountry` and `newsSuggestionDisabled`.
- `packages/skeleton-key/harness/`: dev-only UI harness (`pnpm --filter @skeleton-key/kit harness`). Not in `exports` or `files`, no build script.
- **Shared scripts (root `scripts/`):** apps keep one-line wrappers (`write-demo-vault.ts` with its template, `write-headers.ts`, `pwa-options.ts`). An extracted app (D-17) needs these scripts copied with it. Root devDependencies `tsx`, `pdf-lib`, `pngjs` and `@skeleton-key/kit` exist so the scripts resolve their imports; all are build-time only.
- `scripts/create-app.ts <name>` copies `templates/starter` to `apps/<name>`, rewrites the tokens and the literal `"name": "starter"` in `package.json`, skips `*.test.ts(x)`, `node_modules` and `dist`, never overwrites. `scripts/ast-guard.ts` finds network calls, `console` and cross-app or kit-internal imports in app code (used by `apps/*/src/ast-guard.test.ts`).
- Glovebox (`news: null`) never requests the flag chunk. `FlagProvider` takes an optional `onError(code)` callback; the kit never logs.

## News page layout
- `src/ui/screens/news/` also holds `news-screen.tsx`, `news-link-card.tsx`, `news-link-model.ts`, `news-link.css`. `src/ui/app/news-slot.tsx` no longer exists. `apps/openimmi/src/theme.css` carries the same token values as `apps/glovebox/src/theme.css`.
