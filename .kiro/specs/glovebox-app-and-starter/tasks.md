# Implementation Plan: glovebox-app-and-starter

## Overview

The work goes in dependency order. Shared app tooling moves to root `scripts/` first, so OpenImmi keeps working and Glovebox and the starter can reuse it. The kit flag-loading fix comes next. Glovebox, the starter, `create-app`, `foundation:stats`, `docs/foundation.md`, the deploy and the README follow. Wrap-up closes the spec. All code is TypeScript (strict, `noUncheckedIndexedAccess`), as in the design.

Conventions for every task:
- Commit when the task is done, with the message `glovebox-app-and-starter: <task number> <summary>`. When tasks run in parallel waves, commit at the end of each wave instead.
- After each task, update `docs/progress.md`.
- Run targeted tests while iterating (`pnpm vitest run <path>`). The full suite runs only in task 11.1.
- Property tests are not optional. Test names follow `app-P<n> <module>: <property>` or `ui-P<n> <module>: <property>`. `numRuns` comes from `FC_NUM_RUNS` (100 locally, 1000 in CI).
- Never edit `planning/`. Keep the kit domain-free. Log property failures (shrunk counterexample and fix) under "PBT findings" in `docs/kiro-usage-log.md`.

## Tasks

- [x] 1. Move shared app tooling to root `scripts/`
  - [x] 1.1 Move the demo-vault generator to `scripts/demo-vault/` and make it config-driven
    - Move `types.ts`, `generate.ts`, `write-demo-vault.ts` and `png.ts` from `apps/openimmi/scripts` to `scripts/demo-vault/`. Use explicit `.ts` import extensions.
    - Widen `DemoTemplate.members[].type` to `string`. Take `vault.name` and the template id from `config`. Take the data folder from `config.dataDir`, with no `_openimmi` or `_glovebox` literal. Add `config` and `template` to `WriteDemoVaultOptions`.
    - Return `INVALID_TEMPLATE` with a JSON pointer (no value) when the template names a member type, category or date kind that the config does not declare.
    - Reduce `apps/openimmi/scripts/write-demo-vault.ts` to a thin wrapper. Keep `heifEncEncoder` in the OpenImmi wrapper only.
    - Move the generator and lock tests with the code. Run the existing OpenImmi generator, lock and app-P61 tests. They must pass unchanged in meaning.
    - Keep the `MEDIA_LOCK_MISSING` and `MEDIA_LOCK_STALE` CLI behaviour: print the code and write nothing.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.10, 5.8_

  - [x] 1.2 Generalise `write-headers`, `pwa-options` and `check-deploy`
    - Create `scripts/write-headers.ts` with `buildHeaders` and `writeHeadersFile(appDir)`. Run `check-style-hash` first and exit with `STYLE_HASH_MISMATCH` on a mismatch.
    - Create `scripts/pwa-options.ts` with `makePwaOptions({ name, shortName, themeColor, backgroundColor })`. It precaches the shell, runtime-caches `/demo-vault/` and never caches `/api/*`. Keep the matchers exported.
    - Create `scripts/check-deploy.ts` with `checkDeploy(deps)`. Return `WRANGLER_NOT_LOGGED_IN` when `wrangler whoami` fails. Run the KV check only when `wrangler.jsonc` declares `kv_namespaces`, and return `KV_NAMESPACE_MISSING` for a placeholder, empty or absent id.
    - Reduce the three OpenImmi script files to thin wrappers. Move their tests to the shared scripts. Add unit tests for both `wrangler.jsonc` shapes (with and without a `NEWS` binding).
    - Re-run the OpenImmi headers, PWA and deploy-guard tests. They must pass unchanged in meaning.
    - _Requirements: 4.1, 4.2, 4.6, 4.7, 4.8, 4.9, 4.10, 6.5, 6.7_

  - [x] 1.3 Add root tooling: `tsx`, Vitest projects, ESLint coverage
    - Add `tsx` (`^4.19.0`, MIT, no network calls) as a root devDependency. Add root scripts `create-app` and `foundation:stats`.
    - Extend the Vitest projects to include `templates/*/{src,scripts}/**/*.test.ts(x)`, `scripts/**/*.test.ts` and `apps/glovebox`.
    - Extend the ESLint `no-restricted-imports` app rule to `apps/*/src`, `apps/*/worker`, `apps/*/scripts` and `templates/*/src`. Document the one exception: the Shared_Scripts import of the kit harness. Confirm that `pnpm lint` and `pnpm typecheck` still pass.
    - Confirm that `package.json` and `pnpm-lock.yaml` show no other new dependency.
    - _Requirements: 8.8, 9.11, 13.3, 13.4, 13.8_

- [x] 2. Kit change: lazy flag loading
  - [x] 2.1 Make flag loading lazy and record the baseline
    - Before changing code, run `pnpm --filter openimmi build` and record the main chunk size in the usage log.
    - In `src/ui/primitives/flag-icon.ts`, export a pure synchronous `projectFlags(namespace, codes)`. Make `flagsForCountries(codes)` async: it returns `{}` without any import when `codes` is empty, and otherwise loads `country-flag-icons/react/3x2` through one dynamic `import()`.
    - Make `FlagProvider` in `flag-icon-view.tsx` start with an empty flag map and fill it after the effect resolves. Render the country name as text and report `FLAG_LOAD_FAILED` (code only) when the import rejects.
    - Update every call site. Add no domain word and no app name to the kit. Run the foundation guard.
    - Record the OpenImmi main chunk size after the change in the usage log.
    - _Requirements: 7.1, 7.2, 7.5, 7.6, 7.7_

  - [x] 2.2 Property test: flag projection is pure and order-independent
    - **Property 5 (ui-P65): `flagsForCountries` is a pure projection of the requested codes and never throws**
    - Retarget `packages/skeleton-key/test/ui.flag-resolver.property.test.ts` to `projectFlags` (same arbitraries, now synchronous). Add an example test that an empty code list triggers no import.
    - **Validates: Requirements 7.1, 7.3**

  - [x] 2.3 Property test: `FlagIcon` renders without throwing and makes no network request
    - **Property 6 (ui-P63, ui-P64): `FlagIcon` renders for any string and makes no network request**
    - Update `packages/skeleton-key/test/flag-icon.network.test.tsx` and the `ui-P63` test. Add one `await act(...)` so the provider's loading effect settles. Add an example test for the `FLAG_LOAD_FAILED` text fallback.
    - **Validates: Requirements 7.4, 7.5**

- [x] 3. Checkpoint: shared tooling and kit change
  - Run the OpenImmi script tests, `pnpm vitest run packages/skeleton-key/test/foundation.test.ts` and the flag tests. Ensure all tests pass, ask the user if questions arise.

- [x] 4. Build Glovebox (`apps/glovebox`)
  - [x] 4.1 Scaffold the package, config, entry point and locales
    - Create `package.json` (name `glovebox`, `@skeleton-key/kit` as `workspace:*`, the same vetted toolchain as OpenImmi, plus `pdf-lib` and `pngjs` at OpenImmi's versions), `tsconfig.json`, `vite.config.ts`, `index.html` and `src/vite-env.d.ts`.
    - Write `src/config.ts` as in the design: `id: 'glovebox'`, `dataDir: '_glovebox'`, `news: null`, `theme: {}`, member types `vehicle` and `property`, the seven categories with `memberTypes` limits, the six recurring date kinds, one folder template (every folder infers a category). No `officialNote`, `officialLink` or `officialStaleNote`.
    - Write `src/main.tsx` (under 20 lines, kit public entry points only). Write `src/locales/en.json` and a natural, non-literal `src/locales/uk.json`. Do not redefine `ui.disclaimer`.
    - Add `src/theme.css` import wiring (the file exists). Run `pnpm install` and `pnpm --filter glovebox typecheck`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.11, 2.1, 2.2, 2.6, 2.7_

  - [x] 4.2 Config, locale and boundary tests
    - Add `config.test.ts`. Assert that `defineApp` accepts the config. On copies of it, assert `DUPLICATE_ID`, `INVALID_DATA_DIR`, `UNKNOWN_MEMBER_TYPE` and `INVALID_CONFIG`. Assert the category and date-kind member-type limits and the folder-to-category inference.
    - **Property (app-P62): locale completeness.** Every config-referenced key exists in `en` and `uk`. `uk` has the same keys and placeholder names, and plural groups define `one`, `few`, `many` and `other`. A failure names the key and the locale.
    - **Property (app-P63): no boundary phrases.** `en` and `uk` values contain no "you must", "you need to" or eligibility wording.
    - Model the files on `apps/openimmi/src/i18n-completeness.test.ts` and `boundary-phrases.property.test.ts`.
    - **Validates: Requirements 1.9, 1.10, 2.3, 2.4, 2.5**
    - _Requirements: 1.4, 1.6, 1.7, 1.9, 1.10, 2.3, 2.4, 2.5_

  - [x] 4.3 Theme contrast test (app-P64)
    - **Property (app-P64): every token pair passes WCAG AA, light and dark**
    - Review `apps/glovebox/src/theme.css` and `theme.property.test.ts`. Make them meet Requirement 3: a cool slate page and a rust-orange accent asserted against literal values, overrides of tokens only in light, `prefers-color-scheme: dark` and `[data-theme]` blocks, no `@import`, no remote `url()`, no font declaration. The test imports `matrixFromTokens`, `contrastRatio` and `DESIGN_TOKEN_NAMES` from `@skeleton-key/kit/ui`, copies no kit code and reads no kit source. A failure names the scheme, both tokens, both colours and the ratio.
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 4.4 Demo template, generator wrapper and generator properties
    - Write `scripts/demo-template.ts`: one `vehicle`, one `property`, documents in at least five categories using PDF, PNG and EML only, at least one annual recurrence, dates as day offsets from today, the Specimen_Watermark on every file, no emblem and no replica of a real document design. No HEIC.
    - Write the thin `scripts/write-demo-vault.ts` wrapper (no `heifEncEncoder` import). Write the media lock (`.demo-vault.lock.json`) if the PDF and PNG renderers need one, and keep the lock-error codes.
    - **Property 1 (app-P61, generator): for today in 2024 to 2030 and any shift in [-400, 400] days, the vault parses, has no `validateAgainstConfig` warnings, shows overdue, due-soon, upcoming and done, and shifts by exactly `d` days when `today` shifts by `d`.**
    - **Property 2 (app-P61, manifest agreement): every manifest entry exists on disk and every file, including `_glovebox/vault.json`, is listed exactly once.**
    - Put both in `apps/glovebox/scripts/generate-demo-vault.property.test.ts`, with `numRuns` capped at `min(FC_NUM_RUNS, 200)` because each run renders media. Add an example test that the build output carries only codes and counts.
    - **Validates: Requirements 5.2, 5.3, 5.6**
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9_

  - [x] 4.5 Headers, PWA, wrangler, icons, build and deploy scripts
    - Add thin `scripts/write-headers.ts`, `scripts/pwa-options.ts` and `scripts/check-wrangler-login.ts` wrappers, `scripts/generate-icons.ts` and `public/icons/`. Wire `vite.config.ts` to `makePwaOptions` with Glovebox's name and colours.
    - Write `wrangler.jsonc`: `name: "glovebox"`, `assets.directory: "./dist"`, `not_found_handling: "single-page-application"`, `observability.enabled: false`, and no `main`, `ASSETS` binding, `run_worker_first`, `kv_namespaces` or `triggers`.
    - Set the `build` script to run, in order: `check-style-hash`, `write-headers`, the demo-vault write and `vite build`. Set the `deploy` script to run the deploy guard first.
    - Add tests: `_headers` has the §2 CSP with `connect-src 'self'` and one pinned `style-src-elem` hash, `Referrer-Policy`, Permissions-Policy and `X-Content-Type-Options`; the `wrangler.jsonc` shape; the PWA matchers (the `/demo-vault/` route is cached, `/api/*` never is); the guard order and the `WRANGLER_NOT_LOGGED_IN` stop.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7_

  - [x] 4.6 jsdom smoke test: Glovebox demo vault
    - Add `apps/glovebox/src/app.smoke.test.tsx` using `test/support/mount-app.tsx` conventions. Open the demo vault and assert that the dashboard shows the overdue, due-soon and upcoming counts and no raw message key, in `en` and `uk`.
    - Add the add-documents flow in the demo: files are copied into memory, none is deleted or overwritten, and the dialog says it copies.
    - Run from the repo root with `pnpm vitest run apps/glovebox`.
    - _Requirements: 5.10, 5.11_

  - [x] 4.7 AST guard and denylist
    - Add an AST guard test per app (`apps/glovebox`, `apps/openimmi`) that fails on `fetch`, `XMLHttpRequest`, `sendBeacon` or a `console.*` call in `src`, `worker` and `scripts`. Reuse the existing OpenImmi test as the model if one exists.
    - Add `servicing`, `mileage`, `tyre` and `roadtax` to `foundation.denylist.json`. Do not add `property`, `flat` or `gas`. Run the foundation guard. If it finds a hit in the kit, fix the kit and do not add an allowlist entry.
    - Add a check that Glovebox imports nothing from `apps/openimmi` or a kit-internal path.
    - _Requirements: 1.11, 2.7, 13.1, 13.3, 13.5, 13.6, 13.7_

  - [x] 4.8 Build Glovebox and verify the bundle
    - Run `pnpm --filter glovebox build`. Confirm that `dist/` has `_headers`, the demo vault and the manifest, and that no script, style or font loads from another origin.
    - Confirm that the Glovebox entry never requests the flag chunk (it has `codes: []`). Record the result in the usage log with the OpenImmi before and after sizes from 2.1.
    - _Requirements: 6.2, 6.6, 7.6_

- [x] 5. Checkpoint: Glovebox builds and tests pass
  - Run `pnpm vitest run apps/glovebox apps/openimmi scripts packages/skeleton-key/test/foundation.test.ts`, `pnpm lint` and `pnpm typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 6. Starter template and `pnpm create-app`
  - [x] 6.1 Create `templates/starter`
    - Create a workspace package with `package.json` (`@skeleton-key/kit` as `workspace:*`), `tsconfig.json`, `vite.config.ts`, `index.html`, `public/_headers` generated by the shared script, `src/main.tsx` (under 20 lines), `src/config.ts` (one member type, two categories, one date kind, one folder template, `news: null`, `theme: {}`), `src/theme.css`, `src/locales/{en,uk}.json` and a hand-written static `src/demo-vault.ts` with no dated items.
    - Use the placeholder tokens `__APP_ID__`, `__APP_NAME__`, `__DATA_DIR__`, `__PACKAGE_NAME__` and `__WRANGLER_NAME__` in `package.json`, `wrangler.jsonc`, `src/config.ts`, `index.html` and the PWA call.
    - Add tests: no denylist word, kit public entry points only, config valid after token substitution with sample values, `main.tsx` under 20 lines.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

  - [x] 6.2 Implement `scripts/create-app.ts`
    - Export `createApp(name, deps)` returning `Result<void, CreateAppCode>` with `INVALID_APP_NAME` (name fails `^[a-z][a-z0-9-]{1,30}$`), `APP_EXISTS`, `TEMPLATE_MISSING` and `COPY_FAILED`. The order of checks is name, existing target, template.
    - Copy `templates/starter` to `apps/<name>` (excluding `node_modules` and `dist`) and substitute the five tokens. Set `dataDir` to `_<name>` with hyphens kept. On a copy error remove only the folder it created and print no path. Never touch a file outside that folder.
    - Add the CLI `isMain` block. Print the codes and the next commands (`pnpm install`, `pnpm --filter <name> dev`), never file contents.
    - Add unit tests for each code, for "an existing app is left unchanged" and for "only the created folder is removed on failure".
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.10, 9.11_

  - [x] 6.3 Property test: `create-app` rewrite
    - **Property 3 (app-P66): for any valid name, two generations into empty trees are byte-identical, `dataDir` is `_<name>`, and the config passes `defineApp`**
    - Put it in `scripts/create-app.property.test.ts`. Use `fc.stringMatching(/^[a-z][a-z0-9-]{1,30}$/)` and temporary roots. Validate the rewritten config in memory, without spawning a build.
    - **Validates: Requirements 9.8, 9.9**
    - _Requirements: 9.8, 9.9_

  - [x] 6.4 Integration test: a generated app builds
    - Add one example test with a timeout of at least 300 seconds. It runs `createApp` into `apps/`, links the workspace (`pnpm install --offline`, falling back to the workspace link), runs `typecheck` and `build` for the new app, and asserts exit code 0 and a CSP-valid `_headers`. It deletes only the folder it generated, even on failure.
    - Simulate the clean-clone case (Requirement 9.14) in the same test by running from a fresh temporary copy of the repo state.
    - _Requirements: 9.12, 9.13, 9.14, 8.7_

- [x] 7. `pnpm foundation:stats`
  - [x] 7.1 Implement `scripts/foundation-stats.ts`
    - Export `countNonBlankLines(text)` and `foundationStats(root, deps)`. Count the kit's `src/**` and each app's `src`, `worker`, `config` and `scripts`. Exclude tests, fixtures, locale JSON, `public/`, `dist/`, generated demo vaults and `node_modules`.
    - Print `Skeleton Key: <n> lines · <App>: <n> · <App>: <n>` for the kit and every folder under `apps/`. Return `KIT_NOT_FOUND` when the kit `src` is missing and `READ_FAILED` (no path printed) when a file cannot be read.
    - Add a unit test on a temporary fixture folder that covers the exclusions, the printed format and both error codes.
    - _Requirements: 10.1, 10.2, 10.3, 10.5, 10.6, 10.7_

  - [x] 7.2 Property test: the line counter
    - **Property 4 (app-P67): the counter equals the sum of non-blank lines per file, independent of file order and of `\n` versus `\r\n`**
    - Put it in `scripts/foundation-stats.property.test.ts`, with the arbitraries from the design.
    - **Validates: Requirements 10.4**
    - _Requirements: 10.4_

- [x] 8. `docs/foundation.md`
  - [x] 8.1 Write the Foundation_Doc
    - Document the public entry points `core`, `storage`, `platform`, `ui`, `i18n` and `news`, and `defineApp`, `SkeletonKeyApp` and `createNewsWorker`.
    - Add the AppConfig reference: one entry per field with type, required or optional, and the `defineApp` error code for an invalid value. List the extension points. State D-13, D-14, D-15 and D-17 in a few words each, with the guard that enforces each. State "Is this generic?" as the placement test. State that an extracted app needs the Shared_Scripts. Link the `create-app` walkthrough. Make no claim about legal eligibility.
    - Read the real exports from `public-api.test.ts` and the core AppConfig type, so the document matches the code.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.8, 4.11_

  - [x] 8.2 Doc coverage tests
    - Add a test that fails with `DOC_EXPORT_MISSING` and the name when a public export pinned in `public-api.test.ts` is not mentioned in `docs/foundation.md`. Add a test that fails with `DOC_FIELD_MISSING` and the name when an AppConfig field is not mentioned.
    - Add one negative example per code against a doc fixture that omits a name.
    - _Requirements: 11.6, 11.7_

- [x] 9. Deploy Glovebox
  - [x] 9.1 Deploy and smoke-test the live site
    - Run `pnpm --filter glovebox run deploy`. If the guard exits with `WRANGLER_NOT_LOGGED_IN`, stop and ask the human to run `wrangler login`, then retry. Do not create credentials or a KV namespace (Glovebox needs none).
    - Read the live URL from the wrangler output. Record it in `docs/progress.md`. Do not write any URL that did not come from the deploy output.
    - Smoke-test through the browser MCP: the demo opens within 30 seconds, the privacy panel shows "No requests to other sites", the CSP header is present, no console message reports a CSP violation, and the computed accent colour differs from OpenImmi's. If the first requests return 404, retry for 60 seconds before reporting failure.
    - Commit and push after the deploy.
    - _Requirements: 6.7, 6.8, 6.9, 6.10, 6.11_

- [x] 10. Rewrite the root `README.md`
  - Before editing, run `git status` on `README.md`. If it has uncommitted edits, commit or copy them first and do not overwrite them.
  - Open with what Skeleton Key is and the privacy promise in at most two paragraphs. Add the shared-versus-app table (architecture §5a) and the measured `pnpm foundation:stats` line from a real run.
  - Add "Build your own app in 10 minutes" using only `pnpm install`, `pnpm create-app <name>`, `pnpm --filter <name> dev` and `pnpm --filter <name> run deploy`.
  - Present OpenImmi and Glovebox with live URLs taken from deploy output (`docs/progress.md`). Add sections for the privacy model, supported browsers, running locally, deploying and the MIT licence. Keep the existing OpenImmi run, build, deploy and `--regenerate-media` instructions.
  - Add "How this was built": Claude drafted the planning input in `planning/`, Kiro produced the steering, specs, hooks and code, with links to `.kiro/` and `docs/kiro-usage-log.md`.
  - State that the products organise records and are not legal advice. Check that every non-live link resolves to a file in the repo.
  - _Requirements: 10.8, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10_

- [ ] 11. Wrap-up
  - [x] 11.1 Full suite, lint and foundation guard
    - Run `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build`. Give multi-assert property tests an explicit timeout where needed (for example 300 s). Run the foundation guard (`packages/skeleton-key/test/foundation.test.ts`) and confirm the kit diff of this spec is limited to the flag change and generic re-exports.
    - Fix failures. For any property failure, record the shrunk counterexample, decide whether the code or the property is wrong, fix it and log it under "PBT findings". Do not weaken a property without saying why.
    - _Requirements: 13.1, 13.2, 13.6, 4.2_

  - [x] 11.2 Run the privacy-auditor on the spec diff
    - Invoke the `privacy-auditor` agent on the diff of this spec (`git diff` since the spec's first commit). Check `package.json` and `pnpm-lock.yaml` for added dependencies (only root `tsx` is allowed), both `_headers` files for a loosened CSP, and the new code for network calls and logging of names, paths or metadata.
    - Fix every violation and log the result in the usage log.
    - _Requirements: 13.8, 13.9_

  - [x] 11.3 Update steering, progress and the usage log
    - Update `.kiro/steering/tech.md` and `structure.md` for the new conventions: root `scripts/` layout, `create-app` and `foundation:stats` commands, `apps/glovebox`, `templates/starter`, the Glovebox deploy command, the new property names (`app-P66`, `app-P67`), the async `flagsForCountries` and `projectFlags`.
    - Append a dated entry to `docs/kiro-usage-log.md`: Kiro features used, outputs, the deviations from planning with reasons, PBT findings, bundle sizes before and after, and surprises. Update `docs/progress.md` (spec complete, next step: the final phase in §7 of the runbook).
    - _Requirements: 7.6, 13.9_

  - [-] 11.4 Push
    - Commit any remaining changes as `glovebox-app-and-starter: 11.4 wrap-up`. Push to the remote. Never force-push. If authentication fails, stop and ask the human.
    - _Requirements: 6.8_

## Notes

- Property tests (2.2, 2.3, 4.2, 4.3, 4.4, 6.3, 7.2) are required and are not marked optional.
- Requirement 5.3 and 5.6 (app-P61) are covered by Properties 1 and 2 in one test file, as in the OpenImmi precedent.
- Requirement 9.12 to 9.14 are covered by one integration test (6.4), because spawning a build per generated input is too costly for a property.
- Task 9.1 and task 11.4 need the human only for `wrangler login` or a git authentication failure.
- Tasks in the same wave are independent. A task never edits a file that another task in its wave edits.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.2", "2.3"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4.1", "7.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4", "4.5", "7.2"] },
    { "id": 5, "tasks": ["4.6", "4.7", "6.1"] },
    { "id": 6, "tasks": ["4.8", "6.2"] },
    { "id": 7, "tasks": ["5"] },
    { "id": 8, "tasks": ["6.3", "6.4", "8.1"] },
    { "id": 9, "tasks": ["8.2"] },
    { "id": 10, "tasks": ["9.1"] },
    { "id": 11, "tasks": ["10"] },
    { "id": 12, "tasks": ["11.1"] },
    { "id": 13, "tasks": ["11.2"] },
    { "id": 14, "tasks": ["11.3"] },
    { "id": 15, "tasks": ["11.4"] }
  ]
}
```
