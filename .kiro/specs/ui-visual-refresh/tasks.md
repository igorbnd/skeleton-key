# Implementation Plan: ui-visual-refresh

## Overview

Implementation language: TypeScript (strict, `noUncheckedIndexedAccess`) plus CSS, as in design.md. The refresh is delivered bottom-up so something is testable after every step: dependencies and fonts (with licence and network checks), tokens and the contrast matrix, the flag component and resolver, the shell and navigation, the welcome page, the remaining screens, the OpenImmi theme, the Glovebox theme, Ukrainian fit, the visual loop, the privacy audit, and full verification.

Conventions:
- Every executable task is a leaf with a unique ID. Top-level items without a checkbox suffix of their own are groupings only.
- Commit after each completed task with the message `ui-visual-refresh: <task number> <summary>`. Do not push. Update `docs/progress.md` after every task.
- Property tests are required tasks, never optional. The design's Properties 1 to 7 map to `ui-P60` to `ui-P66`: Property 1 is `ui-P60`, 2 is `ui-P61`, 3 is `ui-P62`, 4 is `ui-P63`, 5 is `ui-P64`, 6 is `ui-P65`, 7 is `ui-P66`. Test names follow `ui-P<n> <module>: <property>`. Put a comment `Feature: ui-visual-refresh, Property <n>: <text>` above each. Use `numRuns` from `test/arbitraries.ts` (100 locally, 1000 with `FC_NUM_RUNS=1000`).
- When a property fails, record the shrunk counterexample under "PBT findings" in `docs/kiro-usage-log.md`, decide whether the code or the property is wrong, and never weaken a property without saying why.
- Constraints on every task: no domain words in `packages/skeleton-key` (D-13), no hard-coded colour literals in component CSS (colours only through `--sk-` tokens), no inline `style` attributes or `<style>` elements, no logging of vault data, all strings through typed i18n with `en` and `uk` entries, CSP in `public/_headers` unchanged, apps theme through tokens only (`config.theme` stays `{}`), planning/ is never edited.
- No new dependency other than `@fontsource-variable/source-serif-4` and `country-flag-icons`.
- The visual tasks use the Chrome DevTools MCP through the browser MCP and write evidence under `docs/`. If the MCP needs approval from the human, stop and ask once.
- Tests run from the repo root: `pnpm vitest run <path>` for single files, `pnpm test`, `pnpm lint`, `pnpm typecheck`.

## Tasks

- [x] 1. Dependencies, fonts and licence checks
  - [x] 1.1 Add the Source Serif 4 font and wire the Display_Font token
    - Add `@fontsource-variable/source-serif-4` (5.3.1, OFL-1.1) to `packages/skeleton-key/package.json`. Import only the weight-axis `latin`, `latin-ext`, `cyrillic` and `cyrillic-ext` subsets, in `normal` and `italic`, from the kit's font CSS entry, the same way `@fontsource-variable/source-sans-3` is imported
    - Confirm the install has no `postinstall` or `install` script and that no file in the package contains `fetch(`, `XMLHttpRequest`, `sendBeacon` or a remote URL (record the grep commands and results in `docs/kiro-usage-log.md`)
    - Add the entry (name, version, licence, source) to `THIRD_PARTY_LICENSES.md`
    - Confirm `pnpm --filter openimmi build` still passes the style-hash check and that `public/_headers` is unchanged
    - _Requirements: 2.1, 2.2, 2.8, 9.1, 9.2, 9.3_
  - [x] 1.2 Add the country-flag-icons package
    - Add `country-flag-icons` (1.6.20, MIT) to `packages/skeleton-key/package.json`. Run the same install-script and network-call checks as task 1.1 on `react/3x2`, record results in the usage log, and add the entry to `THIRD_PARTY_LICENSES.md`
    - Add a type declaration shim only if the package ships none for `country-flag-icons/react/3x2`
    - _Requirements: 7.4, 9.1, 9.2_
  - [x] 1.3 Test that the font package provides the Cyrillic subset
    - Add `packages/skeleton-key/test/ui.fonts.test.ts`: resolve the installed package directory, assert the `cyrillic` and `cyrillic-ext` `wght` `normal` and `italic` files exist, and assert the kit font CSS references them and no remote URL
    - Check with the font's cmap (a small test-only parser or `fontTools`-free byte check of the woff2 is not needed: assert the package's own `unicode-range` for `cyrillic` covers U+0404, U+0406, U+0407, U+0490, U+0491 and U+0454, U+0456, U+0457)
    - _Requirements: 2.1, 2.8, 11.6_

- [x] 2. Tokens, base typography and the contrast matrix
  - [x] 2.1 Grow `DESIGN_TOKEN_NAMES` and replace the light and dark default values
    - Add the new names from the design (`--sk-color-bg-deep`, `-surface-2`, `-text-secondary`, `-accent-hover`, `-accent-soft`, `-accent-faint`, `-border-strong`, `-nav-active-bg`, `-nav-active-fg`, `--sk-radius-pill`, `--sk-radius-card`, `--sk-shadow-low`, `--sk-shadow-soft`, `--sk-shadow-accent`, `--sk-font-display`, `--sk-eyebrow-tracking`). Keep every existing name, including `--sk-elevation-1` and `--sk-elevation-2`
    - Replace values in `tokens.css` and `tokens.dark.css` with the design's light and dark tables (including the adjusted status and muted colours), and keep both the `prefers-color-scheme` and `data-theme='dark'` blocks in sync
    - Keep `ui.theme.test.ts` passing (every name defined in the light and dark CSS)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 8.4_
  - [x] 2.2 Add base typography, focus, motion and scroll rules
    - In the kit's global stylesheet: h1 (display font, weight 500, `clamp(2.3rem, 1.6rem + 2.5vw, 4rem)`, `-0.03em`), h2 (display, weight 500, 26px), body 15px / 1.5, eyebrow class (11px, caps, `var(--sk-eyebrow-tracking)`), `overflow-wrap: anywhere` helper for cards and chips, 2px focus ring with 2px offset on all interactive elements, `scroll-margin-top` equal to the Header height, 40px minimum interactive height
    - `@media (prefers-reduced-motion: reduce)` disables all transitions, animations and smooth scrolling. Motion elsewhere stays at or under 150ms and uses opacity and transform only
    - No hard-coded colour literals
    - _Requirements: 1.6, 2.3, 2.4, 2.5, 2.6, 2.9, 3.6, 10.1, 10.3, 10.4, 10.6, 11.4, 11.5_
  - [x] 2.3 Export `CONTRAST_MATRIX` from `contrast.ts`
    - Add `CONTRAST_MATRIX: ReadonlyArray<{ scheme: 'light' | 'dark'; theme: 'kit' | 'openimmi' | 'glovebox'; name: string; fg: string; bg: string; minRatio: 3 | 4.5 }>` built from `STATUS_TOKEN_PAIRS` plus the pairs in Requirement 12.2 (text, secondary, muted on bg, bg-deep, surface, surface-2; accent text on surface; accent-contrast on accent and accent-hover; each status foreground on its soft background, page background and surface; nav-active-fg on nav-active-bg; focus and border-strong at 3:1)
    - Read the kit values from the design tables. For the app themes, add a helper that parses `apps/*/src/theme.css` token values (reuse the parser pattern in `apps/openimmi/src/theme.property.test.ts`). Keep `STATUS_TOKEN_PAIRS` exported and unchanged in shape
    - _Requirements: 12.2, 12.3_
  - [x] 2.4 Property test: contrast is symmetric and bounded (ui-P60)
    - **Property 1: Contrast is symmetric and bounded**
    - In `ui.contrast.property.test.ts`, generate pairs of `#rrggbb` strings with `fc.tuple(fc.integer({min:0,max:255}), ...)`. Assert `contrastRatio(a,b) === contrastRatio(b,a)` and the result is finite in `[1, 21]`
    - **Validates: Requirements 12.4**
    - _Requirements: 12.4_
  - [x] 2.5 Property test: every matrix pair meets its ratio (ui-P61)
    - **Property 2: Every token pair in the contrast matrix meets its required ratio**
    - Run `fc.constantFrom(...CONTRAST_MATRIX)` filtered per theme. At this step it covers the `kit` theme in light and dark. The `openimmi` and `glovebox` entries are enabled by tasks 7.1 and 8.1. The failure message names theme, scheme and pair
    - Keep the existing `ui-P54` test passing unchanged
    - **Validates: Requirements 1.3, 8.2, 12.1, 12.2, 12.3, 12.6**
    - _Requirements: 1.3, 12.1, 12.2, 12.3, 12.6_
  - [x] 2.6 Property test: a failing override is reported by theme, scheme and pair (ui-P62)
    - **Property 3: An app theme override that fails a required pair is reported by theme, mode and pair**
    - Use `fc.record` to generate one deliberately bad override of a single matrix pair (colour pair below `minRatio`). Assert the matrix checker returns a failure whose message contains the theme, the scheme and the pair name
    - Factor the matrix check into a pure function `checkContrastMatrix(entries)` returning `Result` with such messages, and have ui-P61 call it
    - **Validates: Requirements 12.5**
    - _Requirements: 12.5_

- [x] 3. Flag icons and the resolver
  - [x] 3.1 Implement `flagsForCountries`
    - Add `packages/skeleton-key/src/ui/primitives/flag-icon.ts` with `flagsForCountries(codes: readonly string[]): Readonly<Record<string, FlagComponent>>`. It trims and upper-cases, keeps only `^[A-Z]{2}$` codes that exist in the `country-flag-icons/react/3x2` namespace, dedupes, and has one narrow typed cast. No country list in the kit
    - _Requirements: 7.8, 7.9_
  - [x] 3.2 Property test: the resolver is a pure, order-independent projection (ui-P65)
    - **Property 6: `flagsForCountries` is a pure, order-independent projection**
    - Generate arrays mixing valid codes, lowercase codes, invalid strings and duplicates, and a shuffled copy. Assert the key set equals the valid recognised codes, invalid codes are absent, and the permuted and deduplicated inputs give the same keys
    - **Validates: Requirements 7.8, 7.9**
    - _Requirements: 7.8, 7.9_
  - [x] 3.3 Implement the `FlagIcon` component and CSS
    - Add `flag-icon.tsx` and `flag-icon.css` as in the design: props `code` and `size` (16 or 20), wrapper with fixed size, hairline outline through `--sk-color-border-strong`, `aria-hidden="true"`, neutral fallback glyph for unknown, empty or malformed codes. Read the active map from a small kit context provider (`FlagProvider`) fed from the app's news config; with no provider, every code renders the fallback
    - Export `FlagIcon` from the `ui` entry and extend `test/public-api.test.ts`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.10, 7.11_
  - [x] 3.4 Property test: `FlagIcon` never throws and returns a flag or the fallback (ui-P63)
    - **Property 4: Flag_Icon never throws and always returns a flag or the fallback**
    - In `flag-icon.property.test.tsx` (jsdom), generate `fc.string()` mixed with two-letter patterns of both cases. Render inside a `FlagProvider` configured with `GB`, `UA`. Assert no throw, root `aria-hidden="true"`, and exactly one of flag or fallback
    - Add example tests: representative codes, unknown code, empty string, lowercase code render an SVG
    - **Validates: Requirements 7.1, 7.2, 7.3, 14.4, 14.5**
    - _Requirements: 7.1, 7.2, 7.3, 14.4, 14.5_
  - [x] 3.5 Test: `FlagIcon` makes no network access (ui-P64)
    - **Property 5: Flag_Icon performs no network access**
    - Spy on `fetch`, the `XMLHttpRequest` constructor and `document.createElement` for `img` and `image`. Render every configured code plus `'zz'`, `''` and a five-character string. Assert no spy fired and no element with a non-empty `src` or `href` was created
    - **Validates: Requirements 7.4, 14.4**
    - _Requirements: 7.4, 14.4_
  - [x] 3.6 Wire flags into the banner, picker and Settings news section
    - Add `FlagIcon` beside the country name in `country-banner.tsx`, in every option and the selected value of `country-picker.tsx`, and in `settings/news-section.tsx`. The country name stays visible text
    - Provide the `FlagProvider` in `SkeletonKeyApp` using the codes from the parsed News_Sources_Config keys (the existing country list source), and no flags when `config.news` is null
    - Update the affected jsdom smoke tests only for the deliberate structure change
    - _Requirements: 7.5, 7.6, 7.7, 7.8, 7.9, 7.11, 14.3_

- [x] 4. Shell, navigation and shared components
  - [x] 4.1 Add the optional `tagline` to `AppConfig`
    - Add `tagline?: MessageKey` to the core config type, accept it in `defineApp` validation (the key must exist in every locale when set), and add tests for present, absent and missing-key cases
    - _Requirements: 4.3, 4.8_
  - [x] 4.2 Restyle the Header and Segmented_Nav
    - In `shell.tsx` and `shell.css`: sticky header, generic inline shield logo with an i18n label, `config.name`, vertical rule and italic serif tagline only when `config.tagline` is set, pill-shaped hairline nav group on the right, active item as a solid pill using `--sk-color-nav-active-bg/-fg` with icon, text and `aria-current="page"`, visible focus ring. Under 720px the group scrolls horizontally inside itself or wraps, without clipping labels
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 10.1, 10.6_
  - [x] 4.3 Restyle buttons, cards, status chips, dialogs and menus
    - Pill primary buttons (solid accent, inset highlight, `--sk-shadow-accent`, hover to `--sk-color-accent-hover`), pill secondary buttons (surface and hairline), cards with `--sk-radius-card`, hairline border and `--sk-shadow-low`, `Status_Chip` as a tinted rounded pill with icon and word, dialogs, popovers and menus with `--sk-shadow-soft`. Keep Radix focus trapping
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.7, 6.1, 6.2, 10.2, 10.5_
  - [x] 4.4 Shell tests for tagline, active pill and keyboard access
    - Extend `shell.test.tsx`: tagline and rule present only when `config.tagline` is set, active item has `aria-current="page"` and the active-pill class, every nav item reachable by Tab, header has sticky positioning class, no inline `style` attributes
    - _Requirements: 4.3, 4.5, 4.6, 9.4_

- [x] 5. Welcome page
  - [x] 5.1 Add the welcome i18n keys in `en` and `uk`
    - Eyebrow, lead paragraph, three card titles, descriptions and chip labels, three step titles and descriptions, two footer lines (the second carries the disclaimer built from the app name), shield logo label. Natural Ukrainian text. Keep strings free of eligibility language ("you must", "you need to") so the boundary-phrase test passes
    - Add the keys to the typed key list and keep the missing-key test passing
    - _Requirements: 5.8, 11.1, 11.2_
  - [x] 5.2 Restructure `welcome.tsx` into Hero, Callout_Card, Card_Grid and Steps_Row
    - Keep state and data flow (capability check, `openFolder`, `openDemo`, `reconnect`, error and loading rendering, `NewsSlot`). Add the eyebrow, h1 and lead, a `Callout_Card` holding the privacy promise and the two actions, a three-card grid (capability mode card, privacy card, a third card using existing keys) each with tinted panel, title, description and `Status_Chip`, the three-step row, the two-line footer. Render the news panel only when config enables news
    - _Requirements: 5.1, 5.2, 5.4, 5.5, 5.6, 5.7, 5.9, 6.3_
  - [x] 5.3 Style the welcome layout
    - In `welcome.css`: two-column hero at 960px and above and stacked below, three, two and one column card grid at 960px, 640px and below, steps row in three columns collapsing to one below 640px, hairline above the steps, muted small footer, content-sized buttons and chips with minimum width and wrapping
    - _Requirements: 5.1, 5.3, 5.5, 5.8, 11.4, 11.5_
  - [x] 5.4 Update the welcome smoke tests
    - Update `*.test.tsx` for the welcome screen: capability-check and demo-open behaviour unchanged, hero, callout actions, three cards, three steps, footer disclaimer present, news panel absent when `news` is null, every visible string comes from i18n (no raw keys). Change assertions only where structure deliberately changed
    - _Requirements: 5.2, 5.6, 5.7, 5.9, 14.3_

- [x] 6. Remaining screens
  - [x] 6.1 Restyle the dashboard and timeline
    - Update the dashboard and timeline CSS to the card, pill, shadow and type tokens, keep empty, loading and error states, status shown as word plus icon
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 10.2_
  - [x] 6.2 Restyle the library, list and detail panel
    - Cards, pills and tokens for tree, list, filters, drop zone and detail panel. Under 640px the list and detail panel stack in one column with no horizontal scrolling. Keep add-document, merge, split and preview behaviour and accessible names
    - _Requirements: 6.1, 6.3, 6.4, 6.5_
  - [x] 6.3 Restyle members and settings
    - Update members and settings screens (including the news section, language, lead times, export and import) to the new tokens. Keep behaviour and i18n keys
    - _Requirements: 6.1, 6.3, 6.4_
  - [x] 6.4 Restyle the privacy panel, news panel, session-state screens and dialogs
    - Update the privacy panel (network monitor table), news panel and country banner and picker, the session-state screens (needs-permission, conflict, wrong-app, too-large, blocked, read-only notice) and all dialogs
    - _Requirements: 6.1, 6.3, 6.4, 3.7, 10.5_
  - [x] 6.5 Add a guard test for colour literals, inline styles and motion
    - Add `test/ui.refresh-guard.test.ts` that scans `packages/skeleton-key/src/ui/**/*.css` and `*.tsx` for hex or `rgb(` colour literals outside `tokens.css` and `tokens.dark.css` (shadow token values excepted by file), `style=` attributes, `<style` elements, `transition` and `animation` properties outside the reduced-motion rule set with duration over 150ms or properties other than opacity and transform. Include planted-violation self-tests
    - _Requirements: 1.6, 9.4, 10.3, 10.4_

- [x] 7. OpenImmi theme and config
  - [x] 7.1 Express the Kept look in `apps/openimmi/src/theme.css`
    - Override token values only (light, system dark and `data-theme` blocks) using the design tables. List only names in `DESIGN_TOKEN_NAMES`, keep `config.theme` as `{}`, add no component CSS
    - Enable the `openimmi` entries in the ui-P61 matrix and update `apps/openimmi/src/theme.property.test.ts` for the new tokens
    - _Requirements: 8.1, 8.2, 8.5, 8.7, 12.1, 12.2_
  - [x] 7.2 Add the OpenImmi tagline and locale strings
    - Set `tagline` in `apps/openimmi/src/config.ts`, add the tagline and any app-specific hero strings to `locales/en.json` and `uk.json`, and keep `main.tsx` under 20 lines. Keep `app-P62` (locale completeness) and `app-P63` (no boundary phrases) passing
    - _Requirements: 4.3, 8.1, 11.1, 11.2_

- [x] 8. Glovebox theme
  - [x] 8.1 Add `apps/glovebox/src/theme.css` with a distinct palette
    - If `apps/glovebox` does not exist as a workspace package, create the minimal theme file only (and record that in the usage log), otherwise add it to the existing app. Use a visibly different accent and palette from OpenImmi, tokens only, light, dark and `data-theme` blocks. Choose values that pass the matrix
    - Enable the `glovebox` entries in the ui-P61 matrix
    - _Requirements: 8.3, 8.5, 8.7, 12.1, 12.2_
  - [x] 8.2 Add the Glovebox theme parity test
    - Add `apps/glovebox/src/theme.property.test.ts` mirroring the OpenImmi one: every listed name is in `DESIGN_TOKEN_NAMES`, both schemes define the full set, the accent differs from OpenImmi's, and the contrast pairs pass
    - _Requirements: 8.3, 8.7, 12.1_

- [x] 9. Internationalisation and Ukrainian fit
  - [x] 9.1 Check missing keys and long-string wrapping
    - Run the missing-key test for `en` and `uk` for the kit and both apps. Add a jsdom test that renders the welcome screen and the shell with Ukrainian strings padded 40% longer and asserts no fixed-width classes on buttons, chips and nav items (all use `min-width`, content sizing and `overflow-wrap`). Add `Intl.PluralRules` coverage for any new counted string
    - _Requirements: 5.8, 11.2, 11.3, 11.4, 11.5_
  - [x] 9.2 Test: the Ukrainian locale renders every heading in the Display_Font (ui-P66)
    - **Property 7: The Ukrainian locale renders every heading in the Display_Font**
    - In a jsdom test with the `uk` locale, mount each heading-bearing screen from a fixed list (welcome, dashboard, library, timeline, members, settings, privacy) and the Header tagline. Assert `getComputedStyle(el).fontFamily` starts with `'Source Serif 4 Variable'` for h1, h2 and tagline. Name it `ui-P66 theme: ...`
    - **Validates: Requirements 2.7**
    - _Requirements: 2.3, 2.7_

- [x] 10. Checkpoint - Ensure all tests pass
  - Run `pnpm test`, `pnpm lint` and `pnpm typecheck`. Ensure all tests pass, ask the user if questions arise.

- [x] 11. Builds and bundle size
  - [x] 11.1 Build both apps and record the bundle-size change
    - Run `pnpm --filter openimmi build` and the Glovebox build (if the app exists). Confirm the style-hash check passes with no re-pin, `public/_headers` is byte-identical to before, and the PWA precache includes the new `.woff2` files. Record dist size before and after (fonts and flags) in `design.md` under a short "Measured bundle size" note and in the usage log
    - _Requirements: 9.3, 9.5, 14.7_

- [ ] 12. Visual loop through the browser MCP
  - [x] 12.1 Capture the reference and compare the welcome page
    - Through the Chrome DevTools MCP, screenshot https://kept-jhjl.onrender.com/ and the local welcome page (start `pnpm --filter openimmi dev` or `wrangler dev` for the human if it is not running, never in this shell) at 1280 px, light. Record the differences and fixes in `docs/visual-check/welcome-vs-reference.md` and `docs/kiro-usage-log.md`, then fix them
    - _Requirements: 13.3_
  - [~] 12.2 Sweep every route at 1280 and 390 px, light and dark, English and Ukrainian
    - With the demo vault loaded, visit welcome, dashboard, library, timeline, members, settings, privacy and each session-state screen. For each, save screenshots or notes under `docs/visual-check/` and list issues against `design.md` in `docs/visual-check/issues.md`. Check for clipped text, horizontal scrolling, focus ring visibility and 200% zoom at 1280 px
    - _Requirements: 6.5, 10.7, 13.1, 13.2, 13.4_
  - [~] 12.3 Fix every issue found and re-check
    - Fix each listed issue (clipping, horizontal scroll, contrast), re-screenshot the affected route and mode, and mark each issue resolved in `docs/visual-check/issues.md`
    - _Requirements: 13.5_
  - [~] 12.4 Confirm 0 third-party requests and the unchanged CSP in the browser
    - On the demo vault, read the Privacy panel and DevTools network list through the MCP. Assert 0 requests to other origins, fonts and flags load from the app's origin, and no CSP violation appears in the console. Record the result in `docs/visual-check/issues.md`
    - _Requirements: 9.1, 9.3, 9.6_

- [ ] 13. Privacy audit
  - [~] 13.1 Run the privacy-auditor agent on the spec diff
    - Invoke the `privacy-auditor` agent on `git diff` for this spec (dependencies, `_headers`, new CSS, new components). Fix every violation and record the result under "Privacy audit" in `docs/kiro-usage-log.md`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.7_

- [ ] 14. Full verification
  - [~] 14.1 Run the full suite at CI strength
    - Run `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build`. Confirm `foundation.test.ts` and the ESLint import rules pass, the missing-key and boundary-phrase tests pass, and the jsdom smoke tests pass with only the deliberate assertion changes. Record any PBT findings in the usage log
    - _Requirements: 8.6, 12.1, 14.1, 14.2, 14.3, 14.6, 14.7_

- [ ] 15. Steering, log and progress updates
  - [~] 15.1 Update `.kiro/steering/design.md` and `tech.md`
    - Update the design steering with the warm palette, serif display face, 18px card radius, layered shadows, pill buttons and the "Deviations from planning" items (shadows on cards, decoration allowed when token-driven). Add to `tech.md` the new dependencies, the `ui-P60` to `ui-P66` names and the `docs/visual-check/` convention
    - _Requirements: 1.1, 2.1, 3.1, 9.2_
  - [~] 15.2 Update the usage log and progress file
    - Append a dated entry to `docs/kiro-usage-log.md` (Kiro features used, decisions and deviations, PBT findings, the visual comparison, surprises) and update `docs/progress.md` (spec closed, next step, no push). Do not push
    - _Requirements: 13.3, 13.4_

## Notes

- All properties are required tasks. Property 5 (ui-P64) and Property 7 (ui-P66) are fixed-assertion jsdom tests, as the design states, but keep the property IDs.
- Tasks 7.1 and 8.1 enable the app theme entries in the ui-P61 matrix, so a theme that fails a pair fails the suite.
- Tasks 12.1 to 12.4 need a running dev server. If it is not running, ask the human to start `pnpm --filter openimmi dev`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.1"] },
    { "id": 3, "tasks": ["2.4", "3.2", "3.3", "4.1"] },
    { "id": 4, "tasks": ["2.5", "3.4", "4.2"] },
    { "id": 5, "tasks": ["2.6", "3.5", "4.3"] },
    { "id": 6, "tasks": ["3.6", "4.4"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["5.3"] },
    { "id": 10, "tasks": ["5.4", "6.1", "6.2"] },
    { "id": 11, "tasks": ["6.3", "6.4"] },
    { "id": 12, "tasks": ["6.5", "7.1", "8.1"] },
    { "id": 13, "tasks": ["7.2", "8.2"] },
    { "id": 14, "tasks": ["9.1", "9.2"] },
    { "id": 15, "tasks": ["10"] },
    { "id": 16, "tasks": ["11.1"] },
    { "id": 17, "tasks": ["12.1"] },
    { "id": 18, "tasks": ["12.2"] },
    { "id": 19, "tasks": ["12.3"] },
    { "id": 20, "tasks": ["12.4"] },
    { "id": 21, "tasks": ["13.1"] },
    { "id": 22, "tasks": ["14.1"] },
    { "id": 23, "tasks": ["15.1"] },
    { "id": 24, "tasks": ["15.2"] }
  ]
}
```
