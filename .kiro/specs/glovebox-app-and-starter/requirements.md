# Requirements Document

## Introduction

This spec delivers the second app and the proof that Skeleton Key is a template (architecture §5a, D-10, D-15 to D-17). It covers six things:

1. **Glovebox** (`apps/glovebox`): renewals for a car and a home, built only from an `AppConfig`, a theme, locales and a demo vault.
2. **Shared app tooling** in root `scripts/`: the demo-vault generator, header writer, PWA options and deploy guard, moved out of `apps/openimmi/scripts` so that a second app does not copy about 700 lines.
3. **`templates/starter`** and **`pnpm create-app <name>`**: a minimal third app and the command that copies it.
4. **`pnpm foundation:stats`**: line counts of the kit against each app.
5. **`docs/foundation.md`**: public API, AppConfig reference, extension points.
6. **The root `README.md`**, rewritten to lead with the foundation.

Glovebox adds no kit code (foundation steering). One kit fix is in scope because it affects every assets-only app: flag icons are bundled even when `news` is `null` (planning pass item 5). Glovebox content carries no official quotes or links, because `boundaries.md` authorises only verified GOV.UK pet-travel facts. Properties for this spec are named `app-P<n>` for app tests and `ui-P<n>` for kit tests; P-numbers continue the conventions in `tech.md` and are fixed in the design.

## Glossary

- **Kit**: the package `@skeleton-key/kit` in `packages/skeleton-key`.
- **Glovebox**: the app in `apps/glovebox` (package name `glovebox`, `dataDir` `_glovebox`).
- **Starter**: the minimal app in `templates/starter`.
- **Create_App**: the command `pnpm create-app <name>`, implemented in `scripts/create-app.ts`.
- **Foundation_Stats**: the command `pnpm foundation:stats`, implemented in `scripts/foundation-stats.ts`.
- **Shared_Scripts**: the generic app tooling in root `scripts/`: `scripts/demo-vault/` (generator, lock logic, CLI runner), `scripts/write-headers.ts`, `scripts/pwa-options.ts` and `scripts/check-deploy.ts`.
- **Demo_Generator**: `generateDemoVault` and its CLI runner in `scripts/demo-vault/`, parameterised by `{ config, template, outDir }`.
- **Demo_Template**: an app's `scripts/demo-template.ts`: members, documents, files and dates with day offsets relative to today.
- **Deploy_Guard**: `scripts/check-deploy.ts`, run first by an app's `deploy` script.
- **Foundation_Guard**: `packages/skeleton-key/test/foundation.test.ts`, which checks `foundation.denylist.json` and import rules.
- **Specimen_Watermark**: the text "SPECIMEN, NOT A REAL DOCUMENT" on every demo file.
- **Line_Count**: the number of non-blank lines in a file.
- **Foundation_Doc**: `docs/foundation.md`.
- **Root_README**: `/README.md`.
- **Flag_Loader**: the kit code in `src/ui/primitives/flag-icon.ts` that resolves country flags for the news banner and picker.

## Requirements

### Requirement 1: Glovebox AppConfig

**User Story:** As a maintainer, I want Glovebox defined as one validated AppConfig, so that the same kit UI serves a car and a home with no new kit code.

#### Acceptance Criteria

1. THE Glovebox SHALL define `glovebox` as its `AppConfig.id`, `_glovebox` as `dataDir` and `null` as `news`.
2. THE Glovebox SHALL define the member types `vehicle` (fields: registration, make and model) and `property` (field: address label), each with a `label`, `plural` and `icon`.
3. THE Glovebox SHALL define categories for MOT, insurance, road tax, servicing, warranties, boiler and gas safety, and tenancy or mortgage papers, each with `folderAliases` and an `uploadFolder`.
4. THE Glovebox SHALL restrict each category to the member types it applies to through `memberTypes`, so that MOT, road tax and servicing are offered for `vehicle` only and boiler and gas safety and tenancy or mortgage papers for `property` only.
5. THE Glovebox SHALL define date kinds for MOT due, insurance renewal, road tax due, service due, warranty end and boiler service due, each with a `defaultLeadDays` and `recurringByDefault: true`.
6. THE Glovebox SHALL define one folder template whose folders each infer a defined category through core path inference.
7. THE Glovebox SHALL leave `officialNote`, `officialLink` and `officialStaleNote` undefined on every date kind and `officialLink` undefined on every folder template.
8. THE Glovebox SHALL set `theme` to `{}` and load colours only through `src/theme.css`.
9. WHEN `defineApp` is called with the Glovebox config, THE `defineApp` function SHALL return a validated config without throwing.
10. IF a copy of the Glovebox config has a duplicate id, an invalid `dataDir`, a category with an unknown member type or an unknown message key, THEN `defineApp` SHALL return the core error codes `DUPLICATE_ID`, `INVALID_DATA_DIR`, `UNKNOWN_MEMBER_TYPE` or `INVALID_CONFIG`, respectively.
11. THE Glovebox SHALL keep every domain word (for example MOT, insurance, boiler, tenancy) in `src/config.ts` and the locale files only.

### Requirement 2: Glovebox entry point and locales

**User Story:** As a Ukrainian-speaking or English-speaking owner, I want Glovebox in English and Ukrainian, so that the interface matches my language.

#### Acceptance Criteria

1. THE Glovebox `src/main.tsx` SHALL have fewer than 20 lines, render `SkeletonKeyApp` with the Glovebox config and import only from `@skeleton-key/kit` public entry points and its own files.
2. THE Glovebox SHALL provide `src/locales/en.json` and `src/locales/uk.json` containing every message key referenced by its config.
3. FOR ALL keys in `en.json`, THE `uk.json` file SHALL contain the same key with a non-empty value and the same placeholder names, and plural groups SHALL define `one`, `few`, `many` and `other` in `uk.json` [app-P62].
4. IF a config-referenced key is missing from a locale, THEN the locale completeness test SHALL fail and name the key and the locale.
5. FOR ALL values in `en.json` and `uk.json`, THE boundary-phrase check SHALL report no "you must", "you need to" or eligibility wording [app-P63].
6. THE Glovebox SHALL not redefine `ui.disclaimer`, so that the kit footer renders "Glovebox organises your records. It is not legal advice and is not affiliated with any government." with the app name from config.
7. THE Glovebox SHALL import no module from `apps/openimmi` and no kit-internal path.

### Requirement 3: Glovebox theme

**User Story:** As a user switching between apps, I want Glovebox to look distinct, so that I can tell the two apps apart while the structure stays familiar.

#### Acceptance Criteria

1. THE Glovebox `src/theme.css` SHALL override design tokens only, in light, `prefers-color-scheme: dark` and `[data-theme]` blocks.
2. THE Glovebox theme SHALL use a cool slate page and a rust-orange accent that differ from the OpenImmi accent, asserted against literal colour values and not by reading another app's files.
3. FOR ALL token pairs in the kit contrast matrix and the Glovebox own pairs (accent on surface, accent contrast on accent), in light and dark, THE contrast ratio SHALL be at least 4.5:1 [app-P64].
4. IF a pair falls below 4.5:1, THEN the test failure message SHALL name the scheme, both tokens, both colours and the ratio.
5. THE Glovebox theme test SHALL import `matrixFromTokens`, `contrastRatio` and `DESIGN_TOKEN_NAMES` from `@skeleton-key/kit/ui` and SHALL contain no copy of kit contrast code and no read of kit source text.
6. THE Glovebox theme SHALL contain no `@import`, remote `url()` or font declaration.

### Requirement 4: Shared app tooling

**User Story:** As a maintainer, I want the generic build tooling in one place, so that every app is a config plus data and not a copy of scripts.

#### Acceptance Criteria

1. THE Shared_Scripts SHALL provide `generateDemoVault({ config, template, outDir })`, `write-headers`, `makePwaOptions({ name, shortName, themeColor, backgroundColor })` and a deploy check, and `apps/openimmi` SHALL consume them with thin wrappers.
2. WHEN `apps/openimmi` tests run after the move, THE existing OpenImmi script tests and properties (app-P61 and the generator, lock, headers, PWA and deploy tests) SHALL pass unchanged in meaning.
3. THE Demo_Generator SHALL read the data folder name from `config.dataDir` and SHALL contain no `_openimmi` or `_glovebox` literal.
4. THE `DemoTemplate` member `type` SHALL accept any member type id declared in the supplied config.
5. IF a Demo_Template references a member type, category or date kind that the config does not declare, THEN THE Demo_Generator SHALL return `INVALID_TEMPLATE` with a JSON pointer and no value.
6. WHEN the Deploy_Guard runs, THE Deploy_Guard SHALL exit with `WRANGLER_NOT_LOGGED_IN` if `wrangler whoami` fails.
7. WHERE the app's `wrangler.jsonc` declares a `NEWS` KV binding, THE Deploy_Guard SHALL exit with `KV_NAMESPACE_MISSING` if the id is the placeholder, empty or absent.
8. WHERE the app's `wrangler.jsonc` declares no `NEWS` binding, THE Deploy_Guard SHALL skip the KV check and succeed when logged in.
9. THE `write-headers` script SHALL generate `public/_headers` from the harness `buildCsp()` and `STYLE_HASH`, SHALL run `check-style-hash` first, and SHALL exit with `STYLE_HASH_MISMATCH` when the pinned hash differs from the installed stylesheet.
10. THE Shared_Scripts SHALL use explicit `.ts` extensions in imports reached from a `vite.config.ts`.
11. THE Foundation_Doc SHALL state that an extracted app needs the Shared_Scripts.

### Requirement 5: Glovebox demo vault

**User Story:** As a judge, I want a realistic fictional car-and-flat demo, so that I can see the dashboard fill with overdue, due-soon and upcoming items in 30 seconds.

#### Acceptance Criteria

1. THE Glovebox Demo_Template SHALL define one `vehicle` member, one `property` member, and documents covering at least five categories, using PDF, PNG and EML files only.
2. THE Demo_Generator SHALL write `public/demo-vault/manifest.json` and `public/demo-vault/_glovebox/vault.json` on every build, with all dates computed from today plus the template's day offsets.
3. FOR ALL today values from 2024 to 2030 and offsets from -400 to 400 days, THE generated vault SHALL parse through `parseVault`, produce no `validateAgainstConfig` warnings, and contain the statuses overdue, due-soon, upcoming and done [app-P61].
4. THE Glovebox demo vault SHALL contain at least one date with an annual recurrence.
5. FOR ALL generated media files, THE file SHALL contain the Specimen_Watermark, no national emblem and no replica of a real document design.
6. THE Glovebox demo vault SHALL list every file, including `_glovebox/vault.json`, in `manifest.json`, and every manifest entry SHALL exist on disk [app-P61].
7. THE Glovebox demo generation SHALL not call `heif-enc` and SHALL not need a HEIC media lock.
8. IF the media lock is missing or stale, THEN the generator CLI SHALL print `MEDIA_LOCK_MISSING` or `MEDIA_LOCK_STALE` and write nothing.
9. WHEN the Glovebox build runs, THE build SHALL write only codes and counts to its output.
10. WHEN Glovebox opens its demo vault in the jsdom smoke test, THE dashboard SHALL show the overdue, due-soon and upcoming counts and no raw message key in `en` or `uk`.
11. WHEN the Glovebox demo is open, THE add-documents flow SHALL copy files into memory and never delete or overwrite one.

### Requirement 6: Glovebox headers, PWA, wrangler and deploy

**User Story:** As an owner, I want Glovebox deployed as its own assets-only Worker with the same privacy guarantees, so that the privacy claim holds for both apps.

#### Acceptance Criteria

1. THE Glovebox `public/_headers` SHALL carry the architecture §2 CSP with `connect-src 'self'`, one pinned `style-src-elem` hash, `Referrer-Policy: no-referrer`, the Permissions-Policy and `X-Content-Type-Options: nosniff`.
2. THE Glovebox `build` script SHALL run `check-style-hash`, `write-headers`, the demo-vault write and `vite build`, in that order.
3. THE Glovebox `wrangler.jsonc` SHALL set `name` to `glovebox`, `assets.directory` to `./dist` and `not_found_handling` to `single-page-application`, and SHALL set `observability.enabled` to `false`.
4. THE Glovebox `wrangler.jsonc` SHALL declare no `main`, no `ASSETS` binding, no `run_worker_first`, no `kv_namespaces` and no `triggers`.
5. THE Glovebox PWA SHALL precache the shell, SHALL runtime-cache `/demo-vault/` and SHALL never cache `/api/*`.
6. THE Glovebox production bundle SHALL load no script, style or font from another origin.
7. WHEN the deploy script runs, THE Deploy_Guard SHALL run first, and a login failure SHALL stop the deploy with `WRANGLER_NOT_LOGGED_IN` and no upload.
8. WHEN `pnpm --filter glovebox run deploy` completes, THE live URL read from the wrangler output SHALL be recorded in `docs/progress.md` and the Root_README.
9. WHEN the live site is smoke-tested through the browser MCP, THE demo SHALL open within 30 seconds, THE privacy panel SHALL show "No requests to other sites", THE CSP SHALL be present, and no console message SHALL report a CSP violation.
10. WHEN the live site is compared with OpenImmi, THE computed accent colour SHALL differ.
11. IF the first requests after a deploy return 404, THEN the smoke test SHALL retry for 60 seconds before it reports failure.

### Requirement 7: Kit flag loading

**User Story:** As a user of an app without news, I want a smaller download, so that the app loads fast and ships no unused code.

#### Acceptance Criteria

1. WHILE the requested country code list is empty, THE Flag_Loader SHALL load no flag module.
2. WHEN the requested list is non-empty, THE Flag_Loader SHALL lazy-load flag code in a separate chunk and return the flags for the requested codes only.
3. FOR ALL code lists, THE `flagsForCountries` function SHALL return a pure projection of the requested codes and SHALL not throw [ui-P65].
4. FOR ALL strings, THE `FlagIcon` component SHALL render without throwing and SHALL make no network request [ui-P63, ui-P64].
5. WHEN a flag chunk fails to load, THE Flag_Loader SHALL render the country name as text and report the code `FLAG_LOAD_FAILED`.
6. THE Glovebox main chunk SHALL not include the flag-icon module, and the OpenImmi main chunk size SHALL be recorded before and after in the usage log.
7. THE kit change SHALL add no domain word and no app name, and the Foundation_Guard SHALL pass.

### Requirement 8: Starter template

**User Story:** As a developer, I want a minimal third app, so that I can start my own from a working example.

#### Acceptance Criteria

1. THE Starter SHALL be a workspace package with one member type, two categories, one date kind, one folder template, `news: null` and `theme: {}`.
2. THE Starter `src/main.tsx` SHALL have fewer than 20 lines.
3. THE Starter SHALL include a hand-written static demo vault with no dated items that age, and SHALL need no generator.
4. THE Starter SHALL contain no word from `foundation.denylist.json`.
5. THE Starter SHALL import only from `@skeleton-key/kit` public entry points.
6. THE Starter SHALL declare `@skeleton-key/kit` as `workspace:*`.
7. WHEN the Starter is built, THE `build` script SHALL succeed and write `dist/` with a CSP-valid `_headers`.
8. THE Vitest projects SHALL include `templates/*/{src,scripts}/**/*.test.ts(x)` so that Starter tests run from the repo root.

### Requirement 9: pnpm create-app

**User Story:** As a developer, I want one command to produce a working app, so that I can build a third app in ten minutes.

#### Acceptance Criteria

1. WHEN `pnpm create-app <name>` runs with a valid name, THE Create_App SHALL copy `templates/starter` to `apps/<name>` and rewrite the config `id`, display name, `dataDir`, package name, wrangler name, `index.html` title and PWA manifest names to the new name.
2. THE Create_App SHALL accept names that match `^[a-z][a-z0-9-]{1,30}$` only.
3. IF the name does not match, THEN THE Create_App SHALL exit non-zero with `INVALID_APP_NAME` and write nothing.
4. IF `apps/<name>` already exists, THEN THE Create_App SHALL exit non-zero with `APP_EXISTS` and leave every existing file unchanged.
5. IF `templates/starter` is missing or unreadable, THEN THE Create_App SHALL exit non-zero with `TEMPLATE_MISSING`.
6. IF a copy fails part way, THEN THE Create_App SHALL remove only the folder it created, exit non-zero with `COPY_FAILED` and print no path.
7. THE Create_App SHALL never modify, delete or overwrite a file outside the folder it creates.
8. FOR ALL valid names, THE Create_App rewrite SHALL be idempotent in effect: generating the same name into two empty locations SHALL yield byte-identical trees [app-P66].
9. FOR ALL valid names, THE generated `dataDir` SHALL be `_<name>` with hyphens kept and SHALL satisfy `defineApp` validation [app-P66].
10. THE Create_App SHALL print the codes and the next commands (`pnpm install`, `pnpm --filter <name> dev`) and no file contents.
11. THE Create_App SHALL run with `tsx`, added as a root devDependency (MIT, no network calls).
12. WHEN the create-app test generates an app into `apps/`, THE test SHALL run `pnpm install --offline` or the workspace link, `typecheck` and `build` for it, assert exit code 0, and delete only the folder it generated, even on failure.
13. THE create-app build test SHALL declare a timeout of at least 300 seconds.
14. WHEN a user clones the repo into an empty folder, runs `pnpm install` and `pnpm create-app demo-app`, THE generated app SHALL build without edits.

### Requirement 10: pnpm foundation:stats

**User Story:** As a judge, I want measured numbers for the kit versus each app, so that the 90 / 10 claim is evidence and not marketing.

#### Acceptance Criteria

1. WHEN `pnpm foundation:stats` runs, THE Foundation_Stats SHALL print one line in the form `Skeleton Key: <n> lines · <App>: <n> · <App>: <n>` listing the kit and every folder under `apps/`.
2. THE Foundation_Stats SHALL count Line_Count of the kit `src/**` and, for each app, of `src`, `worker`, `config` and `scripts`.
3. THE Foundation_Stats SHALL exclude tests (`*.test.ts`, `*.test.tsx`, `*.property.test.ts`), fixtures, locale JSON, `public/`, `dist/`, generated demo vaults and `node_modules`.
4. FOR ALL file sets, THE counter SHALL equal the sum of non-blank lines and SHALL be independent of file order and of line-ending style [app-P67].
5. IF `packages/skeleton-key/src` is missing, THEN THE Foundation_Stats SHALL exit non-zero with `KIT_NOT_FOUND`.
6. IF a listed file cannot be read, THEN THE Foundation_Stats SHALL exit non-zero with `READ_FAILED` and print no path.
7. THE Foundation_Stats SHALL be unit-tested on a temporary fixture folder.
8. WHEN the spec ends, THE Root_README SHALL show the measured line from a real run.

### Requirement 11: docs/foundation.md

**User Story:** As a developer building an app, I want the public API and the AppConfig fields documented, so that I do not need to read kit source.

#### Acceptance Criteria

1. THE Foundation_Doc SHALL document the public entry points `core`, `storage`, `platform`, `ui`, `i18n` and `news`, and the three app-level calls `defineApp`, `SkeletonKeyApp` and `createNewsWorker`.
2. THE Foundation_Doc SHALL contain an AppConfig reference with one entry per field, its type, whether it is required, and the error code `defineApp` returns when it is invalid.
3. THE Foundation_Doc SHALL list the extension points: member types, categories, date kinds, document fields, folder templates, theme tokens, locales, demo vault, news sources and the Worker.
4. THE Foundation_Doc SHALL state D-13, D-14, D-15 and D-17 in a few words each and name the guard that enforces each.
5. THE Foundation_Doc SHALL state the question "Is this generic?" as the test for where code belongs.
6. FOR ALL public exports pinned in `public-api.test.ts`, THE Foundation_Doc SHALL mention the export name, and a test SHALL fail with `DOC_EXPORT_MISSING` and the name when one is absent.
7. FOR ALL AppConfig field names in the core type, THE Foundation_Doc SHALL mention the field name, and a test SHALL fail with `DOC_FIELD_MISSING` and the name when one is absent.
8. THE Foundation_Doc SHALL link to the Create_App walkthrough and contain no domain claim about legal eligibility.

### Requirement 12: Root README

**User Story:** As a judge opening the repo, I want the README to open with the foundation, so that I see the template first and the apps as evidence.

#### Acceptance Criteria

1. THE Root_README SHALL open with what Skeleton Key is and the privacy promise in at most two paragraphs.
2. THE Root_README SHALL contain the shared-versus-app table from architecture §5a and the measured Foundation_Stats line.
3. THE Root_README SHALL contain "Build your own app in 10 minutes", using only `pnpm install`, `pnpm create-app <name>`, `pnpm --filter <name> dev` and `pnpm --filter <name> run deploy`.
4. THE Root_README SHALL present OpenImmi and Glovebox, each with its live URL read from the wrangler output.
5. THE Root_README SHALL contain sections for the privacy model, supported browsers, running locally, deploying, and the MIT licence.
6. THE Root_README SHALL contain a "How this was built" section stating that Claude drafted the planning input in `planning/` and Kiro produced the steering, specs, hooks and code, with links to `.kiro/` and `docs/kiro-usage-log.md`.
7. THE Root_README SHALL state that the products organise records and are not legal advice.
8. IF the README already has uncommitted edits when the rewrite starts, THEN the task SHALL commit or copy them first and SHALL not overwrite them.
9. THE Root_README SHALL contain no unverified URL: every live URL SHALL come from the deploy output and every other link SHALL resolve to a file in the repo.
10. THE Root_README SHALL retain the existing OpenImmi run, build, deploy and `--regenerate-media` instructions.

### Requirement 13: Foundation guards and boundaries

**User Story:** As a maintainer, I want the guards to cover the new code, so that a second app cannot erode the template.

#### Acceptance Criteria

1. WHEN the full suite runs, THE Foundation_Guard SHALL pass with `apps/glovebox`, `templates/starter` and `scripts/` present.
2. THE kit source diff of this spec SHALL be limited to the Requirement 7 flag change and generic re-exports, and the Glovebox and Starter packages SHALL add no kit file.
3. IF a Glovebox or Starter source file imports a kit-internal path or another app, THEN the ESLint `no-restricted-imports` rule SHALL report an error.
4. THE ESLint app rule SHALL cover `apps/*/src`, `apps/*/worker`, `apps/*/scripts` and `templates/*/src`, except the documented Shared_Scripts import of the kit harness.
5. THE denylist SHALL gain only unambiguous Glovebox words (`servicing`, `mileage`, `tyre`, `roadtax`) and SHALL not gain `property`, `flat` or `gas`.
6. IF the Foundation_Guard reports a denylist hit in the kit after the change, THEN the task SHALL fix the kit and SHALL not add the word to an allowlist.
7. THE apps' source SHALL contain no `fetch`, `XMLHttpRequest`, `sendBeacon` or `console.*` call, asserted by an AST guard test per app.
8. THE new dependencies SHALL be limited to `tsx` at the root, and `package.json` and `pnpm-lock.yaml` SHALL show no other additions that can make network calls.
9. WHEN the spec ends, THE privacy-auditor checklist SHALL be applied to the spec diff and the result SHALL be logged.

## Deviations from planning

1. **Shared tooling in root `scripts/`, not per app.** Architecture §8 lists only `create-app.ts` and `foundation-stats.ts` under `scripts/` and puts deploy scripts inside each app (D-17). Copying about 700 lines of generator into Glovebox would contradict "an app is a config". Impact: an extracted app needs the root scripts (documented in Requirement 4.11). The app folder keeps thin wrappers, its template and its config.
2. **Kit flag-loading fix in this spec.** Planning had no kit change in spec 5 ("Glovebox adds no kit code"). Glovebox adds none; the fix is generic and benefits every app without news (Requirement 7). Impact: one small kit change, recorded with before and after bundle sizes.
3. **Glovebox has no official notes or links.** Architecture §6 does not say, but `boundaries.md` permits official quotes only from verified sources. Impact: Glovebox date kinds are plain labels with lead times.
4. **Glovebox demo uses no HEIC.** Brief §6 does not require it for Glovebox. Impact: no `heif-enc` dependency and no media lock for HEIC.
5. **`tsx` at the root.** Needed to run `scripts/*.ts`. Already in the tree through `apps/openimmi`; MIT, no network calls.
6. **Deploy guard is shared and KV-aware.** OpenImmi's guard fails every assets-only app with `KV_NAMESPACE_MISSING`; the shared guard checks KV only when a `NEWS` binding exists.
7. **Stats exclude tests and locale JSON.** Architecture §5a gives "4,800 lines · 420 · 260" as an example without a counting rule. The rule here is non-blank source lines, tests and data excluded, so the ratio reflects code an app author writes.
8. **Property numbering.** New properties are `app-P66` (create-app rewrite) and `app-P67` (line counter); app-P61 to app-P64 are reused for Glovebox's own generator, locale, boundary and theme tests. The design confirms the final numbers.
9. **Two-app deploy order.** The progress file records different `workers.dev` subdomains in different places; live URLs come only from deploy output (Requirement 12.9).
