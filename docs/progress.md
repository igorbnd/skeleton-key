# Progress

**Phase:** Spec 2 `vault-storage` complete. Spec 1 `skeleton-key-core` complete. Next: spec 3a `skeleton-key-ui`. 451 tests green at 1000 runs; lint and typecheck clean.
**Last updated:** 2026-11-30

## Done
- Steering (11 files), hooks (8), MCP config (chrome-devtools, cloudflare-docs), `privacy-auditor` agent in `.kiro/`.
- Scaffold: pnpm workspace, `@skeleton-key/kit`, strict TS, Vitest + fast-check, ESLint with `no-restricted-imports`, `foundation.denylist.json` and guard test. `pnpm test`, `pnpm lint`, `pnpm typecheck` pass.
- Planning pass for spec 1 recorded in `docs/kiro-usage-log.md`.

## Spec 2 `vault-storage`
- Tasks 1 to 6 done: scaffolding and guards, scan and backup-name helpers, MemoryStore, DirectAdapter, MemoryAdapter, FakeDirectoryHandle, FsAccessAdapter, FileInputAdapter, conformance harness, properties P28, P32, P39.
- Task 7 (checkpoint: adapters) done: full suite, lint, typecheck pass.
- 8.1 done: `openSession`, `reload`, `createEmptyVault` in `src/storage/session/`. Core `parseVault` already runs `migrate`, so no extra call. Added `dataDir` to `VaultAdapter` so the config check works.
- 8.2 done: `save`, `resolveConflict`, `preserveLastSaved`, `close` in `session.ts` (FIFO queue, `pendingVault` on `CONFLICT`, `SESSION_CLOSED`). Tests in `test/storage.session-save.test.ts`.
- Tasks 8.3 to 8.11 done: `addDocuments`, session unit tests, properties P29, P30, P31, P34, P40.
- Task 9 (checkpoint: session) done: 384 tests at `FC_NUM_RUNS=1000`, lint and typecheck pass.
- Task 10 done (platform module, P33). 11.1 done.
- 11.2 done: dev-only playground in `packages/skeleton-key/playground/` (`pnpm --filter @skeleton-key/kit playground`). `vite` added as kit devDependency (already in the tree through vitest). `files: ["src"]` added, no `build` script. Guard tests in `test/foundation.test.ts`. 451 tests, lint, typecheck pass.
- Task 12 (checkpoint: spec complete) done: 451 tests in 51 files pass at `FC_NUM_RUNS=1000`; lint and typecheck clean; storage-P28 to P34, P39, P40 all present and passing.
- Task 13 done: full verification (13.1), privacy-auditor checklist with no violations (13.2), steering, usage log and progress (13.3). Push pending (see Blockers).

## Next
- New Spec-agent chat for `skeleton-key-ui` (spec 3a). The planning pass is in `docs/kiro-usage-log.md`.

## Blockers
- `git push` of the vault-storage commits was blocked by the permission layer; the human runs `git push`. MCP servers may need enabling in Kiro's MCP panel on first use.

## Live URLs
- None yet.

## Spec 3a `skeleton-key-ui`
- 1.1 done: dependencies pinned (react 19.3.1, Radix, lucide-react, Source Sans 3, jsdom, testing-library, Tailwind v4, jsx-a11y, react-hooks), `./ui` and `./i18n` exports with empty entries, `react-jsx`, Vitest `node` and `dom` (jsdom) projects, ESLint clock and a11y rules, `THIRD_PARTY_LICENSES.md`. 452 tests, lint and typecheck pass.
- 1.2 done: `STORAGE_ERROR_CODES` and `SESSION_ERROR_CODES` added to `storage/errors.ts` and the storage index (no behaviour change); `src/ui/errors.ts` has `UiErrorCode` and `UI_ERROR_CODES` (12 codes, including dev-only `INVALID_THEME_TOKEN` per design). `test/public-api.test.ts` pin updated for the two new exports. 452 tests, lint and typecheck pass.
- 1.4 done: dev harness in `packages/skeleton-key/harness/` (`pnpm --filter @skeleton-key/kit harness`): neutral fixture config and seeded `MemoryAdapter` (every date status, two-file, missing, unreviewed, with/without expiry). `harness/csp.ts` builds the architecture §2 CSP plus `style-src-elem 'sha256-…'` (Deviation 1). The dev server enforces a relaxed policy (Vite needs inline script and a websocket) and sends the strict policy as Report-Only. `scripts/check-style-hash.ts` (`node scripts/check-style-hash.ts`) fails when the installed `react-remove-scroll-bar` stylesheet changes. Harness is not in `exports` or `files`, no build script; typecheck covers it.
- 2.1 done: i18n engine in `src/i18n/` (`types`, `interpolate`, `plural` with `Math.trunc(Math.abs(n))` guard, `catalogue` with merge, English fallback and `onMissingKey`, `resolve-locale`, `index`). No React import. Minimal `locales/en.json` and `uk.json` (placeholder keys; task 2.4 fills them). `MessageKey` derives from `en.json`; `PluralKey` derives from keys ending `.other`. Typecheck and lint pass.
- 1.3 done: `fixtureAppConfig` (`twoTypes`, `oneTypeNoNews`) and `arbVaultWithConfig` added to `test/arbitraries.ts` (reuses `isoDate` and `vault()`); `test/ui.fixtures.test.ts` checks both configs pass `defineApp` and that generated vaults only reference ids in the paired config. Lint and typecheck clean.
- 2.3 done: `test/i18n.interpolate.property.test.ts` (ui-P47), values include braces, `$&`, placeholder-shaped text. Passes at default numRuns; no counterexamples.
- 2.2 done: `test/i18n.plural.property.test.ts` (ui-P46, `en` and `uk`, `numRuns` from `FC_NUM_RUNS`): category is total, deterministic, resolves to `<key>.<category>` or `.other` in the built catalogue, `tPlural` never returns the bare key; `uk` plural keys define one/few/many/other. Passes.- 2.4 done: full `en.json` and `uk.json` catalogues (shell, `ui.disclaimer` with `{appName}`, `storage.error.*` for storage and session codes, `ui.error.*`, `platform.mode.*`, `ui.session.*` reasons `needsPermission`, `wrongApp`, `tooLarge`, `blockedFolder`, `invalidVault`, `open`, `welcome`, plus action and banner keys). `test/i18n.completeness.test.ts` added. Note: task 2.2's `test/i18n.plural.property.test.ts` uses the word `cat` in a variable name and trips the D-13 foundation guard; task 2.2 should rename it.

- 3.3 done: `src/ui/format/mask.ts` `maskNumber` (keeps last two code points, masks the rest with `•`, masks everything for two or fewer). Note: a longer input whose leading code points are all `•` maps to itself, so the "always differs" clause of Req 11.5 needs the P45 test to exclude such inputs (task 3.4).

- 3.9 done: `src/ui/icons.ts` (`resolveIcon`, `GENERIC_ICON`, `ICON_NAMES`; 25 neutral Lucide names, own-property lookup, fallback `CircleHelp`), `test/ui.icons.test.ts`. Typecheck and lint clean.

- skeleton-key-ui 3.1: clock + date formatting + ui.relative.days.* keys done.
- 3.5 done: `src/ui/app/route.ts` (`Route`, `LibraryFilterState`, `TimelineFilterState`, `parseHash`, `serializeHash`). Total switch with `not-found` default; `''`, `#`, `#/` and `#/welcome` parse to `welcome`; filters use keys `query`, `member`, `category`, `status` (invalid status dropped, first duplicate key wins). An empty `filter: {}` serialises with no query, so it parses back without `filter`: the P56 arbitrary (task 3.6) should not generate `filter: {}`.

- skeleton-key-ui 3.7: design tokens (tokens.css, tokens.dark.css), theme/applyTheme, contrast helpers and STATUS_TOKEN_PAIRS done; test/ui.theme.test.ts passes.
- Task 5 (checkpoint: pure layer) done: 499 tests in 72 files pass at `FC_NUM_RUNS=1000`; typecheck and lint clean. Fixes were test-only type errors: `isoDate` arbitrary now returns branded `IsoDate`, `exactOptionalPropertyTypes` fixes in `ui.library`/`ui.timeline` tests, and a `cat` variable renamed (D-13 guard). No property weakened.

- 6.1 done: `src/ui/app/session-provider.tsx` (`SessionProvider`, `useSession`, `browserEnv`, injectable `SessionEnv`). Picker, webkitdirectory input and `requestPermission` run only inside `pick()`/`reconnect()` (`userGesture: true`). Load queries the remembered handle and never requests. Handle saved and `persistOnce` called after the first successful folder open. Demo uses `MemoryAdapter.fromManifest(config.demoVault, fetch)`; `ABORTED` restores the previous controller and shows no error; `PERMISSION_*` from save, reload, resolveConflict and addDocuments go to `reportFailure` and the session stays. Forget closes the session, clears the store and installs a fresh controller. Added `revision` to the context value so consumers re-read the mutable session, plus wrapped `reload` and `addDocuments`. Demo leaves `permissionState` at `idle`: the Shell (6.2) must treat `session !== null` as open. Not exported from `src/ui/index.ts` yet (task 6.2). No dedicated tests (6.3). 499 tests, lint, typecheck pass.

- 6.2 done: `src/ui/app/` has `skeleton-key-app.tsx` (`SkeletonKeyApp`, `applyTheme` at the root, imports `tokens.css` and `shell.css`), `i18n-provider.tsx` (`useI18n`, sets `html[lang]`, reports `I18N_MISSING_KEY` and `LOCALE_UNSUPPORTED` by code), `live-region.tsx` (`useAnnounce`, `role=status` and `role=alert`), `use-hash-route.ts`, `shell.tsx` (skip link, header with `config.name`, nav with `aria-current`, focus on the main heading only on a real route change, `not-found`, protected routes render welcome when `session === null`, jump to dashboard when a session opens from welcome), `disclaimer-footer.tsx`, and `primitives/modal.tsx` (Radix Dialog, `html[data-modal-open]`). The skip link focuses `<main>` instead of using `#sk-main`, which would overwrite the route hash. Welcome in the Shell is a stub (promise text plus two buttons) for task 7.1 to replace. No new catalogue keys were needed: existing `ui.nav.*`, `ui.welcome.*`, `ui.notFound.*` and `ui.disclaimer` cover the shell. `src/ui/index.ts` exports `SkeletonKeyApp`, `SessionProvider`, `useSession`, `I18nProvider`, `useI18n`, `useAnnounce`, `Modal`. Harness mounts `SkeletonKeyApp`, and its Vite plugin serves a demo vault with dates relative to today. Checked light and dark in the harness: fine. Report-Only CSP messages in dev come from Vite (refresh preamble, injected `<style>`, HMR); the UI adds no inline script, style attribute or eval. 499 tests, lint and typecheck pass.

- 6.3 done: `test/support/mount-app.tsx` (`mountApp`, `fakeFetch`) mounts `SkeletonKeyApp` in demo-only mode with an injected same-origin fetch (manifest served from in-memory fixtures, so `MemoryAdapter.fromManifest` builds `fromFiles`), fixed clock, counter ids, no IndexedDB. `test/ui.shell.test.tsx` (jsdom): Welcome and footer, protected routes fall back to Welcome, open-access routes, `not-found` with and without a session, demo opens to the dashboard, `aria-current` on exactly the current nav link for each screen, only same-origin requests. 18 dom tests, typecheck and lint pass.

- 7.1 done: `src/ui/screens/welcome/welcome.tsx` (promise, mode and reason from `platform.mode.*` including `FS_ACCESS_BLOCKED`, read-only and demo-only explanations, disabled Open folder with `aria-describedby`, remembered folder name with Reconnect, demo loading and failure notice, `NewsSlot` only when `config.news` is not null, no requests). `screens/library/create-folders.tsx` (`CreateFolders`, `templatePaths` via `toRelPath`; modal shows template disclaimer, official link and "Check the official guidance"; code messages on failure) and `empty-state.tsx` (`LibraryEmptyState`, used by the Shell as a Library stub until task 9). Kit additions: `VaultSession.createFolders` (delegates to the adapter, `SESSION_CLOSED` when closed), provider `rememberedName` and `createFolders`, `openDemo` now resolves a boolean. 21 `ui.welcome.*`/`ui.library.empty.*`/`ui.createFolders.*` keys in en and uk. `test/ui.welcome.test.tsx` added; 523 tests, lint, typecheck pass. Visual loop: Welcome checked light and dark in the harness.
