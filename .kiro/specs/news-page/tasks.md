# Implementation Plan: news-page

## Overview

Implementation language: TypeScript (strict, `noUncheckedIndexedAccess`) plus CSS, as in design.md. The spec moves the official-news headlines to a kit screen at `#/news`, replaces the headline lists on Welcome and the Dashboard with one link card each, adds a `suggest` option to `useNewsCountry` so only the News screen asks `/api/where`, adds a header nav item, and rewrites the copy that named the welcome page. It is delivered so that something is testable after every task and the suite stays green at every commit: route, News screen, Shell nav and gating, `suggest` option, migration of the news tests to `#/news`, link model and Welcome card, Dashboard card, privacy and footer wording, Ukrainian copy, visual loop, privacy audit, full verification, records.

Header notes:
- **Sequencing:** `folder-guide` and `glovebox-app-and-starter` have landed. Re-read `docs/progress.md` first. If either shows unfinished work, stop and report.
- **Overlap files** (edited by earlier specs): `src/ui/app/{route.ts,shell.tsx}`, `src/ui/screens/{welcome/welcome.tsx,privacy/privacy.tsx,dashboard/dashboard.tsx}`, `src/i18n/locales/{en,uk}.json`, `test/{ui.shell,ui.guide-shell,ui.route.property}.test.*`. Put the new locale keys in one contiguous block and re-run `i18n.completeness` and `foundation.test.ts` after each locale edit.
- **Property numbers are provisional.** Check the highest existing `ui-P`, `news-P` numbers before writing a test (last known: `ui-P74`, `core-P47`, `news-P67`). The design's Properties map to: P1 extends `ui-P56`; P2 `ui-P75`; P3 `ui-P76`; P4 `ui-P77`; P5 `ui-P78`; P6 `news-P68`; P7 `ui-P79`. Test names follow `ui-P<n> <module>: <property>` and `news-P<n> <module>: <property>`. Put a comment `Feature: news-page, Property <n>: <text>` above each. `numRuns` comes from `test/arbitraries.ts` (100 locally, 1000 with `FC_NUM_RUNS=1000`); render-heavy properties cap at `min(FC_NUM_RUNS, 25)` and set an explicit test timeout (300 s).
- **Test file names:** tests asserting "no request" must have a base name starting `news.` so the fetch guard installs (`isNewsTestPath`). Mounting properties are `*.property.test.tsx` (jsdom project). Run jsdom tests from the repo root: `pnpm vitest run <path>`.
- **Commits:** after each completed leaf task commit with `news-page: <task number> <summary>`. Stage specific files only (other work may be uncommitted in the tree). Do not push. No AI co-author trailers. Update `docs/progress.md` after each task.
- **Constraints on every task:** no domain words and no app names in `packages/skeleton-key` (D-13), no hard-coded colour literals, no inline styles, no unreduced motion, no network access other than the existing same-origin `/api/news` and `/api/where`, no new dependency, no new public export, no new `AppConfig` field, no logging of news items, URLs, countries or errors, all strings through typed i18n with `en` and `uk`, no "you must" or eligibility wording, CSP in `public/_headers` unchanged, `planning/` never edited.
- **Copy workflow:** tasks that add keys add the English text and the draft Ukrainian text from design.md §8 in the same task (`i18n.completeness` fails otherwise). Task 9 finalises the Ukrainian.
- The human runs the dev server; never start it in the agent shell.

## Tasks

- [ ] 1. Route
  - [x] 1.1 Add the `news` route and extend ui-P56
    - In `ui/app/route.ts` add `{ screen: 'news' }` to `Route` and `case '/news'` to `parseHash`; `serializeHash` needs no change. In `test/ui.route.property.test.ts` add `'/news'` to `KNOWN_PATHS` and `{ screen: 'news' }` to the route arbitrary, and add example assertions that `#/news` and `#/news?x=1` parse to the news route and that unknown screens still give `not-found`
    - `HEADING_KEY` in `shell.tsx` is a `Record<Screen, MessageKey>`: add `news: 'ui.news.title'` (key exists) so the types compile. Do not wire the screen yet
    - _Requirements: 1.1, 1.2, 1.3, 1.5_
    - _Properties: P1 (extends ui-P56)_

- [ ] 2. News screen
  - [ ] 2.1 Make `NewsPanel` cap-free and heading-optional
    - In `screens/news/news-panel.tsx` make `maxItems` optional (`shown = maxItems === undefined ? items : capItems(items, maxItems)`), add `hideHeading` (no `h2`; section gets `aria-label={t('ui.news.title')}` instead of `aria-labelledby`), and call `useNewsCountry(config, …)` unchanged for now. Keep `capItems` exported. Existing callers still pass a number, so nothing else changes
    - No new test here: the panel's new props are exercised through the News screen in task 3.1. Run the existing news tests to confirm no change
    - _Requirements: 3.2, 3.3, 3.11_
  - [ ] 2.2 Add the News screen, back target and keys
    - Create `screens/news/news-link-model.ts` with `newsBackTarget(isOpen)` only for now (the link model comes in task 6), and `screens/news/news-screen.tsx` (`NewsScreen({ config, backTo })`: `p.sk-news-back` with `ArrowLeft`, the back link using `ui.news.back.dashboard` or `ui.news.back.welcome`, then `<NewsPanel config hideHeading />` with no cap). Add `.sk-news-back` styling to `news-panel.css` (tokens only). Add keys `ui.news.back.dashboard`, `ui.news.back.welcome` and `ui.nav.news` in en and draft uk
    - Test here: `newsBackTarget(true)` gives the dashboard route and `newsBackTarget(false)` the welcome route (`test/ui.news-link-model.property.test.ts`, example cases). The screen itself needs the Shell, so its jsdom tests are written in task 3.1
    - _Requirements: 3.1, 3.12, 9.1_

- [ ] 3. Shell wiring: nav and gating
  - [ ] 3.1 Wire the News screen, nav item and gate into the Shell
    - In `shell.tsx`: import `Newspaper` and `NewsScreen`; add the NAV item `{ screen: 'news', key: 'ui.nav.news', Icon: Newspaper }` after Guide and before Privacy; add `'news'` to `OPEN_ACCESS`; compute `gated` (`news` route with `config.news === null` becomes `not-found`) before `effective`; filter the nav by `config.news !== null` for the News item; render `<NewsScreen config backTo={newsBackTarget(isOpen)} />` when `screen === 'news' && !replaceRoute`
    - Tests: create `test/news.screen.test.tsx` (Welcome-less mount at `#/news` with and without a session): one `h1` equal to `ui.news.title`, back link `href` is `#/welcome` with no session and `#/dashboard` with a session, order banner then list then attribution then not-advice note, no second heading with the page's text, section has an accessible name, every item shown (12 of 12), open with a blocking session state still shows the screen. Create `test/ui.news-nav.test.tsx`: `ui-P77 nav: News item only with a session and news enabled` over {session, none} × {news, `news: null`} × {`en`, `uk`} (item after Guide, before Privacy, `aria-current` at `#/news`, icon `aria-hidden`, no nav with no session). Update `ui.shell.test.tsx` (nav-link count 7 to 8, add the 7 case for `oneTypeNoNews`, add a `#/news` case with heading `ui.news.title`) and `ui.guide-shell.test.tsx` (Guide, News, Privacy order; no-news case keeps Guide before Privacy)
    - Test: `news.route-gating.property.test.tsx` with `ui-P75 news-route: gated by config.news` (design Property 2: any valid config, news set or null, session none or demo, `en` and `uk` through the stored locale preference; route on gives the panel and the heading, route off gives not-found, no news UI anywhere, no `/api/*` request, no flag chunk call with a non-empty list)
    - _Requirements: 1.4, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 8.2, 8.3, 8.4, 8.5, 10.1, 10.3, 11.2, 11.4_
    - _Properties: P2, P4_

- [ ] 4. `suggest` option on `useNewsCountry`
  - [ ] 4.1 Add the option and set the call sites
    - In `use-news-country.ts` add `UseNewsCountryOptions` and the `suggest` parameter (default `true`): `needSuggestion` requires `suggest`, and `resolveNewsCountry` receives `suggestion: suggest ? suggestion : null`. Change nothing else in the file. In `news-panel.tsx` pass `{ suggest: true }` explicitly. In `settings/news-section.tsx` pass `{ suggest: false }`
    - Update `test/news.settings.test.tsx`: test 1 seeds an explicit `GB` (the suggestion is no longer shown in Settings), expects "Current country: United Kingdom", then chooses `XX` and checks both stores; test 4 gains "no `/api/where` call even with no choice and suggestions on" (design, existing tests table)
    - Test: `news.where-scope.property.test.tsx` with `news-P68 where: requested only on the news screen before a choice` (design Property 6): the screen × state matrix with `it.each`, the visit-all-screens total of at most 1 (`fc.shuffledSubarray`), the `news: null` zero case, and the hook-level case that `suggest: false` never reports `suggested`. At this point Welcome and Dashboard still mount the panel with `suggest: true`, so write the matrix now and mark the welcome and dashboard rows to be enabled in tasks 6.2 and 7.1 by a single `const CARDS_LANDED = false` switch that those tasks flip; the News, Settings, Privacy, Guide, Library, Timeline and Members rows run now
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 11.6_
    - _Properties: P6_

- [ ] 5. Migrate the news tests to `#/news`
  - [ ] 5.1 Mount the news UI tests through the News screen
    - `test/news.panel.test.tsx`: every `mountApp` gets `hash: '#/news'`. The error test's "page stays usable" asserts the back link and the disclaimer footer instead of the demo button. The null-news test also opens `#/news` and expects not-found with no calls. Leave the cap test as it is for now (Welcome still has the slot); it is replaced in 6.2
    - `test/news.country-ui.test.tsx`: banner, picker and invalid-value tests mount `#/news`. Leave the `/api/where` call-count block for 7.1, when the Dashboard stops mounting the panel (it stays green meanwhile because the memo makes one call)
    - Run `pnpm vitest run packages/skeleton-key/test/news` and confirm green. Record each changed test and its reason in the working notes for the usage log
    - _Requirements: 4.1, 4.2, 4.3, 3.4 to 3.10, 11.8, 11.9_

- [ ] 6. Link model, card and Welcome
  - [ ] 6.1 Add the pure link model and its property
    - In `news-link-model.ts` add `NewsLinkInput`, `NewsLinkModel` and `newsLinkModel({ explicitCountry, locale })` (`href` from `serializeHash({ screen: 'news' })`, `countryCode` from `toCountryCode`, `countryName` from `countryDisplayName`, null exactly when the code is null; total, never throws)
    - Test: `test/ui.news-link-model.property.test.ts` with `ui-P78 news-link-model: country shown only when chosen` (pure half of design Property 5, arbitraries from design), plus examples for `newsBackTarget`
    - _Requirements: 6.3, 6.4, 11.5_
    - _Properties: P5 (pure half)_
  - [ ] 6.2 Add the card and put it on Welcome
    - Create `screens/news/news-link-card.tsx` (`NewsLinkCard({ config })`, null when `config.news === null`; `useNewsCountry(config, { suggest: false })`; `FlagProvider codes` empty without an explicit choice; `data-slot="news-link"`; `Newspaper` icon `aria-hidden`; h2, one sentence, optional country line with `FlagIcon` and `countryDisplayName`, link to `serializeHash({ screen: 'news' })`) and `news-link.css` (tokens only, wraps at 390 px, link at least 40 px high). Add keys `ui.news.card.title`, `.body`, `.link`, `.country` in en and draft uk. In `welcome.tsx` replace `<NewsSlot config maxItems={10} />` with `<NewsLinkCard config={config} />` in the same place (after the card grid, outside `ul.sk-welcome-cards`) and drop the `NewsSlot` import and the stale comment
    - Update tests: `ui.welcome.test.tsx` (News_Link_Card present iff news, `[data-slot="news-link"]`, no requests, counts of cards and steps stay 3); `news.panel.test.tsx` replace "caps the Welcome list at 10 and the Dashboard list at 5" with "shows every item on the News screen (12 of 12) and none on Welcome" (the Dashboard half comes in 7.1)
    - Tests in `news.route-gating.property.test.tsx`: `ui-P76 news-link: welcome and dashboard make no news request` (Welcome pages now; Dashboard added in 7.1) and the DOM half of `ui-P78` (card shows the country name and one `aria-hidden` flag only with a stored valid choice; never with a suggestion on the wire or only the default). Flip the Welcome row of the `news-P68` matrix on
    - _Requirements: 4.4, 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.8, 6.9, 9.5, 9.6, 11.3, 11.5, 11.8_
    - _Properties: P3 (Welcome half), P5 (DOM half), P6_

- [ ] 7. Dashboard card and cleanup
  - [ ] 7.1 Put the card on the Dashboard and delete `NewsSlot`
    - In `dashboard.tsx` replace `<NewsSlot config maxItems={5} />` with `<NewsLinkCard config={config} />` at the end of the view and drop the import. Delete `src/ui/app/news-slot.tsx`. Confirm nothing imports it (`pnpm typecheck`). Check the card's spacing against the Dashboard container and add a scoped `margin-block-start` in `news-link.css` only if the container has no gap
    - Update tests: `ui.dashboard.test.tsx` (card at the end of the populated and the empty Dashboard, link `#/news`, existing link-name queries still unique); `ui.two-config-mount.test.tsx` (add `[data-slot="news-link"]` to the null checks and a `#/news` visit that renders not-found); `news.country-ui.test.tsx` rewrite the `/api/where` call-count block as "once on the News screen only" (1 call on `#/news`; `#/welcome`, `#/settings` and the demo Dashboard add 0), keeping the explicit-choice and suggestions-disabled cases with the screens loop; `news.panel.test.tsx` cap replacement gains "and none on the Dashboard"
    - Extend `ui-P76` to the Dashboard (demo session, all stored states) and flip the Dashboard row of `news-P68` on (remove the `CARDS_LANDED` switch)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 9.9, 11.3, 11.6, 11.8, 11.9_
    - _Properties: P3, P6_

- [ ] 8. Privacy and footer wording
  - [ ] 8.1 Reword the copy and link the News page from the privacy panel
    - Rewrite `ui.welcome.footer.privacy`, `ui.privacy.news.text` and `ui.privacy.news.where` in en and uk as in design.md §7 and §8. Add `ui.privacy.news.link` and render the link in the news block of `privacy.tsx` (only with news on, after `ui.privacy.news.sources`). Re-grep every `ui.guide.*` string for a sentence that names news together with the welcome page; the expected result is none (only `ui.guide.fields.settings.newsCountry` and `.newsSuggestionDisabled`, which stay true). If one is found, reword it and update the claims ledger row in `.kiro/specs/folder-guide/design.md`
    - Tests: `test/ui.news-page-i18n.test.ts` with `ui-P79 news-page copy: new keys complete and boundary-safe` (design Property 7); in `test/news.privacy.test.tsx` add "the News link has `href` `#/news` with news on and is absent with `news: null`" and leave the existing tests unchanged (design, Deviation 2)
    - _Requirements: 8.1, 8.6, 8.7, 8.8, 8.9, 8.10, 9.1, 9.2, 9.3, 9.4, 11.7_
    - _Properties: P7_

- [ ] 9. Natural Ukrainian copy
  - [ ] 9.1 Review and finalise the Ukrainian strings
    - Read the new and reworded Ukrainian strings next to the existing labels («Головна», «стартова сторінка», «тека», «Новини»). Fix wording that reads as a word-for-word translation. Re-run `ui-P79`, `i18n.completeness`, the boundary-phrase checks and `foundation.test.ts`. Note glossary choices for the usage log
    - _Requirements: 9.1, 9.2, 9.3_
    - _Properties: P7_

- [ ] 10. OpenImmi uses the Glovebox colour style
  - [ ] 10.1 Copy the Glovebox token values into OpenImmi's theme
    - Make `apps/openimmi/src/theme.css` carry the same token values as `apps/glovebox/src/theme.css` in the light, system-dark and `data-theme` dark blocks (same token set, copied values, no cross-app import, no new token). Keep OpenImmi's own comment, name, tagline and locale. Align `THEME_COLOR` and `BACKGROUND_COLOR` in `apps/openimmi/scripts/pwa-options.ts` and the colours in `apps/openimmi/scripts/generate-icons.ts` with Glovebox's, and regenerate the icons (the generator needs only `pngjs`)
    - Update tests deliberately: `apps/glovebox/src/theme.property.test.ts` drops the "differs from OpenImmi" assertions and keeps literal values, completeness and contrast; `apps/openimmi/src/theme.property.test.ts` gains a literal-value and token-set completeness check; `app-P64` and `ui-P61` must pass. Update `.kiro/steering/design.md` and the README look line if they describe a distinct palette
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6_

- [ ] 11. Visual loop
  - [ ] 11.1 Check the screens through the browser MCP
    - The human runs the dev server (ask once if it is not running; check `http://localhost:5173`; never start it in the agent shell). With the Chrome DevTools MCP at 1280 px and 390 px, light and dark, `en` and `uk`: the News screen (loading, items, error if reachable), Welcome with a chosen country and without, the Dashboard end card, the header nav with a session at 390 px, the privacy News link. Confirm: one `h1`, no horizontal page scroll at 390 px with long Ukrainian text, visible focus on the back link, Change, picker, headline links and card link, targets at least 40 px, the flag only beside a visible country name. Keyboard walk: skip link, nav, back link, Change, picker, headlines, card link. Save evidence and issues to `docs/visual-check/news-page/` (and fix issues against `design.md`). If the MCP cannot save screenshots into the repo, record what was seen and what remains for the human, as in `docs/visual-check/folder-guide/`
    - _Requirements: 6.9, 8.5, 9.5, 10.2, 10.3, 10.4, 10.5_

- [ ] 12. Privacy audit
  - [ ] 12.1 Run privacy-auditor by hand on the diff
    - Apply the privacy-auditor checklist to `git diff` of the files this spec touched: no request other than same-origin `/api/news` (News screen only) and `/api/where` (News screen only, before a choice); `connect-src 'self'` and both `_headers` unchanged; no new dependency; no logging of items, URLs, countries or errors; no `dangerouslySetInnerHTML` or `innerHTML`; links keep `rel="noopener noreferrer"`; the card writes nothing; IndexedDB untouched. Fix any violation and record the result in the usage log
    - _Requirements: 3.8, 3.9, 9.7, 9.8, 11.10_

- [ ] 13. Full verification
  - [ ] 13.1 Full suite, lint, typecheck, builds
    - Run `FC_NUM_RUNS=1000 pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, the foundation guard and the style-hash check. Confirm both apps' `public/_headers` are unchanged. Record any property failure under "PBT findings" with the shrunk counterexample and the fix; never weaken a property without saying why
    - _Requirements: 9.4, 9.5, 11.1, 11.10, 11.11_
    - _Properties: P1 to P7_

- [ ] 14. Records and handoff
  - [ ] 14.1 Steering, usage log, progress and the redeploy note
    - Update `.kiro/steering/tech.md` and `structure.md`: the `#/news` route, the `suggest` option, `NewsLinkCard`/`news-link-model`, the removed `NewsSlot`, the new test names (`ui-P75` to `ui-P79`, `news-P68`) and files, and that `NewsPanel` lives only on the News screen. Append a dated entry to `docs/kiro-usage-log.md` (Kiro features used, output, decisions and deviations with reasons, the changed existing tests and why, PBT findings, surprises). Update `docs/progress.md` after every task and at the end with: "news-page complete. **Ready for human: redeploy both apps** (`pnpm --filter openimmi run deploy`, then `pnpm --filter glovebox run deploy`; needs `wrangler login`), then smoke-test the News page and the card on the live URLs, finish the visual-check items in `docs/visual-check/news-page/`, and `git push`." The kit is shared, so Glovebox needs the redeploy too, even though it has no news. Ensure `requirements.md` and `design.md` "Deviations from planning" are current. Do not push
    - _Requirements: 12.1, 12.2, 12.3, 12.4_

## Notes

- All properties are required tasks. `ui-P77` and `ui-P79` are example tests over finite data, as the design states, and keep their property IDs.
- Tasks 4.1 to 7.1 share one `CARDS_LANDED` switch in `news.where-scope.property.test.tsx` so the suite stays green while Welcome and the Dashboard still mount the panel. Task 7.1 removes the switch.
- Task 11.1 needs a running dev server; ask the human to start `pnpm --filter openimmi dev` if it is not running.
- Redeploy and `git push` are the human's, after task 14.1.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["3.1"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["5.1"] },
    { "id": 6, "tasks": ["6.1"] },
    { "id": 7, "tasks": ["6.2"] },
    { "id": 8, "tasks": ["7.1"] },
    { "id": 9, "tasks": ["8.1"] },
    { "id": 10, "tasks": ["9.1"] },
    { "id": 11, "tasks": ["10.1"] },
    { "id": 12, "tasks": ["11.1"] },
    { "id": 13, "tasks": ["12.1"] },
    { "id": 14, "tasks": ["13.1"] },
    { "id": 15, "tasks": ["14.1"] }
  ]
}
```
