# Requirements Document

## Introduction

The official-news headlines (kit news module, spec `news-feed`) render as a 10-item list on the welcome page and as a 5-item panel on the Dashboard. The list makes the welcome page very long. This spec moves the headlines to a dedicated kit screen, **News**, at the hash route `#/news`. The welcome page and the Dashboard keep only one compact link card each.

The News screen reuses the existing `NewsPanel`, `CountryBanner` and country picker, so the loading, error, unconfigured and empty states, the "Page updated" label, the attribution, the last-updated line and the "official text, not advice" note are unchanged. The panel gains no new request, no new endpoint and no new storage key.

Current behaviour found in the code (the basis for the criteria below):

- `NewsSlot` renders `NewsPanel` on Welcome (`maxItems` 10) and on the Dashboard (`maxItems` 5). Both fetch `/api/news?country=XX` on mount.
- `useNewsCountry` calls `/api/where` (once per page load, through `loadSuggestedCountry`) in every component that uses it while no explicit choice exists and suggestions are on. Two components use it: `NewsPanel` and the Settings `NewsSection`. So today **Settings also triggers `/api/where`**. Requirement 5 closes this.
- `ui.welcome.footer.privacy` says "Only static files and public headlines are requested from the server." After this change the welcome page requests no headlines, so the sentence is rewritten (Requirement 8).
- The header nav lists Dashboard, Library, Timeline, Members, Settings, Guide, Privacy. It renders only with a session.

Constraints from workspace steering apply: domain-free kit (D-13), one-way imports (D-14), an app is a config (D-15), same-origin requests only with the CSP unchanged (`connect-src 'self'`), no new dependency, typed i18n in English and Ukrainian with `Intl.PluralRules`, no eligibility or "you must" wording, design tokens only, WCAG AA. The change is kit-only. It adds no public export and no `AppConfig` field.

Sequencing: implement after `folder-guide` and `glovebox-app-and-starter` land. Both touch `shell.tsx`, `route.ts` and `welcome.tsx`.

## Glossary

- **Kit**: the package `@skeleton-key/kit` in `packages/skeleton-key`.
- **News_Screen**: the new kit screen at `#/news`, `ui/screens/news/news-screen.tsx`.
- **News_Panel**: the existing `NewsPanel` component. It fetches and renders the headlines.
- **Country_Banner**: the existing "Showing news for … · Change" banner with its country picker and flags.
- **News_Link_Card**: the new compact card with a link to `#/news`. It appears on the Welcome_Page and on the Dashboard.
- **News_Link_Model**: the pure module `ui/screens/news/news-link-model.ts` that decides what the News_Link_Card shows.
- **Shell**: `ui/app/shell.tsx`, which renders the header, the navigation and the current screen.
- **Header_Nav**: the segmented navigation in the Shell header. It is shown only when a session is open.
- **Welcome_Page**: the welcome screen (`screens/welcome/welcome.tsx`).
- **Dashboard**: the dashboard screen (`screens/dashboard/dashboard.tsx`).
- **Settings_News_Section**: `screens/settings/news-section.tsx`.
- **Privacy_Panel**: the privacy screen at `#/privacy`.
- **Guide**: the screen at `#/guide` and its claims ledger in `.kiro/specs/folder-guide/design.md`.
- **Chosen_Country**: an explicit country choice stored in the preferences store or in vault settings. It is what `useNewsCountry` reports as `source: 'explicit'`.
- **News_Enabled**: `config.news !== null`.
- **News_Requests**: any request to `/api/news` or `/api/where`.

## Requirements

### Requirement 1: News route

**User Story:** As a visitor, I want a stable address for the news, so that I can open it with or without a folder and share or bookmark it.

#### Acceptance Criteria

1. THE Kit SHALL add the screen `news` to the `Route` type in `ui/app/route.ts`, and `parseHash('#/news')` and `parseHash('#/news?x=1')` SHALL both return `{ screen: 'news' }`. [P1]
2. FOR EVERY route including `{ screen: 'news' }`, `parseHash(serializeHash(route))` SHALL equal the route, `serializeHash` SHALL start with `#/`, and `parseHash` SHALL NOT throw. THE existing tests named `ui-P56 route: …` SHALL include `news` in their route arbitrary and SHALL otherwise stay as they are. [P1]
3. WHEN the hash names an unknown screen, THE Shell SHALL still show the not-found screen. [P1]
4. THE Shell SHALL add `news` to `OPEN_ACCESS`, so that the News_Screen opens with no session, with a demo session, with a real session, and while a blocking session state replaces other routes, like `welcome`, `privacy` and `guide`.
5. THE Shell SHALL set the page heading of the News_Screen from `ui.news.title` ("Official news").
6. WHILE a session is open, WHEN the user opens `#/news`, THE Shell SHALL keep the session untouched, and a later navigation back SHALL find the previous screen's state as it does for the other open-access screens.

### Requirement 2: News route is off when the app has no news

**User Story:** As a maintainer of an app without news (Glovebox, the starter), I want no trace of the news page, so that the template stays configurable and private.

#### Acceptance Criteria

1. WHERE News_Enabled is false and the hash is `#/news`, THE Shell SHALL treat the route as `not-found`: it SHALL show the not-found screen and its heading, SHALL NOT mount the News_Screen or the News_Panel, and SHALL run no news code that makes a request. [P2]
2. WHERE News_Enabled is false, THE Kit SHALL make no News_Requests on any screen, including Welcome, Dashboard, Settings, Privacy and Guide, with and without a session. [P2]
3. WHERE News_Enabled is false, THE Header_Nav SHALL render no News item, THE Welcome_Page and the Dashboard SHALL render no News_Link_Card, and no element in the page SHALL have an `href` equal to `serializeHash({ screen: 'news' })`. [P2]
4. THE criteria above SHALL hold for any valid `AppConfig` with `news` null, in `en` and `uk`. [P2]
5. THE not-found screen for `#/news` SHALL link back to the dashboard or the welcome page exactly as it does for any other unknown route.

### Requirement 3: News screen content

**User Story:** As a reader, I want one calm page with the country, the full list of headlines and the usual notes, so that I can read the news without the rest of the welcome page around it.

#### Acceptance Criteria

1. WHERE News_Enabled is true, THE News_Screen SHALL render, in this order: the page heading (the Shell's `h1`), the Country_Banner with the country picker and flags, the full list of headlines, the attribution and last-updated line, and the "official text, not advice, check the official guidance" note.
2. THE News_Screen SHALL reuse the existing `NewsPanel` with no item cap. THE Kit SHALL make `maxItems` optional on `NewsPanel` and `NewsSlot`'s replacement, and WHEN it is absent THE panel SHALL render every item the response contains. `capItems` SHALL stay for callers that pass a number. [P3]
3. THE News_Screen SHALL NOT render a second heading with the same text as the Shell `h1`. THE `NewsPanel` SHALL accept a prop that hides its own `h2`, and the News_Screen SHALL label the section through the page heading (`aria-labelledby` or `aria-label`) so that the section keeps an accessible name.
4. THE News_Screen SHALL request exactly `/api/news?country=<code>` from the same origin, once per mounted country, with `credentials: 'omit'` and `referrerPolicy: 'no-referrer'`, as `NewsPanel` does today.
5. WHILE the request is pending, THE News_Screen SHALL show the loading state with `aria-busy="true"`.
6. IF the request fails, returns a non-2xx status or invalid JSON, or the browser is offline, THEN THE News_Screen SHALL show the message for the code `NEWS_UNAVAILABLE` and the "Try again" button, and the rest of the page SHALL stay usable.
7. IF the response has `configured: false`, THEN THE News_Screen SHALL show the "No sources yet" state. IF the response has no items, THEN THE News_Screen SHALL show the empty state.
8. THE News_Screen SHALL show for each item its title, the date for the active locale, the source label, the plain-text summary, and the "Page updated" label when `kind` is `page-updated`. THE News_Screen SHALL render titles and summaries as React text children and SHALL NOT use `dangerouslySetInnerHTML` or `innerHTML`.
9. THE News_Screen SHALL render each headline as an anchor with an `https:` href, `rel="noopener noreferrer"`, `target="_blank"` and visible text saying it opens an external site.
10. THE News_Screen SHALL show the response's attribution text and `updatedAt` when present.
11. THE count line SHALL use `tPlural('ui.news.count', n)` with `n` equal to the number of items shown, so that Ukrainian uses one, few, many and other.
12. THE News_Screen SHALL contain a link back to `#/dashboard` WHILE a session is open and to `#/welcome` WHILE no session is open, labelled by an existing or new `ui.news.back.*` key, like the Guide's back link.

### Requirement 4: Country choice stays on the news page

**User Story:** As a visitor, I want to see and change which country the news is for, where the news is.

#### Acceptance Criteria

1. THE News_Screen SHALL show the Country_Banner in the same three forms as today: a suggestion with "Use this country" and "Change", an explicit choice, and the configured default.
2. WHEN the user chooses a country, THE Kit SHALL store it as today (preference `newsCountry`, and `Vault_Settings.newsCountry` through `session.save` while a session is open and writable) and refetch the headlines. THE storage keys, the `INVALID_COUNTRY` code and the announcement `ui.news.announce.country` SHALL be unchanged.
3. WHEN focus leaves the picker, THE Country_Banner SHALL return focus to "Change", as today.
4. THE Kit SHALL load the flag chunk through `FlagProvider` only on screens that show a flag (the News_Screen, and the News_Link_Card when a Chosen_Country exists). WHERE News_Enabled is false, THE Kit SHALL NOT request the flag chunk.

### Requirement 5: `/api/where` only on the News screen, only before a choice

**User Story:** As a privacy-conscious user, I want the one geographic hint requested only when I look at the news and have not chosen a country.

#### Acceptance Criteria

1. THE hook `useNewsCountry` SHALL take an option `suggest` (default `true`). WHEN `suggest` is `false`, THE hook SHALL NOT call `loadSuggestedCountry` and SHALL resolve the country from the explicit choice, then the app default, with `source` equal to `explicit` or `default`. [P6]
2. THE News_Screen's `NewsPanel` SHALL use `suggest: true`. THE Welcome_Page's and the Dashboard's News_Link_Card SHALL use `suggest: false`. THE Settings_News_Section SHALL use `suggest: false`. [P6]
3. WHILE the News_Screen is not mounted, THE Kit SHALL make no request to `/api/where` on any screen. [P6]
4. WHEN the News_Screen is mounted, News_Enabled is true, no Chosen_Country exists and suggestions are not disabled, THE Kit SHALL call `/api/where` at most once per page load, and SHALL show the Country_Banner only after the hint arrived or failed, as today. [P6]
5. WHILE a Chosen_Country exists or `newsSuggestionDisabled` is true, THE Kit SHALL make no `/api/where` request on any screen. [P6]
6. THE Settings_News_Section SHALL show the current country as the Chosen_Country, or else the app default, and SHALL NOT show a suggested country, because it no longer asks for one. THE "Don't suggest my country" switch and the "Change country" control SHALL work as today.
7. THE `news-P65 country` resolver and `resolveNewsCountry` SHALL stay unchanged. THE `news-P66 worker` property and the Worker SHALL stay unchanged.
8. THE `/api/where` response handling, the single-flight memo `loadSuggestedCountry` and `resetSuggestedCountryForTest` SHALL stay unchanged.

### Requirement 6: Welcome page link card

**User Story:** As a first-time visitor, I want a short welcome page with a clear way to the news, so that I do not scroll through headlines to reach the steps.

#### Acceptance Criteria

1. WHERE News_Enabled is true, THE Welcome_Page SHALL replace the headline list with one News_Link_Card, in the place where the News_Slot was (after the card grid, before the three-step list).
2. THE News_Link_Card SHALL show an icon, the title `ui.news.card.title`, one sentence `ui.news.card.body`, and a link whose `href` equals `serializeHash({ screen: 'news' })`, labelled `ui.news.card.link`. [P5]
3. WHERE a Chosen_Country exists, THE News_Link_Card SHALL also show the country's name from `countryDisplayName` and its flag through `FlagIcon` (`aria-hidden`, beside the visible name). WHERE no Chosen_Country exists, THE News_Link_Card SHALL show neither a country name nor a flag, and SHALL NOT show the app default or a suggestion. [P5]
4. THE News_Link_Model SHALL be a pure function `newsLinkModel({ explicitCountry, locale })` returning `{ href, countryCode | null }`, so that criteria 2 and 3 are testable without React. [P5]
5. THE Welcome_Page SHALL make no News_Requests: it SHALL NOT fetch `/api/news` and SHALL NOT call `/api/where`, in every session state (none, remembered, needs-permission) and with or without a Chosen_Country. [P3]
6. THE Welcome_Page SHALL NOT render the News_Panel, the Country_Banner, any headline, any attribution line or the "official text, not advice" note.
7. THE News_Link_Card SHALL read the Chosen_Country from the preferences store (an IndexedDB read) and the open vault's settings only. It SHALL write nothing.
8. THE rest of the Welcome_Page (hero, Start_Block, mode card, privacy and files cards, steps, footer) SHALL be unchanged except for Requirement 8.1.
9. THE News_Link_Card SHALL keep its layout at 390 px width with long Ukrainian text, with no horizontal page scroll.

### Requirement 7: Dashboard link card

**User Story:** As a returning user, I want the Dashboard to stay about my dates and documents, so that headlines do not push them down.

#### Acceptance Criteria

1. WHERE News_Enabled is true, THE Dashboard SHALL replace the 5-headline panel with the same News_Link_Card component and model as the Welcome_Page, in the place where the News_Slot was (at the end of the page). [P5]
2. THE Dashboard SHALL make no News_Requests. [P3]
3. THE decision to use the same card on the Dashboard rather than a shorter list is recorded in "Deviations from planning" (item 3). The reason is consistency: one entry point, one place where headlines load, and no second place where the country banner or `/api/where` could appear.
4. THE Dashboard's empty, loading and error states SHALL be unchanged, and the News_Link_Card SHALL render in every Dashboard state where the News_Slot rendered before.

### Requirement 8: Header nav item and copy that named the welcome page

**User Story:** As a user with a folder open, I want News one click away from any screen, and I want the app's wording to stay true.

#### Acceptance Criteria

1. THE Shell SHALL rewrite `ui.welcome.footer.privacy` in `en` and `uk` so that it no longer says that public headlines are requested from the welcome page. THE new text SHALL say only that there is no analytics or telemetry and that the page requests static files. [P7]
2. WHILE a session is open and News_Enabled is true, THE Header_Nav SHALL show a News item with the `Newspaper` icon (stroke 1.75, size 16, `aria-hidden`), the text `ui.nav.news` ("News"), and `aria-current="page"` while the route is `#/news`. THE item SHALL come after Guide and immediately before Privacy. [P4]
3. WHILE no session is open, THE Shell SHALL NOT render the Header_Nav and SHALL NOT render a News item in the header, as for every other item. [P4]
4. WHERE News_Enabled is false, THE Header_Nav SHALL NOT contain a News item. [P4]
5. THE Header_Nav SHALL remain a single scrolling row at 390 px with its existing edge fade.
6. THE existing Guide block on the Welcome_Page (`WhereToStart`) SHALL stay unchanged.
7. THE Privacy_Panel news block (visible only when News_Enabled is true) SHALL keep `ui.privacy.news.heading`, `.text`, `.api`, `.where` and `.sources`. IF any of these says where headlines appear, THEN the sentence SHALL be reworded to name "the News page". `ui.privacy.news.where` SHALL say that the hint is read once, only on the News page, only before a country is chosen. THE disclosure of `/api/news` and `/api/where` SHALL stay accurate and complete. [P7]
8. THE Privacy_Panel SHALL show a link to `#/news` inside its news block, labelled `ui.privacy.news.link`, only when News_Enabled is true. THE link SHALL add no request to the network monitor's list.
9. THE Guide SHALL make no statement about where headlines appear. THE claims ledger in `folder-guide/design.md` SHALL be checked, and the only news-related Guide strings are `ui.guide.fields.settings.newsCountry` and `.newsSuggestionDisabled` ("where the app shows news"), which stay true. IF any `ui.guide.*` string mentions the welcome page together with news, THEN it SHALL be reworded and the ledger row SHALL be updated. [P7]
10. THE Settings_News_Section help texts SHALL stay accurate: `ui.settings.news.noSuggest.help` ("the app does not ask the site for a country suggestion") SHALL stay as it is.

### Requirement 9: Localised, domain-free and private

**User Story:** As the maintainer, I want the change to obey the foundation rules.

#### Acceptance Criteria

1. THE Kit SHALL define every new string for both `en` and `uk` with the same placeholders. THE new keys are `ui.nav.news`, `ui.news.card.title`, `ui.news.card.body`, `ui.news.card.link`, `ui.news.card.country` (with `{country}`), `ui.news.back.dashboard`, `ui.news.back.welcome` and `ui.privacy.news.link`. THE existing missing-key and slot test SHALL pass. [P7]
2. THE Ukrainian copy SHALL be natural and not a word-for-word translation, SHALL use "тека" for folder where a folder is named, and SHALL pass the same boundary-phrase check as English.
3. THE new copy SHALL contain no eligibility wording and no "you must" or "you need to" wording in either language, checked by `findBoundaryViolation` over every new key. [P7]
4. THE new Kit source files and locale files SHALL pass the denylist scan in `foundation.test.ts`, and this spec SHALL add no word to `foundation.denylist.json`. THE Kit SHALL hard-code no app name, host name or country list.
5. THE News_Screen and the News_Link_Card SHALL use only design tokens in CSS, no colour literals, no inline styles and no unreduced motion, so that `ui.refresh-guard` passes. THE card SHALL convey its state with an icon and a visible word as well as colour.
6. THE Kit SHALL add no dependency. Icons SHALL come from the installed `lucide-react` and flags from `country-flag-icons` through `FlagIcon`.
7. THE CSP in each app's `public/_headers` SHALL be unchanged, with `connect-src 'self'`. THE Kit SHALL make no request to any origin other than the page's own.
8. THE Kit SHALL log no news item, URL, country or error text. Errors SHALL be shown by code.
9. THE Kit SHALL add no `AppConfig` field and no public export. `NewsSlot` SHALL be removed or reduced to the Settings-slot behaviour, and no file outside `ui/` SHALL change except locale files and tests.

### Requirement 10: Accessibility and visual fit

**User Story:** As a reader under stress who may be reading a second language, I want a calm, legible page that works with a keyboard.

#### Acceptance Criteria

1. WHEN the route changes to `#/news`, THE Shell SHALL move focus to the page heading, as for other route changes.
2. THE News_Screen and the News_Link_Card SHALL be reachable and operable by keyboard, with a visible focus ring on every interactive element and targets at least 40 px high.
3. THE News_Screen SHALL contain exactly one `h1`, and the list SHALL have an accessible name from `ui.news.list.label`.
4. THE long Ukrainian headlines, titles and country names SHALL wrap (`sk-wrap`, `overflow-wrap: anywhere`) and SHALL cause no horizontal page scroll at 390 px.
5. THE visual check SHALL record evidence in `docs/visual-check/` from the Chrome DevTools MCP at 1280 px and 390 px, in light and dark, in `en` and `uk`, for the News_Screen, the welcome page (with a Chosen_Country and without), the Dashboard and the header nav with a session. THE human SHALL run the dev server; the agent SHALL NOT start it.

### Requirement 11: Tests

**User Story:** As a reviewer, I want the privacy behaviour pinned by tests, and I want existing news tests changed deliberately and never weakened.

#### Acceptance Criteria

1. THE test `ui-P56 route` SHALL cover `news` (Requirement 1.2). [P1]
2. THE test `ui-P75 news-route: gated by config.news` SHALL, for any valid config and session state, assert Requirement 2 and that `#/news` renders the News_Screen only when News_Enabled is true. [P2]
3. THE test `ui-P76 news-link: welcome and dashboard make no news request` SHALL, with the fetch guard installed and an `/api/*` recording fake, assert zero `/api/news` and zero `/api/where` calls on Welcome and Dashboard, for any config, with and without a Chosen_Country, with suggestions on and off. [P3]
4. THE test `ui-P77 nav: News item only with a session and news enabled` SHALL assert Requirement 8.2 to 8.4 over the product of {session, no session} × {news set, news null}. [P4]
5. THE test `ui-P78 news-link-model: country shown only when chosen` SHALL assert Requirement 6.3 and 6.4 over arbitrary explicit values (absent, valid, invalid) and locales. [P5]
6. THE test `news-P68 where: requested only on the news screen before a choice` SHALL, for every screen in {welcome, dashboard, library, timeline, members, settings, privacy, guide, news} and every state in {no choice, explicit choice, suggestions disabled}, assert that `/api/where` is called once on `news` with no choice and never otherwise. [P6]
7. THE test `ui-P79 news-page copy: new keys complete and boundary-safe` SHALL assert Requirement 9.1 and 9.3 and the rewritten texts of Requirement 8.1 and 8.7. [P7]
8. THE jsdom tests SHALL assert: the News_Screen renders the list and the banner; Welcome renders the link card and no panel; the News_Screen shows the loading, error with retry, unconfigured and empty states; the rewritten Settings behaviour (Requirement 5.6).
9. THE following existing tests SHALL be updated deliberately, each with the reason noted in the usage log, and SHALL NOT be weakened (every assertion that moves to the News_Screen keeps its strength):
   - `news.panel.test.tsx`: mounts the panel through `#/news`, not through Welcome. THE test "caps the Welcome list at 10 and the Dashboard list at 5" is replaced by "shows every item on the News_Screen and none on Welcome or the Dashboard".
   - `news.country-ui.test.tsx`: the banner, picker and wording tests mount `#/news`. THE `/api/where call counts` block changes from "exactly once, across screens" to "exactly once, on the News_Screen only, and zero on every other screen".
   - `news.settings.test.tsx`: the test "makes no /api/where call after a choice or with suggestions disabled" stays and gains "Settings makes no /api/where call even with no choice".
   - `news.privacy.test.tsx`: the network-list test opens `#/news` before it emits the `/api/news` entry.
   - `ui.welcome.test.tsx`: "renders the News_Slot only when news is configured, and requests nothing" becomes "renders the News_Link_Card only when news is configured, and requests nothing".
   - `ui.dashboard.test.tsx` and `ui.shell.test.tsx`: assertions on the news slot or the nav item list are updated for the card and the News item.
10. THE news privacy tests that stay as they are SHALL keep passing: `news-P65 country`, `news-P66 worker`, the worker tests, the settings-logic tests and the `NETWORK_FORBIDDEN` fetch guard.
11. THE full suite SHALL pass at `FC_NUM_RUNS=1000`, with lint, typecheck and the foundation guard. THE Kit property tests with several `fc.assert` calls SHALL set an explicit timeout.

### Requirement 12: Documentation and logging

**User Story:** As a reviewer, I want the move recorded.

#### Acceptance Criteria

1. THE `docs/kiro-usage-log.md` SHALL gain an entry for this spec: the planning pass, the decisions in "Deviations from planning", the changed tests with reasons, and any PBT findings.
2. THE `tech.md` and `structure.md` steering SHALL be updated for the new route, the `suggest` option, the new test names and the `news-link` files.
3. THE `docs/progress.md` SHALL be updated after every task.
4. THE spec SHALL end its `requirements.md` with the section "Deviations from planning".

### Requirement 13: OpenImmi uses the Glovebox colour style

**User Story:** As the product owner, I want OpenImmi to look like Glovebox in colour, so that the two apps share one palette.

#### Acceptance Criteria

1. THE file `apps/openimmi/src/theme.css` SHALL declare the same token names with the same values as `apps/glovebox/src/theme.css` in the light, system-dark and `data-theme='dark'` blocks. The values SHALL be copied, with no cross-app import and no new token name.
2. THE OpenImmi app SHALL keep its own name, tagline and locale strings. Typography, shapes and layout SHALL stay as the kit defines them.
3. THE contrast checks SHALL pass: `ui-P61` over `CONTRAST_MATRIX` and `app-P64` in `apps/openimmi/src/theme.property.test.ts`.
4. THE tests that assert the two accents differ SHALL be updated deliberately. EACH app's own theme SHALL still be asserted complete (every design token present) and AA-compliant.
5. THE steering file `design.md` and the README SHALL not describe a distinct OpenImmi palette.
6. THE PWA `theme_color` and `background_color` and the icon colours of OpenImmi SHALL match the new palette.

## Deviations from planning

1. **Headlines move off the welcome page.** `planning/brief.md` §4.11 and `architecture.md` §7 say the public welcome page shows the news panel, and `news-feed` Requirement 12.1 and 12.11 render it on Welcome (10) and the Dashboard (5). By human decision the headlines now live on `#/news`. Welcome and Dashboard show a link card only. Impact: `news-feed` Requirements 12.1 and 12.11 are superseded; the demo success criterion 4 ("The welcome page shows today's official UK immigration headlines") now reads "the News page shows …", reached from the welcome page in one click.
2. **`/api/where` is no longer called from Settings.** `news-feed` Requirement 11.4 says the call happens "when no explicit choice exists and suggestions are enabled" from the News_Panel, but the code also called it from the Settings news section because both use `useNewsCountry`. The human asked that the call happen only when the News screen is shown. Settings now shows the chosen country or the default. Impact: a visitor who opens Settings first no longer sees a suggestion there; they see it on the News page.
3. **Dashboard uses the link card, not a short list.** One entry point to the news, one place where the banner and `/api/where` live, and a Dashboard that stays about the user's own dates. A 3 to 5 item teaser was considered and rejected because it would keep a fetch and the loading and error states on the Dashboard.
4. **The News_Link_Card shows the country only after an explicit choice.** Showing the default or a suggestion would need the `/api/where` call or would present a guess as a fact (`news-feed` Requirement 13.4).
5. **`ui.welcome.footer.privacy` is reworded.** The old sentence named "public headlines" as a request the welcome page makes, which is no longer true.
6. **Header nav gains one item.** The nav stays session-only (as in `folder-guide` Deviation 9). With no session the welcome card is the only way in.
7. **Property numbering.** Highest existing IDs found in the tests are `ui-P74`, `core-P47` and `news-P67`. New IDs are `ui-P75` to `ui-P79` and `news-P68`. The `[P…]` brackets use the local numbering: P1 route (extends `ui-P56`), P2 `ui-P75`, P3 `ui-P76`, P4 `ui-P77`, P5 `ui-P78`, P6 `news-P68`, P7 `ui-P79`. Renumber at implementation if another spec claims any of them.
8. **No new error code.** The only news error shown is `NEWS_UNAVAILABLE`; the country error stays `INVALID_COUNTRY` (Settings only). The route fallback for an app without news reuses the existing not-found screen.
9. **OpenImmi takes Glovebox's colours (human decision).** The `ui-visual-refresh` requirement that Glovebox keeps a visibly different accent is superseded. Impact: both apps share one palette; each app's theme is still tested for completeness and contrast.
