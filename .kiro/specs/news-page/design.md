# Design Document

## Overview

The official-news headlines render as a 10-item panel on the welcome page and a 5-item panel on the Dashboard. This spec moves them to one dedicated kit screen, **News**, at the hash route `#/news`. Welcome and the Dashboard keep one compact **News_Link_Card** each. The News screen reuses the existing `NewsPanel`, `CountryBanner` and country picker, so the loading, error, unconfigured and empty states, the "Page updated" label, the attribution, the last-updated line and the "official text, not advice" note do not change. No new request, endpoint, storage key, dependency, public export or `AppConfig` field is added.

Three behaviour changes follow from the move, and each is pinned by a property:

1. `NewsSlot` is deleted. Nothing outside the News screen mounts `NewsPanel`, so `/api/news` is requested only there.
2. `useNewsCountry` gains an option `suggest` (default `true`). Only the News screen asks for a suggestion. The link card and the Settings news section pass `suggest: false`. Today Settings also calls `/api/where`, because both use the same hook (requirements, "Current behaviour"). After this change `/api/where` is called only while the News screen is mounted, only before an explicit choice, and at most once per page load.
3. When `config.news` is `null`, the route `#/news` becomes `not-found`, the header nav has no News item, and no card renders. The template stays configurable and private.

Scope: kit only (`packages/skeleton-key/src/ui`, the two locale files, tests, steering and docs). No file outside `ui/` changes except the locale files. The apps need no edit; they get the change by rebuilding.

## Research: what the code does today

Read for this design (paths relative to `packages/skeleton-key`):

| Finding | Source | Consequence |
|---|---|---|
| `NewsSlot` renders `NewsPanel` when `maxItems` is a number, and an empty `div[data-slot=news]` otherwise. Only Welcome (10) and Dashboard (5) use it. Settings does **not** use it; it renders `NewsSection` inside its own `section[data-slot=news]`. | `src/ui/app/news-slot.tsx`, `welcome.tsx`, `dashboard.tsx` (last line of the view), `settings.tsx` | Delete `news-slot.tsx`. The Settings `data-slot="news"` section stays. |
| `NewsPanel` root is `section.sk-news-panel[data-slot=news]` with an `h2` from `ui.news.title`, the banner (built in, or the `banner` prop), then the body. It fetches `/api/news?country=<code>` when `ready && country !== null`, with `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, and an `AbortController`. | `news-panel.tsx` | Add `maxItems?`, `hideHeading?`. Everything else stays. |
| `useNewsCountry` reads the two preferences once, builds `buildNewsSettingsModel`, and runs `loadSuggestedCountry()` when `news !== null && stored !== null && explicit === null && !suggestionsDisabled`. `loadSuggestedCountry` is a page-wide single-flight memo. The hook returns `ready: stored !== null`, so the first news request is for the **default** country and a second one follows if a suggestion then arrives. | `use-news-country.ts` | Add `suggest`. The "first default, then suggested" sequence is existing behaviour (Deviation 1). |
| The Shell has `NAV` (7 items with a session), `OPEN_ACCESS`, `HEADING_KEY: Record<Screen, MessageKey>`, and `effective` (a route that needs a session falls back to `welcome`). The nav renders only with a session. | `shell.tsx` | Add `news` to all four; gate by `config.news`. |
| `Route` is a union; `parseHash` is a `switch` on the path; `serializeHash` falls through to `#/${screen}`. | `route.ts` | One new case; no change to `serializeHash`. |
| `ui.welcome.footer.privacy` ("…Only static files and public headlines are requested from the server.") is shown on the welcome page. `ui.privacy.news.*` has five keys; `.where` says `/api/where` runs "before you choose a country". | `en.json` lines 398 to 435, 453 | Reword two keys, add one link key. |
| The only `ui.guide.*` strings that mention news are `ui.guide.fields.settings.newsCountry` and `.newsSuggestionDisabled` ("where the app shows news"). `ui.guide.modes.p1` mentions the welcome page, about modes, not news. | `en.json` lines 590, 591, 616 | Guide stays true. No ledger row needed (Requirement 8.9). |
| `isNewsTestPath` installs the fetch guard only for test files whose base name starts `news.` or `news-`, or contains `.news.` or `.news-`. | `test/support/news-fetch-guard.ts`, `vitest.setup.ts` | Tests that assert "no request" must live in `news.`-prefixed files. |
| Vitest runs `*.test.ts` in the node project and `*.test.tsx` in the jsdom project. | `vitest.config.ts` | Property tests that mount the app are `*.property.test.tsx`. |
| Highest property IDs on disk: `ui-P74`, `core-P47`, `news-P67`. `appConfigVariant` and `fixtureAppConfig` exist in `test/arbitraries.ts`. | tests, `arbitraries.ts` | New IDs `ui-P75` to `ui-P79`, `news-P68`. |

## Architecture

```
route.ts          + { screen: 'news' }  (#/news, open access like welcome, privacy, guide)
shell.tsx         + NAV item (after guide, before privacy, only when config.news), + OPEN_ACCESS,
                  + HEADING_KEY.news = 'ui.news.title', + gate: news route with config.news === null -> not-found
screens/news/
  news-screen.tsx     NEW  back link + <NewsPanel hideHeading/>  (no item cap)
  news-panel.tsx      maxItems optional, hideHeading prop, useNewsCountry(config, { suggest: true })
  use-news-country.ts + options { suggest?: boolean } (default true)
  news-link-model.ts  NEW  pure: newsLinkModel, newsBackTarget
  news-link-card.tsx  NEW  compact card, used by Welcome and Dashboard
  news-link.css       NEW  tokens only
screens/welcome/welcome.tsx     <NewsSlot maxItems=10/> -> <NewsLinkCard/>  (same place: after the card grid)
screens/dashboard/dashboard.tsx <NewsSlot maxItems=5/>  -> <NewsLinkCard/>  (same place: end of the view)
screens/settings/news-section.tsx   useNewsCountry(config, { suggest: false })
screens/privacy/privacy.tsx     + one link to #/news inside the news block
app/news-slot.tsx               DELETED
i18n/locales/{en,uk}.json       + 9 keys, 3 reworded keys
```

```
Welcome ──card──▶ #/news ◀──card── Dashboard
Header nav (session, news on) ───▶ #/news ◀── Privacy panel link (news on)
                                    │
        NewsPanel ── useNewsCountry(suggest: true) ──▶ /api/where (once, no choice)
                  └── fetch /api/news?country=XX
Card, Settings ── useNewsCountry(suggest: false) ──▶ preferences + vault settings only
```

`NewsLinkCard` reads only the stored choice (an IndexedDB read through `getPreference`, plus the open vault's settings). It writes nothing and requests nothing.

## Components and Interfaces

### 1. Route (`ui/app/route.ts`)
```ts
export type Route = /* existing members */ | { screen: 'news' } | { screen: 'not-found' };
// parseHash: add  case '/news': return { screen: 'news' };
```
`serializeHash` needs no change (`default: #/${route.screen}`). `ui-P56` gains `'/news'` in `KNOWN_PATHS` and `{ screen: 'news' }` in the route arbitrary, as `folder-guide` did for `guide`. A query string on `#/news` is ignored (`#/news?x=1` parses to the same route).

### 2. Shell (`ui/app/shell.tsx`)
```ts
const NAV = [ …, { screen: 'guide', … }, { screen: 'news', key: 'ui.nav.news', Icon: Newspaper }, { screen: 'privacy', … } ];
const OPEN_ACCESS = new Set<Screen>(['welcome', 'privacy', 'guide', 'settings', 'news', 'not-found']);
const HEADING_KEY = { …, news: 'ui.news.title' };

const newsOn = config.news !== null;
const gated: Route = route.screen === 'news' && !newsOn ? { screen: 'not-found' } : route;
const effective: Route = !isOpen && !OPEN_ACCESS.has(gated.screen) ? { screen: 'welcome' } : gated;
// nav: NAV.filter((n) => n.screen !== 'news' || newsOn)
// main: {screen === 'news' && !replaceRoute ? <NewsScreen config={config} backTo={newsBackTarget(isOpen)} /> : null}
```
- The gate runs before `effective`, so `screen` is `not-found` for an app without news. The existing not-found branch then renders the heading `ui.notFound.title` and the link to the dashboard or welcome page. `NewsScreen` is never mounted, so no news code runs and no request is made (Requirement 2.1).
- `news` is in `OPEN_ACCESS`, so `replaceRoute` (a blocking session state replacing the route) does not apply, like `guide` and `privacy`.
- The header nav keeps its session-only rule. With no session, the welcome card is the only way in (Requirement 8.3).
- Focus moves to the `h1` on a real route change, by the existing effect (Requirement 10.1). No change.
- At 390 px the nav is already one scrolling row with an edge fade. One more pill (8 with a session and news) scrolls; no nav CSS change. Verified in the visual loop.

### 3. News screen (`screens/news/news-screen.tsx`)
```tsx
export function NewsScreen({ config, backTo }: { config: AppConfig; backTo: Route }): ReactNode
```
Renders `p.sk-news-back > a.sk-link` (an `ArrowLeft` icon plus `ui.news.back.dashboard` or `ui.news.back.welcome`, `href = serializeHash(backTo)`), then `<NewsPanel config={config} hideHeading />` with no `maxItems`. The markup of the back link copies the Guide's (`p.sk-guide-back > a.sk-link`), under its own class `sk-news-back` in `news-panel.css`. Nothing is shared with the Guide, to keep the two screens independent.

`newsBackTarget(isOpen: boolean): Route` (in `news-link-model.ts`) returns `{ screen: 'dashboard' }` with a session and `{ screen: 'welcome' }` without. It is pure so the back link is tested without React.

### 4. `NewsPanel` changes (`news-panel.tsx`)
```ts
export interface NewsPanelProps {
  config: AppConfig;
  /** Absent: every item is shown. A number caps the list through `capItems`. */
  maxItems?: number;
  banner?: ReactNode;
  /** The page already has an h1 with the same text. Hides the panel's own h2 and labels the section with aria-label. */
  hideHeading?: boolean;
}
```
- `const shown = maxItems === undefined ? items : capItems(items, maxItems);` The count line already uses `shown.length` through `tPlural('ui.news.count', …)`, so Ukrainian plurals are unchanged (Requirement 3.11). `capItems` stays exported for callers that pass a number.
- `hideHeading`: render no `h2`. The section gets `aria-label={t('ui.news.title')}` instead of `aria-labelledby`. A section with an accessible name stays a landmark (`region`). The Shell's `h1` is the only heading with that text on the page (Requirement 3.3, 10.3).
- The panel calls `useNewsCountry(config, { suggest: true })` explicitly so the one place that asks for a suggestion is visible in the code.
- Fetch, states, links, attribution and the not-advice note are untouched, so every existing state test keeps its meaning.

### 5. `suggest` option (`use-news-country.ts`)
```ts
export interface UseNewsCountryOptions {
  /** Default true. When false the hook never calls loadSuggestedCountry and `source` is 'explicit' or 'default'. */
  suggest?: boolean;
}
export function useNewsCountry(config: AppConfig, options: UseNewsCountryOptions = {}): NewsCountryState
```
Changes, and nothing else in the file:
```ts
const suggest = options.suggest ?? true;
const needSuggestion = suggest && news !== null && stored !== null && model.explicit === null && !model.suggestionsDisabled;
// resolveNewsCountry({ explicit: model.explicit, suggestion: suggest ? suggestion : null, … })
```
`resolveNewsCountry`, `loadSuggestedCountry`, `resetSuggestedCountryForTest`, the preference keys and the commit logic are unchanged (Requirement 5.7, 5.8). With `suggest: false` the effect that loads the hint never runs, so no `/api/where` request can come from that component, regardless of the memo.

Call sites:

| Component | Option | Reads | `/api/where` | `/api/news` | Flag chunk |
|---|---|---|---|---|---|
| `NewsPanel` on the News screen | `suggest: true` | both preferences, vault settings | once per page load, only with no choice and suggestions on | per resolved country | yes (banner and picker) |
| `NewsLinkCard` | `suggest: false` | same | never | never | only with an explicit choice |
| `NewsSection` (Settings) | `suggest: false` | same | never (changed) | never | yes, as today |

The Settings section shows the explicit country or else the app default. It cannot show a suggestion any more (Requirement 5.6). Its "Don't suggest my country" switch still writes both stores and its help text stays true.

### 6. Link model and card (`news-link-model.ts`, `news-link-card.tsx`)
```ts
export interface NewsLinkInput { explicitCountry: unknown; locale: string }
export interface NewsLinkModel { href: string; countryCode: CountryCode | null; countryName: string | null }
/** Total and pure. `countryCode` is `toCountryCode(explicitCountry)`. `countryName` is null exactly when `countryCode` is. */
export function newsLinkModel(input: NewsLinkInput): NewsLinkModel
export function newsBackTarget(isOpen: boolean): Route
```
`href` is `serializeHash({ screen: 'news' })`. `countryName` is `countryDisplayName(code, locale)`, which never throws. The requirements name only `{ href, countryCode }`; adding the name keeps the `locale` input meaningful and puts the one formatted string under test (Deviation 4).

```tsx
export function NewsLinkCard({ config }: { config: AppConfig }): ReactNode   // null when config.news === null
```
Inner component:
```tsx
const { country, source, ready } = useNewsCountry(config, { suggest: false });
const { locale } = useI18n();
const model = newsLinkModel({ explicitCountry: ready && source === 'explicit' ? country : null, locale });
<FlagProvider codes={model.countryCode === null ? [] : [model.countryCode]}>
  <section className="sk-card sk-news-link" aria-labelledby={id} data-slot="news-link">
    <span className="sk-news-link-icon" aria-hidden="true"><Newspaper size={20} strokeWidth={1.75} /></span>
    <h2 id={id} className="sk-subheading sk-wrap">{t('ui.news.card.title')}</h2>
    <p className="sk-wrap">{t('ui.news.card.body')}</p>
    {model.countryCode !== null ? (
      <p className="sk-news-link-country"><FlagIcon code={model.countryCode} />
        <span className="sk-wrap">{t('ui.news.card.country', { country: model.countryName ?? model.countryCode })}</span></p>
    ) : null}
    <a className="sk-link sk-news-link-action" href={model.href}>{t('ui.news.card.link')} <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" /></a>
  </section>
</FlagProvider>
```
- `data-slot="news-link"` is new. `data-slot="news"` stays on the panel and on the Settings section, so existing selectors keep their meaning.
- With empty `codes`, `flagsForCountries` returns `{}` without importing the chunk, so Welcome with no choice, and apps with news off, never request it (Requirement 4.4). The card never shows the default or a suggestion (Requirement 6.3).
- The card is a `section` placed **after** `ul.sk-welcome-cards` (not inside it) and uses none of the classes `sk-welcome-hero`, `sk-welcome-start`, `sk-welcome-cards` or `sk-welcome-steps`, so the existing welcome tests that count those elements stay valid.
- Copy avoids the phrases "missing file" and "no expiry date", because Dashboard tests find links by those names.

CSS (`news-link.css`, tokens only): a grid with the icon beside the heading, text under it, `min-block-size: 40px` on the link, `overflow-wrap: anywhere` through `sk-wrap`, no fixed widths, wraps at 390 px with long Ukrainian text. No colour literal, no inline style, no motion (`ui.refresh-guard`). Spacing from the page container's gap; if the Dashboard container has none, the card CSS adds `margin-block-start: var(--sk-space-6)` scoped to `.sk-news-link` (decided in the visual loop).

### 7. Privacy panel and welcome footer
- `privacy.tsx`: inside the `config.news !== null` section, after `ui.privacy.news.sources`, add `<p><a className="sk-link" href={serializeHash({ screen: 'news' })}>{t('ui.privacy.news.link')}</a></p>`. A route link; it adds no request to the monitor's list.
- Reworded keys (the other news keys are unchanged):

| Key | en (new) |
|---|---|
| `ui.welcome.footer.privacy` | "No analytics, no telemetry. This page requests static files only." |
| `ui.privacy.news.text` | "This app can show public news headlines on its News page. Asking for them sends only a country code to this site, never anything from your folder." |
| `ui.privacy.news.where` | "Only the News page does this: before you choose a country, it asks /api/where once for your approximate country at the edge. No other page asks. It stores and logs nothing." |

`ui.privacy.news.api` and `.sources` stay as they are; both are still accurate and complete (`/api/news` carries only a country code; the browser never contacts the source sites).

### 8. Copy (new and changed keys, en and uk)

| Key | en | uk (draft, finalised in task 9) |
|---|---|---|
| `ui.nav.news` | News | Новини |
| `ui.news.card.title` | Official news | Офіційні новини |
| `ui.news.card.body` | Public headlines from official sources, for the country you pick. | Публічні заголовки з офіційних джерел для країни, яку ви оберете. |
| `ui.news.card.link` | Open the news page | Відкрити сторінку новин |
| `ui.news.card.country` | Country: {country} | Країна: {country} |
| `ui.news.back.dashboard` | Back to the dashboard | Назад до розділу «Головна» |
| `ui.news.back.welcome` | Back to the welcome page | Назад на стартову сторінку |
| `ui.privacy.news.link` | Open the News page | Відкрити сторінку новин |
| `ui.welcome.footer.privacy` (changed) | see §7 | Жодної аналітики чи телеметрії. Ця сторінка запитує лише статичні файли. |
| `ui.privacy.news.text` (changed) | see §7 | Цей застосунок може показувати публічні новинні заголовки на сторінці «Новини». Для цього на цей сайт надсилається лише код країни, нічого з вашої теки. |
| `ui.privacy.news.where` (changed) | see §7 | Лише сторінка «Новини»: доки ви не оберете країну, вона один раз запитує /api/where про вашу приблизну країну на межі мережі. Інші сторінки цього не роблять. Нічого не зберігається й не записується в журнал. |

The existing uk labels are reused: «Головна» for the dashboard, «стартова сторінка» for welcome, «тека» for folder. No new placeholder except `{country}`. No eligibility wording, no "you must".

## Data Models

No stored data and no new persisted state. Inputs:

| Input | Used by | Source |
|---|---|---|
| `config.news` (null or not) | Shell gate, nav filter, card, panel, privacy block | `AppConfig` |
| preference `newsCountry`, `newsSuggestionDisabled` | the hook | IndexedDB preferences (unchanged keys) |
| `vault.settings.newsCountry`, `.newsSuggestionDisabled` | the hook | open session (unchanged) |
| `isOpen` | back target | `session !== null` |

`NewsLinkModel` is the only new data type.

## Correctness Properties

*Numbers continue the series: `ui-P75` to `ui-P79` and `news-P68`. The requirements' bracket tags map to them as: P1 extends `ui-P56`; P2 `ui-P75`; P3 `ui-P76`; P4 `ui-P77`; P5 `ui-P78`; P6 `news-P68`; P7 `ui-P79`. Renumber at implementation if another spec has claimed any of them. Files that mount the app and assert "no request" are named `news.*` so the fetch guard installs (`isNewsTestPath`); the property ID, not the file name, identifies the test (the `ui-P43` precedent).*

### Property 1: Route codec round-trips, including `news` (extends ui-P56)
For every `Route` including `{ screen: 'news' }`, `parseHash(serializeHash(r))` deep-equals `r`, `serializeHash` starts with `#/`, and `parseHash` never throws; `#/news` and `#/news?x=1` parse to `{ screen: 'news' }`; unknown screens still give `not-found`. Arbitraries: the existing `route` arbitrary plus `{ screen: 'news' }`; `KNOWN_PATHS` plus `'/news'`. Test file: `test/ui.route.property.test.ts` (existing).

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: The news route exists exactly when `config.news` is set (ui-P75)
For any valid config (`appConfigVariant` with `news` overridden to `null` or `{ defaultCountry: 'XX', sources: 's' }`), any session state in {none, demo} and locale in {`en`, `uk`}, with the `installNewsFake` recorder installed: opening `#/news` renders the News screen (`section.sk-news-panel`, `h1` equal to `ui.news.title`) iff `news !== null`; otherwise it renders the not-found heading and link, no `section.sk-news-panel`, no `[data-slot="news"]`, no `[data-slot="news-link"]`, no anchor whose `href` equals `serializeHash({ screen: 'news' })` anywhere on Welcome, Dashboard, Settings, Privacy, Guide, and no recorded request to `/api/*`. With `news === null` the flag-chunk loader is never called with a non-empty list (spy on `flagsForCountries`). Test file: `test/news.route-gating.property.test.tsx`, `numRuns` capped at `min(FC_NUM_RUNS, 25)`, explicit 300 s timeout (each run mounts the app several times).

**Validates: Requirements 1.4, 2.1, 2.2, 2.3, 2.4, 11.2**

### Property 3: Welcome and the Dashboard make no news request (ui-P76)
For any config with news set, any page in {Welcome with no session, Welcome with the demo opened then `#/welcome`, Dashboard (demo)}, any stored state in {no choice, explicit choice, suggestions disabled}: the number of recorded `/api/news` calls and `/api/where` calls is 0, the card's `href` is `#/news`, and no `section.sk-news-panel`, `.sk-news-banner`, `.sk-news-item`, attribution line or `ui.news.notAdvice` text is on the page. Test file: `test/news.route-gating.property.test.tsx` (second `fc.assert`, explicit timeout).

**Validates: Requirements 5.2, 6.5, 6.6, 7.2, 11.3**

### Property 4: The nav item exists exactly with a session and news (ui-P77)
For the product {session, no session} × {news set, `news: null`} × {`en`, `uk`}: the header contains a News item (`a[href="#/news"]` with the `ui.nav.news` text and an `aria-hidden` icon) iff a session is open and news is set; it is the item immediately after Guide and immediately before Privacy; at `#/news` exactly that item has `aria-current="page"`; with no session the header has no `nav` at all. Test file: `test/ui.news-nav.test.tsx` (a finite product, written as `it.each`, named by property ID).

**Validates: Requirements 8.2, 8.3, 8.4, 11.4**

### Property 5: The card shows a country only after an explicit choice (ui-P78)
Pure half: for any `explicitCountry` from `fc.oneof(arbCountryCode, fc.constantFrom('gb', 'GBR', '', 'G1'), fc.string(), fc.integer(), fc.constant(null), fc.constant(undefined))` and any `locale` from `fc.oneof(fc.constantFrom('en', 'uk'), fc.string())`: `newsLinkModel` never throws; `href === serializeHash({ screen: 'news' })`; `countryCode === toCountryCode(explicitCountry)`; `countryName === null` iff `countryCode === null`; and the result is deterministic. DOM half (in the same property ID): with a stored valid `newsCountry` the card shows the country name and one `svg[aria-hidden="true"]` flag beside it; with no choice, a suggestion on the wire (`where: 'FR'`) or only the app default, it shows neither name nor flag. Test files: `test/ui.news-link-model.property.test.ts` (pure) and `test/news.route-gating.property.test.tsx` (DOM half, explicit timeout).

**Validates: Requirements 6.2, 6.3, 6.4, 7.1, 11.5**

### Property 6: `/api/where` is requested only on the News screen, before a choice (news-P68)
For every screen in {welcome, dashboard, library, timeline, members, settings, privacy, guide, news} and every state in {no choice, explicit choice, suggestions disabled}, with `where: 'FR'` on the fake: the number of `/api/where` calls after mounting that screen (a demo session for the four that need one) is 1 iff screen is `news` and state is `no choice`, and 0 otherwise. Also: after visiting all nine screens in one mounted session, the total is at most 1; and with `config.news === null` the total of `/api/where` and `/api/news` calls over all screens is 0. A hook-level case asserts that `useNewsCountry(config, { suggest: false })` reports `source` equal to `explicit` or `default` and never `suggested`, even while the fake offers `FR`. Test file: `test/news.where-scope.property.test.tsx` (a finite matrix written with `it.each`, plus one `fc.assert` over the visit order using `fc.shuffledSubarray`, explicit timeout). `resetSuggestedCountryForTest()` runs in `beforeEach`.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 11.6**

### Property 7: New copy is complete, boundary-safe and true (ui-P79)
For every new key (`ui.nav.news`, `ui.news.card.{title,body,link,country}`, `ui.news.back.{dashboard,welcome}`, `ui.privacy.news.link`) and every reworded key (`ui.welcome.footer.privacy`, `ui.privacy.news.text`, `ui.privacy.news.where`): defined in `en` and `uk` with identical `{placeholder}` sets; `findBoundaryViolation` finds nothing in either language; none of the rewritten strings (en) contains "headline" together with "welcome page"; `ui.welcome.footer.privacy` mentions no headlines (en and uk); `ui.privacy.news.where` names the News page; no `ui.guide.*` string (en) contains both a news word ("news", "headline") and "welcome page"; the two `ui.guide.fields.settings.news*` strings are unchanged. Test file: `test/ui.news-page-i18n.test.ts` (finite data, example-based, named by ID). The existing `i18n.completeness` and `foundation.test.ts` scans cover the rest.

**Validates: Requirements 8.1, 8.7, 8.9, 9.1, 9.3, 11.7**

**Reflection on redundancy.** P2 and P3 share one file and one harness but assert different sides (route off, cards quiet). P6 is the strongest privacy statement and subsumes the "no `/api/where`" half of P3; P3 stays because it also asserts "no `/api/news`" and the absence of panel UI. P4 and P2 both check the nav under `news: null`, from the nav side and the route side respectively.

## Error Handling

| Condition | Where | Behaviour |
|---|---|---|
| `/api/news` fails, non-2xx, invalid JSON, offline | `NewsPanel` | Existing `NEWS_UNAVAILABLE` message with "Try again". The News screen's back link and the rest of the app stay usable. |
| `configured: false` or no items | `NewsPanel` | Existing "No sources yet" and "No headlines yet" states. |
| `/api/where` fails or returns a bad body | `loadSuggestedCountry` | Returns `null`; the default country is used. Unchanged. |
| `#/news` with `config.news === null` | Shell | `not-found` screen with the usual link back. No code error; no request. |
| Invalid country in storage | `buildNewsSettingsModel` | Ignored (existing behaviour); the card shows no country and the panel uses the default. |
| `useNewsCountry` called with `suggest: false` and an app without news | hook | Returns the existing "no news" state (`country: null`); the card renders nothing. |
| Country name cannot be formatted | `countryDisplayName` | Falls back to the code. Never throws. |

No new error code. The only news error shown is `NEWS_UNAVAILABLE`; the Settings-only `INVALID_COUNTRY` stays. Nothing from a response, a URL, a country or an error is logged.

## Testing Strategy

**Property tests:** P1 (extended), P2, P3, P5 (both halves), P6, each with the `numRuns` from `test/arbitraries.ts` (`FC_NUM_RUNS`), render-heavy ones capped at 25 and given an explicit timeout (300 s at `FC_NUM_RUNS=1000`). P4 and P7 are finite-data tests that carry their property IDs.

**jsdom example tests (`*.test.tsx`, run from the repo root):**
- News screen renders the list and the banner in the order of Requirement 3.1, with one `h1`, a back link to `#/welcome` (no session) or `#/dashboard` (session), no second heading with the page's text, and every item when `maxItems` is absent (12 items give 12 `.sk-news-item`).
- The states (loading with `aria-busy`, error with retry, unconfigured, empty) are the existing `news.panel.test.tsx` tests, mounted at `#/news`.
- Welcome renders the card and no panel; Dashboard renders the card in its empty and populated states.
- Settings makes no `/api/where` call even with no choice, and shows the default country with no suggestion.
- Privacy shows the News link only with news on.

**Not property-tested:** the copy (reviewed), CSS (visual loop), real-browser behaviour.

**Visual and accessibility checks:** per `design.md` steering, evidence in `docs/visual-check/news-page/` from the Chrome DevTools MCP at 1280 and 390 px, light and dark, `en` and `uk`: the News screen, Welcome with and without a chosen country, the Dashboard, the header nav with a session. The human runs the dev server (check `http://localhost:5173`); the agent never starts it. Keyboard walk: skip link, nav, back link, Change, picker, headline links, Try again.

### Existing tests to update (each read in full for this design)

Each assertion that moves keeps its strength. Reasons go in the usage log.

| Test file | Today | Change and reason |
|---|---|---|
| `news.panel.test.tsx` | Every test mounts Welcome and finds the panel there. "caps the Welcome list at 10 and the Dashboard list at 5" mounts Welcome, then the demo. "keeps the page usable" clicks the "Try the demo" button. The null-news test opens Welcome and the Dashboard. | Mount with `hash: '#/news'`. Replace the cap test with "shows every item on the News screen (12 of 12) and none on Welcome or the Dashboard" (card present, no `.sk-news-item`). In the error test, "page stays usable" now asserts the back link and the disclaimer footer instead of the demo button, which Welcome owns. The null-news test gains `#/news` -> not-found and still asserts no calls. |
| `news.country-ui.test.tsx` | Banner, picker, ignore-invalid tests mount Welcome. The `/api/where` block: "exactly once with no choice, across screens" clicks the demo and expects 1 call after the Dashboard slot also mounted. | Mount `#/news`. Rewrite the block as "once on the News screen only": 1 call on `#/news`; then `#/welcome`, `#/settings` and the demo Dashboard add 0. The explicit-choice and disabled cases keep 0 and gain the screens loop. Reason: the Dashboard no longer fetches. |
| `news.settings.test.tsx` | Test 1 opens Settings with `where: 'GB'` and expects "Current country: United Kingdom" from the **suggestion**, then picks `XX`. Test 4 asserts no call after a choice or with suggestions off. | Test 1: the suggestion is no longer shown, so seed an explicit `GB`, expect the same text, then choose `XX` (the picker offers the default and the current country). Test 4 gains "no `/api/where` call even with no choice" (Requirement 5.6). **Not listed in Requirement 11.9; added here** (Deviation 3). |
| `news.privacy.test.tsx` | Text test uses `en[key]` for the five news keys; the network test emits **synthetic** performance entries through a stubbed observer. | No change to existing tests: the first follows the reworded keys automatically; the second never depended on a real request, so opening `#/news` first (Requirement 11.9) would add nothing. New test: the News link has `href="#/news"` with news on and is absent with `news: null` (Deviation 2). |
| `ui.welcome.test.tsx` | "renders the News_Slot only when news is configured, and requests nothing" checks `[data-slot="news"]`. The cards test counts `.sk-welcome-cards > li` (3) and `.sk-welcome-steps > li` (3). Footer test uses the key. | Rename to the News_Link_Card; assert `[data-slot="news-link"]` present with news and absent without, `requested` is `[]` both times. The counts stay 3 because the card sits outside the list. |
| `ui.dashboard.test.tsx` | No news assertion. Finds links by `/no expiry date/`, `/missing file/`, member names, `ui.dashboard.addDocuments`. | No assertion changes. Add: the card is present at the end of the populated and the empty Dashboard and links to `#/news`. Copy checked so no card text matches those link-name patterns. |
| `ui.shell.test.tsx` | "keeps every nav link keyboard reachable" expects `links.length` to be **7**. The per-route `it.each` omits news. | 7 becomes 8 (the fixture config has news). Add the same check with `oneTypeNoNews` (7). Add a `#/news` case in its own test, because its heading is `ui.news.title`, not `ui.nav.news`. |
| `ui.guide-shell.test.tsx` | Asserts the Guide item sits immediately before Privacy. | With news, Guide, News, Privacy are adjacent in that order. Update the index check (Guide = News − 1 = Privacy − 2); add the no-news case where Guide is still immediately before Privacy. **Not listed in Requirement 11.9; added here.** |
| `ui.route.property.test.ts` | `KNOWN_PATHS`, route arbitrary. | Add `/news` and `{ screen: 'news' }` (Property 1). |
| `ui.two-config-mount.test.tsx` | "renders no news slot and makes no news request when news is null" visits dashboard, settings, privacy and checks `[data-slot="news"]`. | Add `[data-slot="news-link"]` to the null checks, and a `#/news` visit (not-found). Assertions that exist stay. |
| `ui.settings-data.test.tsx` | `[data-slot="news"]` on Settings iff news. | No change: Settings keeps its own `data-slot="news"` section. |
| `news.settings-logic.test.ts`, `news.country.property.test.ts` (`news-P65`), `news.worker*.test.ts` (`news-P66`) | Pure logic and the Worker. | Unchanged and must keep passing (Requirement 11.10). |
| `scripts/pwa-options.test.ts`, `apps/*/scripts/{pwa-options,deploy-config}.test.ts` | `/api/news` caching and deploy config. | Unchanged. `#/news` is a hash route, so it needs no service-worker rule. |

## Dependencies

None. Icons `Newspaper`, `ArrowLeft` and `ArrowRight` come from the installed `lucide-react` (`Newspaper` is already imported by `news-panel.tsx`). Flags use the installed `country-flag-icons` through `FlagIcon`. No router, no library, no new font. The CSP in each app's `public/_headers` is unchanged (`connect-src 'self'`), and the page adds no origin.

## OpenImmi colour style (Requirement 13)

`apps/openimmi/src/theme.css` is overwritten with Glovebox's token values (three blocks, same token names, copied, no import). The PWA colours and icon generator colours follow. Tests: `apps/glovebox/src/theme.property.test.ts` drops the "differs from OpenImmi" assertions; `apps/openimmi/src/theme.property.test.ts` adds literal-value and completeness checks. `ui-P61` and `app-P64` stay as they are.

## Sequencing and merge risk

`folder-guide` and `glovebox-app-and-starter` have landed (`docs/progress.md`), so the shared files are stable. Files this spec edits that earlier specs also touched: `route.ts`, `shell.tsx`, `welcome.tsx`, `privacy.tsx`, `en.json`, `uk.json`, `ui.shell.test.tsx`, `ui.guide-shell.test.tsx`. Keep the new locale keys in one contiguous block with the prefix `ui.news.card.` and `ui.news.back.`, and re-run `i18n.completeness` and `foundation.test.ts` after editing. The working tree may hold uncommitted changes from other work; stage specific files only.

## Deviations from planning

1. **Requirement 5.4 says "as today" about the banner, but today the banner and the first request do not wait for the hint.** `useNewsCountry` reports `ready` once the preferences are read, resolves the default country at once, fetches `/api/news` for it, and then refetches when the suggestion arrives. The News screen keeps this sequence: it sends only country codes and `/api/where` is still called at most once. Waiting for the hint would need a timeout so a slow `/api/where` cannot block the page, which is a larger change. Impact: on a first visit with no choice, `/api/news` can be requested for the default country and then for the suggested one. Listed under Open questions.
2. **`news.privacy.test.tsx` is not changed to open `#/news`** (Requirement 11.9 lists it). The test emits synthetic entries through a stubbed observer, so navigation changes nothing it checks. The real "only the News screen requests" proof is `news-P68` and `ui-P76`. A new test covers the News link.
3. **Two more test updates than Requirement 11.9 lists:** `news.settings.test.tsx` test 1 (it relied on the suggestion being shown in Settings) and `ui.guide-shell.test.tsx` (nav order). `ui.shell.test.tsx` was listed; its change is the nav-link count 7 to 8.
4. **`newsLinkModel` also returns `countryName`.** The requirements specify `{ href, countryCode }`. The extra field makes the `locale` input used and keeps the formatted string under the property.
5. **`NewsSlot` is deleted rather than reduced.** No caller needs the empty Settings slot (Settings has its own section), and Requirement 9.9 allows either.
6. **The section label uses `aria-label`, not `aria-labelledby`.** The Shell's `h1` has no id, and giving it one would couple the Shell to the screen. Requirement 3.3 allows either.
7. **Test files for "no request" properties are named `news.*`.** The fetch guard installs by file name, so `ui-P75` and `ui-P76` live in `test/news.route-gating.property.test.tsx` and carry their IDs in the test names.
8. **The back link is a copy of the Guide's markup under its own class**, with its own keys `ui.news.back.*`, rather than a shared component. Two uses do not justify a shared primitive.

9. **OpenImmi takes Glovebox's colours (human decision).** Supersedes the `ui-visual-refresh` rule that Glovebox keeps a visibly different accent. Each app's theme is still tested for completeness and contrast.

## Open questions

1. **Default of `suggest`.** The requirements fix it at `true`. A default of `false` would make a forgotten call site private by default, at the cost of the panel having to pass `true`. Kept as required; say if you want it flipped (a one-line change plus the panel call, which is already explicit).
2. **First-visit double request (Deviation 1).** Keep today's sequence, or make `ready` wait for the hint with a short timeout? Default: keep it.
3. **Card copy.** `ui.news.card.body` is "Public headlines from official sources, for the country you pick." Say if you want a different sentence; the Ukrainian is finalised in task 9.
4. **Nothing else needs a decision.** The defaults you approved (nav position, flag only after an explicit choice, "Official news" and "News", back link) are implemented as written.
