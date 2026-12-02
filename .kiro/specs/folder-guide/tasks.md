# Implementation Plan: folder-guide

## Overview

Implementation language: TypeScript (strict, `noUncheckedIndexedAccess`) plus CSS, as in design.md. The spec adds the Guide screen (`#/guide`), a "Where do I start?" block on the welcome page, a guide link in the privacy panel, an optional `AppConfig.repositoryUrl`, and a manual-checklist item. It is delivered bottom-up so something is testable after every step: route and pure model first, then the example vault, the screen, the welcome block, the privacy link, `repositoryUrl`, the final copy, the manual checklist, the visual loop, the privacy audit and full verification.

Header notes:
- **Sequencing:** start only after `glovebox-app-and-starter` has landed (its tasks are all checked and merged). Re-read `docs/progress.md` first. If it has not landed, stop and report.
- **Overlap files with `glovebox-app-and-starter`** (merge-risk table in design.md): `packages/skeleton-key/src/i18n/locales/{en,uk}.json` (add the new keys as one contiguous `ui.guide.*` block), `src/ui/screens/welcome/welcome.tsx`, `src/ui/app/shell.tsx`, `src/core/config/index.ts`, `test/config.property.test.ts`, `foundation.denylist.json` (re-run the denylist scan after any merge), `docs/foundation.md` and its pinned-export test, `apps/*/src/config.ts`, `README.md`, `docs/progress.md`, `docs/kiro-usage-log.md`. Also check `test/ui.flag-resolver.property.test.ts` and `test/flag-icon.network.test.tsx`, which that spec rewrites: a failure there is not this spec's, but report it.
- **Property numbers are provisional.** Check the highest existing `ui-P` and `core-P` numbers before writing a test and renumber from `ui-P67` and `core-P47` if the other spec used them. The design's Properties 1 to 10 map to: P1 extends `ui-P56`; P2 `ui-P67`; P3 `ui-P68`; P4 `ui-P69`; P5 `ui-P70`; P6 `ui-P71`; P7 `ui-P72`; P8 `ui-P73`; P9 `core-P47`; P10 `ui-P74`. Test names follow `ui-P<n> <module>: <property>` and `core-P<n> <module>: <property>`. Put a comment `Feature: folder-guide, Property <n>: <text>` above each. Use `numRuns` from `test/arbitraries.ts` (100 locally, 1000 with `FC_NUM_RUNS=1000`); render-heavy properties cap at 50.
- **Commits:** after each completed leaf task commit with `folder-guide: <task number> <summary>`. Do not push. Stage specific files only (other specs have uncommitted changes in the tree). No AI co-author trailers. Update `docs/progress.md` after each task.
- **Constraints on every task:** no domain words and no app names in `packages/skeleton-key` (D-13; product names Google Drive, OneDrive, iCloud Drive and Dropbox only in `ui.guide.cloud.*`), no hard-coded colour literals, no inline styles, no network access, no new dependency, no logging of vault data, all strings through typed i18n with `en` and `uk`, no "you must" or eligibility wording, CSP in `public/_headers` unchanged, `planning/` never edited, no repository URL in kit source. Guide copy stays inside the design's claims ledger; a wording that goes beyond a ledger row needs a new row with evidence first.
- **Copy workflow:** tasks that add keys add the English text and a provisional Ukrainian text in the same task (the `i18n.completeness` test fails otherwise). Task 7 rewrites all Ukrainian guide copy as natural Ukrainian.
- **Pointers:** `INVALID_CONFIG` at `/repositoryUrl`; `EXAMPLE_INVALID` for the example vault. Error codes only, never values.
- Tests run from the repo root: `pnpm vitest run <path>`, `pnpm test`, `pnpm lint`, `pnpm typecheck`. The human runs the dev server; never start it in the agent shell.

## Tasks

- [ ] 1. Route, config field and pure model
  - [x] 1.1 Add the `guide` route and extend ui-P56
    - In `ui/app/route.ts` add `{ screen: 'guide' }` to `Route`, `case '/guide'` to `parseHash`; `serializeHash` needs no change. Add `'/guide'` to `KNOWN_PATHS` and `{ screen: 'guide' }` to the route arbitrary in `test/ui.route.property.test.ts`, and add example assertions that `#/guide` and `#/guide?x=1` parse to the guide route and that unknown screens still give `not-found`
    - Do not wire the Shell yet
    - _Requirements: 1.1, 1.2, 1.3_
    - _Properties: P1 (extends ui-P56)_
  - [x] 1.2 Add `repositoryUrl` to `AppConfig` and validate it
    - In `core/config/index.ts` add `repositoryUrl?: string` with a doc comment. In `validateAppConfig`, when set, require `startsWith('https://')`, `new URL` parses, `protocol === 'https:'`, empty `username` and `password`, non-empty `hostname`; otherwise `add('INVALID_CONFIG', '/repositoryUrl')`. Wrap parsing so no string can throw
    - Property test in `test/config.property.test.ts`: `core-P47 config: repositoryUrl validation` over `fc.webUrl()` mapped to https, http, `javascript:`, `data:`, `ftp:`, credentials, whitespace and control characters, the empty string and `fc.string()`; assert the exact accept/reject rule, no throw, no change to other pointers, an absent field validates as before, and `defineApp` throws with the same code and pointer. Add example tests in `test/config.test.ts`
    - _Requirements: 10.2, 10.3, 10.4, 10.5_
    - _Properties: P9 (core-P47)_
  - [x] 1.3 Export `MAX_BACKUPS`
    - Change `const MAX_BACKUPS` to `export const` in `storage/direct-adapter.ts` and add `export { MAX_BACKUPS }` to `storage/index.ts`. Value stays 10. If the pinned-export test in `docs/foundation.md` tooling requires it, add the name to `docs/foundation.md`. Run the storage tests to confirm no behaviour change
    - _Requirements: 6.8, 13.3_
  - [x] 1.4 Build the Guide model
    - Create `ui/screens/guide/model.ts` with `GuideSectionId` (ten ids), `Slot`, `GuideBlock` (including `repository-link`), `GuideSection`, `GUIDE_SECTIONS`, `guideAnchorId`, `guideParams`, `guideBackTarget`, `repositoryLink`, `categoryRows`, `templateRows`, `referencedKeys`, `SKIPPED_NAME_PATTERNS`. Add the `ui.guide.*` keys the model references to `en.json` and `uk.json` (provisional uk), with `ui.guide.title`, `ui.guide.toc`, `ui.guide.intro`, `ui.nav.guide`, section titles and summaries, and the block texts drafted inside the claims ledger. `categoryRows` derives rows through `inferCategory`; `repositoryLink` returns null for any value `validateAppConfig` rejects
    - Tests: `test/ui.guide-model.test.ts` (unique ids and anchors matching `/^sk-guide-[a-z]+$/`, TOC equals sections in order, no collision with `sk-main`, `sk-welcome-*`, `sk-priv-*`; `guideParams` equals `DEFAULT_MAX_FILES` and `MAX_BACKUPS`; each `SKIPPED_NAME_PATTERNS` example is rejected by `isJunkName` via a deep test import; backup pattern matches `parseBackupName(nextBackupName(...))`; `guideBackTarget` both cases) and `test/ui.guide-model.property.test.ts` (`ui-P72 guide-model: category rows agree with inferCategory` with numeric-prefix and NFD/NFC mutators; the pure half of `ui-P74`)
    - _Requirements: 1.8, 4.1, 4.2, 4.3, 4.4, 5.2, 5.4, 5.7, 5.8, 5.9, 6.3, 6.4, 6.8, 10.6, 10.7_
    - _Properties: P4 (pure half), P7, P8, P10 (pure half)_
  - [x] 1.5 Build the example vault and the field-reference records
    - Create `ui/screens/guide/example-vault.ts` with `buildExampleVault`, `exampleVaultText` (returns `EXAMPLE_INVALID` unless `parseVault(serializeVault(v))` is ok and deep-equals), `EXAMPLE_ANNOTATIONS` and the six typed `*_KEY_DOCS` records. Add the `ui.guide.example.*` and `ui.guide.fields.*` keys in both languages. Sample text comes from messages; folder, category, member-type and date-kind ids come from `config` with the fallbacks in the design
    - Tests: `test/ui.guide-example.property.test.ts` (`ui-P67 guide-example: round-trips through parseVault`, with the `appConfigVariant` arbitrary added to `test/arbitraries.ts`; byte-stable, `app === config.id`, every annotation pointer resolves) and `test/ui.guide-i18n.test.ts` (runtime keys of a serialised example equal the record keys at each level). Add an example test that forces `EXAMPLE_INVALID` through an invalid label injected in a test-only path
    - _Requirements: 7.4, 7.5, 7.6, 7.7, 7.8_
    - _Properties: P2, P3 (record half)_

- [ ] 2. The Guide screen and shell wiring
  - [x] 2.1 Render the Guide
    - Create `guide.tsx`, `toc.tsx` (activation scrolls with `scrollIntoView()` and focuses the `h2` with `tabIndex={-1}`, leaves the hash at `#/guide`, `href` is the route hash), `repository-link.tsx` (renders nothing when `repositoryLink(config)` is null), and `guide.css` (tokens only, `scroll-margin-top`, sticky TOC on wide screens, normal block on narrow). `Guide({ config, backTo })` renders back link, intro, TOC, ten sections, empty-state sentences, the inline `ui.guide.example.unavailable` notice, and the closing link to `#/privacy`. Notes use an icon and a visible word. No `dangerouslySetInnerHTML`
    - Tests in `test/ui.guide.test.tsx` (jsdom, run from the repo root): `ui-P71 guide: renders for any valid config` and `ui-P69 guide: anchors unique and TOC targets exist` (DOM half; click leaves `window.location.hash` at `#/guide` and moves focus), `ui-P70 guide: no hard-coded app names or data folders` (random `dataDir` and `id`; en and uk), no fetch (the fetch guard), plural rendering in uk, and `ui-P74 guide: repository link renders only when set` (set and unset). `numRuns` capped at 50
    - _Requirements: 1.7, 4.1, 4.3, 4.4, 4.5, 4.7, 4.8, 4.9, 4.10, 4.11, 7.4, 7.6, 10.6, 10.7, 10.8, 11.1, 11.5, 11.7, 12.2, 12.3, 12.4_
    - _Properties: P4, P5, P6, P10_
  - [x] 2.2 Wire the Guide into the Shell
    - In `shell.tsx` add `'guide'` to `OPEN_ACCESS`, `HEADING_KEY.guide = 'ui.guide.title'`, a NAV item (`BookOpen`, key `ui.nav.guide`) before `privacy`, and render `<Guide config backTo={guideBackTarget(isOpen)} />` when `screen === 'guide' && !replaceRoute`. Leave the rule that the nav renders only when a session is open unchanged
    - Tests in `test/ui.guide.test.tsx`: Guide reachable with no session, with a demo session and in a blocking state; header has a Guide item with `aria-current="page"` when a session is open; with no session the header has no nav and no Guide item; back link `href` is `#/welcome` with no session and `#/dashboard` with one. Run `ui.shell` and `ui.two-config-mount` tests
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.9_

- [ ] 3. Welcome block
  - [x] 3.1 Add the "Where do I start?" block
    - Create `screens/welcome/where-to-start.tsx` (eyebrow, title, plain list of three lines, link whose `href` is `serializeHash({ screen: 'guide' })`) and render it after the hero in `welcome.tsx`, before the card grid. Add `ui.welcome.start.*` keys in both languages; line two shows `config.dataDir` through the `{dataDir}` slot
    - Tests: jsdom test that it renders with no session, shows the config's `dataDir`, links to `#/guide`, makes no request, and that the existing steps list is unchanged
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [ ] 4. Privacy panel link
  - [x] 4.1 Link the guide from "Where your data lives"
    - Add one paragraph after the `ui.privacy.metadata` paragraph in `screens/privacy/privacy.tsx` with a link to `serializeHash({ screen: 'guide' })`, label `ui.privacy.guideLink` (both languages). No other change
    - Tests: jsdom test for the link `href`; the network-monitor tests stay green
    - _Requirements: 3.1, 3.2_

- [ ] 5. Repository link in the apps, docs and wording guards
  - [x] 5.1 Set `repositoryUrl` in the apps
    - Read the remote with `git remote get-url origin` (design records `https://github.com/igorbnd/skeleton-key.git`) and check for a `repository` field in `package.json`. **Stop and ask the human to confirm the URL** (without `.git`). Note it as "the hackathon repository URL; may change when OpenImmi moves to its own repository, so it is only a config value". Confirm before editing. If it cannot be determined, ask; never invent one. Then set `repositoryUrl` in `apps/openimmi/src/config.ts` and `apps/glovebox/src/config.ts`. Leave `templates/starter` unset
    - Run the app config tests, `create-app` identical-tree property (`app-P66`) and the app `ast-guard` tests
    - _Requirements: 10.9_
  - [x] 5.2 Document the field and the override
    - Add `repositoryUrl` (optional, `INVALID_CONFIG`) to the AppConfig reference in `docs/foundation.md`, and one sentence that an app can override `ui.guide.example.*` through its locale file. Run the foundation-doc tests
    - _Requirements: 10.10, 13.3_
  - [x] 5.3 Wording and product-name guards
    - Extend `test/ui.guide-i18n.test.ts`: `ui-P68 guide-i18n: keys, slots and plurals complete in en and uk` (every `referencedKeys()` key in both languages, plural groups complete, every `{slot}` declared and used, `ui.guide.example.*` and `ui.guide.fields.*` present); the four product names appear only in `ui.guide.cloud.*` and in no kit source file; `ui.guide.cloud.*` and `ui.guide.source.*` contain none of the banned promise words in either language, and `ui.guide.source.*` contains none of "contribut", "welcome", "fork", "pull request", "issue" (en) or "долуч", "запрошу", "внесок" (uk); `findBoundaryViolation` over every `ui.guide.*` and `ui.welcome.start.*` string in en and uk; kit `src` contains no `github.com` literal and no repository URL
    - Confirm `foundation.test.ts` still passes with the new sources and locale text
    - _Requirements: 8.9, 8.10, 8.11, 8.12, 8.13, 9.4, 10.1, 10.9, 11.2, 11.3_
    - _Properties: P3_

- [ ] 6. Copy review against the claims ledger
  - [x] 6.1 Check every sentence against the ledger
    - Read every `ui.guide.*` English string against the ledger rows C1 to C37. Remove or soften any sentence that goes beyond its row, in particular: no "tested with", "supported", "certified" or "works with" for any product; no browser list per mode; no statement about what the browser does after a rename or move; rename detection says size and modified time only; the cloud section separates "works today" and "not covered" and says only that direct cloud integration is not part of this version; the source section has one licence sentence and the link, with no wording about contributing. Record the check (row per section) in `docs/kiro-usage-log.md`
    - _Requirements: 5.3, 8.1, 8.4, 8.6, 8.7, 8.9, 8.10, 9.2_

- [ ] 7. Natural Ukrainian copy
  - [x] 7.1 Rewrite the Ukrainian guide strings
    - Rewrite every provisional `uk` string under `ui.guide.*`, `ui.nav.guide`, `ui.welcome.start.*` and `ui.privacy.guideLink` as natural Ukrainian (not word for word), using "тека" for folder, correct plural groups (one, few, many, other) and the same placeholders. Re-run `ui-P68`, the boundary-phrase check and `i18n.completeness`. Note any glossary terms in the usage log
    - _Requirements: 11.3, 11.4_
    - _Properties: P3_

- [ ] 8. Manual checklist
  - [ ] 8.1 Add item 8 to `docs/testing/storage-manual.md`
    - Add section "8. Moved or renamed folder" with the three steps from the design and the same table shape, left unfilled. Add a line to section 3 that claim C31 stays conservative until it is filled. Note that filling 1.3, 3 and 8 is a human task and does not gate shipping. Update `docs/progress.md` with that note
    - _Requirements: 13.1, 13.2_

- [ ] 9. Visual loop
  - [ ] 9.1 Check the screens through the browser MCP
    - The human runs the dev server (never start it in the agent shell; ask once if the MCP needs approval). With the Chrome DevTools MCP at 1280 px and 390 px, light and dark, `en` and `uk`: screenshot the welcome page with the Start_Block, the Guide top with the back link and TOC, a note, the example block (scrolls, focusable), the cloud and source sections with and without a repository link, the privacy panel link, and the header nav with a session at 390 px. Walk the keyboard path (skip link, TOC, each heading, example block). Confirm no horizontal page scroll at 390 px and that the privacy panel still shows 0 other sites. Save evidence and issues to `docs/visual-check/` and fix issues against `design.md`
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

- [ ] 10. Privacy audit
  - [ ] 10.1 Run privacy-auditor on the diff
    - Run the `privacy-auditor` agent on the spec's diff (`git diff` of the files this spec touched). Check: no request from the Guide, no new dependency, CSP unchanged, no logging, the Repository_Link is a plain anchor with `rel="noopener noreferrer"` and no `target`, IndexedDB untouched. Fix any violation and record the result in the usage log
    - _Requirements: 10.8, 11.5, 11.6, 11.7_

- [ ] 11. Full verification and records
  - [ ] 11.1 Full suite, lint, typecheck, builds
    - Run `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, the foundation guard and the style-hash check. Confirm both apps' `public/_headers` are unchanged. Record any property failure under "PBT findings" with the shrunk counterexample and the fix; never weaken a property without saying why
    - _Requirements: 4.8, 11.2, 11.6, 12.1_
    - _Properties: P1 to P10_
  - [ ] 11.2 Steering, usage log and progress
    - Update `.kiro/steering/tech.md` and `structure.md` only if conventions changed (new `ui-P67` to `ui-P74` and `core-P47` names, `screens/guide/`, `repositoryUrl`). Append a dated entry to `docs/kiro-usage-log.md` (feature used, output, decisions and deviations, PBT findings, surprises) and update `docs/progress.md`. Confirm `design.md` and `requirements.md` "Deviations from planning" are current. Do not push
    - _Requirements: 13.4_

## Notes

- All properties are required tasks. `ui-P68` and the example half of `ui-P67` are example tests over finite data, as the design states, but keep the property IDs.
- Task 5.1 stops for the human to confirm the repository URL (the hackathon repository URL; only a config value that may change when OpenImmi moves to its own repository). Task 9.1 needs a running dev server: ask the human to start `pnpm --filter openimmi dev` if it is not running.
- Task 1.4 and later add keys to `en.json` and `uk.json`; the `uk` text stays provisional until task 7.1.
- Filling the manual checklist rows (1.3, 3, 8) is a human task and does not gate shipping.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4"] },
    { "id": 2, "tasks": ["1.5"] },
    { "id": 3, "tasks": ["2.1"] },
    { "id": 4, "tasks": ["2.2"] },
    { "id": 5, "tasks": ["3.1", "4.1"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2", "5.3"] },
    { "id": 8, "tasks": ["6.1"] },
    { "id": 9, "tasks": ["7.1", "8.1"] },
    { "id": 10, "tasks": ["9.1"] },
    { "id": 11, "tasks": ["10.1"] },
    { "id": 12, "tasks": ["11.1"] },
    { "id": 13, "tasks": ["11.2"] }
  ]
}
```
