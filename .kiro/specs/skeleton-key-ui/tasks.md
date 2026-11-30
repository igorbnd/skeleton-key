# Implementation Plan: skeleton-key-ui

## Overview

Implementation language is TypeScript (strict, `noUncheckedIndexedAccess`), as fixed by the design. The order is: scaffold and dependencies, i18n engine, pure helpers, pure selectors with their properties, a checkpoint, then the React shell, the screens (one group at a time), add-documents, the preview pipeline, and HEIC last. HEIC is the first cut if the schedule slips (Deviation 10).

Conventions for every task:
- Pure logic lives in React-free `.ts` files with tests. Components are thin and covered by DOM smoke tests (Requirement 27.4).
- Every string goes through `t()`. Each task that adds UI text adds the keys to both `en.json` and `uk.json` in the same task, and keeps the completeness test green.
- Property tests are named `ui-P<n> <module>: <property>`, one file per property under `packages/skeleton-key/test/`, `numRuns` from `FC_NUM_RUNS`. Property tests are never optional. If one fails, record the shrunk counterexample, decide whether code or property is wrong, fix it, and log it under "PBT findings" in `docs/kiro-usage-log.md`. Never weaken a property without saying why.
- Every screen task ends with the visual loop (Requirement 25.4): screenshot each changed screen in light and dark through the browser MCP against the dev harness, fix deviations from `design.md`, and fix any CSP violation in the UI, never in the CSP.
- Commit per task as `skeleton-key-ui: <task number> <summary>`. Update `docs/progress.md` after each task.

## Tasks

- [x] 1. Scaffold, dependencies and shared test support
  - [x] 1.1 Add dependencies, entry points and tooling config
    - Add runtime and dev dependencies from the design's "Dependencies and Licences" table at the recorded versions. Re-inspect each for network calls and licence before adding, and record any change in the design. Include `libheif-js` only in task 17.4.
    - Add `./ui` and `./i18n` to `packages/skeleton-key/package.json` `exports`. Create empty `src/ui/index.ts` and `src/i18n/index.ts`.
    - Enable JSX in tsconfig, add a jsdom Vitest environment for `*.test.tsx`, and add Tailwind v4 via `@tailwindcss/vite`.
    - Extend ESLint: allow the two new public paths in `no-restricted-imports`, add `jsx-a11y` and `react-hooks`, and add `no-restricted-syntax` for `Date.now()` and `new Date()` without arguments under `src/ui/**` (override for `clock.ts`).
    - Create `THIRD_PARTY_LICENSES.md` with the font and icon set entries.
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.8, 3.6, 26.1, 26.2, 26.3, 26.5, 26.6, 26.7_
  - [x] 1.2 Add the shared error-code exports
    - Add `STORAGE_ERROR_CODES` and `SESSION_ERROR_CODES` const arrays to `storage/errors.ts`, exported from the storage index. Do not change behaviour.
    - Create `src/ui/errors.ts` with `UiErrorCode` and `UI_ERROR_CODES`.
    - Confirm the existing 451 tests still pass.
    - _Requirements: 2.11, 2.12, 27.7_
  - [x] 1.3 Add shared fixtures and arbitraries
    - In `test/arbitraries.ts` add `fixtureAppConfig` (two variants: two member types, and one member type with `news: null`) and `arbVaultWithConfig` (a vault whose members, categories and kinds all exist in the paired config). Use neutral words only.
    - Reuse `isoDate` and the existing vault arbitraries.
    - _Requirements: 1.7, 24.5, 27.1, 27.2_
  - [x] 1.4 Create the dev harness skeleton with the architecture CSP
    - Create `packages/skeleton-key/harness/` (index.html, main.tsx, vite config, tsconfig) with a neutral fixture config and a seeded `MemoryAdapter`. Include dates in every status, a two-file document, a missing file, an unreviewed document, and documents with and without expiry.
    - Add a Vite middleware that serves the architecture §2 CSP, with the `style-src-elem` hash exception from Deviation 1 once the hash is known. Add `scripts/check-style-hash.ts` that fails when the installed `react-remove-scroll` stylesheet text changes.
    - Keep the harness out of `exports` and `files`, with no `build` script.
    - _Requirements: 23.9, 23.10, 25.1, 25.2, 25.3, 25.5_

- [x] 2. i18n engine and catalogues
  - [x] 2.1 Implement the i18n engine
    - In `src/i18n/`: `types.ts`, `interpolate`, `pluralCategory` (with the `Math.trunc(Math.abs(n))` guard), `buildCatalogue` (merge, English fallback, `onMissingKey`), `resolveLocale`, and `index.ts`. No React import.
    - Derive `MessageKey` from `en.json`.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.15_
  - [x] 2.2 Write property test for plural selection
    - **Property 46: Plural category selection is total, deterministic and always resolvable**
    - File `test/i18n.plural.property.test.ts`. Cover `en` and `uk`.
    - **Validates: Requirements 2.6, 2.9**
  - [x] 2.3 Write property test for interpolation
    - **Property 47: Placeholder interpolation replaces every supplied placeholder exactly once and never re-scans**
    - File `test/i18n.interpolate.property.test.ts`. Include values that contain braces.
    - **Validates: Requirements 2.7, 2.8**
  - [x] 2.4 Create the kit catalogues and the completeness test
    - Create `src/i18n/locales/en.json` and `uk.json` (flattened plural sub-keys for `uk`: one, few, many, other) with the generic shell strings, the disclaimer (`ui.disclaimer` with the app name placeholder), `storage.error.<CODE>`, `platform.mode.<REASON>`, `ui.error.<CODE>`, `ui.notFound.title`, `ui.officialNote.check`, `ui.ics.genericTitle`, and every `ui.session.*` reason key that `toSessionViewState` can return.
    - Add `test/i18n.completeness.test.ts`: every `en` key exists in `uk`, placeholder names match, every `t()` and `tPlural()` call site resolves, and every error code and mode reason has a key in both files.
    - Use neutral words and no "you must" or eligibility phrasing. Ukrainian text is natural and marked for review by the i18n-sync hook.
    - _Requirements: 2.1, 2.10, 2.11, 2.12, 2.13, 5.11, 21.3, 21.5_

- [x] 3. Pure helpers: clock, formatting, masking, routing, theme, icons
  - [x] 3.1 Implement the clock and date formatting
    - `src/ui/clock.ts` (the only place that reads the system clock) and `src/ui/format/date.ts` (`formatIsoDate` on UTC parts with `timeZone: 'UTC'`, `formatRelativeDays` with plural keys).
    - Add the `ui.relative.days.*` keys to both catalogues.
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6_
  - [x] 3.2 Write property test for date formatting
    - **Property 55: Date formatting preserves the calendar day across locales**
    - File `test/ui.date-format.property.test.ts`. Years 1900 to 2100, `en` and `uk`, read back with `formatToParts`.
    - **Validates: Requirements 3.2**
  - [x] 3.3 Implement number masking
    - `src/ui/format/mask.ts` with `maskNumber`: keep the last two code points, replace the rest with `•`, replace everything for two or fewer.
    - _Requirements: 11.4, 11.5_
  - [x] 3.4 Write property test for masking
    - **Property 45: Masking keeps length and reveals at most the last two code points**
    - File `test/ui.mask.property.test.ts`. Include astral and combining characters.
    - **Validates: Requirements 11.4, 11.5**
  - [x] 3.5 Implement the hash route codec
    - `src/ui/app/route.ts`: `Route`, `LibraryFilterState`, `TimelineFilterState`, `parseHash`, `serializeHash`. Total by construction, with `not-found` as the default arm.
    - _Requirements: 5.2, 5.3, 5.4, 10.8_
  - [x] 3.6 Write property test for the route codec
    - **Property 56: Hash route codec round-trips and is total**
    - File `test/ui.route.property.test.ts`. Include arbitrary strings and filter states.
    - **Validates: Requirements 5.3, 5.4, 10.8**
  - [x] 3.7 Implement design tokens, theme application and contrast helpers
    - `src/ui/tokens.css` and `tokens.dark.css` (light, system dark, and `[data-theme]` override), following `design.md`: Source Sans 3 Variable with Cyrillic, Lucide, one accent, status pairs, reduced-motion rules, and the `html[data-modal-open]` scroll-lock rule.
    - `src/ui/theme/index.ts`: `DESIGN_TOKEN_NAMES`, `applyTheme` via CSSOM `setProperty` only, with unknown names ignored and reported through a callback as `INVALID_THEME_TOKEN`.
    - `src/ui/theme/contrast.ts` with `relativeLuminance`, `contrastRatio` and the `STATUS_TOKEN_PAIRS` table copied literally from the CSS.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.8, 4.9, 4.10, 23.10_
  - [x] 3.8 Write property test for status contrast
    - **Property 54: Every status token pair meets AA contrast in both schemes**
    - File `test/ui.contrast.property.test.ts`. Use `fc.constantFrom(...STATUS_TOKEN_PAIRS)` over the 8 pairs (Deviation 5).
    - **Validates: Requirements 4.7**
  - [x] 3.9 Implement the icon registry
    - `src/ui/icons.ts`: `resolveIcon(name)` over a closed set of Lucide components, with a generic fallback. No `dangerouslySetInnerHTML`.
    - _Requirements: 24.7, 23.6, 4.3_

- [x] 4. Pure selectors and validators
  - [x] 4.1 Implement the dashboard model
    - `src/ui/screens/dashboard/model.ts`: `buildDashboardModel` from `deriveDates`, `resolveLeadDays`, `statusOf`, `sortDates`, `upcoming`, `documentStatus`.
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 9.6_
  - [x] 4.2 Write property test for the dashboard model
    - **Property 41: Dashboard counts and next-list are consistent with derived dates**
    - File `test/ui.dashboard.property.test.ts`, using `arbVaultWithConfig`.
    - **Validates: Requirements 9.2, 9.3, 9.5, 9.6**
  - [x] 4.3 Implement the timeline model
    - `src/ui/screens/timeline/model.ts`: `buildTimelineModel` with the member filter, done filter, and the past versus today-and-later partition.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.6_
  - [x] 4.4 Write property test for the timeline model
    - **Property 42: Timeline partitions and orders every date exactly once**
    - File `test/ui.timeline.property.test.ts`.
    - **Validates: Requirements 16.2, 16.3, 16.4, 16.6**
  - [x] 4.5 Implement the library model
    - `src/ui/screens/library/model.ts`: `buildLibraryModel` using core `filterDocuments` and a single-pass category grouping.
    - _Requirements: 10.1, 10.2, 10.3_
  - [x] 4.6 Write property test for the library model
    - **Property 49: Library model partitions the filtered list and never shows an excluded document**
    - File `test/ui.library.property.test.ts`.
    - **Validates: Requirements 10.2, 10.3**
  - [x] 4.7 Implement the session view-state mapper
    - `src/ui/app/session-view-state.ts`: total `toSessionViewState(permission, mode, capabilities, errorCode)`. `reconnect` and `create-folders` actions follow the capability flags only.
    - Reads the catalogue keys from task 2.4. If a key is missing, add it to both locales in a follow-up commit.
    - _Requirements: 8.1, 8.2, 8.3_
  - [x] 4.8 Write property test for the session view-state mapper
    - **Property 48: Session view-state is total, and its reason key and actions follow the rules**
    - File `test/ui.session-view-state.property.test.ts`. Enumerate all storage, session and UI codes.
    - **Validates: Requirements 8.1, 8.2, 8.3**
  - [x] 4.9 Implement category intersection and the add plan
    - `src/ui/forms/category-intersection.ts` (`categoriesForSelection`) and `src/ui/forms/add-plan.ts` (`buildAddPlan` with the fixed validation order and error codes).
    - _Requirements: 11.2, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11_
  - [x] 4.10 Write property tests for category intersection and the add plan
    - **Property 50: Category offering is the intersection across selected member types, and the add plan is consistent with it**
    - Files `test/ui.category-intersection.property.test.ts` and `test/ui.add-plan.property.test.ts`.
    - **Validates: Requirements 11.2, 15.6, 15.7, 15.9**
  - [x] 4.11 Implement mark-done
    - `src/ui/forms/mark-done.ts`: non-recurring flips `done`; recurring advances through core `nextOccurrence`, keeps the id, and resets `done` to false.
    - _Requirements: 17.8, 17.9, 17.10, 17.11_
  - [x] 4.12 Write property test for mark-done
    - **Property 51: Marking a date done only ever advances a recurring date or flips done**
    - File `test/ui.mark-done.property.test.ts`. Include failing recurrence rules.
    - **Validates: Requirements 17.9, 17.10, 17.11**
  - [x] 4.13 Implement member removal
    - `src/ui/forms/member-removal.ts`: `removeMember` returns `MEMBER_IN_USE` with counts and the vault untouched when anything names the member.
    - _Requirements: 18.5, 18.6, 18.7_
  - [x] 4.14 Write property test for member removal
    - **Property 52: Member removal is all-or-nothing and leaves no dangling reference**
    - File `test/ui.member-removal.property.test.ts`. Check the result re-parses.
    - **Validates: Requirements 18.6**
  - [x] 4.15 Implement the export and import helpers
    - `src/ui/forms/vault-io.ts`: the export text (`serializeVault`) and the import path (`parseVault`, `WRONG_APP` check, summary counts). Pure, returning `Result`.
    - _Requirements: 19.8, 19.9, 19.10, 19.11, 19.12_
  - [x] 4.16 Write property test for export and import
    - **Property 53: Export then import round-trips, and import never throws**
    - File `test/ui.export-import.property.test.ts`.
    - **Validates: Requirements 19.10, 19.11**
  - [x] 4.17 Implement the network monitor in platform
    - `src/platform/network-monitor.ts`: `observeNetwork` (returns null when unsupported), `ResourceEntryLike`, `groupByOrigin`. Export from the platform index. Read only the URL origin and `initiatorType`.
    - _Requirements: 1.6, 20.3, 20.4, 20.11_
  - [x] 4.18 Write property test for origin grouping
    - **Property 43: Network-monitor grouping accounts for every parsable entry exactly once**
    - File `test/platform.network-monitor.property.test.ts`. Add `arbResourceEntries` to `test/arbitraries.ts`, including malformed strings.
    - **Validates: Requirements 20.5, 20.6, 20.7**

- [x] 5. Checkpoint: pure layer complete
  - Run the full suite (including the 451 existing tests), typecheck and lint. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 27.7_

- [x] 6. React shell and session provider
  - [x] 6.1 Implement the session provider
    - `src/ui/app/session-provider.tsx`: capability report, permission controller, handle store, adapters, `openSession`, `clock`, `nextId`. Picker and `requestPermission` only inside event handlers with `userGesture: true`. Load queries permission and never requests it. Persist once after first open. Demo via `MemoryAdapter.fromManifest`. Forget, `ABORTED` handling, and forwarding of `PERMISSION_*` to the reducer without discarding the session.
    - Branch on capability flags and mode only. No `console` calls.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13, 23.8_
  - [x] 6.2 Implement SkeletonKeyApp, the shell and shared primitives
    - `SkeletonKeyApp`, `I18nProvider`, `Shell` (skip link, header with `AppConfig.name`, nav with `aria-current`, main heading focus on route change, `not-found` view, protected-route redirect), `useHashRoute`, `DisclaimerFooter`, `html[lang]` updates, live regions (`status` and `alert`), a `Modal` primitive over Radix with the `data-modal-open` scroll-lock, and token and theme application at the root.
    - Wire `src/ui/index.ts` exports. Add the shell keys to both catalogues.
    - Visual loop: shell in light and dark in the harness.
    - _Requirements: 1.1, 4.5, 4.6, 5.1, 5.2, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 22.1, 22.2, 22.3, 22.5, 22.6, 22.8, 22.9, 22.10, 23.6, 23.7_
  - [x] 6.3 Add the DOM test setup and shell smoke tests
    - Test helper that mounts `SkeletonKeyApp` with `MemoryAdapter.fromFiles` fixtures, an injected `fetch`, injected clock and id source, and no network.
    - Smoke tests: Welcome renders with the footer, each route redirects or renders without throwing, `not-found` renders, and the nav marks the current page.
    - _Requirements: 5.5, 5.10, 27.4, 27.5, 27.6_

- [ ] 7. Welcome screen and session states
  - [x] 7.1 Implement the Welcome screen
    - Privacy promise, mode and reason, "Open folder" and "Try the demo", read-only and demo-only explanations, blocked-context message, remembered folder name with "Reconnect", loading state for the demo, notice on manifest failure, and a News_Slot only when `AppConfig.news` is not null. No news request.
    - Add "Create recommended folders" in the Library empty state: shown only with `createFolders`, confirmation with the template disclaimer, official link and "check the official guidance", then `createFolders` with `toRelPath` paths and code messages on failure.
    - Visual loop for Welcome.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 6.7_
  - [x] 7.2 Implement session state screens, banners and the conflict dialog
    - Render `toSessionViewState` for needs-permission, wrong-app, too-large, blocked-folder and invalid-vault. Demo and read-only banners, "Unsaved changes" indicator, save error banners with "Try again", `SESSION_CLOSED` return to Welcome, and `UNSUPPORTED` messages.
    - Conflict dialog with "Reload from disk" and "Keep mine as a copy", edits kept visible, and the dialog staying open on a storage code.
    - Visual loop for every state.
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 8.13, 8.14, 8.15, 8.16, 8.17, 8.18, 8.19, 8.20_
  - [x] 7.3 Add smoke tests for Welcome and session states
    - Demo opens and shows the banner. A failed manifest shows the message and keeps the actions. A `CONFLICT` result opens the dialog with both actions. A `PERMISSION_DENIED` save shows needs-permission and keeps the edit.
    - _Requirements: 6.6, 6.7, 8.12, 8.16, 27.4_

- [x] 8. Dashboard
  - [x] 8.1 Implement the Dashboard screen
    - Next five dates, counts, per-member summary by type `plural` key, missing-expiry and missing-files warnings with plural messages, navigation to filtered Library or Timeline, empty, loading and error states, and the News_Slot when configured.
    - Visual loop.
    - _Requirements: 9.4, 9.5, 9.7, 9.8, 9.9, 9.10, 9.11, 22.7_
  - [x] 8.2 Add Dashboard smoke tests
    - Renders counts for the fixture, empty states, and warning links write the expected hash.
    - _Requirements: 9.7, 9.8, 9.9, 27.4_

- [x] 9. Library
  - [x] 9.1 Implement the Library tree, list, search and filters
    - Tree and list with the roles of a tree and a listbox, arrow-key navigation, search with the metadata-only note, filters by member, category and expiry status, hash-encoded filters, document rows with status as text and icon, "Unreviewed" count and filter, empty states and "Clear filters". No file reads to render the list.
    - Visual loop.
    - _Requirements: 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.13, 10.14, 22.7_
  - [x] 9.2 Implement the document detail panel and form
    - Fields, `documentFields`, masked number with "Show" that resets on selection change, category picker via `categoriesForSelection`, validation (`TITLE_REQUIRED`, `INVALID_DATE`), per-file label and status, mark reviewed, pending state, and a save through `session.save`. Nothing written to console, title or hash.
    - Visual loop.
    - _Requirements: 11.1, 11.2, 11.3, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 11.12, 11.13_
  - [x] 9.3 Implement merge and split
    - Multi-select, "Merge into one document" with target choice and confirmation text, "Split off this file" disabled for single-file documents with a reason, core code messages, one save per action, selection of the result, and a polite live-region announcement.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_
  - [x] 9.4 Add Library smoke tests
    - Search and filter update the list, an edit changes the derived expiry date shown elsewhere, masking and reveal, merge and split keep the file path multiset.
    - _Requirements: 10.7, 11.4, 11.9, 12.5, 27.4_

- [x] 10. Timeline and key dates
  - [x] 10.1 Implement the Timeline screen
    - Two groups, member filter, "Show done" toggle off by default, item rows with status text and icon and member names, official note with link and the "check the official guidance" phrase, link to the document for `exp:<docId>`, and empty state with "Add a date".
    - Visual loop.
    - _Requirements: 16.5, 16.7, 16.8, 16.9, 21.1, 21.2, 21.7, 22.7_
  - [x] 10.2 Implement the date form and mark-done wiring
    - Kinds allowed for the selected members' types, default lead days, optional recurrence (pre-filled for `recurringByDefault`), validation (`TITLE_REQUIRED`, `INVALID_DATE`, `INVALID_RECURRENCE`, `NO_MEMBER_SELECTED`), read-only derived expiry entries with an edit-document link, official note quote, and follow-up reminders only as user-confirmed suggestions labelled as not a deadline. Mark-done uses `markDone` and saves.
    - Visual loop.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.12, 17.13, 17.14, 21.4_
  - [x] 10.3 Add Timeline and date form smoke tests
    - Past and later grouping renders, a recurring date advances on done, validation errors show their codes' messages.
    - _Requirements: 16.4, 17.4, 17.9, 27.4_

- [ ] 11. Members
  - [x] 11.1 Implement the Members screen and form
    - Groups by member type `plural` key, colour plus icon and text, form with field kinds and options from `FieldDef`, `MEMBER_NAME_REQUIRED`, ids from `nextId`, removal via `removeMember` with the `MEMBER_IN_USE` counts and "Edit those items" links, and empty state.
    - Visual loop.
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.7, 18.8, 18.9_
  - [x] 11.2 Add Members smoke tests
    - Create a member, refuse an empty name, refuse removal of a member in use with counts shown.
    - _Requirements: 18.3, 18.7, 27.4_

- [ ] 12. Settings
  - [~] 12.1 Implement language, theme, lead times and calendar export
    - Language choice applied at once and stored in vault settings or preferences, `LOCALE_UNSUPPORTED` notice, colour scheme system, light or dark stored as a preference, lead time per date kind with `INVALID_LEAD_DAYS`, discreet titles toggle, "Export calendar" with scope choice, `toIcs` options from the design, warnings list, and `.ics` download. Explanations for demo and read-only persistence.
    - Visual loop.
    - _Requirements: 4.6, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.16, 2.15_
  - [~] 12.2 Implement vault export, import and forget
    - "Export vault data" download, import with confirmation naming counts, `INVALID_VAULT` with cause code, `WRONG_APP`, save through `session.save`, "Forget this folder" with confirmation that no file is deleted, and the news-country slot only when `AppConfig.news` is not null.
    - _Requirements: 19.8, 19.9, 19.11, 19.12, 19.13, 19.14, 19.15_
  - [~] 12.3 Add Settings smoke tests
    - Changing language re-renders in Ukrainian and sets `lang`. A bad lead time is refused. Importing garbage leaves the vault unchanged. The `.ics` download for a discreet vault contains no member name.
    - _Requirements: 5.6, 19.1, 19.3, 19.6, 19.11, 27.4_

- [ ] 13. Privacy panel
  - [~] 13.1 Implement the Privacy panel with the live monitor
    - Plain-language explanation using `AppConfig.dataDir`, host-metadata honesty, what the browser stores, origin groups with a "N requests to other sites" summary that is only claimed from the live result, same-origin grouping by `initiatorType`, update within one animation frame, polite announcement only when the other-site count changes, `NETWORK_MONITOR_UNSUPPORTED` state, "Forget this folder", and a disclosure slot when `AppConfig.news` is not null.
    - Visual loop.
    - _Requirements: 20.1, 20.2, 20.8, 20.9, 20.10, 20.11, 20.12, 20.13, 20.14_
  - [~] 13.2 Add Privacy panel smoke tests
    - With a stubbed `PerformanceObserver`, the panel shows 0 other-site requests, then a count when a foreign origin arrives. The unsupported state renders when the observer is absent.
    - _Requirements: 20.8, 20.9, 20.11, 27.4_

- [~] 14. Checkpoint: screens complete
  - Run the full suite, typecheck and lint, and review harness screenshots for every route in both schemes. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 25.4, 27.7_

- [ ] 15. Add documents
  - [~] 15.1 Implement the Drop_Zone, Add dialog and explanation
    - Drop zone and "Add documents" button only with `capabilities.addFiles`, otherwise the explanation. Dialog with members, category (intersection), title, mode, resolved destination folder, the copies-not-moves text, `buildAddPlan` errors, progress state, call to `session.addDocuments`, success selection and announcement, failure message that says copied files remain as "Unreviewed", and a note when a file name changed. No delete, rename, move or overwrite action anywhere.
    - Visual loop.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13, 15.14, 15.15, 15.16, 15.17_
  - [~] 15.2 Add smoke tests for adding documents
    - In the demo, adding two files as one document creates one document with two files in memory. A read-only fixture shows the explanation and no drop zone. A forced `addDocuments` failure shows the "Unreviewed" message.
    - _Requirements: 15.2, 15.7, 15.14, 15.16, 27.4_

- [ ] 16. Preview pipeline for PDF, image, text and other
  - [~] 16.1 Implement pure preview helpers
    - `src/ui/preview/`: `chooseStrategy(fileKind, heicNativeSupported)`, `truncateUtf8(bytes, max)` cutting on a UTF-8 boundary, and `clampPagerIndex`.
    - _Requirements: 13.1, 13.2, 13.5, 13.6, 13.8, 13.9_
  - [~] 16.2 Write property test for UTF-8 truncation
    - **Property 57: UTF-8 truncation never splits a code point**
    - File `test/ui.truncate.property.test.ts`, cap 1,048,576 bytes, arbitrary bytes and valid UTF-8 strings.
    - **Validates: Requirements 13.6**
  - [~] 16.3 Write property test for the pager
    - **Property 59: The pager index always stays in range and tracks a changing file count**
    - File `test/ui.pager.property.test.ts`. Add `arbPagerSequence` to `test/arbitraries.ts`.
    - **Validates: Requirements 13.8, 13.9**
  - [~] 16.4 Implement the preview components
    - PDF `iframe`, image `img`, text `pre` with truncation notice, "other" panel with icon and details, "Open / save a copy" download, pager with keyboard arrows, spinner with label, `NOT_FOUND` and other storage code states with "Try again". Create blob URLs only here, revoke on close, on page change and on session close, and write nothing to disk, IndexedDB, Cache API or storage. No network request.
    - Visual loop for each kind.
    - _Requirements: 13.3, 13.4, 13.5, 13.7, 13.8, 13.10, 13.11, 13.12, 13.13, 13.14, 13.15, 13.16, 13.17, 23.1_
  - [~] 16.5 Add preview smoke tests
    - With stubbed `URL.createObjectURL` and `revokeObjectURL`: each kind renders the right element, paging revokes the previous URL, closing revokes all, and a `NOT_FOUND` read shows the missing state.
    - _Requirements: 13.3, 13.4, 13.10, 13.11, 13.14, 27.4_

- [ ] 17. HEIC preview with a self-hosted decoder
  - [~] 17.1 Implement downscale and the preview cache
    - `src/ui/preview/heic.ts` (`downscale`) and `src/ui/preview/cache.ts` (`createPreviewCache` with Map-based LRU, capacity 20, single-owner revocation).
    - _Requirements: 14.4, 14.5, 14.6, 14.7, 14.8_
  - [~] 17.2 Write property test for downscale
    - **Property 58: Downscaling keeps aspect ratio, respects the cap, never enlarges, and never returns a zero dimension**
    - File `test/ui.downscale.property.test.ts`.
    - **Validates: Requirements 14.5**
  - [~] 17.3 Write property test for the preview cache
    - **Property 44: Preview cache stays bounded, tracks recency, and revokes exactly once**
    - File `test/ui.preview-cache.property.test.ts`, with an array-based reference LRU and a revoke log.
    - **Validates: Requirements 14.6, 14.7, 14.8**
  - [~] 17.4 Add the decoder, native check and HEIC rendering
    - Confirm `libheif-js` 1.23.5 and its LGPL-3.0 licence again, and re-run the greps for network calls, `eval` and `new Function`. If the licence is unclear, stop and ask the human.
    - Ship the unmodified bundle as a separate asset with its notice in `THIRD_PARTY_LICENSES.md`. Add the worker client (`createHeicWorkerDecoder`), the one-time native check with a bundled sample under 2 KiB, lazy loading on the first non-native HEIC preview, `HEIC_UNSUPPORTED` and `HEIC_DECODE_FAILED` states with "Open / save a copy" and worker termination, and cache use with revocation.
    - Check in the harness under the architecture CSP that the worker and WebAssembly run.
    - Visual loop.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.9, 14.10, 14.11, 14.12, 14.13, 14.14, 14.15, 26.3, 26.6_
  - [~] 17.5 Add HEIC smoke tests
    - With stubbed `Image` and a fake worker: native support skips the decoder, non-native loads it once, decode failure shows `HEIC_DECODE_FAILED`, missing Worker shows `HEIC_UNSUPPORTED`.
    - _Requirements: 14.2, 14.3, 14.9, 14.10, 27.4_

- [~] 18. Checkpoint: preview and add flows complete
  - Run the full suite, typecheck and lint. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 27.7_

- [ ] 19. Guards and cross-config checks
  - [~] 19.1 Extend the foundation and UI guards
    - Extend `foundation.test.ts` to scan `src/ui`, `src/i18n`, locale JSON values and `harness/` against `foundation.denylist.json`.
    - Add `ui-guard.test.ts`: no hard-coded user-facing string literals or JSX text (with an allow-list), no hard-coded colours outside token files, no `console.*` in `src/ui` and `src/i18n`, no `dangerouslySetInnerHTML`, no `_openimmi` or `_glovebox`, and no comparison of `AppConfig.id`, `name` or `dataDir` against literals.
    - Add `src/ui/boundary-phrases.ts` and a scan of catalogue values for "you must", "you need to", "you are eligible" and the Ukrainian counterparts, and for government host names.
    - _Requirements: 2.13, 4.9, 21.3, 21.5, 21.6, 23.4, 23.5, 23.6, 24.1, 24.2, 24.3, 24.4_
  - [~] 19.2 Add the two-config mount test
    - Mount `SkeletonKeyApp` with both fixture configs and assert that no text from one config appears with the other, the single-type config with `news: null` renders no news slot and makes no news request, and an unknown icon name falls back to the generic icon.
    - _Requirements: 7.7, 24.5, 24.6, 24.7_
  - [~] 19.3 Final visual and CSP pass over all routes
    - Through the browser MCP in the harness: every route in light and dark, with demo data, plus the conflict dialog, needs-permission, blocked, too-large and wrong-app screens. Check for CSP violations in the console and for 0 other-origin requests in the network list. Fix every deviation from `design.md` in the UI.
    - _Requirements: 4.7, 4.8, 22.2, 22.4, 23.1, 23.2, 23.9, 23.10, 25.4, 25.6_

- [ ] 20. Wrap-up
  - [~] 20.1 Run the full verification
    - Run the full suite with `FC_NUM_RUNS=1000`, `pnpm lint`, `pnpm typecheck` and `pnpm build`. Confirm the 451 existing tests and all 19 `ui-P` tests pass, and that the foundation and UI guards pass. Record any shrunk counterexamples under "PBT findings".
    - _Requirements: 27.1, 27.2, 27.3, 27.7_
  - [~] 20.2 Run the privacy-auditor on the spec's diff
    - Invoke the `privacy-auditor` agent on the diff against `privacy.md`, `storage.md` and the threat model. Check: no new network call, no third-party origin, no logging of file data, blob URL revocation, IndexedDB contents, `connect-src 'self'` unchanged, and the `style-src-elem` hash exception being exactly one pinned hash. Fix every violation and re-run until it reports none.
    - _Requirements: 23.1, 23.2, 23.3, 23.4, 23.5, 23.7, 23.8, 23.10, 26.2_
  - [~] 20.3 Update steering for new conventions
    - Update `.kiro/steering/tech.md` and `structure.md` for the new entry points (`ui`, `i18n`), the `ui-P<n>` naming, the harness command, the jsdom smoke tests, and the network monitor in `platform`. Note the CSP hash exception and the hand-written hash router.
    - _Requirements: 1.1, 1.2, 1.6, 25.2, 27.1_
  - [~] 20.4 Update the usage log and progress
    - Append a dated entry to `docs/kiro-usage-log.md`: Kiro features used, output, decisions and deviations with reasons, PBT findings, surprises. Update `docs/progress.md` with the completed spec and the next step (spec 3b `openimmi-app`, with the CSP hash exception to implement in `_headers`). Run the planning pass for spec 3b and log it. Commit, then push.
    - _Requirements: 27.3_

## Notes

- No task is optional. The project rule that property tests are never optional also applies to the DOM smoke tests required by Requirement 27.4, so no sub-task carries the `*` marker.
- Each property has its own sub-task, placed right after the code it checks.
- Catalogue files (`en.json`, `uk.json`) are edited by many tasks, so tasks that touch them sit in different waves.
- If the schedule slips, cut task group 17 first. Requirement 13 criterion 7 then shows `HEIC_UNSUPPORTED` with "Open / save a copy" for HEIC files (Deviation 10).
- Commits follow `skeleton-key-ui: <task number> <summary>`, or one commit per wave when independent tasks run in parallel.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.4"] },
    { "id": 2, "tasks": ["1.3", "2.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4"] },
    { "id": 4, "tasks": ["3.1", "3.3", "3.5", "3.7", "3.9"] },
    { "id": 5, "tasks": ["3.2", "3.4", "3.6", "3.8"] },
    { "id": 6, "tasks": ["4.1", "4.3", "4.5", "4.7", "4.9", "4.11", "4.13", "4.15", "4.17"] },
    { "id": 7, "tasks": ["4.2", "4.4", "4.6", "4.8", "4.10", "4.12", "4.14", "4.16", "4.18"] },
    { "id": 8, "tasks": ["5"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2"] },
    { "id": 11, "tasks": ["6.3"] },
    { "id": 12, "tasks": ["7.1"] },
    { "id": 13, "tasks": ["7.2"] },
    { "id": 14, "tasks": ["7.3"] },
    { "id": 15, "tasks": ["8.1"] },
    { "id": 16, "tasks": ["8.2"] },
    { "id": 17, "tasks": ["9.1"] },
    { "id": 18, "tasks": ["9.2"] },
    { "id": 19, "tasks": ["9.3"] },
    { "id": 20, "tasks": ["9.4"] },
    { "id": 21, "tasks": ["10.1"] },
    { "id": 22, "tasks": ["10.2"] },
    { "id": 23, "tasks": ["10.3"] },
    { "id": 24, "tasks": ["11.1"] },
    { "id": 25, "tasks": ["11.2"] },
    { "id": 26, "tasks": ["12.1"] },
    { "id": 27, "tasks": ["12.2"] },
    { "id": 28, "tasks": ["12.3"] },
    { "id": 29, "tasks": ["13.1"] },
    { "id": 30, "tasks": ["13.2"] },
    { "id": 31, "tasks": ["14"] },
    { "id": 32, "tasks": ["15.1"] },
    { "id": 33, "tasks": ["15.2"] },
    { "id": 34, "tasks": ["16.1"] },
    { "id": 35, "tasks": ["16.2", "16.3"] },
    { "id": 36, "tasks": ["16.4"] },
    { "id": 37, "tasks": ["16.5"] },
    { "id": 38, "tasks": ["17.1"] },
    { "id": 39, "tasks": ["17.2", "17.3"] },
    { "id": 40, "tasks": ["17.4"] },
    { "id": 41, "tasks": ["17.5"] },
    { "id": 42, "tasks": ["18"] },
    { "id": 43, "tasks": ["19.1", "19.2"] },
    { "id": 44, "tasks": ["19.3"] },
    { "id": 45, "tasks": ["20.1"] },
    { "id": 46, "tasks": ["20.2"] },
    { "id": 47, "tasks": ["20.3", "20.4"] }
  ]
}
```
