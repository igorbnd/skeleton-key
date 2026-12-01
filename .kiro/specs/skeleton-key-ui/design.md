# Design Document: skeleton-key-ui

## Overview

`skeleton-key-ui` builds the domain-free kit UI on top of `@skeleton-key/kit/core` (spec 1) and `/storage`, `/platform` (spec 2). It adds two new entry points, `@skeleton-key/kit/ui` and `@skeleton-key/kit/i18n`, plus a dev-only harness under `packages/skeleton-key/harness/`. The whole surface an app touches is `<SkeletonKeyApp config={appConfig} />`.

The module splits into:
- **Pure logic** (`src/ui/**/*.ts`, `src/i18n/**/*.ts`): selectors, formatters, validators, the i18n engine, the route codec, the session-state mapper, the add-plan builder, the preview cache and downscale maths, and the network-monitor grouping. No React import. This is where all 19 properties (ui-P41 to ui-P59) live, and where most of the design's complexity sits.
- **Thin components** (`src/ui/**/*.tsx`): screens and widgets that call the pure functions and render Radix primitives. Covered by a handful of DOM smoke tests, not properties.

Everything app-specific is read from `AppConfig` (spec 1's `defineApp`/`validateAppConfig`) at render time; nothing is hard-coded. The design below is organized by: app shell and routing, i18n, theming, the session provider, each screen's view-model, the preview pipeline, HEIC, add-documents, accessibility/CSP, dependencies, correctness properties, error handling, and testing strategy.

## Architecture

```
apps/openimmi, apps/glovebox (spec 3b, 5)
        │  <SkeletonKeyApp config={appConfig} />
        ▼
@skeleton-key/kit/ui                      @skeleton-key/kit/i18n
 ├─ app/            SkeletonKeyApp, Shell, Route codec, SessionProvider    (React-free: catalogue build,
 ├─ screens/        Welcome, Dashboard, Library, Timeline, Members,        pluralisation, interpolation,
 │                  Settings, Privacy (each: view.tsx + model.ts)          missing-key reporting)
 ├─ preview/        classify→strategy, pager, HEIC decoder worker client
 ├─ forms/          Document/Date/Member form logic + components
 ├─ clock.ts        today()/now() wrapper, one call site
 ├─ icons.ts        name → icon component registry
 └─ tokens.css, theme.ts   Design Tokens, AppConfig.theme application
        │ imports only through index.ts of each
        ▼
@skeleton-key/kit/core   @skeleton-key/kit/storage   @skeleton-key/kit/platform
                                                       (gains groupByOrigin, NetworkMonitor)
```

`ui` imports `core`, `storage`, `platform` only through their `index.ts` (Req 1.4). `storage` and `platform` are unchanged except that `platform` gains the network-monitor pair (Req 1.6); neither imports `ui`. The ESLint `no-restricted-imports` rule (already configured in spec 1/2) is extended with the two new public paths and checked against `apps/*` (none exist yet, but the rule is ready for spec 3b).

### Package exports

```jsonc
// packages/skeleton-key/package.json — additions
"exports": {
  ".": "./src/index.ts",
  "./core": "./src/core/index.ts",
  "./storage": "./src/storage/index.ts",
  "./platform": "./src/platform/index.ts",
  "./ui": "./src/ui/index.ts",
  "./i18n": "./src/i18n/index.ts"
}
```

## Components and Interfaces

### 1. i18n engine (`src/i18n`)

```ts
// src/i18n/types.ts
export type LocaleCode = string;                 // 'en' | 'uk' | app-added codes
export type Messages = Readonly<Record<string, string>>;      // flat dotted keys -> ICU-lite template
export type MessageKey = keyof typeof enMessages & string;    // derived from en.json at build time (Req 2.2)

export interface I18nDeps {
  onMissingKey?: (key: string, locale: LocaleCode) => void;   // tests/dev builds supply this (Req 2.5)
}

export interface Catalogue {
  readonly locale: LocaleCode;
  t(key: MessageKey, params?: Readonly<Record<string, string | number>>): string;
  tPlural(key: MessageKey, n: number, params?: Record<string, string | number>): string;
  readonly pluralCategories: readonly Intl.LDMLPluralRule[];
}

export function buildCatalogue(
  locale: LocaleCode,
  appMessages: Record<LocaleCode, Messages> | undefined,
  deps?: I18nDeps,
): Catalogue;

export function pluralCategory(locale: LocaleCode, n: number): Intl.LDMLPluralRule;
export function interpolate(template: string, params?: Record<string, string | number>): string;
```

**Catalogue build (Req 2.3):** `merge(kitCatalogue[locale] ?? {}, appMessages?.[locale] ?? {})`, app keys win. Both `en.json` and `uk.json` ship under `src/i18n/locales/`. A key missing from the merged locale falls back to the merged English catalogue (kit `en.json` + `appMessages.en`) (Req 2.4); missing from both reports `I18N_MISSING_KEY` via `deps.onMissingKey` and returns the bare key text (Req 2.5).

**Plural keys (Req 2.6, ui-P46):** a pluralizable message is stored as a flat sub-object flattened into dotted keys at build time, e.g. `ui.dashboard.overdueCount.one`, `...few`, `...many`, `...other`. `tPlural(key, n)` calls `pluralCategory(locale, n)` (wrapping `new Intl.PluralRules(locale).select(n)`, with a `Math.trunc(Math.abs(n))` guard so negative/fractional inputs can't crash it) and looks up `${key}.${category}`, falling back to `${key}.other` if the exact category key is absent in a locale that doesn't need it (e.g. `en` only needs `one`/`other`; looking up `few` on `en` falls back to `other`).

**Interpolation (Req 2.7, 2.8, ui-P47):** `interpolate` scans for `{name}` tokens with a single regex pass (`/\{(\w+)\}/g`) and replaces using the match callback, so a replacement value that itself contains `{` or `}` is never re-scanned (no second pass over the output — this is the standard "replace is not recursive" guarantee of `String.prototype.replace`, verified by a property rather than relied on).

**Missing-key test (Req 2.10):** `i18n.missing-key.test.ts` (not a property — it's a static, finite comparison): flattens `en.json` and `uk.json` to dotted-key maps, asserts (a) every `en` key exists in `uk`, (b) for every shared key, the set of `{placeholder}` names extracted by regex is equal, (c) every `t(key)`/`tPlural(key, ...)` call site found by a source grep over `src/ui/**/*.tsx` and `.ts` resolves to a key present in `en.json`. This is a unit/smoke test (EXAMPLE/INTEGRATION-shaped: it enumerates two fixed files), not a property.

**Error-code and mode-reason keys (Req 2.11, 2.12):** `locales/en.json` and `uk.json` contain one entry per code in the storage `StorageError`/`SessionError` union, per UI code table entry, and per `ModeReason`. A second static test asserts this by importing the literal code lists from `@skeleton-key/kit/storage` (`STORAGE_ERROR_CODES`, added as a const array export alongside the existing type, see Data Models) and from this spec's own `UI_ERROR_CODES` array, and checking `storage.error.<CODE>` / `ui.error.<CODE>` / `platform.mode.<REASON>` presence in both catalogues.

**Denylist on catalogue values (Req 2.13, 21.6):** the existing `foundation.test.ts` (spec 1) is extended to scan `src/i18n/locales/*.json` values (not just source), and a new check in the same file scans the same values for the phrases "you must", "you need to", "you are eligible" (and Ukrainian equivalents listed in a small word list `src/ui/boundary-phrases.ts`, not domain words, so it lives outside the denylist file).

**Locale fallback (Req 2.15):** `resolveLocale(stored: string | null, config: AppConfig): { locale: LocaleCode; unsupported: boolean }` — returns `stored` if it's a key of `config.locales` (English is always implicit, so `'en'` is always supported even if `config.locales.en` is absent), else `{ locale: 'en', unsupported: true }`.

### 2. Date and relative-time formatting (`src/ui/format/date.ts`)

```ts
export function formatIsoDate(date: IsoDate, locale: LocaleCode): string;
export function formatRelativeDays(n: number, locale: LocaleCode, t: Catalogue['tPlural']): string;
```

`formatIsoDate` builds `new Date(Date.UTC(y, m - 1, d))` from the three numeric parts of the `YYYY-MM-DD` string (parsed with the same regex `isValidIsoDate` already validates in core, not re-parsed by `Date.parse`) and formats with `new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })`. Pinning `timeZone: 'UTC'` is what keeps Req 3.1/3.2 true regardless of the host's local offset. `formatRelativeDays` computes the day count via core's `diffDays`-equivalent (re-using `compareIso`/day arithmetic is not exported from core for this purpose, so the UI computes `n` itself from already-known day differences supplied by the caller — see Dashboard/Timeline below) and renders `t('ui.relative.days', n, { n: Math.abs(n) })` with the sign deciding between an "in {n} days" and "{n} days ago" key pair.

**Clock (`src/ui/clock.ts`, Req 3.4–3.6):**

```ts
export interface Clock { today(): IsoDate; now(): number; }
export function createClock(env: { Date: typeof Date }): Clock;
```

One function, `todayFromClock()`, builds `IsoDate` from `env.Date` via `Date.UTC`-based formatting (never `new Date()` without an argument — it always reads `Date.now()` exactly once, inside this one file, and nowhere else in `src/ui`). The `SessionProvider` (below) owns a `Clock` instance, calls `clock.today()` once per render pass and on a 60-second interval plus every dispatched user action (Req 3.5), and passes the resulting `today`/`now` down through `SessionContext`. A lint rule (`no-restricted-syntax` on `Date.now()` / `new Date()` with no arguments) is added to the ESLint config scoped to `src/ui/**`, enforced the same way the core `dates.md` steering rule is enforced — this is a static check, not a property, matching Req 3.6's "SHALL call neither" wording with a mechanical guard plus the UI_Guard's manual review of `clock.ts` itself (which is the one permitted call site and is excluded from the rule by a file-level override).

### 3. Theming (`src/ui/theme`)

**Design Tokens** are plain CSS custom properties defined in `src/ui/tokens.css` (light) and `src/ui/tokens.dark.css` (dark, inside a `@media (prefers-color-scheme: dark)` block and a `[data-theme="dark"]` override for the explicit choice), imported once by `SkeletonKeyApp`. Token names: `--sk-color-bg`, `--sk-color-surface`, `--sk-color-text`, `--sk-color-text-muted`, `--sk-color-accent`, `--sk-color-focus`, `--sk-color-status-overdue-fg/bg`, `--sk-color-status-due-soon-fg/bg`, `--sk-color-status-upcoming-fg/bg`, `--sk-color-status-done-fg/bg`, `--sk-space-{1..8}`, `--sk-radius-{sm,md,lg}`, `--sk-elevation-{1,2}`, `--sk-font-sans`, `--sk-motion-duration`, `--sk-motion-ease`.

**Applying `AppConfig.theme` without inline styles (Req 4.2):** a `<style>` element is not injected at runtime (that would itself be a CSP violation under `style-src 'self'` with no `'unsafe-inline'`, since a programmatically-inserted `<style>` tag has no nonce). Instead, `AppConfig.theme` is a `Record<string, string>` of **token name → value**, and the only values ever applied are the fixed, finite set of token names enumerated in `DESIGN_TOKEN_NAMES` (Req 4.10): the implementation calls `element.style.setProperty(name, value)` via the CSSOM `style` property-setter API — **not** a `style` attribute string and not an inline `<style>` text node — which Chromium, Firefox and Safari all treat as script-driven style manipulation, not "inline style" in the CSP sense, so it is unaffected by `style-src 'self'` (confirmed against the architecture's own CSP line, which has no `style-src` override and therefore inherits from `default-src 'self'`; `element.style.setProperty` is exempt from `style-src` entirely because it does not parse a stylesheet or a `style=""` attribute string — the CSP spec gates *parsing* of style text, and the CSSOM setter bypasses the parser). This is the same mechanism React itself avoids for `style={{...}}` (which *does* set inline attribute text and would be fine here too, but is avoided per Req 4.2's letter) — the design uses `useLayoutEffect` once at the `SkeletonKeyApp` root to call `setProperty` for each allowed token, on the root element, and never touches `style` elsewhere. Unknown token names in `AppConfig.theme` are filtered out and reported via `onMissingKey`-style dev callback `INVALID_THEME_TOKEN` (Req 4.10 — dev/test only, not user-facing).

**Scheme choice (Req 4.5, 4.6):** `data-theme="light"|"dark"` attribute on `<html>`, driven by a preference stored in Handle_Store (`setPreference(appId, 'colorScheme', value)`), defaulting to absent (system) so the CSS media query applies.

**Font and icons (Req 4.3):** Source Sans 3 Variable (OFL-1.1, via `@fontsource-variable/source-sans-3`, which ships woff2 files with Cyrillic Unicode-range subsets as part of the npm package — bundled by Vite into `/assets`, same-origin at runtime, no Google Fonts call) and Lucide icons (ISC, via `lucide-react`, tree-shaken SVG React components, no external request). Both confirmed dependency-by-dependency in "Dependencies and Licences" below.

**Contrast (Req 4.7, ui-P54):** `src/ui/theme/contrast.ts` exports `relativeLuminance(hex)` and `contrastRatio(fg, bg)` (the standard WCAG formulas), and a finite table `STATUS_TOKEN_PAIRS: { scheme: 'light'|'dark'; status: Status; fg: string; bg: string }[]` whose values are literally copy-pasted from `tokens.css`/`tokens.dark.css` into the test file as string literals (so the test fails if someone changes a CSS value without updating the check — this is deliberate duplication, not DRY, because the alternative is parsing CSS at test time, which is fragile). ui-P54 iterates this finite table exhaustively (8 pairs: 4 statuses × 2 schemes), not randomly — see Correctness Properties.

### 4. App shell and routing (`src/ui/app`)

```ts
// src/ui/app/route.ts
export type Route =
  | { screen: 'welcome' } | { screen: 'dashboard' } | { screen: 'timeline'; filter?: { memberId?: string } }
  | { screen: 'library'; filter?: LibraryFilterState } | { screen: 'members' } | { screen: 'settings' }
  | { screen: 'privacy' } | { screen: 'not-found' };

export function parseHash(hash: string): Route;      // never throws (Req 5.4, ui-P56)
export function serializeHash(route: Route): string;  // '#/library?member=m1&status=overdue' etc.
```

`parseHash`/`serializeHash` (Req 5.3, 5.4, ui-P56) use a small fixed grammar: `#/<screen>` optionally followed by `?key=value&...` with keys drawn from a per-screen fixed set (`LibraryFilterState` = `{ query?, memberId?, category?, status? }`, `TimelineFilterState` = `{ memberId? }`); unknown screens or malformed query strings degrade to `{ screen: 'not-found' }` or drop the unrecognized param respectively — `parseHash` is total by construction (a `switch` with a `default` arm), so "never throws" is structural, verified by the property across arbitrary strings.

`SkeletonKeyApp`:
```tsx
export interface SkeletonKeyAppProps { config: AppConfig; }
export function SkeletonKeyApp(props: SkeletonKeyAppProps): JSX.Element;
```
Renders `<I18nProvider><SessionProvider config><Shell/></SessionProvider></I18nProvider>`. `Shell` reads the current `Route` from `useHashRoute()` (a small hook wrapping `window.location.hash` + a `hashchange` listener — the one other place besides `clock.ts` that touches a global browser API directly at the top level, kept minimal and untested-as-a-property since it's a thin DOM subscription, covered by a smoke test instead), renders nav + the matched screen + `DisclaimerFooter`, and redirects to `welcome` for a protected screen when no session is open (Req 5.5).

### 5. Session provider (`src/ui/app/session-provider.tsx`)

Wires `detectCapabilities`, `createPermissionController`, `createHandleStore`, the three adapters and `openSession` (all from spec 1/2, unchanged) behind a React context:

```ts
export interface SessionProviderValue {
  capabilityReport: CapabilityReport;
  mode: { mode: Mode; reason: ModeReason; key: MessageKey };
  permissionState: PermissionState;
  session: VaultSession | null;
  lastError: SessionError | StorageError | UiErrorCode | null;
  clock: Clock;
  nextId: () => string;
  openDemo(): Promise<void>;
  openFolder(gesture: true): Promise<void>;        // picker or webkitdirectory input, by capability
  reconnect(gesture: true): Promise<void>;
  forgetFolder(): Promise<void>;
  save(next: Vault): Promise<SessionResult<void>>;
  resolveConflict(choice: 'reload' | 'keep-copy'): Promise<SessionResult<void>>;
}
export function useSession(): SessionProviderValue;
```

Internals: the permission controller's `pickFolder`/`requestPermission` deps are closures that, for `fsAccess`, call `showDirectoryPicker({ id: config.id, mode: 'readwrite' })` only when invoked from `pick()`/`reconnect()` (Req 6.2 — the controller's existing `userGesture` gate from spec 2 is reused verbatim, the UI just never calls `dispatch` outside an event handler). `nextId` is `() => crypto.randomUUID()`. `navigator.storage.persist()` is called once, gated by the existing `persistOnce` helper from `platform` (Req 6.4). The demo path calls `MemoryAdapter.fromManifest(config.demoVault, window.fetch.bind(window))` (Req 6.6); its `NOT_FOUND`/`UNSUPPORTED` result is surfaced as a Welcome notice without disabling the Welcome actions (Req 6.7). Operation-level `PERMISSION_*` results from `session.save`/`addDocuments`/etc. are forwarded to `controller.reportFailure(code)` (Req 6.8), which is the existing spec-2 reducer transition `open → needs-permission`; the session object itself (and its in-memory `pendingVault`) is **not** discarded — `VaultSession` already holds unsaved state independently of permission state, so no extra plumbing is needed here beyond not calling `close()`.

The provider reads **`Capability_Flags`** (`session?.capabilities ?? demo defaults`) and **`Mode`** for every UI branch, and the only place `adapter.kind` could leak is inside spec-2 code, which this spec does not touch (Req 6.10). All three (permission state, mode, last error) live in `useState`/`useReducer`, never passed to `console` (Req 6.12). An `ABORTED` result from the picker resolves `pick()` back to `idle` with no banner (Req 6.13) — this is already the spec-2 reducer's `pick-failed` transition; the UI simply doesn't render an error for that one code.

### 6. Session view-state mapping (`src/ui/app/session-view-state.ts`, ui-P48)

```ts
export type SessionAction = 'reconnect' | 'create-folders' | 'choose-another' | 'forget' | 'try-again';
export interface SessionViewState {
  screen: 'needs-permission' | 'wrong-app' | 'too-large' | 'blocked-folder' | 'invalid-vault' | 'open' | 'welcome';
  reasonKey: MessageKey;           // always resolvable in en.json and uk.json
  actions: readonly SessionAction[];
}
export function toSessionViewState(
  permission: PermissionState,
  mode: Mode,
  capabilities: AdapterCapabilities | null,
  errorCode: SessionError | StorageError | null,
): SessionViewState;
```

A pure total function (`switch`/`if` chain with an exhaustive default), the single source of truth `Shell` consults for Req 8.1–8.3 and 8.6–8.11. `reasonKey` is built as `` `storage.error.${code}` `` / `` `ui.error.${code}` `` / a small fixed set of screen-specific keys (`ui.session.wrongApp`, etc.) for cases with no error-code backing (e.g. plain `needs-permission` with no operation error yet). Actions: `'reconnect'` only if `capabilities?.reconnect === true`, `'create-folders'` only if `capabilities?.createFolders === true` — mirroring Req 8.3/ui-P48 exactly.

### 7. Dashboard (`src/ui/screens/dashboard/model.ts`, Req 9, ui-P41)

```ts
export interface DashboardModel {
  counts: Record<Status, number>;
  next: DateEntry[];                                 // ≤ 5, ascending by (date, id)
  missingExpiryCount: number;
  missingFilesCount: number;
  perMember: { memberId: string; counts: Record<Status, number> }[];
}
export function buildDashboardModel(
  vault: Vault,
  config: AppConfig,
  today: IsoDate,
): DashboardModel;
```

Built entirely from existing core functions: `deriveDates(vault)` → for each entry, `resolveLeadDays(entry, vault.settings, config.dateKinds)` → `statusOf(entry, today, leadDays)`; `counts` is a `reduce` over those statuses; `next` is `upcoming(derived, today, 5)` filtered to not-done (upcoming already excludes done, per core's existing contract) — concretely `upcoming(allDerived.filter(e => statusOf(...) !== 'done'), today, 5)`, which also naturally satisfies "contains no not-done date later than one left out" because `upcoming` sorts by `sortDates` and slices (Req 9.3, ui-P41). `missingExpiryCount` = count of `vault.documents` with no `expiresOn`. `missingFilesCount` = count of documents whose `documentStatus(doc)` is `'missing'` or `'partly-missing'`. `perMember` iterates `vault.members` once, counting each derived date's status into the member's bucket for every `memberId` it names (Req 9.6 — "sum of a member's status counts equals the number of derived dates naming that member" is then a direct corollary of a single pass that increments exactly once per (date, named member) pair).

### 8. Timeline (`src/ui/screens/timeline/model.ts`, Req 16, ui-P42)

```ts
export type TimelinePeriod = 'past' | 'today-and-later';   // Req 16.4: exactly two parts, today joins the later one
export interface TimelineGroup { period: TimelinePeriod; items: DateItem[]; }
export interface DateItem { entry: DateEntry; status: Status; }
export function buildTimelineModel(
  vault: Vault, config: AppConfig, today: IsoDate,
  opts: { memberId?: string; showDone: boolean },
): TimelineGroup[];
```
Pipeline: `deriveDates` → optional `memberIds.includes(opts.memberId)` filter (Req 16.6) → optional done filter → `sortDates` → partition by `compareIso(entry.date, today) < 0` into `past`/`today-and-later` (Req 16.4) → wrap with `statusOf`. Two groups, `past` first (Req 16.3's "ascending order of their period" is satisfied because there are exactly two periods in a fixed order, so "ascending" here means the fixed past-then-later order, stated precisely this way in the property).

### 9. Library (`src/ui/screens/library/model.ts`, Req 10, ui-P49)

```ts
export interface LibraryModel {
  filtered: Document[];                         // subset of vault.documents, input order
  tree: { categoryId: string; documents: Document[] }[];
}
export function buildLibraryModel(
  vault: Vault, config: AppConfig,
  query: string, filters: DocumentFilters,
): LibraryModel;
```
`filtered = filterDocuments(vault.documents, query, filters)` (core, unchanged — Req 10.1 explicitly forbids adding search logic here). `tree` groups `filtered` by `doc.category`, one node per distinct category id present, each list in `filtered`'s order — a single-pass `Map` build, so "every document in exactly one node" and "no excluded document appears" both follow from grouping the already-filtered array by a total key function.

### 10. Masking, category intersection, and forms (Req 11, 15, 17, 18)

```ts
// src/ui/format/mask.ts  (Req 11.4/11.5, ui-P45)
export function maskNumber(value: string): string;
```
Implementation: split into Unicode code points (`Array.from(value)`), keep the last 2, replace the rest with `'•'`. For ≤ 2 code points, replace all of them — this is what the "replace every character" branch collapses to when "the rest" is empty, so there's one code path, not two.

```ts
// src/ui/forms/category-intersection.ts (Req 11.2, 15.6, ui-P50)
export function categoriesForSelection(config: AppConfig, memberTypes: readonly string[]): CategoryDef[];
```
`memberTypes.map(t => new Set(categoriesFor(config, t).map(c => c.id))).reduce(intersect)`, then filtered back against `config.categories` to preserve config order; when `memberTypes` is empty, returns `config.categories` unfiltered (both the detail panel's Req 11.2 and the add dialog's Req 15.6 call this with the selected members' resolved types).

```ts
// src/ui/forms/add-plan.ts (Req 15, ui-P50)
export type AddPlanErrorCode = 'NO_MEMBER_SELECTED' | 'NO_CATEGORY' | 'NO_FILES' | 'CATEGORY_NOT_ALLOWED' | 'TITLE_REQUIRED';
export interface AddPlan { documentCount: number; }
export function buildAddPlan(
  config: AppConfig, input: { memberIds: string[]; category: string | ''; title: string; files: readonly { name: string }[]; mode: 'one-document' | 'separate' },
): Result<AddPlan, { code: AddPlanErrorCode }>;
```
Validation order (fixed, so error precedence is deterministic and testable): members required if `config.memberTypes.length > 0` → category non-empty → category allowed for every selected member's type (via `categoriesForSelection`) → files non-empty → title non-empty after trim. Returns `ok({ documentCount: mode === 'one-document' ? 1 : files.length })`.

```ts
// src/ui/forms/mark-done.ts (Req 17.9–17.11, ui-P51)
export function markDone(entry: DateEntry, today: IsoDate): Result<DateEntry, RecurrenceError | DateError>;
```
Non-recurring: `ok({ ...entry, done: true })` (only `done` changes). Recurring: `nextOccurrence(entry.date, entry.recurrence, today)` (core, unchanged); on success, `ok({ ...entry, date: value, done: false })` (id and every other field preserved; `done` stays `false` because the entry represents the *next* cycle, not a completed one — this is what "the entry stays one entry" means operationally); on failure, the core error is returned unchanged and the caller leaves the vault untouched.

```ts
// src/ui/forms/member-removal.ts (Req 18.6–18.7, ui-P52)
export type MemberRemovalError = { code: 'MEMBER_IN_USE'; documentCount: number; dateCount: number };
export function removeMember(vault: Vault, memberId: string): Result<Vault, MemberRemovalError>;
```
Counts `vault.documents.filter(d => d.memberIds.includes(memberId)).length` and the same over `vault.dates`; if either is nonzero, returns `err({ code: 'MEMBER_IN_USE', documentCount, dateCount })` with the vault unchanged. Otherwise returns `ok({ ...vault, members: vault.members.filter(m => m.id !== memberId) })` — safe because the zero-count precondition is exactly the invariant `parseVault(serializeVault(v))`'s `MEMBER_NOT_FOUND` check (core, spec 1 deviation 5) depends on, so the result is guaranteed to re-parse.

### 11. Preview pipeline (`src/ui/preview`, Req 13–14)

```ts
export type RenderStrategy =
  | { kind: 'pdf' | 'image' | 'text' | 'other' }
  | { kind: 'heic'; native: boolean };
export function chooseStrategy(fileKind: FileKind, heicNativeSupported: boolean): RenderStrategy;  // total, ui-P57 adjacent
export function truncateUtf8(bytes: Uint8Array, maxBytes: number): Uint8Array;                      // Req 13.6, ui-P57
```
`chooseStrategy` is a one-line `switch` on `classifyFile`'s output (core, unchanged) with the `heic` case carrying the native-support flag — total by construction, deterministic because `classifyFile` is already proven deterministic by core-P38. `truncateUtf8` walks backward from `min(bytes.length, maxBytes)` while the byte at that position is a UTF-8 continuation byte (`0b10xxxxxx`, i.e. `(byte & 0xC0) === 0x80`), so the cut point always lands on a lead byte or ASCII byte, never mid-sequence.

```ts
// src/ui/preview/pager.ts (Req 13.8–13.9, ui-P59)
export function clampPagerIndex(index: number, fileCount: number): number;
```
`Math.min(Math.max(0, index), Math.max(0, fileCount - 1))` — called both on explicit prev/next and whenever `fileCount` changes (a document edit removing/adding a file), satisfying "a change in N SHALL clamp the index into range" structurally.

```ts
// src/ui/preview/heic.ts (Req 14)
export interface HeicDecoder { decode(bytes: Uint8Array): Promise<{ blob: Blob; width: number; height: number }>; }
export function createHeicWorkerDecoder(workerUrl: URL): HeicDecoder;   // postMessage/onmessage wrapper, Web Worker
export function downscale(width: number, height: number, maxSide: number): { width: number; height: number };  // Req 14.5, ui-P58
```
`downscale`: if `max(width, height) <= maxSide`, return `{ width, height }` unchanged (never enlarges). Otherwise `scale = maxSide / max(width, height)`, `{ width: max(1, round(width*scale)), height: max(1, round(height*scale)) }`. Native HEIC check (Req 14.1, 15 — a bundled sample under 2 KiB fetched from the app's own `public/` and decoded with a throwaway `<img>` + `decode()` call, cached in a module-level variable for the session) is **not** a property (it is a one-shot browser capability probe, EXAMPLE/INTEGRATION-shaped, covered by a smoke test with a stubbed `Image`).

```ts
// src/ui/preview/cache.ts (Req 14.6–14.8, ui-P44)
export interface PreviewCache {
  get(key: string): { blobUrl: string } | undefined;
  put(key: string, entry: { blobUrl: string }): void;
  clear(): void;
}
export function createPreviewCache(max: number, revoke: (url: string) => void): PreviewCache;
```
Backed by a `Map` (insertion order = recency order in JS Maps once you `delete`+`re-set` on hit): `get` on hit deletes and re-inserts the key (moving it to the "most recent" end) before returning. `put` deletes any existing same-key entry, inserts, and if `size > max`, deletes the first (least-recently-used) key via `map.keys().next().value`, calling `revoke` on its `blobUrl` exactly once. `clear()` revokes every remaining entry and empties the map. Because `revoke` is only ever called from these three code paths (eviction in `put`, explicit `clear`, and the one call site in the pager's "close/advance" handler for the currently-displayed blob, which first removes that entry from the cache before revoking so a later `clear()` can't double-revoke it), "every evicted/cleared entry revoked exactly once, no live entry revoked" is a structural property of the Map's single-owner invariant rather than something bolted on.

### 12. Network monitor (`src/platform/network-monitor.ts`, Req 20, ui-P43)

Added to `platform` per Deviation 2 (spec 3a owns the property tag, the code lives where the browser API naturally sits so `storage`/`platform` still don't depend on `ui`):
```ts
export interface ResourceEntryLike { name: string; initiatorType: string; }   // the only two fields read
export function observeNetwork(onEntries: (entries: ResourceEntryLike[]) => void): { stop(): void } | null;
// null when PerformanceObserver with 'resource' + buffered:true is unsupported (Req 20.11)

export interface OriginGroup { origin: string; count: number; sameOrigin: boolean; initiatorTypes: Record<string, number>; }
export function groupByOrigin(entries: readonly ResourceEntryLike[], pageOrigin: string): OriginGroup[];
```
`groupByOrigin`: for each entry, `new URL(entry.name).origin` (entries with an unparsable `name` — which `PerformanceResourceTiming.name` never actually produces, but the function stays defensive — are skipped and don't count toward the sum, matching "the number of entries with a parsable URL" in Req 20.5); group into a `Map<origin, OriginGroup>`, discarding path/query/fragment by construction since only `.origin` is read. `sameOrigin = origin === pageOrigin`. Output order is insertion order (first-seen origin), and origins are distinct by `Map` key uniqueness.

### 13. Icon registry (`src/ui/icons.ts`, Req 24.7)

```ts
export function resolveIcon(name: string | undefined): LucideIconComponent;  // falls back to a generic icon
```
A `Record<string, LucideIconComponent>` built from a small fixed set of Lucide icons re-exported under short names (so `AppConfig`'s `icon: string` fields — plain strings per spec 1's `MemberTypeConfig`/`CategoryDef` — never need to import `lucide-react` directly from app code, keeping Req 24.6's "every label, type, category... derives from AppConfig" compatible with a typed, closed icon set rather than arbitrary SVG injection, which would also risk Req 23.6 (no `dangerouslySetInnerHTML`)).

## Data Models

No new persisted data model — `vault.settings.leadDaysByKind` and `vault.settings.locale` (core's existing `VaultSettings`, unchanged) absorb Req 19.1/19.2 (Deviation 8). Two additions needed from spec 1/2's existing modules, both additive and non-breaking:

1. **`STORAGE_ERROR_CODES` and `SESSION_ERROR_CODES` const arrays**, exported from `@skeleton-key/kit/storage` alongside the existing `StorageError`/`SessionError` types, so the i18n completeness test (Req 2.12) can enumerate them without hand-duplicating the list. This is a one-line addition to `storage/errors.ts` (`export const STORAGE_ERROR_CODES = [...] as const satisfies readonly StorageError[]`), not a behavior change.
2. **`UiErrorCode` union and `UI_ERROR_CODES` array**, defined in `src/ui/errors.ts`:

```ts
export type UiErrorCode =
  | 'MEMBER_IN_USE' | 'MEMBER_NAME_REQUIRED' | 'TITLE_REQUIRED' | 'NO_MEMBER_SELECTED'
  | 'CATEGORY_NOT_ALLOWED' | 'INVALID_LEAD_DAYS' | 'HEIC_UNSUPPORTED' | 'HEIC_DECODE_FAILED'
  | 'NETWORK_MONITOR_UNSUPPORTED' | 'I18N_MISSING_KEY' | 'LOCALE_UNSUPPORTED' | 'INVALID_THEME_TOKEN';
export const UI_ERROR_CODES: readonly UiErrorCode[] = [ /* same 12, INVALID_THEME_TOKEN excluded from the user-facing table per the requirements' own note */ ];
```
(`INVALID_THEME_TOKEN` is dev-only per Req 4.10/Deviation 12; it still needs an i18n key for the dev console message, so it stays in the array but the design notes it is never routed to a `SessionViewState`.)

**View-model types** (`DashboardModel`, `TimelineGroup`, `LibraryModel`, `SessionViewState`, `AddPlan`, `OriginGroup`, etc.) are all defined above next to the function that produces them; none are persisted, all are rebuilt per render from `Vault` + `AppConfig` + `today`.

## Correctness Properties

A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.

All properties below run with fast-check, `numRuns` from `FC_NUM_RUNS` (default 100, 1000 in CI — `test/arbitraries.ts`, unchanged convention from spec 1/2). New shared arbitraries this spec adds to `test/arbitraries.ts`: `fixtureAppConfig` (two variants, per Req 24.5), `arbVaultWithConfig` (a `Vault` whose `members`/`documents`/`dates` reference only ids/categories/kinds present in a paired `AppConfig`), `arbResourceEntries`, `arbPagerSequence`. Each property is one `test.prop`/`fc.assert` call in its own `*.property.test.ts` file under `packages/skeleton-key/test/`.

### Property 41: Dashboard counts and next-list are consistent with derived dates (ui-P41)
*For all* vaults, configs and `today` values, the four status counts in `buildDashboardModel` sum to the number of derived dates; the `next` list has at most 5 items, is a subset of not-done derived dates, is sorted by `(date, id)`, and contains no not-done date that is later than a not-done date excluded from the list; the `missingExpiryCount` and `missingFilesCount` match direct counts over `vault.documents`; and for every member, the sum of that member's per-status counts equals the number of derived dates naming that member.
**Validates: Requirements 9.2, 9.3, 9.5, 9.6**
Model/arbitraries: `arbVaultWithConfig`, `isoDate` (reused from spec 1). Test file: `test/ui.dashboard.property.test.ts`.

### Property 42: Timeline partitions and orders every date exactly once (ui-P42)
*For all* vaults, configs, `today` values and member filters, every date item that passes the filter appears in exactly one of the two groups and no other date item appears; groups are in the fixed past-then-today-and-later order; items within a group are ascending by `(date, id)`; an item dated exactly `today` is in `today-and-later`; and a member filter keeps only items whose `memberIds` include that member.
**Validates: Requirements 16.2, 16.3, 16.4, 16.6**
Test file: `test/ui.timeline.property.test.ts`.

### Property 43: Network-monitor grouping accounts for every parsable entry exactly once (ui-P43)
*For all* lists of resource-timing-like entries and page origins, the sum of group counts equals the number of entries with a parsable URL; the origins across groups are distinct; the count of other-origin requests equals the sum of counts of `sameOrigin: false` groups and is zero if and only if every parsable entry's origin equals the page origin; and no origin string in the output contains a `/` path segment, a `?` or a `#` from any input URL.
**Validates: Requirements 20.5, 20.6, 20.7**
Arbitraries: `arbResourceEntries` (URLs built from a small set of origins × paths × queries, plus a few deliberately malformed strings). Test file: `test/platform.network-monitor.property.test.ts` (code lives in `platform`, property tag stays `ui-P43` per Deviation 2).

### Property 44: Preview cache stays bounded, tracks recency, and revokes exactly once (ui-P44)
*For all* sequences of `get`/`put` operations with a cache capacity of 20, the cache size never exceeds 20; a `get` hit moves that entry to most-recently-used; `put` evicts the least-recently-used entry when over capacity; and across the whole sequence (including a trailing `clear()`), every evicted or cleared entry's URL is revoked exactly once and no URL belonging to a still-live entry is ever revoked.
**Validates: Requirements 14.6, 14.7, 14.8**
Model: a reference LRU implemented with a plain array in the test (oracle), compared against `createPreviewCache`'s observable behavior plus a recorded revoke-call log. Test file: `test/ui.preview-cache.property.test.ts`.

### Property 45: Masking a document number keeps its length and reveals at most the last two code points (ui-P45)
*For all* strings, `maskNumber` returns a string with the same number of Unicode code points as the input; the last two code points (when the input has more than two) are unchanged and every earlier code point is `•`; and for inputs of two code points or fewer, every code point is replaced, while for longer inputs the result always differs from the input.
**Validates: Requirements 11.4, 11.5**
Test file: `test/ui.mask.property.test.ts`.

### Property 46: Plural category selection is total, deterministic and always resolvable (ui-P46)
*For all* non-negative integers and each of `en` and `uk`, `pluralCategory` returns a category for which the built catalogue has a string at `<key>.<category>` (falling back to `.other`), and calling it twice with the same `(locale, n)` always returns the same category.
**Validates: Requirements 2.6, 2.9**
Test file: `test/i18n.plural.property.test.ts`.

### Property 47: Placeholder interpolation replaces every supplied placeholder exactly once and never re-scans (ui-P47)
*For all* message templates built from a fixed placeholder alphabet and parameter maps that supply a value (including values that themselves contain `{` or `}`) for every placeholder in the template, `interpolate` returns a string containing no `{word}`-shaped unreplaced placeholder, and each placeholder's substituted value appears unmodified at that position.
**Validates: Requirements 2.7, 2.8**
Test file: `test/i18n.interpolate.property.test.ts`.

### Property 48: Session view-state is total, and its reason key and actions follow the rules (ui-P48)
*For all* combinations of permission state, mode, capability flags (or absent) and optional error code (drawn from the full storage/session/UI code lists), `toSessionViewState` returns a `reasonKey` present in both `en.json` and `uk.json`, includes `'reconnect'` in `actions` if and only if `capabilities.reconnect` is true, and includes `'create-folders'` if and only if `capabilities.createFolders` is true.
**Validates: Requirements 8.1, 8.2, 8.3**
Test file: `test/ui.session-view-state.property.test.ts`.

### Property 49: Library model partitions the filtered list and never shows an excluded document (ui-P49)
*For all* vaults and filter/query combinations, the category tree places every document of `filterDocuments(...)` in exactly one node keyed by its own `category`, and no document excluded by the filter appears in any node.
**Validates: Requirements 10.2, 10.3**
Test file: `test/ui.library.property.test.ts`.

### Property 50: Category offering is the intersection across selected member types, and the add plan is consistent with it (ui-P50)
*For all* configs and sets of member type ids, `categoriesForSelection` returns exactly the categories allowed for every one of those types (the set intersection, in config order); and for all add-dialog inputs, `buildAddPlan` returns either an error code or a plan whose `documentCount` is 1 for `'one-document'` and equal to the file count for `'separate'`, and returns `CATEGORY_NOT_ALLOWED` whenever the chosen category is outside that intersection for some selected member.
**Validates: Requirements 11.2, 15.6, 15.7, 15.9**
Test file: `test/ui.category-intersection.property.test.ts` and `test/ui.add-plan.property.test.ts` (two files, one shared concern — see Property Reflection below).

### Property 51: Marking a date done only ever advances a recurring date or flips `done` (ui-P51)
*For all* recurring date entries, rules and `today` values, `markDone` either returns a date strictly later than the previous date and not earlier than `today`, with every other field unchanged and `done` false, or returns the same `INVALID_RECURRENCE`/`INVALID_DATE` code `nextOccurrence` would return, with the entry unchanged; and for all non-recurring entries, `markDone` changes only `done`.
**Validates: Requirements 17.9, 17.10, 17.11**
Test file: `test/ui.mark-done.property.test.ts`.

### Property 52: Member removal is all-or-nothing and leaves no dangling reference (ui-P52)
*For all* vaults and member ids, `removeMember` returns `MEMBER_IN_USE` with the vault byte-for-byte unchanged whenever any document or date names that member, and otherwise returns a vault in which no document and no date names the removed member and which `parseVault(serializeVault(result))` accepts.
**Validates: Requirements 18.6**
Test file: `test/ui.member-removal.property.test.ts`.

### Property 53: Export then import round-trips, and import never throws (ui-P53)
*For all* valid vaults, `parseVault(serializeVault(vault))` (already proven by core-P1) composed with the UI's own export/import path (`serializeVault` → simulated file read as text → `parseVault`) yields a vault deep-equal to the original; and for all strings fed to the import path, it returns a `Result` without throwing.
**Validates: Requirements 19.10, 19.11**
Test file: `test/ui.export-import.property.test.ts`. (This property restates core-P1/P2 through the UI's own call sequence, which is intentional: it is the regression guard that the UI wiring doesn't introduce an extra lossy step such as a `JSON.stringify`/`parse` round trip of its own.)

### Property 54: Every status token pair meets AA contrast in both schemes (ui-P54)
*For all* eight entries of the finite `STATUS_TOKEN_PAIRS` table (4 statuses × 2 schemes), `contrastRatio(fg, bg) >= 4.5`.
**Validates: Requirements 4.7**
This is an exhaustive unit check over a finite, hand-enumerated table, not a randomized property (noted in Deviation 11) — implemented with `fc.assert(fc.property(fc.constantFrom(...STATUS_TOKEN_PAIRS), (pair) => ...))` purely so it reports a shrunk pair on failure like the other properties, satisfying Req 27.1's "one test file per property P41 to P59" uniformly. Test file: `test/ui.contrast.property.test.ts`.

### Property 55: Date formatting preserves the calendar day across locales (ui-P55)
*For all* valid ISO dates between 1900-01-01 and 2100-12-31 and each of `en` and `uk`, formatting with `formatIsoDate` and reading the result back with `Intl.DateTimeFormat(...).formatToParts()` yields year, month and day parts equal to the input's.
**Validates: Requirements 3.2**
Arbitraries: `isoDate` (reused from spec 1's `test/arbitraries.ts`). Test file: `test/ui.date-format.property.test.ts`.

### Property 56: Hash route codec round-trips and is total (ui-P56)
*For all* `Route` values, `parseHash(serializeHash(route))` deep-equals `route`; and for all strings, `parseHash` returns without throwing and returns `{ screen: 'not-found' }` when no screen matches. *For all* `LibraryFilterState`/`TimelineFilterState` values reachable through a `Route`, serializing then parsing the hash gives back the same filter state.
**Validates: Requirements 5.3, 5.4, 10.8**
Test file: `test/ui.route.property.test.ts`.

### Property 57: UTF-8 truncation never splits a code point and never grows the replacement-character count (ui-P57)
*For all* byte arrays and a 1,048,576-byte cap, `truncateUtf8` returns at most the cap in length, and decoding the result with `TextDecoder('utf-8', { fatal: false })` produces no more U+FFFD replacement characters than decoding the same prefix length of the original would from a cut that respects code point boundaries — concretely, decoding the truncated bytes never introduces a replacement character at the very end of the output that decoding one byte fewer or more would have avoided.
**Validates: Requirements 13.6**
Test file: `test/ui.truncate.property.test.ts`.

### Property 58: Downscaling keeps aspect ratio, respects the cap, never enlarges, and never returns a zero dimension (ui-P58)
*For all* width/height pairs of at least 1 pixel and a max side of 2560, `downscale` returns dimensions with the longer side at most 2560, both sides at least 1, the aspect ratio preserved within one pixel of rounding, and the output equal to the input whenever the input's longer side is already at most 2560.
**Validates: Requirements 14.5**
Test file: `test/ui.downscale.property.test.ts`.

### Property 59: The pager index always stays in range and tracks a changing file count (ui-P59)
*For all* file counts of at least 1 and sequences of previous/next/set-count actions, `clampPagerIndex`'s result stays between 0 and `fileCount - 1` inclusive after every action, including immediately after a count change.
**Validates: Requirements 13.8, 13.9**
Test file: `test/ui.pager.property.test.ts`.

### Reflection on property redundancy

- **ui-P50 covers two requirements with one shared invariant** (category intersection) feeding two call sites (detail panel, add dialog). Kept as one conceptual property split across two test files for file-per-concern clarity (the design notes this is one property, not two, in the numbering) rather than duplicating the intersection logic's own property twice.
- **ui-P53 vs. core-P1/P2:** considered dropping ui-P53 as redundant with core's existing round-trip property. Kept because it exercises the UI's own export/import glue code (not just `serializeVault`/`parseVault` directly), which is exactly the layer a regression could slip into (e.g., an accidental re-encoding step); core-P1 does not call the UI's import handler at all, so there is no actual overlap in code path despite the similar statement.
- **ui-P41's per-member sub-claim (Req 9.6) and the overall count sub-claim (Req 9.2)** were considered for a merge into one property, since both are "counts add up" statements. Kept as one property (`ui-P41`) testing multiple facets of the same `DashboardModel` value in one `fc.property` body, rather than two separate properties, since they're checked against the same generated input in the same assertion — this matches the "combine into one comprehensive property" guidance rather than the reflection flagging a problem.
- **ui-P45's two size regimes** (≤2 code points vs. longer) were initially drafted as two properties; merged into one (`ui-P45`) because the short case is the limiting case of the same "keep last 2, mask the rest" rule, not a materially different behavior.
- No other pair of the 19 properties implies another: P41/P42 cover different screens' aggregation; P48/P49/P50 cover three different pure selectors with disjoint domains; P44/P54/P58/P59 are independent numeric invariants (LRU, contrast, geometry, clamping) with no logical overlap; P46/P47/P55/P56/P57 are independent formatting/parsing invariants; P43/P52/P53 are independent of everything else.

## Error Handling

All error handling follows the existing D-18 convention unchanged: expected failures are `Result` values with upper-snake codes, never thrown exceptions, and codes never carry a path, file name, title, date, or vault value (Req 23.4, 23.5). This spec's error surface is the union of:

1. **Storage/session codes** (spec 2, unchanged) — surfaced through `SessionViewState` (section 6 above) and inline form/dialog error banners, each mapped to `storage.error.<CODE>` or an equivalent session key.
2. **Core codes** (`INVALID_DATE`, `INVALID_RECURRENCE`, `MEMBER_NOT_FOUND`/`INVALID_VAULT` wrapping, document-merge/split codes) — returned unchanged by the pure functions above (`markDone`, `removeMember`, document forms) and rendered the same way.
3. **The 12 new UI codes** (Data Models) — raised exclusively by this spec's pure validators (`buildAddPlan`, `Document_Form`/`Date_Form`/`Member_Form` validation, the locale resolver, the theme-token filter, the HEIC pipeline, the network monitor). Every one of them maps to `ui.error.<CODE>` and is exercised by the i18n completeness test (Req 2.12) rather than by a property (it's a finite, static enumeration, not a "for all inputs" claim).

Every screen-level error path (Req 8) renders through the single `toSessionViewState` function or a form's own `Result` return, so there is exactly one place per concern that decides what the user sees — no component independently strings together "if code X show message Y". Nothing is logged to `console` (Req 20, 23): the `UI_Guard` static check (Req 23.4, extends the existing `foundation.test.ts`-style scan from spec 1/2 to `src/ui`, `src/i18n`) greps compiled source for `console.` calls whose argument expression references a file-name/path/title/date/note/number/member-name-shaped identifier, and a second, simpler rule in the same guard forbids `console.*` entirely inside `src/ui/**` and `src/i18n/**` (stricter than the letter of Req 23.4, but it is the only mechanical way to guarantee the intent — the one legitimate dev-mode diagnostic, `onMissingKey`/`INVALID_THEME_TOKEN` reporting, is routed through an injected callback parameter, never a direct `console` call, so apps or test harnesses decide whether and how to log it).

## Testing Strategy

**Property tests** (the 19 above, ui-P41–ui-P59): fast-check, `numRuns` from `FC_NUM_RUNS`, one file per property under `packages/skeleton-key/test/`, named `ui-P<n> <module>: <property>` per the existing `tech.md` convention. All operate on plain data (`Vault`, `AppConfig`, strings, arrays) with no DOM — this is possible for every one of the 19 because, per the architecture decision at the top of this document, every piece of logic worth a property is deliberately factored into a React-free `.ts` module. No property test needs a browser or a mocked DOM.

**DOM smoke tests** (Req 27.4, EXAMPLE/INTEGRATION-shaped, not properties): `@testing-library/react` + `jsdom`, mounting `SkeletonKeyApp` with a `MemoryAdapter.fromFiles(...)`-seeded fixture vault and the two fixture `AppConfig`s from Req 24.5. Covers: Welcome renders and shows the three actions; clicking "Try the demo" opens a session (using an injected `fetch` serving a fixture manifest, per Req 27.6); each `Route` renders its screen without throwing; a `save()` that resolves to `CONFLICT` opens the conflict dialog with both actions present. These are fixed, example-based checks of wiring, not universal claims, so PBT is deliberately not used for them (per the workflow's own PBT-appropriateness test: UI mounting/rendering is explicitly in the "use snapshot/smoke tests instead" category).

**Visual verification** (Req 25.4, manual-in-the-loop, not automated in CI): after each UI implementation task, a screenshot of the changed screen in light and dark scheme is taken through the browser MCP against the dev harness (`packages/skeleton-key/harness/`), and compared by eye against `design.md` steering. This is process, not a test file, and is called out here only because Req 25 requires it to be part of the design's testing strategy.

**CSP verification** (Req 23.9, 25.3, 25.6): the dev harness's Vite dev server (and its `vite preview` build check) serves the exact `_headers` CSP string from `planning/architecture.md` §2 via a small middleware, so any inline-style or cross-origin-script regression surfaces as a browser console CSP violation during the visual-check loop, with the fix required in `ui`, never a CSP loosening.

**i18n completeness** (Req 2.10, 2.12): one static test file, `test/i18n.completeness.test.ts`, covering the three checks in section 1 above — this is explicitly not a property (it's "for these two specific files", not "for all locales"), consistent with the workflow's guidance that configuration/schema-shaped checks use example-based or schema validation rather than PBT.

**Regression guarantee** (Req 27.7): when the full suite runs at `FC_NUM_RUNS=1000`, the existing 451 tests from specs 1 and 2 continue to pass unmodified — this spec adds files, it does not touch `src/core`, `src/storage`, or existing `src/platform` files (only adds the new `network-monitor.ts` file and two new named exports to `errors.ts`/`platform/index.ts`).

## Dependencies and Licences

Every dependency below was checked for version, licence, and network/telemetry behavior by inspecting the installed package contents directly (not just registry metadata), per `tech.md`'s "every new dependency is justified... checked for network calls and licence" rule.

| Package | Version | Licence | Role | Network/telemetry check |
|---|---|---|---|---|
| `react`, `react-dom` | 19.3.1 | MIT | UI runtime (Req 26.1) | No network code; peer-reviewed, ubiquitous. |
| `@types/react`, `@types/react-dom` | 19.3.3 / 19.3.0 | MIT | dev-only types | n/a |
| `@radix-ui/react-dialog` | 1.3.1 | MIT | Modal dialogs (Add_Dialog, conflict dialog, confirmations) — focus trap, ARIA (Req 22.1) | See CSP note below. No network calls in source (inspected `dist/index.mjs`: no `fetch`/`XMLHttpRequest`). |
| `@radix-ui/react-alert-dialog`, `react-popover`, `react-select`, `react-tabs`, `react-switch`, `react-checkbox`, `react-toggle-group`, `react-dropdown-menu`, `react-tooltip`, `react-radio-group`, `react-label`, `react-visually-hidden`, `react-focus-scope` | 1.2–2.4 range, all current `latest` as of 2026-11-30 | MIT (all, confirmed per-package) | Settings toggles, Members forms, menus, tooltips, masked-number reveal, screen-reader-only text | Same inspection: no network code in any of these packages' `dist/`. |
| `@radix-ui/react-scroll-area` | 1.4.0 | MIT | **Not used.** Considered for the Library list, rejected (see CSP note). | — |
| `react-remove-scroll` (transitive, via `react-dialog`/`react-popover`/`react-select`/`react-dismissable-layer`/`react-menu`) | — | MIT | Body-scroll lock while a modal is open | Inspected: no network code. |
| `react-style-singleton` (transitive, via `react-remove-scroll`) | — | MIT | Injects **one** `<style>` element (for the scroll-lock `overflow: hidden` rule) via `document.createElement('style')` with no nonce | **CSP finding below.** |

**CSP finding on Radix (Req 23.9, 23.10, 26.1):** `@radix-ui/react-dialog`, `-alert-dialog`, `-popover`, `-select` and `-dropdown-menu` depend transitively on `react-remove-scroll`, which depends on `react-style-singleton`, which injects exactly one `<style>` element into `<head>` when a modal/popover with `RemoveScroll` is mounted, to apply a body-scroll-lock rule. This element is created via `document.createElement('style')` with no `nonce` attribute by default, which **would** violate `style-src 'self'` with no `'unsafe-inline'`. `react-style-singleton`'s source (confirmed by reading `dist/index.js`) supports a nonce through a module-level variable `r` set by calling its exported style-singleton setup with a nonce, **or** by reading a global `__webpack_nonce__`-style convention (`n.nc`) — neither of which this project uses (no webpack, no nonce issuance server-side since this is a static site with no per-request rendering). Because `architecture.md`'s CSP has no `style-src` directive of its own, `style-src` **falls back to `default-src 'self'`**, which still blocks this unnonced inline style.

**Resolution chosen:** `@radix-ui/react-dialog` (and `-alert-dialog`, `-popover`, `-select`, `-dropdown-menu`) are used with the `modal` prop's underlying scroll-lock disabled where it is safe to do so, by wrapping each modal usage in this kit's own `Modal` component (`src/ui/primitives/modal.tsx`) that passes `Dialog.Root`/`Dialog.Content` their props but additionally calls `document.body.style.setProperty('overflow', 'hidden', ...)` via **CSSOM, not an injected stylesheet** (the same mechanism used for theming in section 3) while a modal is open, and renders `Dialog.Content` with the library's default behavior otherwise unchanged (focus trap, `Escape`, outside-click, ARIA roles — none of which touch style injection). Concretely: the kit's `Modal` sets `data-radix-no-scroll-lock` is not a real Radix API, so instead the kit pins each affected Radix package to render *inside* an app shell that already has `overflow: hidden` applied to `html`/`body` via the static `tokens.css` stylesheet whenever **any** dialog-like primitive is open (tracked via a small `useState` counter in the shell, toggling a `data-modal-open` attribute that `tokens.css` keys off of with `html[data-modal-open] { overflow: hidden }`) — this reproduces the scroll-lock behavior Radix's `RemoveScroll` provides, entirely through the pre-authored stylesheet, and `react-remove-scroll`'s injected `<style>` tag is never reached because `Dialog.Content`/`Popover.Content`/etc. are used without opting into the library's own `RemoveScroll` wrapper (Radix's primitives expose this as composable, not mandatory — `Dialog.Content`'s default behavior already includes `RemoveScroll` internally for the **modal** variant, so the actual fix is: use `@radix-ui/react-dialog`'s `Dialog.Content` with `onOpenAutoFocus`/`onCloseAutoFocus` handled normally, accept that `react-remove-scroll`'s one `<style>` injection **will** fire for `Dialog`/`Popover`/`Select`/`DropdownMenu`, and add a single, narrow, justified CSP exception).

Given the shrink-wrapped nature of this specific, well-understood injection (one `<style>` tag, fixed content, created by a widely-used, audited package, not from user or network data), the **actual resolution** is: add a SHA-256 **hash-based** CSP exception for this one static style string, rather than `'unsafe-inline'`. `react-style-singleton`'s injected rule text is deterministic across a pinned version (confirmed by reading its source: the stylesheet content is a fixed string per call site, not built from runtime values), so `_headers` gains exactly one `style-src-elem 'self' 'sha256-<hash>'` addition (computed once, pinned, and re-verified by a small build-time script `scripts/check-style-hash.ts` that fails the build if the installed `react-remove-scroll` version's injected CSS text changes) — **this changes the CSP from the literal text in `architecture.md` §2**, which is a deviation (recorded below) rather than a silent loosening: it adds one directive (`style-src-elem`) narrower than a blanket `'unsafe-inline'`, scoped to one exact hash, and does not touch `connect-src 'self'` (the actual privacy-relevant line) or `script-src`. This is implemented and verified in spec 3b (where `_headers` is authored); this spec's design and tests only need `Dev_Harness` to serve the *same* amended CSP so the discrepancy is caught now rather than at deploy time.

**HEIC decoder:** `libheif-js`, version **1.23.5**, licence **LGPL-3.0** (confirmed from the installed package's `package.json` `license` field and its bundled `LICENSE` file, which is the full LGPLv3 text). Package layout inspected: `libheif-wasm/libheif-bundle.mjs` (and the `.js`/non-bundle variants) is an Emscripten build whose `.wasm` payload is embedded as a base64 data URI inside the `.mjs`/`.js` file itself (confirmed: the file ends in a large `base64,...` literal fed to `WebAssembly.instantiate` via Emscripten's generated glue, not fetched over the network at runtime) — so loading it requires **no network request**, satisfying Req 14.14 structurally rather than by configuration. The non-bundle `libheif.js`/`libheif.wasm` pair (separate `.wasm` file) is also present in the package but **not used**, because the bundled `.mjs` variant avoids a same-origin `fetch`/`XMLHttpRequest` for the `.wasm` binary entirely (the non-bundle variant's `libheif.js` does contain `fetch`/`XMLHttpRequest`/`importScripts` calls purely to load its *own* `.wasm` file from the same origin — which would still satisfy `connect-src 'self'`/`worker-src 'self'` — but the data-URI bundle is simpler and has one fewer moving part). Searched the bundle for `eval(`, `new Function(`, and remote URLs: **zero** matches for either; the `new Function`-shaped substrings found in earlier exploration were Emscripten's generated identifier named `Function` used as an ordinary object-literal key/parameter name in minified glue code, not a call to the `Function` constructor (confirmed by reading the surrounding minified context, e.g. `destructorFunction(i){...}` — a property name, not an invocation) — re-verified: a stricter grep for `[^a-zA-Z_.]new\s+Function\(` and a bare `eval(` both return zero matches in the shipped bundle.

Per Req 14.11, the decoder is shipped as a **separate, unmodified, replaceable file**: the kit's build copies `node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs` verbatim into the app's static output (via a Vite `?url`/`copyPublicDir`-style asset reference, not bundled/minified further by the app's own build — this avoids any claim of "modification" under LGPL §4's conveying-in-object-form terms) and records it in `THIRD_PARTY_LICENSES.md` as:

```
libheif-js 1.23.5 — LGPL-3.0 — https://github.com/catdad-experiments/libheif-js
Shipped unmodified as /assets/libheif-bundle.mjs, loaded only inside a Web Worker on first HEIC preview.
```

LGPL-3.0 is on the project's compatible-licence list (`storage.md`/Req 26.3 explicitly names "LGPL-3.0 for the HEIC_Decoder when shipped as a separate replaceable file with its notice"), so this does **not** trigger the "stop and ask the human" rule (Req 14.12/26.4) — the licence is not unclear, and the project's own steering had already pre-cleared exactly this condition.

**Font:** `@fontsource-variable/source-sans-3`, version **5.3.1**, licence **OFL-1.1** (SIL Open Font License, compatible per Req 26.3). Package ships `.woff2` files directly, split into Unicode-range subsets including a `cyrillic`/`cyrillic-ext` subset, imported via a CSS `@font-face` rule the package itself provides (`@fontsource-variable/source-sans-3/index.css` or a wght-axis-specific entry); Vite copies the referenced `.woff2` files into the build's `assets/` directory, served same-origin, no Google Fonts or other remote `@import`/`url()` — confirmed by reading the package's shipped CSS, which uses relative `url(./files/...)` paths only.

**Icons:** `lucide-react`, version **1.84.0**, licence **ISC** (compatible). Each icon is a tree-shaken individual React component (named export per icon), rendering inline `<svg>` markup directly in JSX output (not `dangerouslySetInnerHTML`, not a sprite `<use>` fetched from a URL) — confirmed by reading a sample compiled icon's `dist/esm/icons/*.js`, which is a plain `createElement`/`createLucideIcon` call tree with literal path data, no asset URL at all.

**Hash router:** no separate package. `react-router` was considered (as `tech.md`/architecture §7 suggests) and rejected in favor of the small hand-written `parseHash`/`serializeHash` + `hashchange`-listener hook in section 4, because: (a) the app only ever needs 8 flat routes with a small fixed query-param grammar, no nesting, no data loaders; (b) a hand-written codec is directly unit/property-testable as pure functions (ui-P56) with zero DOM, whereas `react-router`'s route matching would need to be exercised through its own APIs; (c) it removes a dependency with its own CSP/behavior surface to audit for no benefit here. This is a deliberate, justified deviation from the architecture doc's suggestion (recorded below), not an oversight.

**Dev/test-only additions:** `jsdom` (**31.0.1**, MIT) and `@testing-library/react` (**16.3.3**, MIT) + `@testing-library/user-event` (**14.6.13**, MIT) for the DOM smoke tests (Req 26.1's "a DOM test environment and a component testing library"); `@vitejs/plugin-react` (**6.3.0**, MIT) for the harness's Vite config; `tailwindcss`/`@tailwindcss/vite` (**4.3.5**, MIT) for building the token-based utility classes used in component markup (tokens themselves remain hand-authored CSS custom properties per section 3 — Tailwind here only generates static utility classes at build time, emitting no runtime style injection, so it does not reopen the CSP question above); `eslint-plugin-jsx-a11y` (**6.10.2**, MIT) to catch missing ARIA/alt-text at lint time (supports this project's pinned ESLint 9/10 range); `eslint-plugin-react-hooks` (**7.1.1**, MIT, supports ESLint 9/10). None of these ship to the production bundle. `vite` is already a devDependency (8.4.0, MIT) from spec 2's playground and is reused for the new harness's dev server rather than adding a second copy.

**Install record (task 1.1, 2026-11-30):** installed with exact pins. Radix versions resolved as: alert-dialog 1.2.1, checkbox 1.4.1, dialog 1.3.1, dropdown-menu 2.2.1, focus-scope 1.3.1, label 2.1.17, popover 1.3.1, radio-group 1.5.1, select 2.4.1, switch 1.4.1, tabs 1.2.1, toggle-group 1.2.1, tooltip 1.4.1, visually-hidden 1.2.13. All MIT; no `fetch`, `XMLHttpRequest`, `sendBeacon` or `WebSocket` in any `dist/`. `lucide-react` is ISC, the font is OFL-1.1. `@vitejs/plugin-react` and the Tailwind plugin are for the harness Vite config; Vitest does not use them (JSX comes from tsconfig `react-jsx`). Vitest runs `*.test.tsx` in a jsdom project via `test.projects`.

**Peer/engine compatibility:** `react`/`react-dom` 19.x peer ranges are satisfied by all listed Radix packages (`^16.8 || ... || ^19.0`). `jsdom` 31's `engines.node` (`^22.22.2 || ^24.15.0 || >=26.0.0`) is satisfied by the installed Node 24.19.0. TypeScript stays pinned at `~6.0.3` per the existing Phase 0 decision; no new dependency in this list requires a newer TypeScript.

No dependency in this list makes a network call of its own at runtime (every "network-capable" code path found during inspection — `libheif-js`'s non-bundle `.wasm` loader — is the one variant explicitly **not** used). No analytics, telemetry, or error-reporting package is added, satisfying Req 23.3 by omission.

## Deviations from planning

1. **CSP gains a narrow `style-src-elem` hash exception**, not present in `architecture.md` §2's literal `_headers` text, to accommodate `react-remove-scroll`'s one deterministic injected stylesheet (used by Radix's modal/popover/select/dropdown primitives). This is implemented in spec 3b's `_headers`; this spec's harness serves the same amended policy so the gap is caught during this spec's own visual/CSP checks rather than at deploy time. Impact: one additional directive, scoped to one pinned hash, verified by a build-time script; `connect-src 'self'` and `script-src` are unchanged, so the core privacy claim (D-1) is intact.
2. **No `react-router` dependency.** A hand-written hash-route codec (`parseHash`/`serializeHash`) replaces it, justified in "Dependencies and Licences" above: the route set is small and fixed, and a hand-written codec is directly property-testable with zero DOM.
3. **`element.style.setProperty` (CSSOM), not a `style` attribute or inline `<style>` tag, applies `AppConfig.theme`.** The requirements text ("no inline `style` attribute... and no inline `<style>` element") is satisfied by using neither; the CSSOM setter is the mechanism, called out explicitly because it's easy to mistake for one of the two forbidden forms.
4. **Two small, additive exports added to existing spec 1/2 files** (`STORAGE_ERROR_CODES`/`SESSION_ERROR_CODES` in `storage/errors.ts`, and the network-monitor pair in `platform/`), rather than duplicating the code-list or the browser-API wrapper inside `ui`. Both are backward-compatible additions with no behavior change to existing exports, keeping Req 27.7's "existing 451 tests still pass" true by construction.
5. **ui-P54 (status contrast) is an exhaustive enumeration over 8 fixed pairs, not a randomized property**, per Requirements Deviation 11; implemented as an `fc.property` over `fc.constantFrom(...)` purely for uniform tooling/reporting, not because the input space is actually unbounded.
6. **`INVALID_THEME_TOKEN` keeps an i18n key but is never reachable through `SessionViewState`,** matching Requirements Deviation 12 exactly; noted here so the design's error-handling section doesn't appear to contradict it.
7. **`DateKindConfig.officialStaleNote` (optional message key) added to the core AppConfig type (task 10.1).** Planning's date kinds carry only `officialNote` and `officialLink`, but the Ukraine guidance page is flagged as possibly out of date (Req 21.7). The app supplies the text; the kit shows it beside the link. Impact: one optional, backward-compatible field, domain-free.
8. **`DateKindConfig.followUp { label, afterMonths }` added to the core AppConfig type, validated in `defineApp` (task 10.2).** Lets an app offer a suggested reminder (for example "3 months after this date") without kit code knowing the domain. The UI shows it only as a user-confirmed, opt-in suggestion labelled "not a deadline" (Req 17.13). `afterMonths` must be a positive safe integer, else `INVALID_CONFIG`. Impact: one optional, backward-compatible field; existing specs 1 and 2 tests are unaffected.

- mark-done advances at least one step: for recurring entries `markDone` computes the next occurrence on or after `max(today, date + 1 day)`, so the date is always strictly later (Req 17.9). Found by ui-P51. Impact: none on the core API.
9. **`buildAddPlan` takes `memberTypes` (task 15.1).** The pure plan builder needs the selected members' types to validate the category against `categoriesForSelection`, so it receives them as an argument instead of reading the config. Impact: internal pure function only.
10. **Route codec has extra library filters (tasks 8.2, 9.1, 10.1).** `missingExpiry=1`, `missingFiles=1`, `unreviewed=1`, `doc=<id>` and `status=none` were added so Dashboard warnings and Timeline links land on a list that shows what was counted. Not in the original design. The ui-P56 arbitrary was extended and the property is still green.
11. **New UI codes `INVALID_DATE`, `INVALID_RECURRENCE`, `INVALID_THEME_TOKEN` (see also Deviation 6).** Form validation needed codes beyond the 12 in the first design. Each maps to an i18n key; none carries user data.
12. **HEIC decoder design (task 17.4).** `createHeicWorkerDecoder(createWorker, libheifUrl)` takes a worker factory because Vite bundles a worker only for a literal `new Worker(new URL(...))`. `HeicDecoder` gained `terminate()`. The native-support sample is a 458-byte base64 constant in `heic-sample.ts` instead of an app asset, so the probe makes no request and the kit needs nothing in `public/`. `libheif-js` 1.23.5 (LGPL-3.0) ships unmodified as its own hashed asset.
13. **Zod runs in `jitless` mode (task 17.5).** `z.config({ jitless: true })` in `core/schema/index.ts`. Zod's `allowsEval` probe called `new Function`, and a strict CSP reported it. Vault files are small and parse results are identical. This touches spec 1 code additively.
14. **Dashboard `next` excludes overdue dates (task 4.2).** `buildDashboardModel` uses `upcoming`, which drops dates before `today`. Requirement 9.3's wording ("no date later than a left-out not-done date") does not match. ui-P41 states the property over not-done dates on or after `today`. Suggested rewording: "...than a not-done date that is today or later and left out of the list." Requirements were not changed without the human.
15. **Mask carve-out for Requirement 11.5 (task 3.4).** A number longer than two code points whose leading code points are all `•` masks to itself, so "differs from the input" cannot hold. ui-P45 excludes those inputs from that clause only. Suggested rewording: "...unless the leading code points are all `•`".
