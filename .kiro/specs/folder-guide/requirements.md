# Requirements Document

## Introduction

Neither app explains the folder model inside the app. A new visitor sees "Open folder" but not which folder to pick, what the app writes into it, what `vault.json` is, or what happens when files move or the folder is synced. This spec adds one domain-free kit screen, the **Guide** ("How your folder works"), at the hash route `#/guide`. It is linked from a "Where do I start?" block on the welcome page and from the privacy panel. It ends with a short "Source code" section. The repository is a hackathon snapshot, so the section only states the licence and links to the repository; it does not invite contributions.

The requirements are derived from `design.md`. Every statement the guide makes is covered by a row of the design's claims ledger (C1 to C37). Where the ledger marks a claim as unverified in a real browser, the page words it conservatively and never says a product was tested.

Constraints from workspace steering apply: domain-free kit (D-13), one-way imports (D-14), an app is a config (D-15), same-origin requests only, no new dependency, all strings through typed i18n in English and Ukrainian, no eligibility or "you must" wording, WCAG AA. The Guide is internal to the kit UI and adds no public export, apart from one storage export (`MAX_BACKUPS`) and one optional `AppConfig` field (`repositoryUrl`).

Sequencing: implement after `glovebox-app-and-starter` lands (see the design's merge-risk table).

## Glossary

- **Kit**: the package `@skeleton-key/kit` in `packages/skeleton-key`.
- **Guide**: the kit screen at `#/guide`, titled by `ui.guide.title`.
- **Guide_Model**: the pure module `ui/screens/guide/model.ts` (sections as data, table of contents, parameters, category and template rows, back target, repository link).
- **Example_Vault**: the sample `vault.json` built by `ui/screens/guide/example-vault.ts` from the app config.
- **Shell**: `ui/app/shell.tsx`, which renders the header, the navigation and the current screen.
- **Header_Nav**: the segmented navigation in the Shell header. It is shown only when a session is open.
- **Welcome_Page**: the welcome screen, also called the main page.
- **Start_Block**: the "Where do I start?" block on the Welcome_Page (`screens/welcome/where-to-start.tsx`).
- **Privacy_Panel**: the privacy screen at `#/privacy`.
- **Data_Folder**: the folder `AppConfig.dataDir` at the root of the user's folder.
- **Claims_Ledger**: the table "Research: claims ledger" in `design.md`. Guide copy stays inside it.
- **Repository_URL**: the optional field `AppConfig.repositoryUrl`.
- **Repository_Link**: the anchor the Guide renders for Repository_URL.
- **Synced_Folder**: a folder that a sync app (for example Google Drive, OneDrive, iCloud Drive or Dropbox) keeps on disk.
- **Cloud_Integration**: reading a cloud drive through its own API instead of through a Synced_Folder.
- **Config_Validator**: `validateAppConfig` and `defineApp` in `core/config`.
- **Manual_Checklist**: `docs/testing/storage-manual.md`.

## Requirements

### Requirement 1: Guide route and navigation

**User Story:** As a visitor, I want a stable address for the guide, so that I can open it with or without a folder and come back to where I was.

#### Acceptance Criteria

1. THE Kit SHALL add the screen `guide` to the route type, and `parseHash('#/guide')` and `parseHash('#/guide?x=1')` SHALL both return `{ screen: 'guide' }`. [P1]
2. FOR EVERY route including `{ screen: 'guide' }`, `parseHash(serializeHash(route))` SHALL equal the route, `serializeHash` SHALL start with `#/`, and `parseHash` SHALL NOT throw. [P1]
3. WHEN the hash names an unknown screen, THE Shell SHALL still show the not-found screen. [P1]
4. THE Shell SHALL include `guide` in its set of screens reachable without a session, so that the Guide opens with no session, with a demo session, with a real session and while a blocking session state (needs-permission, blocked, conflict) replaces other routes.
5. WHEN a session is open, THE Header_Nav SHALL show a Guide item before the Privacy item, with `aria-current="page"` while the route is `#/guide`.
6. WHILE no session is open, THE Shell SHALL NOT render the Header_Nav and SHALL NOT render a Guide item in the header.
7. THE Guide SHALL show a back link at the top. WHERE no session is open, THE back link SHALL point to `#/welcome`. WHERE a session is open, THE back link SHALL point to `#/dashboard`.
8. THE Guide_Model function `guideBackTarget(isOpen)` SHALL return the route named in criterion 7, and the Guide SHALL obtain it from the Shell and read no session state.
9. THE Shell SHALL set the page heading of the Guide screen from `ui.guide.title`.

### Requirement 2: "Where do I start?" block on the welcome page

**User Story:** As a first-time visitor, I want a short answer to "which folder do I pick?" on the main page, so that I can start without reading a manual.

#### Acceptance Criteria

1. THE Welcome_Page SHALL render the Start_Block directly after the hero section and before the card grid.
2. THE Start_Block SHALL show an eyebrow, a title and three short lines in a plain list (not a numbered row): pick any folder you already use (Claims_Ledger C1, C2); or start with an empty one, where the app adds a `{dataDir}` folder and a data file at the first save (C7, C9); or try the demo, which needs no folder (C9).
3. THE Start_Block SHALL show `AppConfig.dataDir` in line two and SHALL NOT contain any literal app name or data-folder name in Kit source.
4. THE Start_Block SHALL include a link whose `href` equals `serializeHash({ screen: 'guide' })`, labelled `ui.welcome.start.link`.
5. THE Start_Block SHALL render with no session, SHALL make no network request, and SHALL leave the existing three-step list on the Welcome_Page unchanged.

### Requirement 3: Guide link in the privacy panel

**User Story:** As a privacy-conscious user, I want to jump from "where is my data" to "how does my folder work", so that both answers are one click apart.

#### Acceptance Criteria

1. THE Privacy_Panel SHALL show, in its "Where your data lives" section after the data-file paragraph, a link whose `href` equals `serializeHash({ screen: 'guide' })`, labelled `ui.privacy.guideLink`.
2. THE link SHALL NOT add any request to the network monitor's list, and THE Privacy_Panel SHALL otherwise remain unchanged.

### Requirement 4: Guide structure, table of contents and states

**User Story:** As a reader, I want a page I can scan and navigate by keyboard, so that I can find one answer without reading everything.

#### Acceptance Criteria

1. THE Guide SHALL render an introduction, a table of contents and one section per entry of `GUIDE_SECTIONS`, in this order: choose, structure, contents, writes, format, moves, cloud, modes, boundaries, source. [P6]
2. THE Guide_Model SHALL define sections as data (message keys and parameter slots) so that tests can enumerate every key and slot. [P3]
3. THE section ids and their DOM ids (`sk-guide-<id>`) SHALL each be unique, SHALL match `/^sk-guide-[a-z]+$/`, and SHALL collide with no other id used by the Kit. [P4]
4. THE table of contents SHALL list the sections in the same order, and each target SHALL exist in the rendered page exactly once. [P4]
5. WHEN the user activates a table-of-contents entry, THE Guide SHALL scroll to the section and move focus to its heading, and `window.location.hash` SHALL remain `#/guide`. [P4]
6. WHEN the user opens a table-of-contents entry in a new tab, THE Guide SHALL open at the top of the page.
7. THE Guide SHALL scroll and focus without smooth scrolling, and section headings SHALL clear the sticky header through `scroll-margin-top`.
8. THE Guide SHALL render for any valid `AppConfig`, in `en` and `uk`, with `news` null or set, without throwing, and its output SHALL NOT depend on `config.news`. [P6]
9. IF `AppConfig.folderTemplates` is empty, THEN THE structure section SHALL show `ui.guide.structure.noTemplate`. IF `AppConfig.categories` is empty, THEN THE structure section SHALL show `ui.guide.structure.noCategories`. [P6]
10. THE Guide SHALL be static and synchronous: it SHALL have no loading state and SHALL make no network request. [P6]
11. THE Guide SHALL render plural quantities through `tPlural`, so that Ukrainian uses one, few, many and other. [P3]

### Requirement 5: Choosing a folder and the recommended structure

**User Story:** As a new user, I want to know which folder to pick and how the app sorts what it finds, so that I can use my existing folder as it is.

#### Acceptance Criteria

1. THE choose section SHALL state that any folder works and is scanned recursively (C1).
2. THE choose section SHALL state that a folder with more than `DEFAULT_MAX_FILES` files, counted after ignored files are dropped, is refused with `FOLDER_TOO_LARGE` and that nothing partial is shown (C4). THE number SHALL come from `DEFAULT_MAX_FILES`. [P8]
3. THE choose section SHALL state only that the browser may refuse some system folders, and SHALL NOT list which (C5; `BLOCKED_FOLDER` is unverified, Manual_Checklist 1.3).
4. THE choose section SHALL list the names the scanner skips, rendered from the typed constant `SKIPPED_NAME_PATTERNS` (C6), and each pattern's example name SHALL be rejected by `isJunkName`. [P8]
5. THE structure section SHALL list each `folderTemplates` entry with its folders, and SHALL show its `disclaimer` and its `officialLink` (https, `rel="noopener noreferrer"`) when present.
6. THE structure section SHALL explain where "Create recommended folders" lives (the Library empty state), that it exists only when the open session has `capabilities.createFolders`, that it creates folders only, and that it asks for confirmation first (C3).
7. THE structure section SHALL show a table of categories and their folders, derived through `inferCategory` so that every folder shown in a row resolves to that row's category and every alias that resolves appears in exactly one row. [P7]
8. THE structure section SHALL state that the category comes from the top-level folder name, matched ignoring case, a leading number and Unicode form, that files at the root or in an unknown folder are `uncategorised`, and that the rule applies to files new to the vault only (C2). [P7]
9. THE structure section SHALL show each category's upload folder as `category.uploadFolder ?? category.folderAliases[0]`.

### Requirement 6: What goes in, and what the app writes

**User Story:** As a cautious user, I want to know exactly what the app creates in my folder and that it never deletes anything, so that I can trust it with my documents.

#### Acceptance Criteria

1. THE contents section SHALL state that an empty folder opens as an empty in-memory vault, that nothing is written at open, and that every file found is added as Unreviewed (C7, C8).
2. THE contents section SHALL state that the first save writes `<dataDir>/vault.json`, that in a read-only browser a save downloads `vault.json` and the user places it in `<dataDir>/` by hand, and that the demo needs no folder and saves nothing (C9).
3. THE writes section SHALL list the data layout: `<dataDir>/vault.json`, `<dataDir>/backups/vault-YYYYMMDDTHHMMSSZ.json` (the newest `MAX_BACKUPS` kept) and `<dataDir>/conflicts/vault-<timestamp>.json`, and files copied by Add documents (C10). [P8]
4. THE backup filename pattern shown SHALL match `parseBackupName` for a name produced by `nextBackupName`. [P8]
5. THE writes section SHALL state that backups are made only when a `vault.json` already exists and that a failed backup means the save does not happen (C13).
6. THE writes section SHALL state that Add documents copies files, never overwrites or deletes, adds a number suffix on a name clash, leaves the original where it was, and is unavailable in read-only mode (C11).
7. THE writes section SHALL state that no function exists in the app to delete, move or overwrite a user's file (C12).
8. THE Kit SHALL export `MAX_BACKUPS` (value 10, unchanged) from `storage/index.ts`, and `guideParams(config).backupCount` SHALL equal it and `guideParams(config).maxFiles` SHALL equal `DEFAULT_MAX_FILES`. [P8]

### Requirement 7: The data file

**User Story:** As a curious or technical user, I want to read and understand `vault.json`, so that I can trust it and, if I choose, edit it.

#### Acceptance Criteria

1. THE format section SHALL state that `vault.json` is one pretty-printed JSON file with a fixed key order, so that saving twice gives identical text (C14).
2. THE format section SHALL state that the file is validated on open, that a file that fails does not open and is reported by a code and a JSON pointer and never a value, that unknown keys are dropped on the next save, and that duplicate ids, duplicate or unsafe paths and unknown member ids are rejected (C15).
3. THE format section SHALL state that older files are upgraded through `schemaVersion` migrations when opened (C16).
4. THE format section SHALL show an Example_Vault built from `AppConfig` and labels from `ui.guide.example.*`, in a focusable, horizontally scrollable `<pre>` marked `dir="ltr"` and `translate="no"`, with a list of annotations keyed by JSON pointer under it. [P2]
5. FOR ANY valid `AppConfig` variant and labels, `buildExampleVault` SHALL return a vault whose `parseVault(serializeVault(v))` is ok and deep-equals `v`, whose serialisation is byte-stable, whose `app` equals `config.id`, and whose every annotation pointer resolves in the parsed JSON. [P2]
6. IF the built example fails `parseVault` or the round-trip, THEN `exampleVaultText` SHALL return the code `EXAMPLE_INVALID`, and THE Guide SHALL show `ui.guide.example.unavailable` in place of the example and SHALL still render every other section. [P2]
7. THE format section SHALL contain a field reference with one table per record `VAULT_KEY_DOCS`, `VAULT_INFO_KEY_DOCS`, `DOCUMENT_KEY_DOCS`, `DOC_FILE_KEY_DOCS`, `DATE_KEY_DOCS` and `SETTINGS_KEY_DOCS`, each typed `Record<keyof T, MessageKey>`, so that a schema field without documentation fails `pnpm typecheck`. [P2, P3]
8. THE runtime key set of a serialised example at the top level, in `vault`, in a document, in a file, in a date and in settings SHALL equal the key set of the matching record. [P3]
9. THE format section SHALL state: dates are `YYYY-MM-DD` text with no time or zone, `recurrence` is `null` or `{every, unit}`, and expiry dates derived from `expiresOn` are not stored (C18, C19).
10. THE format section SHALL state, in a caution note, that document numbers are stored as plain text in `vault.json` and masked only on screen, and SHALL point to disk encryption (C20).
11. THE format section SHALL state that the app never reads inside files, that search covers metadata only, and that the vault JSON can be exported and imported from Settings (C21, C22).
12. THE format section SHALL give hand-editing guidance: which fields are safe to edit (`title`, `notes`, `tags`, `label`, `displayName`, `number`, dates, `done`, `leadDays`), which are not (ids, `path`, `memberIds`, `fingerprint`, `status`, `schemaVersion`, `app`), that saving over a changed file triggers the conflict screen, and that a different `app` is refused as `WRONG_APP`.

### Requirement 8: When files move, and synced and cloud folders

**User Story:** As someone whose folder lives in a sync app, I want to know what works today and what does not, so that I do not rely on something the app does not do.

#### Acceptance Criteria

1. THE moves section SHALL state that a single moved or renamed file is re-linked when its size and modified time match exactly one missing file and one new file, and that an ambiguous match re-links nothing, so the old entry is Missing and the new file Unreviewed (C23). THE section SHALL NOT say that file names are compared.
2. THE moves section SHALL state that a vanished file is marked Missing, stays in its document, becomes linked again if it returns at the same path, and is never deleted silently (C24).
3. THE moves section SHALL state that paths in `vault.json` are relative and the data lives inside the folder, so the metadata travels with the folder (C25).
4. THE moves section SHALL say, about the remembered folder, only that if the app cannot reconnect to it, the user chooses the folder again (C26), and SHALL NOT say what the browser does after a rename or move.
5. THE moves section SHALL state that two copies of one folder diverge, that only `vault.json` is protected (a different hash before a save gives `CONFLICT`, offering Reload or Keep mine as a copy, and nothing is overwritten), and that a touch-only change is not a conflict (C27).
6. THE cloud section SHALL state what works today: a Synced_Folder from Google Drive, OneDrive, iCloud Drive or Dropbox is an ordinary folder to the browser, and the app reads and writes it like any other folder (C29).
7. THE cloud section SHALL state what is not covered: the app does not access a cloud drive through its own API, and a drive cannot be opened inside the browser tab. THE section SHALL state that no sign-in, token or upload exists (C29).
8. THE cloud section SHALL state that sync placeholders and swap files are skipped (C6), that online-only files depend on the sync app, as general advice (C30), and that sync conflicts are detected and not merged (C27, C28).
9. THE cloud section SHALL state in one neutral sentence that direct cloud integration (Cloud_Integration) is not part of this version, and SHALL NOT present it as a roadmap item, a plan, a promise or a date, and SHALL NOT invite anyone to build it (C35).
10. THE cloud section SHALL NOT state or imply that any product was tested, is supported or is certified (C31).
11. THE names Google Drive, OneDrive, iCloud Drive and Dropbox SHALL appear only in `ui.guide.cloud.*` strings, as plain text with no logo, link or claim of affiliation. [P3]
12. THE strings under `ui.guide.cloud.*` and `ui.guide.source.*` SHALL NOT contain "coming soon", "planned", "roadmap", "will support" or "will be" in English, or their Ukrainian counterparts. [P3]
13. THE strings under `ui.guide.source.*` SHALL NOT contain "contribut", "welcome", "fork", "pull request" or "issue" in English, or "долуч", "запрошу" or "внесок" in Ukrainian. [P3]

### Requirement 9: Browser modes and boundaries

**User Story:** As a user on an unfamiliar browser, I want to know which mode I will get, so that I am not surprised by a read-only save.

#### Acceptance Criteria

1. THE modes section SHALL render a table of the three modes from the existing `platform.mode.*` and `ui.welcome.mode.name.*` strings, and SHALL state that the mode comes from feature detection, with the current mode shown on the Welcome_Page (C32).
2. THE modes section SHALL NOT name mobile browsers or the browsers it expects to fall in each mode, and SHALL NOT claim any behaviour that detection does not show (C33).
3. THE boundaries section SHALL state that the app organises records and is not legal advice, that it never deletes or overwrites a user file, and that data stays on the device, with a link to `#/privacy` (C34, C12).
4. THE Guide SHALL contain no eligibility wording and no "you must" or "you need to" wording in either language, checked by `findBoundaryViolation` over every `ui.guide.*` and `ui.welcome.start.*` string.

### Requirement 10: Source code

**User Story:** As a visitor, I want to know the project is open source and where its source code is, so that I can read it.

#### Acceptance Criteria

1. THE source section SHALL consist of one sentence stating that the project is open source under the MIT licence, followed by the Repository_Link when set (C36). THE section SHALL NOT encourage contributing, forking, issues or pull requests, and SHALL NOT list contribution areas (new apps, storage adapters, locales, news sources, bug reports).
2. THE Kit SHALL add the optional field `repositoryUrl?: string` to `AppConfig`.
3. IF `repositoryUrl` is set and is not an `https:` URL with a non-empty host and no username or password, THEN `validateAppConfig` SHALL return `INVALID_CONFIG` at the pointer `/repositoryUrl`, and `defineApp` SHALL throw a message listing that code and pointer. [P9]
4. WHEN `repositoryUrl` is absent, THE Config_Validator SHALL produce exactly the result it produced before the field existed, and the field SHALL NOT change any other pointer in the result. [P9]
5. THE Config_Validator SHALL reject `http:`, `javascript:`, `data:` and `ftp:` URLs, the empty string, strings with whitespace or control characters, and URLs with credentials, and SHALL NOT throw on any string. [P9]
6. WHERE `repositoryUrl` is set and valid, THE Guide SHALL render exactly one Repository_Link: a plain anchor whose `href` equals the URL, with `rel` containing `noopener` and `noreferrer`, with no `target` attribute, and with visible text that includes the URL's host and says that it opens an external site. [P10]
7. WHERE `repositoryUrl` is unset, THE Guide SHALL render no Repository_Link and no text that refers to one, and the rest of the Guide SHALL be unchanged. [P10]
8. THE Repository_Link SHALL make no request when rendered, and THE Guide SHALL NOT log the URL. [P10]
9. THE Kit source SHALL contain no repository URL and no `github.com` literal. The apps (`apps/openimmi` and `apps/glovebox`) SHALL set `repositoryUrl` to the hackathon repository's real URL, read from `git remote get-url origin` or `package.json`, and confirmed by the human. The URL is only a config value and may change when OpenImmi moves to its own repository. IF the URL cannot be determined, THEN the task SHALL ask the human and SHALL NOT invent one. The starter template SHALL leave the field unset.
10. THE `docs/foundation.md` AppConfig reference SHALL document `repositoryUrl` with its error code.

### Requirement 11: Domain-free, localised and private

**User Story:** As the maintainer, I want the guide to obey the foundation rules, so that Glovebox, OpenImmi and any new app get it from config alone.

#### Acceptance Criteria

1. THE Guide SHALL contain no app name and no data-folder name in Kit source. FOR ANY `dataDir` and `id`, every rendered string that mentions a data-folder path SHALL contain exactly that `dataDir` and no other underscore-prefixed folder name, and the literal names `openimmi` and `glovebox` SHALL appear only if the config supplies them. [P5]
2. THE new Kit source files and both locale files SHALL pass the existing denylist scan in `foundation.test.ts`, and the Guide SHALL add no word to `foundation.denylist.json`.
3. THE Kit SHALL define every new string for both `en` and `uk`, with the same placeholders in both. Every key referenced by the Guide_Model SHALL exist in both languages, plural groups SHALL have `one` and `other` in `en` and `one`, `few`, `many` and `other` in `uk`, every `{slot}` in a text SHALL be a declared slot, and every declared slot SHALL be used. [P3]
4. THE Ukrainian copy SHALL be natural and not a word-for-word translation, SHALL use "тека" for folder as `ui.welcome.openFolder` does, and SHALL pass the same boundary-phrase check as English.
5. THE Guide SHALL make no network request, SHALL use no `dangerouslySetInnerHTML`, and SHALL add no dependency. Icons SHALL come from the installed `lucide-react`. [P6]
6. THE CSP in each app's `public/_headers` SHALL be unchanged.
7. THE Guide SHALL NOT write to IndexedDB or any other storage.

### Requirement 12: Accessibility and visual fit

**User Story:** As a reader under stress who may be reading a second language, I want a calm, legible page that works with a keyboard.

#### Acceptance Criteria

1. THE Guide SHALL use only design tokens in `guide.css`, no colour literals, no inline styles and no unreduced motion, so that the existing `ui.refresh-guard` test passes.
2. THE Guide SHALL convey notes with an icon and a visible word as well as colour.
3. THE table of contents SHALL be a `<nav>` with an accessible name, and every interactive element SHALL have a visible focus ring.
4. THE Example_Vault block SHALL be reachable and scrollable with the keyboard and SHALL NOT break the layout with long Ukrainian text.
5. WHERE the viewport is 390 px wide, THE Guide and the Start_Block SHALL show no horizontal page scroll, and the header nav with a session SHALL scroll as a row with its existing edge fade.
6. THE visual check SHALL record evidence in `docs/visual-check/` from the Chrome DevTools MCP at 1280 px and 390 px, in light and dark, in `en` and `uk`.

### Requirement 13: Documentation and manual checks

**User Story:** As a reviewer, I want unverified claims tracked, so that the page's wording can be strengthened only on evidence.

#### Acceptance Criteria

1. THE Manual_Checklist SHALL gain a section "8. Moved or renamed folder" with the three steps in the design (rename or move the top-level folder and record the remembered-folder state; choose it again; copy the folder with and without preserved modified times) and the same table shape as the other sections, left unfilled.
2. THE Manual_Checklist section 3 SHALL state that claim C31 stays conservative until its rows are filled with a date and a browser, and THE filling of sections 1.3, 3 and 8 SHALL be recorded as human tasks that do not gate shipping.
3. THE `docs/foundation.md` SHALL name `MAX_BACKUPS` if the pinned-export test requires it, and SHALL note that an app can override `ui.guide.example.*` through its locale file.
4. THE spec SHALL end with `design.md` and `requirements.md` sections "Deviations from planning".

## Deviations from planning

1. **Rename detection does not compare file names.** The brief says name, size and modified time. `reconcile` keys on size and modified time and needs exactly one candidate on each side. The Guide says what the code does (criterion 8.1). Impact: wording only.
2. **Conflict check order is not described.** Architecture D-5 hashes only when size or time differ. `writeVault` always hashes. The observable result is the same (criterion 8.5).
3. **"Create recommended folders" is described where it lives.** It is in the Library empty state, not on the welcome page (criterion 5.6).
4. **Category inference is for new files only** (criterion 5.8).
5. **Cloud claims are limited to what is verified.** No product is described as tested or supported. Direct cloud integration is stated neutrally as not part of this version, with no roadmap and no invitation, although architecture §3 mentions "a future adapter such as a cloud drive API" and brief §5 lists direct cloud APIs as out of scope (criteria 8.6 to 8.10).
6. **Moving the top-level folder is not asserted** (criterion 8.4).
7. **Mobile is not named** (criterion 9.2).
8. **The start block is a callout list, not a second numbered row** (criterion 2.2).
9. **No Guide-only header nav.** The header nav stays session-only (criteria 1.5, 1.6).
10. **One storage export.** `MAX_BACKUPS` becomes an export, value unchanged (criterion 6.8).
11. **A core change beyond kit UI.** `AppConfig.repositoryUrl` and its validation (criteria 10.2 to 10.5). The product names of sync apps appear in kit copy, which D-13 permits because none is in the denylist (criterion 8.11).
12. **Property numbering is provisional.** `ui-P67` to `ui-P74` and `core-P47`. Renumber at implementation if the glovebox spec claims any of them.
13. **Property IDs in brackets use the design's numbering:** P1 route, P2 example vault, P3 i18n and wording, P4 anchors, P5 no hard-coded names, P6 renders for any config, P7 category rows, P8 quoted limits, P9 `repositoryUrl` validation (`core-P47`), P10 repository link (`ui-P74`). Mapping to test names: P1 extends `ui-P56`; P2 `ui-P67`; P3 `ui-P68`; P4 `ui-P69`; P5 `ui-P70`; P6 `ui-P71`; P7 `ui-P72`; P8 `ui-P73`; P9 `core-P47`; P10 `ui-P74`.
14. **Source section replaces "Open source and contributing".** The human decided that this repository stays a hackathon snapshot and OpenImmi continues later in its own repository, where contributions will be invited. The Guide therefore only states the licence and links to the repository (criteria 10.1, 8.9, 8.13). Impact: wording and i18n key names (`ui.guide.source.*`); the config field and validation are unchanged.
