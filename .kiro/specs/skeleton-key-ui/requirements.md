# Requirements Document

## Introduction

`skeleton-key-ui` is the third spec of Skeleton Key (spec 3a). It builds the domain-free user interface of the kit on top of `@skeleton-key/kit/core` (spec 1) and `@skeleton-key/kit/storage` and `/platform` (spec 2). It adds the modules `packages/skeleton-key/src/ui` and `packages/skeleton-key/src/i18n`, and a small dev-only harness. It provides:

- `<SkeletonKeyApp config>` with hash routing, the app shell, the disclaimer footer and theming tokens;
- the screens Welcome, Dashboard, Library (tree, list, search, filters, detail panel, merge and split), Timeline, Members, Settings and the Privacy panel;
- every session state: demo, read-only, needs-permission, conflict, wrong-app, too-large, blocked, plus the other error codes of the storage layer;
- the preview pipeline (PDF, image, text, HEIC with a self-hosted decoder) and the add-documents flow;
- the typed i18n engine (English and Ukrainian, Intl plurals, a missing-key test);
- pure view-model modules with property-based tests (P41 to P59);
- empty slots for the news panel and the news-country picker, which spec 4 fills.

Everything app-specific (names, member types, categories, date kinds, folder templates, icons, official notes, theme overrides, demo vault location) comes from `AppConfig`. Glovebox must be able to use this UI with configuration only. The apps (`apps/openimmi`, `apps/glovebox`), the demo vault content, the PWA, the Cloudflare deployment and the news content are out of scope (specs 3b, 4 and 5).

Planning sources: `planning/brief.md` §3, §4.1 to §4.10, §4.12 and §6; `planning/architecture.md` §5a, §6, §7, D-13 to D-15, D-19, D-22 and D-24. Planning-pass decisions are in `docs/kiro-usage-log.md` under "Kiro planning pass: `skeleton-key-ui` (spec 3a)", items 1 to 12, cited below as PP-n.

Property tests are named `ui-P<n> <module>: <property>`, in the same way as `core-P<n>` and `storage-P<n>`. Properties live in `packages/skeleton-key/test/`, share arbitraries from `test/arbitraries.ts`, and read `numRuns` from `FC_NUM_RUNS`. Every property below appears in at least one acceptance criterion, marked in brackets.

Result and error-code convention (D-18): every expected failure is a value with an upper snake case code, never a thrown exception, and the code never carries a path, file name, title, date or any vault value. Codes reused from lower layers keep their names: the 12 storage codes (`UNSUPPORTED`, `ABORTED`, `BLOCKED_FOLDER`, `PERMISSION_PROMPT_NEEDED`, `PERMISSION_DENIED`, `NOT_FOUND`, `CONFLICT`, `BACKUP_FAILED`, `WRITE_FAILED`, `QUOTA_EXCEEDED`, `FOLDER_TOO_LARGE`, `ALREADY_EXISTS`), the session codes (`WRONG_APP`, `NO_CATEGORY`, `NO_FILES`, `SESSION_CLOSED`, `INVALID_VAULT` with a core cause code) and the core codes (`INVALID_DATE`, `INVALID_RECURRENCE`). This spec adds these UI codes:

| Code | Raised when |
|---|---|
| `MEMBER_IN_USE` | A member removal would leave a document or date pointing to a missing member. |
| `MEMBER_NAME_REQUIRED` | A member form is submitted with an empty display name. |
| `TITLE_REQUIRED` | A document or date form is submitted with an empty title. |
| `NO_MEMBER_SELECTED` | An add-documents or date form requires at least one member and none is selected. |
| `CATEGORY_NOT_ALLOWED` | The chosen category is not offered for the type of one of the selected members. |
| `INVALID_LEAD_DAYS` | A lead-time input is not an integer from 0 to 3650. |
| `HEIC_UNSUPPORTED` | The browser can neither decode HEIC natively nor run the WebAssembly decoder in a Web Worker. |
| `HEIC_DECODE_FAILED` | The decoder returns an error or produces no image for a HEIC file. |
| `NETWORK_MONITOR_UNSUPPORTED` | The browser has no `PerformanceObserver` with resource timing. |
| `I18N_MISSING_KEY` | A message key is absent from the active locale and from English (reported by tests and in development builds only). |
| `LOCALE_UNSUPPORTED` | A stored locale code is not a locale the active config provides. |

Error codes map to i18n keys. Storage and session codes use `storage.error.<CODE>` (already defined by `storageErrorKey`), platform mode reasons use `platform.mode.<REASON>`, and the codes in the table above use `ui.error.<CODE>`.

## Glossary

- **UI_Module**: The code under `packages/skeleton-key/src/ui`, exported as `@skeleton-key/kit/ui`.
- **I18n_Module**: The code under `packages/skeleton-key/src/i18n`, exported as `@skeleton-key/kit/i18n`. It has no React import.
- **Kit_Source**: Every file under `packages/skeleton-key/src` and `packages/skeleton-key/harness`.
- **SkeletonKeyApp**: The React component `<SkeletonKeyApp config={…} />`, the whole UI of an app (D-15).
- **AppConfig**: The validated configuration object from `defineApp` (spec 1).
- **Shell**: The page frame of SkeletonKeyApp: header, navigation, main region, session banner area and disclaimer footer.
- **Route**: One of `welcome`, `dashboard`, `library`, `timeline`, `members`, `settings`, `privacy` or `not-found`, addressed by the URL hash.
- **Message_Catalogue**: The set of strings of one locale: the kit's strings merged with `AppConfig.locales[<code>]`, with app strings winning.
- **Message_Key**: A typed string key into the Message_Catalogue.
- **Locale**: `en` or `uk`, plus any further locale code an app supplies in `AppConfig.locales`.
- **Plural_Category**: One of `zero`, `one`, `two`, `few`, `many`, `other`, as returned by `Intl.PluralRules`.
- **Design_Tokens**: The CSS custom properties defined in kit stylesheets (colour, type, spacing, radius, elevation, motion), which `AppConfig.theme` may override.
- **Status_Token_Pair**: A foreground and background Design_Token pair used to show a date status (`overdue`, `due-soon`, `upcoming`, `done`) in light or dark mode.
- **Session_Provider**: The React provider that owns the permission controller, the Handle_Store, the current adapter and the current VaultSession, and exposes them to screens.
- **Session_View_State**: The pure value `{ screen, mode, reasonKey, actions[] }` derived from a Permission_State, a Mode and an optional error code, which the Shell renders.
- **Mode**: `read-write`, `read-only` or `demo-only`, from `chooseMode`.
- **Capability_Flags**: The `AdapterCapabilities` of the current session. Screens branch only on these (D-19).
- **Dashboard_Model**: The pure result of the dashboard selectors: `{ counts, next, missingExpiry, missingFiles, perMember }`.
- **Date_Item**: A date from `deriveDates(vault)` together with its resolved lead days and its `statusOf` status.
- **Timeline_Model**: The pure grouping of Date_Items into chronological groups.
- **Library_Model**: The pure result of filtering and grouping documents for the Library: a filtered list and a category tree.
- **Document_Form**: The detail-panel form that edits one document.
- **Date_Form**: The form that creates or edits one date entry.
- **Member_Form**: The form that creates or edits one member.
- **Masked_Number**: The display form of a document number, with all but its last two characters replaced by `•`, as in `FX••••56`.
- **Preview_Pipeline**: The modules under `src/ui/preview` that choose and render a preview for a file by `classifyFile`.
- **Preview_Kind**: One of `pdf`, `image`, `heic`, `text`, `other`.
- **Preview_Cache**: The in-memory LRU of decoded HEIC previews, holding at most 20 entries.
- **HEIC_Decoder**: A self-hosted WebAssembly build of libheif, loaded lazily and run in a Web Worker, shipped as a separate unmodified file.
- **Native_HEIC_Check**: The one-time test decode of a tiny bundled HEIC sample that tells whether the browser decodes HEIC natively.
- **Blob_URL**: A `blob:` URL created for a preview, which the UI revokes when the preview closes.
- **Pager**: The control that moves through the files of one document.
- **Add_Dialog**: The dialog that collects member, category, title and mode for dropped or chosen files.
- **Drop_Zone**: The region of the Library that accepts dragged files.
- **Network_Monitor**: The `platform` function that observes resource timing entries through `PerformanceObserver` and reports them.
- **Origin_Group**: One origin with its request count, as produced by the pure function `groupByOrigin`.
- **Privacy_Panel**: The Route `privacy`, which explains where data lives and shows the Network_Monitor result.
- **Official_Note**: A date kind's `officialNote` message, `officialLink` and the fixed phrase "check the official guidance" (as a message key), shown together.
- **Disclaimer_Footer**: The persistent footer text from the key `ui.disclaimer`, which interpolates `AppConfig.name`.
- **News_Slot**: An empty container, rendered only when `AppConfig.news` is not null, that spec 4 fills.
- **Dev_Harness**: The dev-only page under `packages/skeleton-key/harness/` that mounts SkeletonKeyApp with a neutral fixture AppConfig for visual checks (PP-12). It is not exported, not in `files` and has no build script.
- **UI_Guard**: The static test that checks Kit_Source for hard-coded strings, domain words, hard-coded colours and logging of file data.
- **Handle_Store**, **VaultSession**, **Permission_Reducer**, **Capability_Report**: As defined in spec 2.

## Requirements

### Requirement 1: Module layout, entry points and dependency boundaries

**User Story:** As a kit maintainer, I want the UI split into pure logic and thin React components behind stable entry points, so that apps depend on a small surface and the logic stays testable.

#### Acceptance Criteria

1. THE UI_Module SHALL expose its public API only through `packages/skeleton-key/src/ui/index.ts` as `@skeleton-key/kit/ui`, including `SkeletonKeyApp`.
2. THE I18n_Module SHALL expose its public API only through `packages/skeleton-key/src/i18n/index.ts` as `@skeleton-key/kit/i18n`, and THE UI_Module SHALL import it only through that file.
3. THE UI_Module SHALL keep every view-model, selector, formatter and validator in React-free `.ts` files, so that the property tests of this spec run without a DOM.
4. THE UI_Module SHALL import `@skeleton-key/kit/core`, `/storage` and `/platform` only through their public entry points.
5. THE Kit_Source SHALL import from no file under `apps/` and from no `@skeleton-key/kit` path other than the public entry points.
6. THE UI_Module SHALL add the Network_Monitor and `groupByOrigin` to `@skeleton-key/kit/platform`, so that `storage` and `platform` still import neither each other nor `ui`.
7. WHEN `ui-P` property tests import shared generators, THE test files SHALL import them from `packages/skeleton-key/test/arbitraries.ts`.
8. IF an `apps/*` file imports a Kit_Source path that is not a public entry point, THEN THE ESLint rule `no-restricted-imports` SHALL report an error.

### Requirement 2: Typed i18n engine and message catalogues

**User Story:** As a Ukrainian speaker reading about a stressful topic, I want every word of the interface in my language, so that I do not fight a second language.

#### Acceptance Criteria

1. THE I18n_Module SHALL provide the English and Ukrainian kit catalogues as `en.json` and `uk.json` files in `src/i18n/locales/`.
2. THE I18n_Module SHALL derive the type `MessageKey` from the keys of the English kit catalogue, so that a misspelled key in kit code fails type checking.
3. THE I18n_Module SHALL build the Message_Catalogue of a Locale by merging `AppConfig.locales[<code>]` over the kit catalogue, with the app string winning on a shared key.
4. WHEN a key is missing from the active Locale, THE I18n_Module SHALL return the English string for that key.
5. IF a key is missing from both the active Locale and English, THEN THE I18n_Module SHALL return the key text itself and report `I18N_MISSING_KEY` through a callback that tests and development builds supply.
6. THE I18n_Module SHALL select a Plural_Category with `Intl.PluralRules` for the active Locale, and the catalogue SHALL hold one string per category the Locale requires, which for `uk` are `one`, `few`, `many` and `other`. [P46]
7. WHEN a message contains `{name}` placeholders, THE I18n_Module SHALL replace each placeholder with the matching parameter exactly once, and a parameter value that itself contains braces SHALL stay literal. [P47]
8. FOR ALL message templates and parameter maps that supply every placeholder, THE I18n_Module SHALL return a string with no unreplaced placeholder. [P47]
9. FOR ALL non-negative integers `n` and each of `en` and `uk`, THE plural selector SHALL return a category that has a string in the catalogue, and the same `n` SHALL always give the same category. [P46]
10. THE kit test suite SHALL include a missing-key test that fails when a key of `en.json` is absent from `uk.json`, when the placeholder names of a key differ between the two files, or when a key used in Kit_Source is absent from `en.json`.
11. THE I18n_Module SHALL provide the keys `storage.error.<CODE>` for the 12 storage codes and the session codes, `platform.mode.<REASON>` for the four mode reasons, and `ui.error.<CODE>` for every code in the UI code table.
12. THE kit test suite SHALL fail when `en.json` or `uk.json` lacks a key for any error code or mode reason named in criterion 11.
13. THE kit catalogues SHALL use neutral words ("document", "member", "date", "folder"), and the UI_Guard SHALL fail when a catalogue value contains a word from `foundation.denylist.json`.
14. WHERE an `AppConfig` field holds a Message_Key, THE UI_Module SHALL resolve it through the I18n_Module and render no raw key to the user when the key exists.
15. IF a stored locale code is not a key of `AppConfig.locales`, THEN THE UI_Module SHALL use English and report `LOCALE_UNSUPPORTED` to the settings screen as a notice.

### Requirement 3: Locale-aware formatting that keeps calendar days intact

**User Story:** As a user in a time zone far from UTC, I want a date to read as the calendar day I entered, so that I do not miss a deadline by one day.

#### Acceptance Criteria

1. THE UI_Module SHALL format an ISO `YYYY-MM-DD` date for a Locale with `Intl.DateTimeFormat` on a UTC-based date, with no local time zone conversion.
2. FOR ALL valid ISO dates between 1900-01-01 and 2100-12-31 and each of `en` and `uk`, THE date formatter SHALL produce text whose year, month and day parts (read back with `formatToParts`) equal the year, month and day of the input. [P55]
3. THE UI_Module SHALL format a number of days as a relative phrase ("in 3 days", "2 days ago") through the Plural_Category rules of the Locale.
4. THE UI_Module SHALL compute `today` once per render pass from the local clock, in one function in `src/ui/clock.ts`, and pass it as a parameter to every selector.
5. WHEN the local calendar day changes while the app is open, THE UI_Module SHALL recompute `today` at the next user interaction or within 60 seconds, whichever comes first.
6. THE selectors and formatters of the UI_Module SHALL call neither `Date.now()` nor `new Date()` without an argument.

### Requirement 4: Theming, Design_Tokens and contrast

**User Story:** As an app author, I want to restyle the UI by overriding tokens, so that each app has its own look without touching kit code.

#### Acceptance Criteria

1. THE UI_Module SHALL define colour, type, spacing, radius, elevation and motion as Design_Tokens in kit stylesheets, for a light and a dark colour scheme.
2. THE UI_Module SHALL apply `AppConfig.theme` by setting CSS custom properties through a stylesheet-based mechanism that needs no inline `style` attribute in markup and no inline `<style>` element, so that the CSP `style-src 'self'` holds.
3. THE UI_Module SHALL load one self-hosted variable font that includes Cyrillic, and one self-hosted icon set, with no request to another origin.
4. WHILE the user's system requests reduced motion, THE UI_Module SHALL disable transitions and animations that are not needed to understand a state change.
5. WHILE the user's system selects the dark colour scheme and the user has not chosen a scheme, THE UI_Module SHALL use the dark Design_Tokens.
6. THE Settings screen SHALL offer the choices system, light and dark, and THE UI_Module SHALL store the choice as a preference in the Handle_Store.
7. FOR ALL Status_Token_Pairs in the light and the dark scheme, THE contrast ratio of the foreground over the background SHALL be at least 4.5, computed by a unit test from the token values. [P54]
8. THE UI_Module SHALL show every date status as text and an icon as well as a colour.
9. THE UI_Guard SHALL fail when a `.ts`, `.tsx` or `.css` file under `src/ui` contains a hard-coded colour value outside the token definition files.
10. IF `AppConfig.theme` names a custom property that is not a defined Design_Token, THEN THE UI_Module SHALL ignore that entry and report `INVALID_THEME_TOKEN` in development builds and in tests.

### Requirement 5: App shell, hash routing and navigation

**User Story:** As a user, I want a predictable layout with a direct link to every screen, so that I can find things and go back.

#### Acceptance Criteria

1. THE SkeletonKeyApp SHALL render the Shell, the Route that the URL hash selects, and the Disclaimer_Footer.
2. THE SkeletonKeyApp SHALL use hash routing, so that a static host serves every Route from one `index.html`.
3. THE UI_Module SHALL parse a hash string into a Route with a pure function and serialise a Route into a hash string with a pure function. [P56]
4. FOR ALL Routes, parsing the serialised hash SHALL give back the same Route, and FOR ALL strings, the parser SHALL return without throwing and SHALL return `not-found` when no Route matches. [P56]
5. WHEN a Route other than `welcome`, `privacy` or `settings` is requested while no VaultSession is open, THE SkeletonKeyApp SHALL show the `welcome` Route.
6. WHEN a VaultSession is open, THE SkeletonKeyApp SHALL show a navigation with entries for `dashboard`, `library`, `timeline`, `members`, `settings` and `privacy`, and mark the current entry with `aria-current="page"`.
7. THE Shell SHALL show the app name from `AppConfig.name` and no other app name.
8. THE Shell SHALL contain a skip link to the main region as the first focusable element.
9. WHEN the Route changes, THE Shell SHALL move keyboard focus to the main region heading.
10. WHEN the Route is `not-found`, THE SkeletonKeyApp SHALL show a message with the key `ui.notFound.title` and a link to `welcome` or `dashboard`.
11. THE Disclaimer_Footer SHALL be present on every Route and SHALL read "<AppConfig.name> organises your records. It is not legal advice and is not affiliated with any government." through the key `ui.disclaimer`, in both English and Ukrainian.

### Requirement 6: Session provider and wiring of storage and platform

**User Story:** As a user, I want the app to open my folder, remember it and ask before reconnecting, so that I stay in control of access.

#### Acceptance Criteria

1. THE Session_Provider SHALL combine the Capability_Report, the Permission_Reducer controller, the Handle_Store, an adapter and `openSession`, and SHALL supply `today`, `now` and `nextId` in the Session_Context from the browser (PP-2, PP-6).
2. THE Session_Provider SHALL call `showDirectoryPicker` and `requestPermission` only from inside a click, key or drop handler, by sending the `pick` or `reconnect` event with `userGesture: true`.
3. WHEN the page loads and the Handle_Store holds a handle for `AppConfig.id`, THE Session_Provider SHALL query the permission state and SHALL NOT request permission, so that the Shell shows the needs-permission state with a "Reconnect" button.
4. WHEN the user chooses "Open folder" and the Capability_Report says `fsAccess`, THE Session_Provider SHALL create an FsAccessAdapter from the picked handle, save the handle and `displayName` in the Handle_Store, and call `navigator.storage.persist()` once after the first successful open.
5. WHEN the user chooses "Open folder" and the Capability_Report says `directoryInput` but not `fsAccess`, THE Session_Provider SHALL create a FileInputAdapter from the files that the user selects in a `webkitdirectory` input.
6. WHEN the user chooses "Try the demo", THE Session_Provider SHALL create a MemoryAdapter from `MemoryAdapter.fromManifest` with `AppConfig.demoVault` and the page's own `fetch`, and no demo edit SHALL be written outside memory.
7. IF `MemoryAdapter.fromManifest` returns `NOT_FOUND` or `UNSUPPORTED`, THEN THE Welcome screen SHALL show the message for that code and keep the Welcome actions available.
8. WHEN a VaultSession operation returns `PERMISSION_DENIED` or `PERMISSION_PROMPT_NEEDED`, THE Session_Provider SHALL send `operation-failed` to the Permission_Reducer and THE Shell SHALL show the needs-permission state without discarding unsaved edits held by the session.
9. WHEN the user chooses "Forget this folder", THE Session_Provider SHALL close the session, call `forget(AppConfig.id)` on the Handle_Store and return to `welcome`.
10. THE Session_Provider SHALL branch on Capability_Flags and on Mode only, and SHALL NOT read `adapter.kind`. (D-19)
11. WHEN the Handle_Store returns an error code, THE Session_Provider SHALL show the message of that code in a notice and continue without a remembered folder.
12. THE Session_Provider SHALL keep the permission state, the Mode and the last error code in React state, and SHALL write none of them to `console`.
13. WHEN the user chooses "Open folder" and the picker returns `ABORTED`, THE Session_Provider SHALL return to the state before the click and show no error.

### Requirement 7: Welcome screen

**User Story:** As a first-time visitor, I want to understand what the app does with my data and start in one click, so that I can evaluate it within 30 seconds.

#### Acceptance Criteria

1. THE Welcome screen SHALL show the app name, the privacy promise in plain language, the Disclaimer_Footer text, and the actions "Open folder" and "Try the demo".
2. THE Welcome screen SHALL show the Mode from `chooseMode(Capability_Report)` and the reason through the key `platform.mode.<REASON>`.
3. WHILE the Mode is `read-only`, THE Welcome screen SHALL explain that edits are saved by downloading `vault.json`, and where to put the file.
4. WHILE the Mode is `demo-only`, THE Welcome screen SHALL disable "Open folder", explain why, and keep "Try the demo" enabled.
5. WHILE the Capability_Report says `secureContext` is false or `inCrossOriginFrame` is true, THE Welcome screen SHALL state that folder access is blocked in this context, through the reason `FS_ACCESS_BLOCKED`.
6. WHERE a remembered folder exists in the Handle_Store, THE Welcome screen SHALL show its `displayName` and a "Reconnect" button, and no full path.
7. WHERE `AppConfig.news` is not null, THE Welcome screen SHALL render the News_Slot, and WHERE `AppConfig.news` is null, THE Welcome screen SHALL render no News_Slot and no news request.
8. WHILE the Welcome screen is shown, THE UI_Module SHALL send no request to `/api/news` or `/api/where`.
9. WHEN the user chooses "Try the demo", THE Welcome screen SHALL show a loading state until the session opens or fails.
10. WHERE `AppConfig.folderTemplates` is non-empty AND `capabilities.createFolders` is true AND a session is open, THE Library empty state SHALL offer "Create recommended folders" for each template, and WHEN the user confirms, THE UI_Module SHALL call `createFolders` with the template's folders as RelPaths built by `toRelPath`.
11. IF `createFolders` returns a storage code, THEN THE UI_Module SHALL show the message of that code and keep the library unchanged.
12. WHERE a folder template has a `disclaimer` key and an `officialLink`, THE UI_Module SHALL show the disclaimer text, the link and the phrase "check the official guidance" before the user confirms the folder creation.

### Requirement 8: Session states and error screens

**User Story:** As a user whose folder cannot be opened or saved, I want a clear explanation and a next step, so that I never lose work or wonder what happened.

#### Acceptance Criteria

1. THE UI_Module SHALL derive the Session_View_State with one pure total function from the Permission_State, the Mode and an optional error code. [P48]
2. FOR ALL error codes of the storage layer, the session codes and the UI codes, THE function SHALL return a state whose `reasonKey` exists in both `en.json` and `uk.json`. [P48]
3. FOR ALL inputs, THE actions in the Session_View_State SHALL include "Reconnect" only when `capabilities.reconnect` is true, and "Create recommended folders" only when `capabilities.createFolders` is true. [P48]
4. WHILE the session is in the demo, THE Shell SHALL show a persistent banner saying that nothing is saved.
5. WHILE the Mode is `read-only`, THE Shell SHALL show a persistent banner saying that edits are saved by download, and every save SHALL show the instruction for placing the downloaded `vault.json` when the outcome is `downloaded`.
6. WHILE the Permission_State is `needs-permission`, THE Shell SHALL show the needs-permission screen with the "Reconnect" action and the "Forget this folder" action.
7. WHEN the user chooses "Reconnect", THE Session_Provider SHALL send `reconnect` with `userGesture: true`, and IF the answer is `denied`, THEN THE Shell SHALL show the `PERMISSION_DENIED` message with the actions "Choose another folder" and "Forget this folder".
8. IF opening a session returns `WRONG_APP`, THEN THE Shell SHALL show the wrong-app screen that says the folder belongs to another app, and offer "Choose another folder".
9. IF opening a session returns `FOLDER_TOO_LARGE`, THEN THE Shell SHALL show the too-large screen with the limit from `DEFAULT_MAX_FILES` and offer "Choose another folder".
10. IF the picker returns `BLOCKED_FOLDER`, THEN THE Shell SHALL show the blocked-folder screen that says the browser refuses this folder, and offer "Choose another folder".
11. IF opening a session returns `INVALID_VAULT`, THEN THE Shell SHALL show the invalid-vault screen with the core cause code, and no vault content, and offer "Choose another folder".
12. IF `save` returns `CONFLICT`, THEN THE Shell SHALL show the conflict dialog with the actions "Reload from disk" and "Keep mine as a copy", and the dialog SHALL call `resolveConflict('reload')` or `resolveConflict('keep-copy')` accordingly.
13. WHILE a conflict is unresolved, THE Shell SHALL keep the edited values visible and SHALL hold the session's `pendingVault` unchanged.
14. IF `resolveConflict` returns a storage code, THEN THE conflict dialog SHALL show the message of that code and stay open.
15. IF `save` returns `BACKUP_FAILED`, `WRITE_FAILED` or `QUOTA_EXCEEDED`, THEN THE Shell SHALL show an error banner with the message of that code, keep the edits in memory, and offer "Try again".
16. IF `save` returns `PERMISSION_DENIED` or `PERMISSION_PROMPT_NEEDED`, THEN THE Shell SHALL show the needs-permission screen and keep the edits in memory.
17. IF a session operation returns `SESSION_CLOSED`, THEN THE Shell SHALL return to `welcome`.
18. IF an action needs a capability that is false and returns `UNSUPPORTED`, THEN THE UI_Module SHALL show the message of that code and the alternative the message names.
19. WHILE `session.hasUnsavedChanges` is true, THE Shell SHALL show an "Unsaved changes" indicator with text and an icon.
20. THE UI_Module SHALL log no error value to `console`, and SHALL show the code's message and the code text only.

### Requirement 9: Dashboard

**User Story:** As a busy person, I want to see what is overdue, due soon and upcoming, so that I do not miss a renewal.

#### Acceptance Criteria

1. THE Dashboard selectors SHALL compute the Dashboard_Model from `deriveDates(vault)`, `resolveLeadDays`, `statusOf`, `sortDates` and `upcoming`, with `today` as a parameter.
2. FOR ALL vaults and `today` values, THE counts of `overdue`, `due-soon`, `upcoming` and `done` in the Dashboard_Model SHALL add up to the number of derived dates. [P41]
3. FOR ALL vaults and `today` values, THE `next` list SHALL contain at most 5 items, SHALL be a subset of the derived dates that are not `done`, SHALL be sorted by date then id, and SHALL contain no date that is later than a not-`done` date left out of the list. [P41]
4. THE Dashboard SHALL show the next 5 dates, the counts by status, and a per-member summary for every member type in `AppConfig.memberTypes`, labelled by the type's `plural` key.
5. THE Dashboard SHALL show a warning with the number of documents that have no `expiresOn`, through a Plural_Category message, and a warning with the number of documents whose status is `missing` or `partly-missing`. [P41]
6. FOR ALL vaults, THE per-member summary SHALL list every member exactly once, and the sum of a member's status counts SHALL equal the number of derived dates that name that member. [P41]
7. WHEN the user activates a warning or a count, THE Dashboard SHALL navigate to the `library` or `timeline` Route with the matching filter in the hash.
8. WHILE the vault has no members, THE Dashboard SHALL show an empty state with the action "Add a member".
9. WHILE the vault has no documents and no dates, THE Dashboard SHALL show an empty state that points to "Add documents" when `capabilities.addFiles` is true, and to the instruction for copying files into the folder otherwise.
10. WHILE a session is opening, THE Dashboard SHALL show a loading state with a text label.
11. WHERE `AppConfig.news` is not null, THE Dashboard SHALL render the News_Slot below the counts.

### Requirement 10: Library tree, list, search and filters

**User Story:** As a user with many documents, I want to browse by category and find a document by metadata, so that I can locate it without opening files.

#### Acceptance Criteria

1. THE Library selectors SHALL compute the Library_Model from `filterDocuments` (core) and the current filters, and SHALL add no search logic of their own.
2. FOR ALL vaults and filters, THE filtered list SHALL be a subset of `vault.documents`, and an empty query with no filters SHALL return every document. [P49]
3. FOR ALL vaults and filters, THE category tree SHALL place every document of the filtered list in exactly one node, using the document's `category`, and SHALL contain no document that the filter excluded. [P49]
4. THE Library SHALL show the tree nodes with the label key and icon of each `AppConfig.categories` entry, and a node for `uncategorised` when a document has that category.
5. THE Library SHALL offer a search box, and filters by member, category and expiry status, where the expiry statuses are `overdue`, `due-soon`, `upcoming`, `none` and `done`.
6. THE Library SHALL state next to the search box that search covers metadata only and never the contents of files.
7. WHEN the user types in the search box, THE Library SHALL update the list on every change, with no network request.
8. WHEN a filter is encoded in the URL hash, THE Library SHALL apply it on load, and FOR ALL filter states, serialising then parsing the hash SHALL give the same filter state. [P56]
9. THE Library SHALL show for each document its title, its category label, its member names, its expiry date as formatted text, and its document status (`ok`, `unreviewed`, `partly-missing`, `missing`) as text and an icon.
10. WHILE the filtered list is empty and the vault has documents, THE Library SHALL show an empty state "No documents match" with a "Clear filters" action.
11. WHILE the vault has no documents, THE Library SHALL show an empty state that explains how documents appear (add them in the app, or place them in the folder).
12. WHEN the reconcile report lists new files, THE Library SHALL show a count of "Unreviewed" documents and a filter that shows them.
13. THE Library list and tree SHALL be operable by keyboard with arrow keys, Enter and Escape, and SHALL expose the roles of a tree and a listbox.
14. IF `session.readFile` is not yet needed, THEN THE Library SHALL read no file contents to render the list.

### Requirement 11: Document detail panel and editing

**User Story:** As a user, I want to correct a document's details and expiry date, so that the dashboard shows the right dates.

#### Acceptance Criteria

1. THE detail panel SHALL show and edit the title, category, members, document number, issue date, expiry date, tags and notes of the selected document, plus every field in `AppConfig.documentFields`.
2. THE detail panel SHALL offer in the category picker only the categories returned by `categoriesFor(config, memberType)` for every selected member's type, and FOR ALL member selections the offered set SHALL be the intersection of those results. [P50]
3. THE detail panel SHALL show a document number as a Masked_Number until the user activates "Show", and SHALL hide it again when the document selection changes.
4. FOR ALL document numbers, THE Masked_Number SHALL keep the last two characters (by code point), SHALL replace every earlier character with `•`, and SHALL have the same number of code points as the input. [P45]
5. FOR ALL document numbers of two code points or fewer, THE Masked_Number SHALL replace every character with `•`, and FOR ALL longer numbers the Masked_Number SHALL differ from the input. [P45]
6. IF a submitted title is empty after trimming, THEN THE Document_Form SHALL refuse the save and show `TITLE_REQUIRED`.
7. IF a submitted date is not a valid ISO calendar date, THEN THE Document_Form SHALL refuse the save and show `INVALID_DATE`.
8. WHEN the user saves a valid Document_Form, THE UI_Module SHALL build the next Vault by replacing the document and call `session.save(next)`.
9. WHEN the user changes an expiry date and saves, THE Dashboard and Timeline SHALL show the derived date `exp:<docId>` with the new date without a reload.
10. THE detail panel SHALL show for each file of the document its label, its order, and its status `linked` or `missing` as text and an icon, and SHALL let the user edit the file label.
11. WHEN the user marks an "Unreviewed" document as reviewed, THE UI_Module SHALL set `reviewed` to true and save.
12. THE detail panel SHALL write no title, number, path or note to `console`, to the document title of the page, or to the URL hash.
13. WHILE a save is pending, THE detail panel SHALL disable its save action and show a pending state with a text label.

### Requirement 12: Merge and split documents

**User Story:** As a user whose passport scan arrived as two files, I want to combine or separate pages explicitly, so that one document holds all its pages.

#### Acceptance Criteria

1. WHEN the user selects two or more documents and chooses "Merge into one document", THE UI_Module SHALL ask which document is the target and call `mergeDocuments(target, sources)` from core after the user confirms.
2. THE merge confirmation SHALL state that the files stay where they are, and that the target keeps its details while tags are combined and notes are appended.
3. WHEN the user chooses "Split off this file" for one file of a document with two or more files, THE UI_Module SHALL call `splitFile(doc, path)` from core after the user confirms.
4. WHILE a document has exactly one file, THE detail panel SHALL disable "Split off this file" and say why.
5. FOR ALL merges and splits applied by the UI, THE multiset of file paths of the vault SHALL be unchanged, and the session SHALL be saved once per action.
6. IF `mergeDocuments` or `splitFile` returns a core code, THEN THE UI_Module SHALL show the message of that code and leave the vault unchanged.
7. WHEN a merge or split is saved, THE UI_Module SHALL select the resulting document and announce the change to assistive technology through a polite live region.

### Requirement 13: Preview pipeline (PDF, image, text, other)

**User Story:** As a user, I want to look at a document without leaving the app, so that I can check a detail quickly.

#### Acceptance Criteria

1. THE Preview_Pipeline SHALL choose the Preview_Kind with `classifyFile(name, firstBytes)` from core, reading at most the first 64 bytes of a file for the signature.
2. FOR ALL file names and byte arrays, THE function that maps `classifyFile` output and the Native_HEIC_Check result to a render strategy SHALL be total and deterministic.
3. WHEN the Preview_Kind is `pdf`, THE Preview_Pipeline SHALL render the file in an `iframe` whose `src` is a Blob_URL, so that the browser's own viewer handles the file and any password prompt.
4. WHEN the Preview_Kind is `image`, THE Preview_Pipeline SHALL render the file in an `img` element from a Blob_URL.
5. WHEN the Preview_Kind is `text`, THE Preview_Pipeline SHALL render at most the first 1,048,576 bytes in a `pre` element, and SHALL show a notice when the file is longer.
6. FOR ALL byte arrays, THE text truncation SHALL return at most 1,048,576 bytes and SHALL cut only on a UTF-8 code point boundary, so that decoding the result produces no replacement character that the input did not have. [P57]
7. WHEN the Preview_Kind is `other`, THE Preview_Pipeline SHALL show a type icon, the file name, size and last-modified date as formatted text, and an "Open / save a copy" action, and no preview.
8. THE Pager SHALL show "File X of N" for a document with N files, with previous and next actions and keyboard arrows.
9. FOR ALL file counts N of at least 1 and all sequences of previous and next actions, THE Pager index SHALL stay between 0 and N − 1, and a change in N SHALL clamp the index into that range. [P59]
10. WHEN the preview of a file closes, or the Pager moves to another file, THE Preview_Pipeline SHALL revoke the Blob_URL of the closed file with `URL.revokeObjectURL`.
11. WHEN the user unmounts the Library or closes the session, THE Preview_Pipeline SHALL revoke every Blob_URL it created and empty the Preview_Cache.
12. THE Preview_Pipeline SHALL write no preview, Blob or decoded image to disk, to IndexedDB, to the Cache API or to `localStorage`.
13. WHILE a file is being read or decoded, THE Preview_Pipeline SHALL show a spinner with a text label.
14. IF `session.readFile` returns `NOT_FOUND`, THEN THE Preview_Pipeline SHALL show the message of `NOT_FOUND` and the file's `missing` status.
15. IF `session.readFile` returns another storage code, THEN THE Preview_Pipeline SHALL show the message of that code and offer "Try again".
16. WHEN the user chooses "Open / save a copy", THE Preview_Pipeline SHALL hand the Blob_URL to the browser through a download link and SHALL leave the original file unchanged.
17. THE Preview_Pipeline SHALL make no network request.

### Requirement 14: HEIC preview with a self-hosted decoder

**User Story:** As a user with iPhone photos of my documents, I want to see them in any browser, so that I do not convert files by hand.

#### Acceptance Criteria

1. WHEN the Preview_Kind is `heic`, THE Preview_Pipeline SHALL run the Native_HEIC_Check once per session and cache the result.
2. WHEN the Native_HEIC_Check succeeds, THE Preview_Pipeline SHALL render the HEIC file as an `img` from a Blob_URL, with no decoder loaded.
3. WHEN the Native_HEIC_Check fails, THE Preview_Pipeline SHALL load the HEIC_Decoder lazily on the first HEIC preview, run it in a Web Worker, and not load it before that.
4. THE HEIC_Decoder SHALL decode to a JPEG or PNG Blob in memory, with the longer side at most 2560 pixels.
5. FOR ALL image width and height pairs of at least 1 pixel, THE downscale function SHALL return dimensions with a longer side of at most 2560, SHALL keep the aspect ratio within one pixel of rounding, SHALL return both sides of at least 1, and SHALL not enlarge an image whose longer side is 2560 or less. [P58]
6. THE Preview_Cache SHALL hold at most 20 decoded previews and SHALL evict the least recently used entry when a 21st is added.
7. FOR ALL sequences of `get` and `put` operations on the Preview_Cache, THE cache size SHALL never exceed 20, a `get` hit SHALL make that entry the most recently used, and `put` SHALL evict the least recently used entry. [P44]
8. FOR ALL sequences of operations on the Preview_Cache, every evicted or cleared entry's Blob_URL SHALL be revoked exactly once, and no Blob_URL of a live entry SHALL be revoked. [P44]
9. IF the browser has no Web Worker or no WebAssembly support and the Native_HEIC_Check fails, THEN THE Preview_Pipeline SHALL show `HEIC_UNSUPPORTED` with the "Open / save a copy" action.
10. IF the HEIC_Decoder returns an error or no image, THEN THE Preview_Pipeline SHALL show `HEIC_DECODE_FAILED` with the "Open / save a copy" action, and terminate the worker.
11. THE HEIC_Decoder SHALL ship as a separate, unmodified, replaceable file, with its licence notice, exact package name, version and licence identifier recorded in `THIRD_PARTY_LICENSES.md`.
12. IF the licence of the chosen decoder package is unclear or incompatible with MIT distribution, THEN THE implementer SHALL stop and ask the human before adding the dependency.
13. THE HEIC_Decoder SHALL load from the page's own origin and SHALL run under the CSP `worker-src 'self'` and `script-src 'self' 'wasm-unsafe-eval'`, with no network request to another origin.
14. THE HEIC_Decoder SHALL make no network request of its own, and the dependency check SHALL confirm that in the decoder's code before the dependency is accepted.
15. WHERE the browser decodes HEIC natively, THE Native_HEIC_Check sample SHALL be a bundled file of under 2 KiB, served from the page's own origin.

### Requirement 15: Add documents (copy into the folder)

**User Story:** As a user in Chrome or Edge, I want to drag files onto the app and file them under a member and category, so that my folder stays organised without manual copying.

#### Acceptance Criteria

1. WHERE `capabilities.addFiles` is true, THE Library SHALL render the Drop_Zone over the whole Library region and an "Add documents" button that opens a file chooser for multiple files.
2. WHERE `capabilities.addFiles` is false, THE Library SHALL render no Drop_Zone, and the "Add documents" button SHALL open an explanation that adding needs a Chromium browser, or that the user can copy the file into the folder by hand.
3. WHEN files are dropped or chosen, THE Add_Dialog SHALL open and collect the members, the category, the title and the mode "one document" or "separate documents".
4. THE Add_Dialog SHALL state that the files are copied into the folder and that the originals stay where they are.
5. THE Add_Dialog SHALL show the destination folder of the chosen category, resolved as `uploadFolder` or else the first `folderAliases` entry of the category in `AppConfig`.
6. THE Add_Dialog SHALL offer the categories that every selected member's type allows, by the same rule as criterion 2 of Requirement 11. [P50]
7. FOR ALL selections of members, categories, files and modes, THE add plan function SHALL return either an error code or a plan whose number of documents is 1 for "one document" and equal to the number of files for "separate documents". [P50]
8. IF no member is selected and the app config has at least one member type, THEN THE Add_Dialog SHALL refuse to continue and show `NO_MEMBER_SELECTED`.
9. IF the chosen category is not allowed for a selected member's type, THEN THE add plan function SHALL return `CATEGORY_NOT_ALLOWED` and the dialog SHALL show its message.
10. IF no category is chosen, THEN THE add plan function SHALL return `NO_CATEGORY`, and IF no file is present, THEN THE add plan function SHALL return `NO_FILES`.
11. IF the title is empty after trimming, THEN THE Add_Dialog SHALL refuse to continue and show `TITLE_REQUIRED`.
12. WHEN the user confirms, THE Add_Dialog SHALL call `session.addDocuments(files, { memberIds, category, title, mode })` and show a progress state with a text label.
13. WHEN `addDocuments` returns success, THE UI_Module SHALL select the new document, close the dialog and announce the result through a polite live region.
14. IF `addDocuments` returns a storage or session code, THEN THE Add_Dialog SHALL show the message of that code, SHALL tell the user that files already copied remain in the folder and appear as "Unreviewed", and SHALL offer "Close".
15. WHEN a file name was changed by `sanitizeFileName` or `uniqueName`, THE Add_Dialog result SHALL tell the user that the copy has a different name than the original.
16. WHILE the session is the demo, THE Add_Dialog SHALL add the files to memory only, and the banner of Requirement 8 SHALL remain visible.
17. THE UI_Module SHALL expose no action that deletes, renames, moves or overwrites a file of the user.

### Requirement 16: Timeline

**User Story:** As a user planning ahead, I want a chronological view of past milestones and future dates, so that I see the whole picture for a household member.

#### Acceptance Criteria

1. THE Timeline selectors SHALL compute the Timeline_Model from `deriveDates(vault)`, `sortDates`, `statusOf` and `resolveLeadDays`, with `today` as a parameter.
2. FOR ALL vaults, `today` values and member filters, THE Timeline_Model SHALL place every Date_Item that passes the filter in exactly one group and no other Date_Item. [P42]
3. FOR ALL vaults and `today` values, THE groups SHALL be in ascending order of their period, and the items inside a group SHALL be in ascending order of date then id. [P42]
4. FOR ALL vaults and `today` values, THE Timeline_Model SHALL separate past items (date before `today`) from today and future items, and an item dated `today` SHALL belong to the "today and later" part. [P42]
5. THE Timeline SHALL offer a member filter that lists every member by display name, and a "Show done" toggle that is off by default.
6. WHEN a member filter is active, THE Timeline_Model SHALL keep only the items whose `memberIds` include that member. [P42]
7. THE Timeline SHALL show for each item its title, its date as formatted text, its status as text and an icon, its member names, and the Official_Note of its kind when `officialNote` is set.
8. WHILE the Timeline_Model has no items, THE Timeline SHALL show an empty state with the action "Add a date".
9. WHEN the user chooses an item that came from a document expiry (`exp:<docId>`), THE Timeline SHALL link to that document in the Library.

### Requirement 17: Key dates and recurrence

**User Story:** As a user, I want to add, edit and finish dates, including repeating ones, so that renewals come back on their own.

#### Acceptance Criteria

1. THE Date_Form SHALL offer the kinds from `AppConfig.dateKinds` that are allowed for the type of every selected member, with each kind's label key, and the kind's `defaultLeadDays` as the initial lead time.
2. THE Date_Form SHALL collect the kind, the date, the title, the members, the linked documents, an optional lead time, an optional recurrence "every N months or years", and the done flag.
3. WHERE a date kind has `recurringByDefault` true, THE Date_Form SHALL pre-fill the recurrence field with an interval that the user must be able to change or clear.
4. IF the title is empty after trimming, THEN THE Date_Form SHALL refuse the save and show `TITLE_REQUIRED`.
5. IF the date is not a valid ISO calendar date, THEN THE Date_Form SHALL refuse the save and show `INVALID_DATE`.
6. IF the recurrence interval is not a positive integer, THEN THE Date_Form SHALL refuse the save and show `INVALID_RECURRENCE`.
7. IF no member is selected, THEN THE Date_Form SHALL refuse the save and show `NO_MEMBER_SELECTED`.
8. WHEN the user marks a non-recurring date done, THE UI_Module SHALL set `done` to true and save.
9. WHEN the user marks a recurring date done, THE UI_Module SHALL replace its `date` with the next occurrence from `nextOccurrence`, set `done` to false, keep its id, and save, so that the entry stays one entry. (PP-9)
10. FOR ALL recurring dates, rules and `today` values, THE mark-done function SHALL return a date that is later than the previous date and not earlier than `today`, SHALL keep every other field unchanged, and SHALL return `INVALID_RECURRENCE` or `INVALID_DATE` from core without changing the entry when `nextOccurrence` fails. [P51]
11. FOR ALL non-recurring dates, THE mark-done function SHALL change only the `done` field. [P51]
12. THE Date_Form SHALL show the Official_Note of the chosen kind, with its link, as a quote and the phrase "check the official guidance", and SHALL compute no deadline from it.
13. WHERE a date kind suggests a follow-up reminder, THE UI_Module SHALL present it only as a suggestion that the user must confirm, and SHALL label it as not a deadline.
14. THE derived expiry dates `exp:<docId>` SHALL stay read-only in the Date_Form, with a link to edit the document.

### Requirement 18: Members

**User Story:** As a parent managing a household, I want to add the people, and other kinds of members the app defines, so that every document and date has an owner.

#### Acceptance Criteria

1. THE Members screen SHALL list members grouped by `AppConfig.memberTypes`, with each group titled by the type's `plural` key and each member shown with its colour, icon and display name.
2. THE Member_Form SHALL collect the display name, the colour, the type and every field in the type's `fields`, with the input kind from `FieldDef.kind` and the options from `FieldDef.options`.
3. IF the display name is empty after trimming, THEN THE Member_Form SHALL refuse the save and show `MEMBER_NAME_REQUIRED`.
4. WHEN a member is created, THE UI_Module SHALL assign an id from the session's `nextId` and save.
5. WHEN a member is removed, THE UI_Module SHALL run the removal function and save the result.
6. FOR ALL vaults and member ids, THE removal function SHALL return either `MEMBER_IN_USE` with the vault unchanged, or a vault in which no document and no date names the removed member and which `parseVault(serializeVault(v))` accepts. [P52]
7. THE removal function SHALL return `MEMBER_IN_USE` whenever any document or date names the member, and THE Members screen SHALL then list how many documents and dates name the member, and offer "Edit those items" links.
8. WHILE the vault has no members, THE Members screen SHALL show an empty state with "Add a member".
9. THE Members screen SHALL show colour with a text or icon label as well, and SHALL NOT use colour alone to tell members apart.

### Requirement 19: Settings, export and import

**User Story:** As a user, I want to set my language, reminder lead times and calendar export, and to back up the vault file, so that I control my data.

#### Acceptance Criteria

1. THE Settings screen SHALL offer a language choice among the locales of `AppConfig.locales`, and WHEN the user chooses one, THE UI_Module SHALL apply it at once, store it in `vault.settings.locale` when a session is open and in the Handle_Store preferences otherwise.
2. THE Settings screen SHALL offer a lead time in days for every kind in `AppConfig.dateKinds` and SHALL store it in `vault.settings.leadDaysByKind`.
3. IF a lead time is not an integer from 0 to 3650, THEN THE Settings screen SHALL refuse the value and show `INVALID_LEAD_DAYS`.
4. THE Settings screen SHALL offer a toggle "Discreet calendar titles", on by default, stored in `vault.settings.discreetCalendarTitles`.
5. WHEN the user chooses "Export calendar", THE UI_Module SHALL call `toIcs` from core with `discreet` taken from the setting, `today` and `now` from the clock, `resolveLeadDays` from the vault settings and the config, `uidDomain` and `productId` derived from `AppConfig.id`, and `genericTitle` from the key `ui.ics.genericTitle`, and SHALL offer the result as a `.ics` download.
6. WHILE discreet titles are on, THE exported file SHALL contain no member name and no document title, as core property P20 requires.
7. WHEN the user chooses "Export calendar", THE Settings screen SHALL let the user choose all dates or a selection, and SHALL list the warnings that `toIcs` returns.
8. WHEN the user chooses "Export vault data", THE UI_Module SHALL offer `serializeVault(vault)` as a `.json` download.
9. WHEN the user chooses "Import vault data" and selects a file, THE UI_Module SHALL read it as text, call `parseVault`, and show a confirmation that names the number of members, documents and dates before it replaces the vault.
10. FOR ALL valid vaults, exporting then importing SHALL produce a vault equal to the original, and FOR ALL strings, an import attempt SHALL return without throwing. [P53]
11. IF `parseVault` fails, THEN THE import SHALL show `INVALID_VAULT` with the core cause code, and SHALL leave the session's vault unchanged. [P53]
12. IF the imported vault's `app` differs from `AppConfig.id`, THEN THE import SHALL show `WRONG_APP` and leave the session's vault unchanged.
13. WHEN an import is confirmed, THE UI_Module SHALL call `session.save(imported)` so that the backup and conflict rules of the storage layer apply.
14. THE Settings screen SHALL offer "Forget this folder", which asks for confirmation, states that no file in the folder is deleted, and then follows criterion 9 of Requirement 6.
15. WHERE `AppConfig.news` is not null, THE Settings screen SHALL render a news-country slot that spec 4 fills, and WHERE `AppConfig.news` is null, THE Settings screen SHALL render no such slot.
16. WHILE the session is the demo or in `read-only` mode, THE Settings screen SHALL explain which of its changes are kept after the page closes.

### Requirement 20: Privacy panel and live network monitor

**User Story:** As a privacy-conscious user, I want to see where my data lives and what this page has requested, so that I can trust the app with sensitive documents.

#### Acceptance Criteria

1. THE Privacy_Panel SHALL explain in plain language that documents stay in the user's folder, that metadata is in `<AppConfig.dataDir>/vault.json`, that the browser keeps only the folder handle and preferences, and that the host sees only requests for the app's static files.
2. THE Privacy_Panel SHALL state that the host sees the usual request details (IP address and user agent) for static files, and never file contents.
3. THE Network_Monitor SHALL read resource timing entries with `PerformanceObserver` (type `resource`, with `buffered: true`) and report them to a listener, and SHALL read no entry fields other than the entry's URL origin and its `initiatorType`.
4. THE pure function `groupByOrigin(entries, pageOrigin)` SHALL return one Origin_Group per distinct origin, with a request count and a flag `sameOrigin`, and SHALL discard path, query and fragment.
5. FOR ALL lists of entries and page origins, THE sum of the Origin_Group counts SHALL equal the number of entries with a parsable URL, and the origins in the result SHALL be distinct. [P43]
6. FOR ALL lists of entries, THE count of requests to other origins SHALL equal the sum of counts of the groups with `sameOrigin` false, and SHALL be 0 if and only if every entry's origin equals the page origin. [P43]
7. FOR ALL lists of entries, THE output of `groupByOrigin` SHALL contain no string that includes a `/` followed by a path segment, a `?` or a `#` from the input URLs. [P43]
8. THE Privacy_Panel SHALL show the Origin_Groups and a summary "N requests to other sites", and the summary SHALL read 0 when no request left the page origin.
9. WHEN a new resource timing entry arrives, THE Privacy_Panel SHALL update within one animation frame, with the update announced through a polite live region only when the count of other-site requests changes.
10. THE Privacy_Panel SHALL show the same-origin requests grouped by their `initiatorType`, so that a user can see `/api/news` or `/api/where` calls when a later spec adds them.
11. IF the browser has no `PerformanceObserver` with the `resource` entry type, THEN THE Privacy_Panel SHALL show `NETWORK_MONITOR_UNSUPPORTED` and the explanation that the CSP still blocks other origins.
12. THE Privacy_Panel SHALL offer "Forget this folder" by criterion 14 of Requirement 19, and SHALL list what the browser stores: the folder handle, the folder's display name, the last-opened time and preferences.
13. WHERE `AppConfig.news` is not null, THE Privacy_Panel SHALL render a News_Slot-based text area for the news-service disclosure that spec 4 fills.
14. THE Privacy_Panel SHALL NOT claim anything that the app cannot verify, and the text about "0 requests to other sites" SHALL appear only from the live summary.

### Requirement 21: Official notes and product boundaries in the UI

**User Story:** As a user relying on official rules, I want them quoted and linked, with no promises from the app, so that I know the app only organises records.

#### Acceptance Criteria

1. WHEN a date kind has an `officialNote`, THE UI_Module SHALL show the quoted note, the link from `officialLink` as an anchor with `rel="noopener noreferrer"`, and the phrase "check the official guidance" from the key `ui.officialNote.check`.
2. WHERE a date kind has an `officialNote` but no `officialLink`, THE UI_Module SHALL show the note and the phrase, and no link.
3. THE kit catalogues SHALL contain no sentence that tells the user what they must or need to do under official rules, and no statement about eligibility.
4. THE UI_Module SHALL show no deadline computed from an official rule.
5. THE kit catalogues SHALL contain no host name of a government site, so that official links come from `AppConfig` only.
6. THE UI_Guard SHALL fail when an English or Ukrainian kit catalogue value contains the phrases "you must", "you need to", "you are eligible" or their Ukrainian counterparts listed in the guard's word list.
7. WHERE the official guidance a config links to is flagged as possibly out of date, THE UI_Module SHALL show a notice from the config's own message key beside the link, and the kit SHALL hold no such text itself.

### Requirement 22: Accessibility and state coverage

**User Story:** As a user who relies on a keyboard or a screen reader, I want every screen to be operable and to say what state it is in, so that I can use the app without a mouse.

#### Acceptance Criteria

1. THE UI_Module SHALL build dialogs, menus, comboboxes, tabs and toggles from Radix primitives, so that focus trapping, focus return and ARIA roles are provided.
2. THE UI_Module SHALL show a visible focus indicator on every focusable element, with a contrast ratio of at least 3 against its surroundings.
3. THE UI_Module SHALL be fully operable with the keyboard, in the order of the visual layout.
4. THE UI_Module SHALL meet WCAG 2.2 AA colour contrast for body text and controls in both colour schemes.
5. THE UI_Module SHALL give every icon-only control an accessible name from a Message_Key.
6. THE UI_Module SHALL state the language of each rendered Locale in the `lang` attribute of the document element, and SHALL update it when the Locale changes.
7. THE UI_Module SHALL give every screen an empty state, a loading state and an error state, each with text and an icon.
8. THE UI_Module SHALL announce save results and errors through a live region with `role="status"` for successes and `role="alert"` for errors.
9. WHEN a dialog closes, THE UI_Module SHALL return focus to the control that opened it.
10. THE UI_Module SHALL render a text label with every spinner and every status icon.

### Requirement 23: Privacy and CSP compliance of the UI

**User Story:** As a privacy-conscious user, I want the interface to make no request I did not expect, and to log nothing about my files, so that the privacy panel's claims hold.

#### Acceptance Criteria

1. THE UI_Module SHALL send requests only to its own origin, for static assets and the demo vault manifest and files.
2. THE UI_Module SHALL load no script, font, stylesheet, image or icon from another origin.
3. THE UI_Module SHALL use no analytics, telemetry or error-reporting library.
4. THE Kit_Source SHALL contain no call to `console.*` that receives a file name, path, title, date, note, number, member name or vault value.
5. THE UI_Module SHALL log errors as codes only.
6. THE UI_Module SHALL render text from outside the vault, such as a message parameter, as text nodes, and SHALL use `dangerouslySetInnerHTML` nowhere.
7. THE UI_Module SHALL keep document numbers, file names, paths and titles out of the URL hash, the page `title`, `localStorage` and `sessionStorage`.
8. THE UI_Module SHALL store in IndexedDB only the directory handle, its display name, the last-opened time and preferences, through the Handle_Store.
9. WHEN the production build of an app serves SkeletonKeyApp under the CSP of architecture §2, THE UI_Module SHALL run without a CSP violation, in the Dev_Harness check and in the check of spec 3b.
10. THE UI_Module SHALL add no inline `<style>` element and no `style` attribute in markup, and any Radix primitive that injects one SHALL be configured or replaced so that no CSP violation occurs.
11. THE UI_Module SHALL show no data about the user's folder in an error message beyond the code and the folder's `displayName`.

### Requirement 24: Domain-free guard for the UI

**User Story:** As a kit maintainer, I want the UI guarded against domain vocabulary and hard-coded text, so that Glovebox and any new app can reuse it with configuration only.

#### Acceptance Criteria

1. THE foundation guard test SHALL scan `packages/skeleton-key/src/ui`, `src/i18n`, `src/i18n/locales/*.json` and `harness/` for the words in `foundation.denylist.json`, matched case-insensitively on word boundaries, and fail on any match.
2. THE UI_Guard SHALL fail when a `.tsx` file under `src/ui` contains a string literal or JSX text that is not a Message_Key, an identifier-like token, a CSS class, a URL path of the kit's own assets, or an entry in the guard's allow-list.
3. THE UI_Guard SHALL fail when Kit_Source reads `AppConfig.id`, `AppConfig.name` or `AppConfig.dataDir` to compare against a literal value.
4. THE UI_Guard SHALL fail when Kit_Source contains the literal `_openimmi` or `_glovebox`.
5. THE kit test suite SHALL mount SkeletonKeyApp with two different fixture configs (one with two member types and one with a single member type, `news: null`) and SHALL find no text that belongs to the other config.
6. THE UI_Module SHALL derive every label, member type, category, date kind, folder name and icon from `AppConfig`.
7. THE UI_Module SHALL render the icon of a member type or category from `MemberTypeConfig.icon` or `CategoryDef.icon` through one icon registry keyed by name, and SHALL fall back to a generic icon when the name is unknown.

### Requirement 25: Dev harness and visual verification

**User Story:** As a kit maintainer, I want to see every screen in a browser before the first app exists, so that design issues are found early.

#### Acceptance Criteria

1. THE Dev_Harness SHALL mount SkeletonKeyApp with a neutral fixture AppConfig (no word from the denylist) and a seeded MemoryAdapter, through a Vite config under `packages/skeleton-key/harness/`.
2. THE Dev_Harness SHALL be absent from the package `exports` and `files`, and SHALL have no `build` script.
3. THE Dev_Harness SHALL serve the same CSP as architecture §2 as response headers, so that CSP violations appear during checks.
4. WHEN a UI task completes, THE implementer SHALL take a screenshot of each changed screen in the light and the dark scheme through the browser MCP, and fix every deviation from `design.md` that the screenshot shows.
5. THE Dev_Harness fixture SHALL include dates in each status, a document with two files, a missing file, an unreviewed document, a document with an expiry date and one without.
6. WHEN the visual check finds a CSP violation, THE implementer SHALL fix the cause in the UI_Module and not loosen the CSP.

### Requirement 26: Dependencies and licences

**User Story:** As a maintainer of a privacy-first kit, I want every new dependency justified and checked, so that none can phone home or block MIT distribution.

#### Acceptance Criteria

1. THE design document SHALL justify each new runtime dependency (React and React DOM, a hash router, Radix primitives, Tailwind CSS v4 for the build, a self-hosted variable font package with Cyrillic, an icon set, and the HEIC_Decoder) and each new development dependency (a DOM test environment and a component testing library).
2. THE implementer SHALL check each new dependency for network calls, remote fonts, telemetry and licence before adding it, and SHALL record the result in the design document.
3. THE implementer SHALL accept only dependencies under licences compatible with MIT distribution (MIT, ISC, BSD, Apache-2.0, OFL for fonts, and LGPL-3.0 for the HEIC_Decoder when shipped as a separate replaceable file with its notice).
4. IF a dependency's licence is unclear or incompatible, THEN THE implementer SHALL stop and ask the human before adding it.
5. THE UI_Module SHALL import fonts and icons from files that are part of the build output, with no request to another origin at run time.
6. THE implementer SHALL keep `THIRD_PARTY_LICENSES.md` current with the name, version, licence and use of each bundled third-party file, including the font, the icon set and the HEIC_Decoder.
7. THE kit's `package.json` SHALL add the entry points `./ui` and `./i18n`, and SHALL keep `core`, `storage` and `platform` unchanged.

### Requirement 27: Test strategy and property coverage

**User Story:** As a maintainer, I want the logic of the UI covered by property tests and the screens covered by a few smoke tests, so that regressions are caught without a heavy browser suite.

#### Acceptance Criteria

1. THE kit test suite SHALL include one test file per property P41 to P59, named `ui-P<n> <module>: <property>`, with the property statements of Requirements 2 to 20.
2. THE kit test suite SHALL run the property tests at `numRuns` from `FC_NUM_RUNS`, with 100 as the local default and 1000 in CI.
3. WHEN a property fails, THE implementer SHALL record the shrunk counterexample, decide whether the code or the property is wrong, fix it, and log it under "PBT findings" in `docs/kiro-usage-log.md`, and SHALL NOT weaken a property without stating why.
4. THE kit test suite SHALL include DOM smoke tests (in a DOM test environment) that mount SkeletonKeyApp with a MemoryAdapter seeded from fixtures, with no network, and check: Welcome renders, the demo opens, each Route renders, and the conflict dialog appears on a `CONFLICT` result.
5. THE kit test suite SHALL read no clock and no random value other than through the injected `today`, `now` and `nextId`.
6. THE kit test suite SHALL use fixtures from `MemoryAdapter.fromFiles` for session tests, and the demo-vault loading test SHALL use an injected `fetch` that serves a fixture manifest.
7. WHEN the full suite runs at `FC_NUM_RUNS=1000`, THE existing 451 tests of specs 1 and 2 SHALL still pass.

## Deviations from planning

1. **Property tag prefix `ui-P<n>`, P41 to P59.** Planning proposed "P41 onwards" for dashboard selectors, timeline grouping, network-monitor grouping and the preview LRU. This spec adds masking, plural selection and placeholder formatting, view-state mapping, library tree partition, add-plan validation, recurring mark-done, member removal, export and import, status contrast, date formatting, route round trip, text truncation, image downscaling and the pager. Reason: each is pure logic with a clear invariant, and the steering rule is that logic lives in tested `.ts` files. Impact: 19 properties, one test file each.
2. **Network-monitor code lives in `platform`.** `groupByOrigin` and the observer wrapper go to `@skeleton-key/kit/platform` (as PP-7 states and architecture §1 shows), but their property (P43) carries the `ui-P` prefix because spec 3a owns it.
3. **Two new entry points, `./ui` and `./i18n`.** D-14 lists `core`, `storage`, `ui` and `news`. The i18n engine is a separate React-free module in architecture §5a (`skeleton-key/i18n`), so apps import typed locale helpers from it. Impact: `package.json` `exports` gains two entries, and ESLint `no-restricted-imports` allows both.
4. **Marking a recurring date done advances the date (PP-9).** This closes the open item from spec 1 deviation 9. The date keeps its id, moves to `nextOccurrence`, and returns to not done. Reason: a second entry per cycle would clutter the vault, and the core already forbids `RRULE`.
5. **ICS `uidDomain` and `productId` derive from `AppConfig.id`.** `IcsOptions` requires both and `AppConfig` has no fields for them. Adding config fields is a spec 1 change, so the UI derives them without hard-coding any app name. `genericTitle` comes from the key `ui.ics.genericTitle`, which apps override in their locale files.
6. **The dev harness is under `packages/skeleton-key/harness/`, not an `apps/` folder (PP-12).** It uses a neutral fixture config and serves the architecture §2 CSP, so spec 3b has a ready CSP check. It is not exported, like the storage playground.
7. **News and the news-country picker are slots only (PP-8).** The Welcome screen, Dashboard, Settings and Privacy panel render empty containers when `AppConfig.news` is not null. No `/api/news` or `/api/where` request is made in this spec (criterion 8 of Requirement 7). Spec 4 fills the slots.
8. **Lead-time settings use `vault.settings.leadDaysByKind`.** The brief says "lead times the user can configure". The core schema already has this field, so no schema change is needed. Impact: lead times are stored per vault, and not in IndexedDB.
9. **Theme choice and the locale without a session are stored as Handle_Store preferences.** The privacy rule allows only handles and preferences in IndexedDB, and both are preferences. Impact: no new store.
10. **HEIC is the first cut if the schedule slips (PP-1).** Requirement 14 stays in this spec, but its tasks are ordered last. A cut would move Requirement 14 to a follow-up spec, and Requirement 13 criterion 7 would then show `HEIC_UNSUPPORTED` for HEIC files with "Open / save a copy".
11. **The status contrast check is an exhaustive unit test, not a randomised property.** The token set is small and finite, so P54 enumerates every Status_Token_Pair in both schemes. It keeps its property number for traceability.
12. **`INVALID_THEME_TOKEN` is a development-only report.** It is not shown to end users, and it is listed in criterion 10 of Requirement 4 only, not in the user-facing code table.
