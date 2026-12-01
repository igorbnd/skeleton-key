# Implementation Plan: openimmi-app

## Overview

This plan builds OpenImmi as a pure configuration of `@skeleton-key/kit`, entirely inside `apps/openimmi/`. The language is TypeScript (strict). Order: scaffold, locales and config (with P60, P62, P63), theme (P64), thin entry point, demo-vault generator (P61), CSP headers, PWA, DOM smoke test, production-build checks under the CSP, deploy, docs, wrap-up. Something is testable after every top-level task. No task adds code to `packages/skeleton-key/src`.

Property tests (`app-P60` to `app-P64`) are required tasks and are not marked optional. Commit after each task as `openimmi-app: <task number> <summary>`. Update `docs/progress.md` after each task. The human-gated steps are 6.5 (`brew install libheif`) and 11.1 (`wrangler login`).

## Tasks

- [x] 1. Scaffold `apps/openimmi`
  - [x] 1.1 Create the workspace package and build files
    - Add `apps/openimmi/package.json` (`@skeleton-key/kit` as `workspace:*`; dev dependencies `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `wrangler`, `tsx`, `pdf-lib`, `pngjs`; scripts `dev`, `build`, `deploy`, `typecheck`), `tsconfig.json` extending `tsconfig.base.json` (`jsx: react-jsx`, `include: ["src", "scripts"]`), `vite.config.ts`, `index.html` and `wrangler.jsonc` (name `openimmi`, assets `./dist`, SPA fallback, `observability.enabled: false`, `compatibility_date`, no `main`, `kv_namespaces` or `triggers`)
    - Verify `pnpm-workspace.yaml` includes `apps/*`, root Vitest globs cover `apps/openimmi/{src,scripts}/**`, and the ESLint `apps/*` import restriction applies; change root config only if a gap is found, and log it
    - Run `pnpm install`; record each added dependency's licence and network-call check for the design's table (pin versions as in design.md)
    - _Requirements: 1.1, 1.2, 1.3, 1.6, 1.7, 1.8, 1.9, 14.1, 14.2, 14.3, 14.4, 16.2, 16.4_

- [x] 2. Locales, config and config properties
  - [x] 2.1 Write `en.json`, `uk.json` and `uk.review.json`
    - Define every `c.*` key used by the config (member types, fields, categories, date kinds, official notes copied word for word from `planning/research/pet-travel-gb.md`, follow-up label, stale note stating the Ukraine page was last updated 30 March 2023, folder template and disclaimer, document number field)
    - Write natural Ukrainian using the design's Glossary_Table; same keys and `{placeholder}` names; `one/few/many/other` plural groups; official notes start with "GOV.UK:" and keep the English meaning; do not redefine the kit's `ui.disclaimer`
    - Create an empty `uk.review.json`
    - _Requirements: 5.4, 5.5, 5.8, 5.9, 5.10, 6.1, 6.2, 6.3, 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4, 8.5, 8.7_

  - [x] 2.2 Write `src/config.ts`
    - Export `openImmiConfig = defineApp({...})`: `id: 'openimmi'`, `name: 'OpenImmi'`, `dataDir: '_openimmi'`, `demoVault: 'demo-vault/manifest.json'`, `news: { defaultCountry: 'GB', sources: 'config/news-sources.json' }`
    - `person` and `pet` member types with fields; six person categories (`other` offered to both); eight pet categories with `uploadFolder: '06 Pets'`, `pet-microchip` as the sole owner of the `06 Pets` alias; six generic and five pet date kinds with `officialNote`, `officialLink` (GOV.UK only), `recurringByDefault` on `rabies-booster-due`, `followUp` on `blood-test-sample`, `officialStaleNote` per Deviation 3 of design.md; the `uk-ukraine-schemes` folder template; `documentFields` with `number`; `locales` from the two JSON files; `theme` values mirrored from `theme.css`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 5.1, 5.2, 5.3, 5.6, 5.7, 5.8, 5.10, 5.11, 6.4_

  - [x] 2.3 Write config unit tests
    - `src/config.test.ts`: `defineApp(openImmiConfig)` does not throw; broken copies (duplicate category id, `dataDir: 'openimmi'`, `http://` or `javascript:` `officialLink`, unknown member type) throw messages containing `DUPLICATE_ID`, `INVALID_DATA_DIR`, `INVALID_CONFIG`, `UNKNOWN_MEMBER_TYPE`
    - Assert every template folder infers a category defined in the config and `categoriesFor` includes/excludes pet categories per member type (examples backing P22/P23 at app level)
    - `src/config-guard.test.ts`: AST walk asserting every `label`, `plural`, `officialNote`, `officialStaleNote`, `disclaimer` value is a key-shaped string; no `console.*` in `apps/openimmi/src`; no `fetch`/`XMLHttpRequest`
    - Assert the English `officialNote` texts equal the quoted rows of `pet-travel-gb.md` and `rabies-booster-due` equals the required sentence
    - _Requirements: 3.5, 3.6, 3.7, 4.8, 4.9, 5.4, 5.5, 16.1, 16.3_

  - [x] 2.4 Write property test for config invariants
    - **Property 60: Config invariants hold for every date kind and the config as a whole (app-P60)**
    - `fc.constantFrom(...openImmiConfig.dateKinds)`: `defaultLeadDays` is a non-negative safe integer; any `officialLink` starts with `https://www.gov.uk/`; `defineApp` does not throw
    - File: `apps/openimmi/src/config.property.test.ts`; name `app-P60 config: date kind invariants`
    - **Validates: Requirements 5.12, 3.5**

  - [x] 2.5 Write property test for locale completeness and parity
    - **Property 62: Locale keys are complete, parity-matched, and resolvable (app-P62)**
    - Every key referenced by the config resolves to a non-empty string in the merged English catalogue; `uk.json` has exactly the keys of `en.json` with equal placeholder sets; every plural group has `one/few/many/other` in `uk.json`; failures list the missing keys
    - File: `apps/openimmi/src/i18n-completeness.test.ts`; name `app-P62 locales: completeness and parity` (static check, plain `it` with loops, as justified in design.md)
    - **Validates: Requirements 7.4, 7.5, 8.1, 8.2**

  - [x] 2.6 Write property test for boundary phrases
    - **Property 63: No locale value contains a boundary phrase or an unattributed rule (app-P63)**
    - `fc.constantFrom(...Object.entries(merged en))` and the same for `uk`: `findBoundaryViolation(value)` is undefined (report key and phrase on failure); rule-shaped English values (digit followed by day/hour/month unit) contain `GOV.UK:`
    - File: `apps/openimmi/src/boundary-phrases.property.test.ts`; name `app-P63 locales: no boundary phrases`
    - **Validates: Requirements 6.1, 6.2, 6.5, 6.6**

- [x] 3. Theme
  - [x] 3.1 Write `src/theme.css` and its test
    - Override only `--sk-color-accent`, `--sk-color-accent-contrast` and `--sk-color-surface` for light, dark and `prefers-color-scheme`; no `@import`, remote `url()` or component selectors
    - `src/theme.test.ts`: parse custom properties and assert they equal `openImmiConfig.theme`, every key passes the kit's `isDesignTokenName`, and the forbidden substrings are absent
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 3.2 Write property test for theme contrast
    - **Property 64: Every theme token override meets AA contrast in both schemes (app-P64)**
    - `fc.constantFrom(...STATUS_TOKEN_PAIRS, ...appOwnPairs)` in light and dark, using the kit's `contrastRatio`, at least 4.5:1; failure reports token names and ratio
    - File: `apps/openimmi/src/theme.property.test.ts`; name `app-P64 theme: AA contrast`
    - **Validates: Requirements 9.4, 9.5**

- [x] 4. Thin entry point
  - [x] 4.1 Write `src/main.tsx` and its test
    - Under 20 lines: render `<SkeletonKeyApp config={openImmiConfig} />` and import `./theme.css`; catch service-worker registration failure and pass only the code `SERVICE_WORKER_UNAVAILABLE`, with no console output
    - `src/main.test.ts`: line count below 20; TypeScript AST shows no JSX text and no string literals other than import specifiers and `SERVICE_WORKER_UNAVAILABLE`
    - Confirm `pnpm --filter openimmi typecheck` passes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 13.8, 17.3_

- [x] 5. Checkpoint - config, locales, theme and entry point
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Demo vault generator
  - [x] 6.1 Define the demo template
    - `scripts/demo-template.ts` with `DemoTemplate`, `DemoDocumentSpec`, `DemoDateSpec`, `DemoFileSpec` types and the fictional household (Olena, Mykola, Sofiia, dog Bublyk; first names only)
    - Documents: two-file HEIC passport (front/back, with expiry), scanned-style PDF permit letter (no expiry), two PNGs, one `.eml`, at least two pet categories; one unlinked PNG in `01 Identity`; dates covering overdue, due-soon, upcoming, done, `rabies-booster-due` (recurring) and `health-certificate-issued`; every file at most 1 MiB
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.9, 10.10_

  - [x] 6.2 Implement `scripts/generate-demo-vault.ts`
    - Pure `generateDemoVault(today, template, config, deps)` returning `Result<GenerateResult, { code; detail? }>` with codes `INVALID_TODAY`, `INVALID_TEMPLATE`, `HEIF_ENCODER_MISSING`, `WATERMARK_FAILED`
    - Dates via core `addDays` only; `vault.json` via `serializeVault`; text/eml watermark banner, `pdf-lib` PDF diagonal watermark, `pngjs` PNG band, HEIC through injected `encodeHeic`; HEIC encoder check runs before any render; no `fs`, no clock, no console; `detail` uses pointers, never file names
    - Write `scripts/generate-demo-vault.test.ts` with examples for each error code and watermark text presence in every rendered file
    - _Requirements: 10.7, 10.8, 11.1, 11.2, 11.3, 11.4, 11.9, 11.10, 11.11, 11.12, 11.13, 11.15_

  - [x] 6.3 Write property test for the generator
    - **Property 61: The demo-vault generator is correct for every valid `today` (app-P61)**
    - `today` from `fc.date` 2024-01-01 to 2030-12-31 mapped to ISO; stub `fakeEncodeHeic`; assert (a) success, (b) `parseVault` round trip and zero `validateAgainstConfig` warnings, (c) at least one overdue, due-soon, upcoming and done date via `deriveDates`/`statusOf`, (d) manifest and files map match both ways, (e) shift-equivariance by `n` days after shifting parsed `IsoDate` fields back
    - File: `apps/openimmi/scripts/generate-demo-vault.property.test.ts`; name `app-P61 demo-vault: generator correctness`
    - **Validates: Requirements 11.5, 11.6, 11.7, 11.8**

  - [x] 6.4 Implement the CLI `scripts/write-demo-vault.ts`
    - Read local date once, call the generator, write `public/demo-vault/{manifest.json,_openimmi/vault.json}` every build; re-render binaries only with `--regenerate-media`, tracked by `.demo-vault.lock.json`; print only error codes and counts; `--help` documents the flag
    - `HEIF_ENCODER_MISSING` prints "install libheif (brew install libheif)" and writes nothing
    - Wire into the `build` script before Vite
    - _Requirements: 11.3, 11.9, 11.10, 11.14, 11.15, 1.5_

  - [x] 6.5 Generate and commit specimen media (needs human approval for system software)
    - STOP AND ASK the human once: "Run `brew install libheif` so `heif-enc` is available" (system software, runbook rule 3). Do not install it without approval
    - After approval, run `pnpm --filter openimmi exec tsx scripts/write-demo-vault.ts --regenerate-media`; confirm every file is watermarked "SPECIMEN, NOT A REAL DOCUMENT", all files are at most 1 MiB, HEIC files are valid and committed
    - Verify a normal build then works without `heif-enc`
    - _Requirements: 10.2, 10.7, 10.8, 10.10, 11.9, 11.14_

- [x] 7. Content-Security-Policy and headers
  - [x] 7.1 Generate `public/_headers` at build time
    - `scripts/write-headers.ts` builds the header block from the kit harness `buildCsp()` and `STYLE_HASH` (scripts-only import, Deviation 4 of design.md), including `style-src-elem 'self' 'sha256-…'`, Referrer-Policy, Permissions-Policy, X-Content-Type-Options and COOP
    - Build order: root `scripts/check-style-hash.ts` (fails with `STYLE_HASH_MISMATCH` and the expected hash), then `write-headers.ts`, then `vite build`; commit the generated `_headers`
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.9_

  - [x] 7.2 Test the headers file
    - `src/headers.test.ts`: required directives present; no `unsafe-eval`, `unsafe-inline`, `http:` or `https:` origin; hash equals the current Style_Hash; a mismatched hash makes the check report `STYLE_HASH_MISMATCH`
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.7_

- [x] 8. PWA and app smoke test
  - [x] 8.1 Configure `vite-plugin-pwa` and icons
    - `autoUpdate`; web manifest with name, short name, start URL, display, theme colours, same-origin icons; placeholder icons committed under `public/icons/` (no third-party asset); precache shell, locales and demo-vault manifest; `CacheFirst` runtime caches for `/demo-vault/` and the libheif decoder; `NetworkOnly` for `/api/*`; `navigateFallback`; same-origin registration with no inline script
    - Add a test that inspects the built config/manifest for no cross-origin URLs and an `/api/` NetworkOnly rule
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 16.2_

  - [x] 8.2 Write the app DOM smoke test
    - `src/app.smoke.test.tsx` (run from repo root with `pnpm vitest run apps/openimmi/src/app.smoke.test.tsx`): mount with `openImmiConfig` using the kit's `mount-app` support and the real demo-vault files; Welcome renders; opening the demo shows the Dashboard with overdue, due-soon and upcoming counts of at least 1, a missing-expiry warning, an Unreviewed item and person and pet summaries
    - Add two files as one document in memory; ICS export has discreet titles; a failing manifest fetch shows `DEMO_LOAD_FAILED` and keeps Open folder; stale note appears with the Ukraine-linked kind; switch to Ukrainian and assert no raw key in either language; footer text correct
    - _Requirements: 6.3, 8.6, 17.4, 17.6, 18.1, 18.2, 18.3, 18.4, 18.5, 18.6_

- [x] 9. Checkpoint - everything green before production checks
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Production build checks under the CSP
  - [x] 10.1 Build and verify through `wrangler dev` and the browser MCP
    - Run `pnpm --filter openimmi build`, then start `wrangler dev` (recommend the human run it in a terminal, or use the background-process tool) serving `dist/`
    - With the Chrome DevTools MCP: confirm `/` carries the CSP from `_headers`; open the demo; preview the PDF and confirm no CSP violation; preview the two-page HEIC (HEIC support disabled or non-native browser) and confirm worker decode and both pages render with no violation; open the Privacy panel and confirm "No requests to other sites"; confirm every request in the network list is same-origin; test offline reload from cache
    - Take light and dark screenshots of each route and check against `design.md`
    - Record browser, version, CSP violation count (expected 0) and request origins in `docs/progress.md` and the usage log. If any violation or foreign-origin request appears, stop, fix and repeat before task 11
    - _Requirements: 13.7, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 10.11_

- [ ] 11. Deploy
  - [-] 11.1 Deploy to Cloudflare Workers and smoke-test
    - Add the `deploy` script guard: run `wrangler whoami`; if not logged in, STOP AND ASK the human to run `wrangler login` (runbook rule 2) and do not retry without it
    - Run `pnpm --filter openimmi deploy`; smoke-test the live URL via the browser MCP (headers present, demo opens within 30 seconds, privacy panel shows 0 third-party requests, SPA fallback works)
    - Write the Live_URL and results into `docs/progress.md`; push to the remote
    - _Requirements: 14.5, 14.6, 14.7, 10.11, 15.4, 15.5_

- [ ] 12. Documentation
  - [~] 12.1 README OpenImmi section and licences
    - Add the OpenImmi section to the root `README.md`: what it is, privacy promise, not legal advice and not affiliated with any government, fictional specimens, run/build/deploy commands (including `--regenerate-media`), supported browsers and their modes (read-write Chromium desktop, read-only elsewhere, demo everywhere), host-sees-request-metadata statement, Live_URL
    - Add every dependency from this spec to `THIRD_PARTY_LICENSES.md` with its licence (including `heif-enc` as a dev-time tool, not shipped)
    - _Requirements: 14.4, 19.1, 19.2, 19.3, 19.4, 19.6_

- [ ] 13. Wrap-up
  - [~] 13.1 Full verification
    - Run `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build`; confirm the foundation guard (`foundation.test.ts`) passes with `apps/openimmi` present and that `git diff` shows no change under `packages/skeleton-key/src` (or a justified, generic, denylist-clean change)
    - Record any property failure's shrunk counterexample and the code-or-property decision under "PBT findings"
    - _Requirements: 17.1, 17.2, 17.4, 20.5, 20.6, 1.7_

  - [~] 13.2 Privacy audit, conventions, log and push
    - Invoke the `privacy-auditor` agent on the spec diff (`package.json`, `pnpm-lock.yaml`, `_headers`, worker-free config, service worker) and fix violations
    - Update `.kiro/steering/tech.md` with the `app-P<n>` naming and the `apps/openimmi` commands, and `structure.md` if conventions changed
    - Append a dated entry to `docs/kiro-usage-log.md` (Kiro features used, decisions and deviations, PBT findings, surprises) and update `docs/progress.md`; commit and push; give the human the planning-pass handoff prompt for spec `news-feed`
    - _Requirements: 16.6, 19.5, 20.4, 20.5, 20.6_

## Notes

- Property tests (`app-P60` to `app-P64`) are required and not marked optional, per the runbook.
- Each task names its requirement IDs; property tasks name their property IDs.
- Human-gated steps: `brew install libheif` (6.5), `wrangler login` (11.1).
- Task 10.1 and 11.1 are verification and deployment steps requested by the runbook (§5 Spec 3b), run through the shell and browser MCP rather than automated tests.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "3.2"] },
    { "id": 3, "tasks": ["2.3", "2.4", "2.5", "2.6", "4.1"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2"] },
    { "id": 7, "tasks": ["6.3", "6.4"] },
    { "id": 8, "tasks": ["6.5"] },
    { "id": 9, "tasks": ["7.1"] },
    { "id": 10, "tasks": ["7.2", "8.1"] },
    { "id": 11, "tasks": ["8.2"] },
    { "id": 12, "tasks": ["9"] },
    { "id": 13, "tasks": ["10.1"] },
    { "id": 14, "tasks": ["11.1"] },
    { "id": 15, "tasks": ["12.1"] },
    { "id": 16, "tasks": ["13.1"] },
    { "id": 17, "tasks": ["13.2"] }
  ]
}
```
