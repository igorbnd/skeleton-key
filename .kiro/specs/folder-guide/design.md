# Design Document

## Overview

Neither app explains the folder model in the app. A new visitor sees "Open folder" but not which folder to pick, what the app writes into it, what `vault.json` is, or what happens when files move or the folder is synced. This spec adds one domain-free kit screen, **Guide** ("How your folder works"), at the new hash route `#/guide`, plus a short "Where do I start?" block on the welcome page that links to it.

Everything the guide says is either read from `AppConfig` (data folder, categories, folder aliases, folder templates) or from named kit constants, or is a fixed statement backed by a cited code path and test (the claims ledger below). Nothing is app-specific in kit source: OpenImmi and Glovebox get their own folder names and data folder by config alone (D-13, D-15). No new dependency, no network access, no new storage.

The guide is a **dedicated page**, reached from the "Where do I start?" block on the main (welcome) page and from the privacy panel, and (with a session open) from the header nav. The header nav stays session-only. The page ends with a short "Source code" section that states the project is open source under the MIT licence and links to the project repository when the app config supplies its URL. The repository is a hackathon snapshot; the section carries no invitation to contribute.

Scope: kit (`packages/skeleton-key`), one optional `AppConfig` field (`repositoryUrl`), one line in each app config that sets it, one manual-checklist addition in `docs/testing/storage-manual.md` and one small storage export. Apps otherwise change nothing (their configs already carry `folderTemplates`, `categories[].folderAliases` and `dataDir`). The starter template leaves `repositoryUrl` unset.

## Research: claims ledger (what the page may say)

Every statement below was checked against the code on the date of this design. "Test" names the existing test that covers it; "Manual" marks claims that no automated test or real-browser run supports, so the page words them conservatively. Message copy must stay inside this table.

| # | Claim the guide makes | Source in code | Test / status |
|---|---|---|---|
| C1 | Any folder works. It is scanned recursively. | `fs-store.ts` `walk` visits sub-folders; `file-input/adapter.ts` snapshots every file | storage-P28 conformance, `storage.scan.test.ts` |
| C2 | A new file's category comes from its **top-level folder** name, matched against `categories[].folderAliases` ignoring case, a leading number (`01 `, `2.`, `3-`) and Unicode form. Files at the root, or in an unknown folder, are `uncategorised`. Only the first folder counts. | `core/paths` `inferCategory`, `normaliseFolderName`, `UNCATEGORISED` | core-P11 paths. **Inference applies only to files new to the vault** (`reconcile` assigns `category` only when it creates a document). Existing documents keep their stored category. |
| C3 | "Create recommended folders" creates only folders, only when the open session has `capabilities.createFolders`, and the user confirms first. It lives in the **Library empty state**, not on the welcome page. | `ui/screens/library/create-folders.tsx`, `empty-state.tsx`, `session-view-state.ts`; `direct-adapter.ts` `createFolders` returns `UNSUPPORTED` without the capability | `storage.file-input.test.ts` (UNSUPPORTED) |
| C4 | A folder with more than **5,000** files (counted after ignored files are dropped) is refused with `FOLDER_TOO_LARGE`; nothing partial is shown. | `scan.ts` `DEFAULT_MAX_FILES`, `planScan` (`groups.size > maxFiles`); `fs-store.ts` early stop on distinct valid paths | storage-P32 |
| C5 | A folder the browser refuses (system or home roots) gives `BLOCKED_FOLDER`. | `errors.ts` `mapDomError` (`NotAllowedError`/`SecurityError` while picking) | **Manual 1.3 is not yet run.** The mapping is an inference. Page says "the browser may refuse some system folders" and does not list which. |
| C6 | Ignored when scanning: the data folder (top level), any file or folder whose name starts with `.`, `*.crswap`, `Thumbs.db`, `desktop.ini`, `.DS_Store`, `*.gdoc`, `*.gsheet`, names starting `~$`, and names the app cannot represent as a safe relative path (control characters). | `scan.ts` `isJunkName`, `planScan`; `fs-store.ts` `walk` | storage-P32, `storage.scan.test.ts` |
| C7 | An empty folder (no data file) opens as an empty in-memory vault built from the first folder template. Nothing is written at open. | `session/empty-vault.ts`, `session.ts` `load` (`read.value === null`) | `storage.session-open.test.ts` |
| C8 | Because the vault is empty, every file found is added as an **Unreviewed** document. | `reconcile` (unmatched disk files become `reviewed: false`) | core-P6 |
| C9 | The first save writes `<dataDir>/vault.json`. In a read-only browser a save **downloads** `vault.json` and the user places it in `<dataDir>/` by hand. The demo needs no folder and saves nothing. | `direct-adapter.ts` `writeVault`; `file-input/adapter.ts` `writeVault` (`downloaded`); `memory` adapter; existing string `ui.welcome.readOnly.explain` | `storage.file-input.test.ts`, `storage.session-save.test.ts` |
| C10 | The app writes only: `<dataDir>/vault.json`; `<dataDir>/backups/vault-YYYYMMDDTHHMMSSZ.json`, the newest **10** kept; `<dataDir>/conflicts/vault-<timestamp>.json`; and files copied by Add documents. | `direct-adapter.ts` (`MAX_BACKUPS = 10`, `backup`, `writeConflictCopy`); `backup-names.ts`; `addFile` | storage-P30, P29 |
| C11 | Add documents **copies**; it never overwrites or deletes. A name clash gets a number suffix (`name (2).ext`). The original stays where it was. Not available in read-only or demo-only modes (demo adds in memory). | `addFileNow` (create-only), `uniqueName`, `capabilities.addFiles` | storage-P39, P40, core-P37 |
| C12 | No API exists to delete, move or overwrite a user file. | `storage/index.ts` exports | `foundation` / storage export test (no remove/delete/rename/overwrite exports) |
| C13 | Backups are only made when a `vault.json` already exists. If the backup fails, the save does not happen. | `writeVault` (`existing === null` skips backup; `BACKUP_FAILED` returns before write) | storage-P34 |
| C14 | `vault.json` is one JSON file, pretty-printed with a fixed key order and a trailing newline; saving twice gives identical text. | `serializeVault` | core-P3 |
| C15 | It is validated on open. A file that fails validation does not open (code `INVALID_VAULT` with a JSON pointer, never a value). Unknown extra keys are dropped on the next save. Duplicate ids, duplicate or unsafe file paths, and member ids that do not exist are rejected. | `parseVault` (Zod `z.object` strips unknown keys; `DUPLICATE_ID`, `DUPLICATE_PATH`, `INVALID_PATH`, `MEMBER_NOT_FOUND`) | core-P2, P23 |
| C16 | `schemaVersion` plus forward migrations: older files are upgraded when opened. | `parseVault` runs `migrate` | core-P4 |
| C17 | Each document has 1..n files; each file has a relative `path`, optional `label`, a `fingerprint` `{name,size,lastModified}` and `status` `linked`\|`missing`. | `schema/types.ts`, `DocFileSchema` (`files.min(1)`) | core-P1 |
| C18 | Dates are `YYYY-MM-DD` text, no time or zone. `leadDays` is optional. `recurrence` is `null` or `{every, unit: month\|year}`. | `DateEntrySchema`, `IsoDateLike` | core-P1, P14 |
| C19 | Expiry dates derived from a document's `expiresOn` are **not stored** in `dates`. | `deriveDates` (D-9) | core dates tests |
| C20 | **Document numbers are stored as plain text** in `vault.json` (masked only on screen). | `DocumentSchema.number: z.string()`; masking is UI only | by inspection. The page says so and points to disk encryption (architecture §9). |
| C21 | The app never reads inside files (no OCR). Search covers metadata only. | no content parser exists; brief §4.4 | by inspection |
| C22 | Settings can export and import the vault JSON. Export downloads `<config.id>-vault.json`. | `ui/screens/settings/vault-data.tsx`, `forms/vault-io.ts` | `ui.settings.test.ts` |
| C23 | **Moved or renamed single files**: re-linked when **size and last-modified time** match exactly one missing file and exactly one new file. (The code does **not** compare names; planning said name+size+lastModified, see Deviations.) Ambiguous matches re-link nothing: the old entry is Missing, the new file is Unreviewed. | `reconcile` rename step (`docs.length === 1 && disks?.length === 1`) | core-P16, core-P17 |
| C24 | A file that vanishes is marked Missing and stays in its document; if it returns at the same path it becomes linked again. Never deleted silently. | `reconcile` (`newlyMissing`, `restored`) | core-P9 |
| C25 | **Moving or copying the whole folder keeps the metadata**: paths in `vault.json` are relative and the file lives inside the folder; exact-path matches refresh the fingerprint, so changed modified times do not matter. | `reconcile` exact path step; `RelPath` (D-6) | core-P5 to P9 cover the logic. Not run in a real browser. |
| C26 | The browser remembers the folder through a handle, not a path. After the folder moves, the remembered handle may no longer work, and the user should choose the folder again. | `platform/handle-store.ts`, `permissions.ts` (`remembered → needs-permission`) | **Manual (new item 8).** Page wording: "If the app cannot reconnect to the remembered folder, choose it again." It does not say what the browser does after a rename or move. |
| C27 | Two copies of one folder diverge. The app only protects `vault.json`: before a save it hashes the file on disk; a different hash is `CONFLICT` (nothing overwritten, user picks Reload or Keep mine as a copy). A touch-only change (new modified time, same bytes) is not a conflict. Files other than `vault.json` are never compared. | `writeVault` (always compares SHA-256 with `expected.sha256`), `session.ts` `resolveConflict` | storage-P31, P29 |
| C28 | Sync conflicts are detected, not merged. Last write races (check then write) are possible; the replaced content is first copied to `backups/`. | `storage-manual.md` Known limitations | documented limitation |
| C29 | A folder that Google Drive, OneDrive, iCloud Drive or Dropbox keeps in sync on disk is an ordinary folder to the browser. **Today the app works only with folders on disk.** There is no cloud API access (no sign-in, no tokens, nothing leaves the browser), and Drive, OneDrive, iCloud or Dropbox cannot be opened from inside the browser tab. | architecture §2, D-1; CSP `connect-src 'self'`; no cloud adapter exists | by construction |
| C35 | Direct cloud integrations (reading a drive through its own API instead of a synced folder) are **not built and not promised**. The page says neutrally that direct cloud integration is not part of this version. It gives no date, no plan, no commitment and no invitation to build it. | architecture §3.1 (adapter contract), brief §5 ("Direct Google Drive or OneDrive API integration" is out of scope) | by inspection; wording must not read as roadmap |
| C36 | The project is open source under the MIT licence (`LICENSE`, `package.json` `license`). The page says only this and links to the repository. It does not invite contributions, forks, issues or pull requests and lists no contribution areas. | `LICENSE`, `package.json`, `scripts/create-app.ts`, `core/config` | by inspection |
| C37 | The repository link is supplied by the app config (`repositoryUrl`; a plain config value that can change when the project moves to another repository), is https only, and is shown only when set, with the host in visible text. Following it leaves the app (the browser navigates away; the app itself makes no request). | `core/config` (new), guide `repository-link` block | ui-P74, core-P47 |
| C30 | Online-only or streamed files may be slow to open or not open until the sync client downloads them. | none in code | **Manual, unverified.** Page words it as general advice ("depends on your sync app"), not as app behaviour. |
| C31 | Real-browser behaviour with Google Drive for desktop (or any other sync product) is **not yet verified**: every row in `storage-manual.md` is unfilled. | `storage-manual.md` §3 | The page says "an ordinary folder" only. It never says "tested with", "works with" or "supported" for any product. Running §3 is a human task and is **not** a gate for shipping; the wording stays conservative until it is filled. |
| C32 | Modes come from feature detection, never the user agent: read-write when File System Access is available on a secure, non-cross-origin page; otherwise read-only when a folder input exists; otherwise demo-only. Strings: `platform.mode.*`. Which named browsers fall in which mode is a consequence of detection. | `platform/capabilities.ts` `detectCapabilities`, `chooseMode` | `platform.capabilities.test.ts` |
| C33 | Mobile browsers are not special-cased. The brief expects them to land in read-only or demo-only. The page does not name mobile; it describes the modes and tells readers the welcome page shows theirs. | `chooseMode` | brief §5 (expectation only) |
| C34 | The app organises records and is not legal advice. | `boundaries.md`, `disclaimer-footer.tsx` | existing boundary-phrase checks |

Findings that change the request's wording (also in Deviations): C23 (rename detection ignores the name), C27 (the save always compares hashes, rather than only when size or time differ; the observable behaviour is the same), C3 (the create-folders action is not on the welcome page), and C26/C30/C31 (unverified in a real browser).

## Architecture

```
route.ts            + { screen: 'guide' }  (#/guide, public like welcome and privacy)
shell.tsx           + NAV entry (session-only nav, unchanged rule), + OPEN_ACCESS, + HEADING_KEY, passes backTo
screens/welcome     + <WhereToStart/> block (links to #/guide)
screens/privacy     + one link to #/guide in "Where your data lives"
screens/guide/
  model.ts          pure: sections as data, TOC, claim params, category rows, template rows, back target
  example-vault.ts  pure: buildExampleVault(config, labels) -> Vault; annotation table
  guide.tsx         renders model; no logic beyond mapping data to elements
  toc.tsx           anchor links (no hash change)
  repository-link.tsx  plain anchor to config.repositoryUrl, only when set
  guide.css         tokens only
core/config         + optional repositoryUrl, validated by validateAppConfig
i18n/locales/{en,uk}.json   + ui.guide.* and ui.welcome.start.* keys, ui.privacy.guideLink
storage/index.ts    + export MAX_BACKUPS (one-word change; value stays 10)
docs/testing/storage-manual.md   + item 8 (moved or renamed folder) and fill-in rules
docs/foundation.md  + repositoryUrl row in the AppConfig reference
apps/*/src/config.ts   + repositoryUrl (value from the git remote; see tasks)
```

```
Welcome (no session) ──link──▶ #/guide ◀── header nav (session open only)
Privacy panel ───────link──▶ #/guide      │  back link: welcome (no session) or dashboard (session open)
                                │
              AppConfig ───────▶ model.ts ──▶ guide.tsx ──▶ t()/tPlural()
              (dataDir, categories,   ▲
               folderTemplates)       └── DEFAULT_MAX_FILES, MAX_BACKUPS, inferCategory, parseVault
```

`model.ts` has no React and no DOM, so it is tested directly. `guide.tsx` renders the model and holds no wording. The guide reads no session state: it works identically with no session, a demo session and a real session, and it makes no request.

### Why a model file, not JSX prose
The page has about forty paragraphs in two languages. Written as data (`message key + parameter slots`), tests can enforce that every key exists in `en` and `uk`, every `{slot}` has a value, ids are unique, and the section list and the table of contents cannot disagree. JSX prose gives none of that.

## Components and Interfaces

### 1. Route (`ui/app/route.ts`)
```ts
export type Route =
  | { screen: 'welcome' } | { screen: 'dashboard' } | { screen: 'timeline'; filter?: TimelineFilterState }
  | { screen: 'library'; filter?: LibraryFilterState } | { screen: 'members' } | { screen: 'settings' }
  | { screen: 'privacy' } | { screen: 'guide' } | { screen: 'not-found' };
```
`parseHash`: add `case '/guide': return { screen: 'guide' }`. `serializeHash`: the default branch already yields `#/guide`. A section is **not** part of the route: the page never writes a fragment, so `serializeHash(parseHash(h))` stays the identity for every route and the hash router never sees an anchor (see TOC below). `ui-P56` gains `'/guide'` in `KNOWN_PATHS` and `{ screen: 'guide' }` in the route arbitrary, so all four P56 tests cover it.

### 2. Shell (`ui/app/shell.tsx`)
- `OPEN_ACCESS` gains `'guide'` (reachable with no session, like welcome and privacy). `HEADING_KEY.guide = 'ui.guide.title'`. `{screen === 'guide' && !replaceRoute ? <Guide config={config} /> : null}`.
- `NAV` gains `{ screen: 'guide', key: 'ui.nav.guide', Icon: BookOpen }` (lucide, per-icon import, stroke 1.75), placed before `privacy`.
- **The header nav stays session-only.** It renders only when `isOpen`, as today. A visitor with no session reaches the guide from the "Where do I start?" block on the welcome page, or from the privacy panel. (A Guide-only nav for closed sessions was proposed and dropped.)
- Back link: `guideBackTarget(isOpen: boolean): Route` in `model.ts` returns `{ screen: 'welcome' }` with no session and `{ screen: 'dashboard' }` with one. The shell passes `backTo` to `<Guide>`; the guide renders it as a link (`href = serializeHash(backTo)`) with `ui.guide.back.welcome` or `ui.guide.back.dashboard`, at the top of the page above the TOC. The guide reads no session state itself.
- `replaceRoute` (a blocking session state replacing the route) already exempts `OPEN_ACCESS` screens, so a user in `needs-permission` or `blocked` can still read the guide. No change needed beyond the set.
- 390 px: `.sk-nav-group` is already a single scrolling row with an edge fade below 720 px (`shell.css`). One more pill (seven with a session) scrolls horizontally; no CSS change in the nav. A `scrollIntoView({ inline: 'nearest' })` on the active pill is **out of scope** and not added. Verified visually (see Testing).

### 3. Model (`ui/screens/guide/model.ts`)
```ts
export type GuideSectionId =
  | 'choose' | 'structure' | 'contents' | 'writes' | 'format' | 'moves' | 'cloud' | 'modes' | 'boundaries' | 'source';

export type Slot = 'dataDir' | 'maxFiles' | 'backupCount' | 'configId';
export type GuideParams = Readonly<Partial<Record<Slot, string | number>>>;

export type GuideBlock =
  | { kind: 'text'; key: MessageKey; slots?: readonly Slot[] }
  | { kind: 'plural'; key: PluralKey; n: 'maxFiles' | 'backupCount' }
  | { kind: 'list'; items: readonly { key: MessageKey; slots?: readonly Slot[] }[] }
  | { kind: 'note'; tone: 'info' | 'caution'; key: MessageKey; slots?: readonly Slot[] }
  | { kind: 'skipped-files' }          // renders SKIPPED_NAME_PATTERNS from a typed constant
  | { kind: 'data-layout' }            // <dataDir>/vault.json, backups/, conflicts/ with patterns
  | { kind: 'category-folders' }      // rows from categoryRows(config)
  | { kind: 'folder-templates' }      // rows from templateRows(config)
  | { kind: 'mode-table' }            // three modes, strings platform.mode.* + ui.welcome.mode.name.*
  | { kind: 'example-vault' }         // annotated example, see §4
  | { kind: 'field-reference' }       // typed Record tables, see §4
  | { kind: 'repository-link' };      // anchor to config.repositoryUrl; renders nothing when unset (§9)

export interface GuideSection {
  id: GuideSectionId;           // also the DOM id: `sk-guide-${id}`
  title: MessageKey;            // h2, display font
  summary: MessageKey;          // one line, used in the table of contents
  blocks: readonly GuideBlock[];
}

export const GUIDE_SECTIONS: readonly GuideSection[];
export const guideAnchorId = (id: GuideSectionId): string => `sk-guide-${id}`;

export function guideParams(config: AppConfig): GuideParams;   // dataDir, configId, DEFAULT_MAX_FILES, MAX_BACKUPS
export function guideBackTarget(isOpen: boolean): Route;       // welcome when closed, dashboard when open
export function repositoryLink(config: AppConfig): { href: string; host: string } | null;  // null when unset or not parseable
export interface CategoryRow { categoryId: string; label: MessageKey; folders: readonly string[]; uploadFolder: string | null }
export function categoryRows(config: AppConfig): CategoryRow[];
export interface TemplateRow { id: string; label: MessageKey; folders: readonly string[]; disclaimer?: MessageKey; officialLink?: string }
export function templateRows(config: AppConfig): TemplateRow[];
export function referencedKeys(): readonly MessageKey[];       // every key in GUIDE_SECTIONS, for tests
```

**Sections, in order** (what each carries; en copy is drafted in the requirements/tasks phase, kept inside the ledger):

| id | Answers | Blocks (ledger rows) |
|---|---|---|
| `choose` | Which folder to choose | any folder, recursive (C1); category from top folder (C2, summary only, detail in `structure`); size limit as plural (C4); refused folders (C5, conservative); skipped files via `skipped-files` (C6) |
| `structure` | Recommended structure | `folder-templates` rows (config); "Create recommended folders" where and when (C3: Library, read-write only, creates only folders); `category-folders` table with the matching rule and the "new files only" caveat (C2); `uncategorised` explained |
| `contents` | What goes in, can it be empty | start with an empty folder (C7, C8); first save writes the data file (C9); read-only download and place by hand (C9); demo needs no folder (C9) |
| `writes` | What the app writes | `data-layout` (C10, C13); Add documents copies, never overwrites or deletes, suffix on clash (C11); no delete/move/overwrite API (C12) |
| `format` | The data file | one readable file, pretty-printed, stable order, small diffs (C14); validated, version and migrations, what fails to open (C15, C16); `example-vault` and `field-reference` (C17, C18, C19); document numbers stored in plain text, with disk-encryption pointer (C20, caution note); no reading inside files (C21); export/import (C22); hand-editing guidance (below) |
| `moves` | When things move | single file moved or renamed (C23); vanished files (C24); whole folder moved or copied (C25); reopen and remembered handle (C26); two copies diverge, `vault.json` only (C27) |
| `cloud` | Synced folders and cloud drives | **Works today:** a folder that Google Drive, OneDrive, iCloud Drive or Dropbox keeps on disk is an ordinary folder (C29); placeholders skipped (C6); online-only files (C30, general advice); sync conflicts detected not merged (C27, C28). **Not covered:** direct API access to a cloud drive, and opening a drive inside the browser tab (C29). One neutral sentence: direct cloud integration is not part of this version (C35). No "tested with" claim (C31) |
| `modes` | Browser modes | `mode-table` from `chooseMode` strings (C32, C33); where to see the current mode (welcome) |
| `boundaries` | What the app will not do | organises records, not legal advice (C34); never deletes or overwrites (C12); local only (links to `#/privacy`) |
| `source` | Source code | one sentence: open source under the MIT licence (C36); `repository-link` block (C37). No wording about contributing |

**Product names.** The `cloud` copy names Google Drive, OneDrive, iCloud Drive and Dropbox. None is in `foundation.denylist.json` (checked: the list holds domain words such as `car`, `cat`, `pet`, `mot`, `insurance`; no storage product), so the names live in kit i18n strings, in `ui.guide.cloud.*` only. A test (ui-P68 example half) asserts the four names appear in no other key and in no kit source file, so the denylist test is not the only barrier. If a later denylist change rejects any of them, the fallback is to render the product list from an app-supplied locale string (`ui.guide.cloud.products`, overridable because app strings merge over the kit's). The names are used only as plain text. No logo, no link, no claim of affiliation or testing.

**Neutral wording rule.** The `cloud` and `source` copy states facts only ("direct cloud integration is not part of this version") and uses no invitation language ("welcome", "invited", "contribute", "fork", "issue", "pull request"), and never "coming soon", "planned", "roadmap", "will support" or a date. A boundary-phrase style test (ui-P68 example half) rejects those words in `ui.guide.cloud.*` and `ui.guide.source.*`.

**Hand-editing guidance (format section, verified against `parseVault`):**
- Safe: `title`, `notes`, `tags`, `label`, `displayName`, `number`, dates (valid `YYYY-MM-DD`), `done`, `leadDays`. Close the app tab or reload after editing; saving over a changed file triggers the conflict screen (C27).
- Not safe: ids (must stay unique and match references), `path` (must be a relative path with forward slashes, no `..`, unique across all documents), `memberIds` (must name an existing member), `fingerprint` and `status` (the app rewrites them on every open), `schemaVersion` and `app` (a different `app` is refused as `WRONG_APP`). Keys the app does not know are dropped on the next save.
- A file that no longer validates does not open; the page says the error names where, never the value (C15).

### 4. Example vault (`ui/screens/guide/example-vault.ts`)
```ts
export interface ExampleLabels { vaultName: string; member: string; documentTitle: string; fileLabel: string; dateTitle: string; note: string }
/** Total. Built only from `config` plus labels. No literal app name, category or folder. */
export function buildExampleVault(config: AppConfig, labels: ExampleLabels): Vault;
export function exampleVaultText(config: AppConfig, labels: ExampleLabels): Result<string, 'EXAMPLE_INVALID'>;

export interface Annotation { pointer: string; key: MessageKey }   // e.g. '/documents/0/files/0/fingerprint'
export const EXAMPLE_ANNOTATIONS: readonly Annotation[];

// Compile-time drift guards: adding a field to the type breaks the build until documented.
export const VAULT_KEY_DOCS:     Record<keyof Vault,         MessageKey>;
export const VAULT_INFO_KEY_DOCS: Record<keyof Vault['vault'], MessageKey>;
export const DOCUMENT_KEY_DOCS:  Record<keyof Document,      MessageKey>;
export const DOC_FILE_KEY_DOCS:  Record<keyof DocFile,       MessageKey>;
export const DATE_KEY_DOCS:      Record<keyof DateEntry,     MessageKey>;
export const SETTINGS_KEY_DOCS:  Record<keyof VaultSettings, MessageKey>;
```
Construction: `app = config.id`; one member of `config.memberTypes[0]?.id ?? 'member'`; one document in `config.categories[0]?.id ?? 'uncategorised'` with two files (to show 1..n) under `categories[0].folderAliases[0] ?? labels.vaultName`; one date of `config.dateKinds[0]?.id ?? 'custom'` with ISO `2030-01-15` and `recurrence: { every: 12, unit: 'month' }`; settings `{ discreetCalendarTitles: true }`. Fixed numbers (size, lastModified) are literals. Sample text (titles, member name, note) comes from `ui.guide.example.*` messages so the Ukrainian page shows Ukrainian samples. `exampleVaultText` returns `serializeVault(vault)` only after `parseVault(serializeVault(vault))` succeeds and deep-equals; otherwise `err('EXAMPLE_INVALID')` and the page shows the error state (a plain sentence, no value).

Rendering: JSON has no comments, so annotations are a list under the code block, each starting with its JSON pointer in `<code>`, not inline comments (inline comments would make the displayed text differ from what the app writes). The block is `<pre tabIndex={0} dir="ltr" translate="no" aria-label=…>` with horizontal scroll, so keyboard users can scroll it and long Ukrainian text never breaks the layout.

`field-reference` renders one table per `*_KEY_DOCS` record: key name in `<code>` and a one-line meaning. Because each record is typed `Record<keyof T, MessageKey>`, a new schema field fails `pnpm typecheck` until it is documented in both languages.

### 5. Table of contents without overwriting the route hash (`toc.tsx`)
Same problem and solution as the skip link in `shell.tsx`: a real `#section` href would replace the route hash, and the hand-written router would read it as an unknown screen. So each entry is
```tsx
<a href={serializeHash({ screen: 'guide' })} onClick={(e) => { e.preventDefault(); jumpTo(guideAnchorId(id)); }}>
```
and `jumpTo(id)` does `document.getElementById(id)`, `el.scrollIntoView()` (instant; `behavior` is not set, so reduced motion needs no special case and `refresh-guard` stays satisfied), then `el.focus({ preventScroll: true })` on the section's `h2` (`tabIndex={-1}`). Headings get `scroll-margin-top: calc(var(--sk-header-height) + var(--sk-space-4))` so the sticky header does not cover them. The pure part (`guideAnchorId`, section order, TOC items) is in `model.ts`; `jumpTo` is a four-line DOM helper in `toc.tsx`. Opening an entry in a new tab opens the top of the guide; that is acceptable and documented.

The TOC is `<nav aria-label={t('ui.guide.toc')}>` with an ordered list; on wide screens it sits in a sticky side column (tokens, `position: sticky; top: var(--sk-header-height)`), on narrow screens it is a normal block above the content, not a collapsed menu (nothing hidden, nothing to operate).

### 6. Guide screen (`guide.tsx`)
`Guide({ config, backTo })`: no props beyond these. Structure: intro paragraph, TOC, then one `<section id="sk-guide-<id>" aria-labelledby=…>` per `GUIDE_SECTIONS` entry. Headings: the shell already renders the page `h1` (`ui.guide.title`); sections use `h2.sk-subheading` in the display font (existing class, `design.md`: `h2` uses `--sk-font-display`). Notes use the existing tinted panel pattern with an icon and a visible word ("Note", "Privacy note"), never colour alone. The back link (`backTo`, §2) sits at the top; a final line links to `#/privacy`.

Plural parameters go through `tPlural` (`ui.guide.limit.files`, `ui.guide.backups.count`), so Ukrainian gets one/few/many/other.

States: **loading**: none, the page is static and synchronous. **Empty**: a config without `folderTemplates` renders `ui.guide.structure.noTemplate`; one without `categories` renders `ui.guide.structure.noCategories`. **Error**: only the example block can fail (`EXAMPLE_INVALID`), rendered as a `role="alert"`-free inline notice (it is static, not an event) with `ui.guide.example.unavailable`; the rest of the page still renders.

### 7. Welcome block (`screens/welcome/where-to-start.tsx`)
```tsx
export function WhereToStart({ config }: { config: AppConfig }): ReactNode   // h2 + ol(3) + link
```
Placed directly after the hero section, before the card grid. Keys `ui.welcome.start.*`:
1. "Pick any folder you already use. It does not need a special layout." (C1, C2)
2. "Or start with an empty one. The app adds a `{dataDir}` folder and a data file when you first save." (C7, C9)
3. "Not ready? Try the demo. It needs no folder." (C9)
Then a link `Read how your folder works` → `serializeHash({ screen: 'guide' })` (a real route href, no preventDefault needed). The block works with no session and makes no request.

The welcome page already has a three-step list at the bottom (`ui.welcome.steps.*`: open a folder, review documents, export reminders). Those steps describe the workflow **after** opening; the new block answers the question **before** choosing. To avoid two competing numbered lists, the new block uses a plain `<ul>` with short lines and an eyebrow ("Where do I start?"), not numbered circles; it is visually a callout card (existing `.sk-card`), not a second step row.

### 7a. Privacy panel link (`screens/privacy/privacy.tsx`)
In the "Where your data lives" section (`sk-priv-where`), after the `ui.privacy.metadata` paragraph, add one paragraph with a link to `serializeHash({ screen: 'guide' })` labelled `ui.privacy.guideLink` ("How your folder works"). A real route href, no `preventDefault`. No other change to the panel; the network monitor still shows 0 other sites because the link is a same-app route.

### 7b. `repositoryUrl` (core config and the anchor)
```ts
// core/config/index.ts
interface AppConfig { /* … */ /** Public source repository. https only. Shown in the guide when set. */ repositoryUrl?: string }
```
`validateAppConfig` adds: when `repositoryUrl !== undefined`, it must start with `https://`, parse with `new URL`, have `protocol === 'https:'`, an empty `username` and `password`, and a non-empty `hostname`; otherwise `add('INVALID_CONFIG', '/repositoryUrl')`. `new URL` is a language built-in, not a DOM API, so core stays pure (D-2). `defineApp` throws with that code and pointer as for the other fields. Whitespace, control characters, `javascript:`, `http:`, `data:` and credentials are all rejected.

`repository-link.tsx` renders, only when `repositoryLink(config)` is non-null:
```tsx
<p><a href={href} rel="noopener noreferrer">{t('ui.guide.source.repoLink')}</a> <span>{t('ui.guide.source.external', { host })}</span></p>
```
It is a plain anchor: no `target`, no script, no prefetch, no fetch. The visible text says it leaves the app ("Opens {host}, an external site"). When unset the block renders nothing, and the surrounding sentences do not mention a link. The kit source contains no repository URL: the value comes from the app config. A test greps kit `src` for `github.com` and `https://` literals other than those already allowed (none expected in the guide files). The URL is never logged. The CSP is unchanged: following a link is a navigation, not a `connect-src` request, and the privacy panel's request list does not change because nothing is requested until the user clicks.

The apps set the field in `apps/openimmi/src/config.ts` and `apps/glovebox/src/config.ts`. The value is the repository's real URL. At implementation time read it with `git remote get-url origin` (currently `https://github.com/igorbnd/skeleton-key.git`; strip `.git`) or from a `repository` field in `package.json` if one exists, and confirm it with the human before writing it. If it cannot be found, ask; never invent one. The starter template leaves the field unset, and `docs/foundation.md` documents it.

### 8. Storage export and manual checklist
- `storage/index.ts`: `export { MAX_BACKUPS } from './direct-adapter'` after changing the `const` to `export const` in `direct-adapter.ts`. Value and behaviour unchanged. This lets the guide and its test read the real limit rather than repeat `10`.
- `docs/testing/storage-manual.md`, new section **8. Moved or renamed folder**, with the same table shape (Browser, Version, Date, Result), empty until run:
  1. Open a folder, save once. Quit the browser, rename the top-level folder (or move it), restart. Record what the remembered-folder state is (`needs-permission`, `denied`, or an error) and whether Reconnect works.
  2. Choose the renamed folder again. Expected: the vault opens from the same `<dataDir>/vault.json`, documents stay linked (paths are relative).
  3. Copy the whole folder elsewhere with and without preserving modified times; open the copy. Expected: documents stay linked and Unreviewed count does not grow.
  - Result decides the final wording of C25/C26. Until it is run, the page keeps the conservative wording.
- Add to §3 a line that claim C31 depends on it, and require the date and browser be filled before the guide's cloud section drops its "not tested with" wording.

## Data Models

No stored data and no new persisted state. The page reads `AppConfig` and constants:

| Input | Used for | Source |
|---|---|---|
| `config.dataDir` | every data-folder path in text and layout block | `AppConfig.dataDir` (D-20) |
| `config.id` | export file name, `app` in the example | `AppConfig.id` |
| `config.repositoryUrl` | the optional repository link in `source` | `AppConfig` (new, optional) |
| `config.categories[].{id,label,folderAliases,uploadFolder}` | `category-folders` rows | `AppConfig` |
| `config.folderTemplates[].{id,label,folders,disclaimer,officialLink}` | `folder-templates` rows | `AppConfig` |
| `DEFAULT_MAX_FILES`, `MAX_BACKUPS` | plural parameters | `storage` |
| `chooseMode` strings | `mode-table` | `platform` (`platform.mode.*`) |

`categoryRows` derives each row from `inferCategory`, not from raw config: an alias appears under a category only if `inferCategory(categories, toRelPath(alias + '/x'))` returns that category. An alias shadowed by an earlier category (first match wins in `inferCategory`) is therefore never advertised under the later one. `uploadFolder` is `category.uploadFolder ?? category.folderAliases[0] ?? null` (D-22).

`SKIPPED_NAME_PATTERNS` is a typed literal list in `model.ts` (`'.*'`, `'*.crswap'`, `'Thumbs.db'`, `'desktop.ini'`, `'.DS_Store'`, `'*.gdoc'`, `'*.gsheet'`, `'~$*'`). A test checks each pattern's concrete example name against `isJunkName` (exported from `scan.ts` for the test, via a deep test import, not a public export), so the list cannot disagree with the scanner.

New i18n keys (typed through `MessageKey`, which derives from `en.json`):
- `ui.nav.guide`, `ui.guide.title`, `ui.guide.toc`, `ui.guide.intro`
- per section: `ui.guide.<id>.title`, `.summary`, and numbered blocks `ui.guide.<id>.p1…`
- plurals: `ui.guide.limit.files.{one,other}` (uk: one/few/many/other), `ui.guide.backups.count.{one,other}`
- `ui.guide.example.*` (sample strings, annotations), `ui.guide.fields.*`
- `ui.welcome.start.{eyebrow,title,line1,line2,line3,link}`
- `ui.guide.back.{welcome,dashboard}`, `ui.guide.source.*` (`repoLink`, `external` with `{host}`), `ui.guide.cloud.*`, `ui.privacy.guideLink`

Slots used: `{dataDir}`, `{configId}`, `{n}`, `{host}` (the repository link only). No other placeholders. Ukrainian uses "тека" for folder, matching `ui.welcome.openFolder`. Copy is written by hand in both languages, not machine-translated word for word, and avoids the boundary phrases ("you must", "you need to"; `findBoundaryViolation` runs over `ui.guide.*` in the existing app tests).

Denylist hazards for the kit copy: `foundation.denylist.json` includes `cat`, `car`, `mot`, `pet`, `dog`, `visa`, `insurance` and the app names. The copy and the example avoid them; "category" is fine (word-boundary match). The example's folder names and category ids come from config, so they appear only at runtime.

## Correctness Properties

*A property is a characteristic or behaviour that should hold across all valid executions. Numbers continue the UI series (`ui-P67` to `ui-P74` here); `core-P47` continues the core series after the current highest `core-P46`; `ui-P56` is extended, not renumbered. If the parallel glovebox spec lands first and claims any of these numbers, renumber at implementation time.*

### Property 1: Route codec round-trips, including `guide` (extends ui-P56)
For every `Route` including `{ screen: 'guide' }`, `parseHash(serializeHash(r))` deep-equals `r`; `serializeHash` output starts with `#/` and is stable; `parseHash` never throws; `#/guide` parses to `{ screen: 'guide' }` and `#/guide?x=1` parses to the same; unknown screens still give `not-found`.
Arbitraries: the existing `route` arbitrary plus `{ screen: 'guide' }`; `KNOWN_PATHS` plus `'/guide'`. Test file: `packages/skeleton-key/test/ui.route.property.test.ts` (existing).

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: The example vault always round-trips through `parseVault` (ui-P67)
For any valid `AppConfig` variant and any labels, `buildExampleVault` returns a vault such that `parseVault(serializeVault(v))` is ok and deep-equals `v`; `serializeVault` of it is byte-stable; `v.app === config.id`; and every `EXAMPLE_ANNOTATIONS` pointer resolves to a value in the parsed JSON.
Arbitraries: `appConfigVariant` = `testConfig` with `dataDir` from `fc.stringMatching(/^_[a-z][a-z0-9-]{1,20}$/)`, `id`, 0..3 categories (aliases from `fc.string({unit:'grapheme'})` filtered to valid `toRelPath` segments), 0..2 member types, 0..2 date kinds; labels from `fc.string({unit:'grapheme'})` non-empty. Test file: `packages/skeleton-key/test/ui.guide-example.property.test.ts`.

**Validates: Requirements 7.4, 7.5, 7.6, 7.7**

### Property 3: Every key the guide references exists in en and uk with matching slots (ui-P68)
For every key in `referencedKeys()` (and each plural group), `en` and `uk` define it (plural groups: `one`,`other` in en; `one`,`few`,`many`,`other` in uk); each `{slot}` in the text is a declared `Slot` and appears in both languages; every declared slot of a block is used by its text; and the `*_KEY_DOCS` records contain exactly the keys of the types they describe at runtime (`Object.keys` of a serialised example equals the record keys, for the top level, `vault`, a document, a file, a date and settings). This is the **drift guard**: a schema key missing from the data-format section fails here, or fails the build through the `Record<keyof T, …>` type.
Arbitraries: enumeration of `GUIDE_SECTIONS` (no random input needed; an example test), plus `fc.constantFrom(...referencedKeys())` for the placeholder check. The same file also holds two example checks: the product names (Google Drive, OneDrive, iCloud Drive, Dropbox) appear only in `ui.guide.cloud.*`, and `ui.guide.cloud.*` and `ui.guide.source.*` contain none of "coming soon", "planned", "roadmap", "will support", "will be" (en) or their Ukrainian counterparts ("незабаром", "заплановано", "дорожня карта", "буде підтримуватися"), and `ui.guide.source.*` also contains none of "contribut", "welcome", "fork", "pull request", "issue" (en) or "долуч", "запрошу", "внесок" (uk). Test file: `packages/skeleton-key/test/ui.guide-i18n.test.ts` (example-based, in the style of `i18n.completeness.test.ts`); the existing completeness test already guards en/uk parity for the whole catalogue.

**Validates: Requirements 4.2, 4.11, 7.7, 7.8, 8.11, 8.12, 11.3**

### Property 4: Anchor ids are unique and match the table of contents (ui-P69)
`GUIDE_SECTIONS` ids are unique and each `guideAnchorId(id)` is unique, matches `/^sk-guide-[a-z]+$/`, and collides with no id used elsewhere in the kit (`sk-main`, `sk-welcome-*`, `sk-priv-*`); the TOC items equal the sections in order; in a rendered guide every TOC target exists in the DOM exactly once, and clicking a TOC entry leaves `window.location.hash` equal to `#/guide` (anchors never overwrite the route).
Test files: `ui.guide-model.test.ts` (pure part) and `ui.guide.test.tsx` (jsdom, runs from the repo root; click and assert the hash and focus).

**Validates: Requirements 4.3, 4.4, 4.5**

### Property 5: No hard-coded app names or data folders (ui-P70)
For any config variant with a random `dataDir` and `id`, every string the guide renders in `en` and `uk` that mentions a data-folder path contains exactly that `dataDir` and no other `_`-prefixed folder name; the rendered text contains the literal app names (`openimmi`, `glovebox`) only if the config supplies them. In addition the existing `foundation.test.ts` denylist scan continues to cover all new source and both locale files.
Arbitraries: `appConfigVariant` with a `dataDir` from `fc.stringMatching(/^_[a-z]{3,12}$/)` that excludes the denylist words. Test file: `packages/skeleton-key/test/ui.guide.test.tsx` (render with `fc.assert(fc.property(...))`, `numRuns` capped at `min(FC_NUM_RUNS, 50)` because each run mounts the page).

**Validates: Requirements 11.1, 11.2**

### Property 6: The guide renders for any valid config (ui-P71)
For configs with and without `news` (null or set), with different `dataDir`, with 0..n categories and 0..n folder templates, `<Guide>` renders without throwing in `en` and `uk`; all ten sections and the TOC are present; the `structure` section shows the empty-state sentence when a list is empty; nothing in the page depends on `config.news` (the output is equal for `news: null` and `news: {…}` with the same remaining fields); and no network call is made (the existing fetch guard throws on any `fetch`).
Arbitraries: `appConfigVariant` plus `fc.constantFrom(null, { defaultCountry: 'GB', sources: 's' })`. Test file: `ui.guide.test.tsx`.

**Validates: Requirements 4.1, 4.8, 4.9, 4.10, 11.5**

### Property 7: Category rows agree with `inferCategory` (ui-P72)
For any `categories` list (including overlapping aliases, aliases with leading numbers and different Unicode forms), every folder shown in a `CategoryRow` satisfies `inferCategory(categories, toRelPath(folder + '/x'))` equal to that row's `categoryId`, and every alias that does resolve to a category appears in exactly that category's row. A name matching no alias resolves to `uncategorised`.
Arbitraries: `fc.array(fc.record({ id, folderAliases: fc.array(folderName, {minLength: 0, maxLength: 3}) }))` with a numeric-prefix mutator (`'01 '`, `'2. '`, `'3-'`) and an NFD/NFC mutator. Test file: `ui.guide-model.property.test.ts`.

**Validates: Requirements 5.7, 5.8**

### Property 8: Quoted limits come from the code (ui-P73, example test)
`guideParams(config).maxFiles === DEFAULT_MAX_FILES`, `.backupCount === MAX_BACKUPS`; each `SKIPPED_NAME_PATTERNS` example name is rejected by `isJunkName`; the data-layout rows use `backupNamePattern` text that matches `parseBackupName` for a name generated by `nextBackupName`. Test file: `ui.guide-model.test.ts`.

**Validates: Requirements 5.2, 5.4, 6.3, 6.4, 6.8**

### Property 9: `repositoryUrl` validation (core-P47)
For any string `s`, `validateAppConfig({ ...base, repositoryUrl: s })` reports `INVALID_CONFIG` at `/repositoryUrl` if and only if `s` is not an `https:` URL with a non-empty host and no credentials; it never throws; any other pointer in the result is unchanged by the field; a config with the field absent validates exactly as before; and `defineApp` throws for the same inputs. Arbitraries: `fc.webUrl()` mapped to https, http, `javascript:`, `data:` and `ftp:` variants; `fc.string()`; `https://user:pw@host/`; strings with whitespace or control characters; empty string. Test file: `packages/skeleton-key/test/config.property.test.ts` (existing file, new `fc.assert`).

**Validates: Requirements 10.3, 10.4, 10.5**

### Property 10: The repository link renders only when set, and safely (ui-P74)
For any valid config variant: with `repositoryUrl` unset the guide contains no anchor to an external host and no text from `ui.guide.source.repoLink`; with it set, exactly one anchor has `href` equal to the URL, `rel` containing `noopener` and `noreferrer`, no `target`, and visible text containing the URL's host; the guide output is otherwise identical (apart from that block); `repositoryLink(config)` returns `null` for any value `validateAppConfig` rejects; no fetch is made. Arbitraries: `appConfigVariant` plus `fc.option(fc.webUrl({ validSchemes: ['https'] }), { nil: undefined })`. Test file: `ui.guide.test.tsx` (render, `numRuns` capped at 50) with the pure half in `ui.guide-model.property.test.ts`.

**Validates: Requirements 10.6, 10.7, 10.8**

**Reflection on redundancy.** P3 absorbs "every i18n key exists in en and uk" for the guide but does not replace the catalogue-wide test. P2 and the typed `Record<keyof T,…>` tables cover the drift guard from two sides (runtime and compile time). P5 and P6 share the `appConfigVariant` arbitrary and one render harness but assert different things. P4's DOM half and P6 both mount the page; they are kept as separate cases because one is about navigation and one about config coverage.

## Error Handling

| Condition | Where | Behaviour |
|---|---|---|
| `EXAMPLE_INVALID` (the built example fails `parseVault` or round-trip) | `exampleVaultText` | The example block shows `ui.guide.example.unavailable`; every other section renders. Error is a code, never a value. |
| Config has no `folderTemplates` / no `categories` | `structure` section | Empty-state sentences `ui.guide.structure.noTemplate`, `.noCategories`. No crash, no empty table. |
| TOC target missing from the DOM | `jumpTo` | Does nothing (guarded `getElementById`), focus stays. Unreachable in tests (P4), defensive only. |
| User opens `#/guide` while a blocking session state replaces the route | `shell.tsx` | `guide` is in `OPEN_ACCESS`, so the page stays readable. |
| Unknown locale | `useI18n` | Existing fallback to English, unchanged. |

The guide never logs, never throws on config content, and uses no `dangerouslySetInnerHTML`. `officialLink` from a folder template is rendered as a text link with `rel="noopener noreferrer"` and is followed only on user click, like `CreateFolders` today.

## Testing Strategy

**Property tests:** P1 (extended), P2, P5, P6, P7, P9, P10, each at `numRuns` from `FC_NUM_RUNS` (render-heavy P5 and P6 capped at 50). P3, P4 (pure half) and P8 are example tests over finite data.

**Example and jsdom tests (`*.test.tsx`, run from the repo root):**
- TOC click: hash stays `#/guide`, section heading receives focus, the sticky offset class is applied.
- Welcome: the block renders with no session, shows `config.dataDir`, and its link `href` equals `serializeHash({ screen: 'guide' })`; the existing steps list is unchanged.
- Header: Guide pill present with a session and `aria-current="page"` on `#/guide`; with no session the header has no nav and no Guide pill.
- Back link: `href` is `#/welcome` with no session and `#/dashboard` with one.
- Privacy panel: contains a link whose `href` equals `serializeHash({ screen: 'guide' })`.
- Reachable without a session and in a blocking state.
- Boundary phrases: `findBoundaryViolation` over every `ui.guide.*` and `ui.welcome.start.*` string in en and uk.
- `ui.refresh-guard.test.ts` (existing) already fails on colour literals, inline styles and unreduced motion in kit CSS, so `guide.css` is covered automatically. Add `guide.css` token use to the contrast matrix only if it introduces a new foreground/background pair (it should not: it reuses `sk-card`, notice and chip tokens).
- `foundation.test.ts` (existing) scans all new `src` and both locale files for denylist words.

**Not property-tested (and why):** the copy itself (judgement, covered by the ledger and review), CSS layout (visual check), and real-browser folder behaviour (manual checklist item 8, §1.3, §3).

**Visual and accessibility checks:** per `design.md`, evidence goes in `docs/visual-check/` from the Chrome DevTools MCP, run by the human's dev server, at 1280 and 390 px, light and dark, `en` and `uk`: the guide top, the TOC, the example block (scrolls, focusable), a note, and the welcome block; header nav at 390 px with the extra pill. Keyboard walk: skip link, TOC, each section heading, example block.

**Ledger maintenance:** the claims table above is copied into the requirements phase as acceptance criteria. Any wording change that goes beyond a ledger row needs a new row with its evidence first.

## Dependencies

None. Icons: `BookOpen` and one note icon from the already installed `lucide-react`. Fonts, tokens and primitives are existing. No `Modal` is needed. No library for markdown, syntax highlighting or scroll handling: the example is plain text in `<pre>`, scrolling is `scrollIntoView`. Nothing in the page performs a request, so the privacy panel's "0 other sites" is unaffected.

## Sequencing and merge risk

The `glovebox-app-and-starter` spec is being implemented in parallel (its `tasks.md` and `tasks.meta.json` are modified in the working tree now, and `apps/openimmi/public/demo-vault/_openimmi/vault.json` and `test/ui.flag-resolver.property.test.ts` are modified). Its design says its kit diff is limited to the lazy flag-loading fix and denylist additions, but its scope also touches the shared surface this spec edits. Overlaps:

| File | This spec | Glovebox spec | Risk |
|---|---|---|---|
| `packages/skeleton-key/src/ui/screens/welcome/welcome.tsx` | adds `<WhereToStart/>` | reaches it through `FlagProvider`/news slot wiring (flag loading) | Medium: same render tree; textual conflict small |
| `packages/skeleton-key/src/core/config/index.ts`, `test/config.property.test.ts`, `docs/foundation.md`, `apps/*/src/config.ts` | `repositoryUrl` field, validation, docs row, app values | glovebox adds `apps/glovebox/src/config.ts` and its config tests; foundation.md rewrite | Medium: same config files and the doc's AppConfig table |
| `packages/skeleton-key/src/ui/screens/privacy/privacy.tsx` | one link paragraph | news-feed and refresh edited it earlier (already merged) | Low |
| `packages/skeleton-key/src/ui/app/shell.tsx` | NAV, `OPEN_ACCESS`, `HEADING_KEY`, new screen | none planned; any FlagProvider relocation would land here | Low to medium |
| `packages/skeleton-key/src/ui/primitives/flag-icon*.ts(x)`, `test/ui.flag-resolver.property.test.ts`, `test/flag-icon.network.test.tsx` | untouched | rewritten | None, but a failing flag test blocks the shared suite |
| `packages/skeleton-key/src/i18n/locales/{en,uk}.json` | ~120 new keys (a big JSON block) | app locales are separate, but any kit key it adds sits in the same file | Medium: JSON merge conflicts at end-of-file and on key order; `i18n.completeness` fails if one side lands half-translated |
| `packages/skeleton-key/foundation.denylist.json` | copy must avoid it | adds `servicing`, `mileage`, `tyre`, `roadtax` | Low: re-run the denylist scan after merge |
| `docs/foundation.md` and its pinned-export test (`DOC_EXPORT_MISSING`) | adds no public export (Guide is internal; `MAX_BACKUPS` is one storage export) | pins every public export | Low: if `MAX_BACKUPS` is exported from `storage/index.ts`, `docs/foundation.md` must name it |
| `README.md`, `docs/progress.md`, `docs/kiro-usage-log.md`, `THIRD_PARTY_LICENSES.md` | progress and log entries | README rewrite | Low |
| `docs/testing/storage-manual.md` | adds item 8 | none | None |

**Recommendation:** implement folder-guide after glovebox-app-and-starter lands. The locale file is the real conflict surface, and the denylist and foundation-doc tests give the other spec a moving target. Writing this design, requirements and tasks now is safe (they touch only `.kiro/specs/folder-guide/`). If the work must start earlier, branch from the current tree, keep the locale additions in a contiguous block with the `ui.guide.` prefix, and rebase after the other spec merges.

## Deviations from planning

1. **Rename detection does not compare file names.** The request and brief §4.4 say files are re-linked when "name+size+lastModified" match. `reconcile` keys on `size:lastModified` only and requires exactly one candidate on each side (core-P16, core-P17). The guide says "same size and modified time". Impact: wording only. Changing the algorithm to include the name is out of scope.
2. **Conflict check always compares content.** Architecture D-5 hashes only when `lastModified` or `size` differ; `writeVault` always hashes. The observable result (touch-only is not a conflict, real change is) is the same, so the guide says nothing about the order of checks.
3. **"Create recommended folders" is described where it lives.** The request listed it under "which folder to choose"; the action is in the Library empty state and in blocking session-state actions, not on the welcome page. The guide explains it in `structure` and says where to find it.
4. **Category inference is for new files only.** Stated explicitly, because `reconcile` assigns a category only when it creates a document; users who rearrange folders will not see existing documents change category.
5. **Cloud and Drive claims are limited to what was verified.** `storage-manual.md` has no completed rows, so the page does not say "tested with Google Drive" (or any product). It says synced folders are ordinary folders to the browser, that placeholders are skipped (unit-tested), and that conflicts are detected and not merged. It names Google Drive, OneDrive, iCloud Drive and Dropbox as examples of sync apps only. Direct cloud integration is stated neutrally as not part of this version, with no roadmap and no invitation (C35). Items 8, §1.3 and §3 are human tasks that can strengthen the wording later; they do not gate shipping.
6. **Moving the top-level folder is not asserted.** The guide says only that paths are relative and the data lives inside the folder, so the vault is portable, and that the user may need to choose the folder again. What the browser does with the old handle is unverified (manual item 8).
7. **Mobile is not named.** Detection is by capability. The page describes the three modes and sends the reader to the welcome page for their own.
8. **The "Where do I start?" block is not a numbered step row.** The welcome page already has a three-step list; a second numbered list would compete with it, so the new block is a short callout list with a link.
9. **No Guide-only header nav.** An earlier draft proposed showing a Guide item in the header with no session. Dropped on review: the header nav stays session-only, the guide is reached from the welcome block and the privacy panel, and the guide has a back link. The shell's nav behaviour is unchanged.
12. **A tenth section and one `AppConfig` field.** The request added a "Source code" section (first drafted as "Open source and contributing"; reworded when the repository became a hackathon snapshot). Its repository link needs a URL the kit must not hard-code, so `AppConfig` gains the optional `repositoryUrl` (https only, `INVALID_CONFIG` at `/repositoryUrl`). This is a small core change beyond "kit UI only". Apps set it; the starter does not.
13. **Privacy panel link.** One paragraph in `privacy.tsx` links to the guide.
10. **One storage change.** `MAX_BACKUPS` becomes an export (value 10), so the page reads the real limit. No behaviour change.
11. **Property numbering.** `ui-P67` to `ui-P74` and `core-P47` are provisional (see the numbering note under Correctness Properties).

## Resolved decisions and remaining questions

Resolved with the human ("go"):

1. **Dedicated page, no Guide-only header nav.** `#/guide` is linked from the welcome page "Where do I start?" block and from the privacy panel. The header nav stays session-only. The guide has a back link (welcome with no session, dashboard with one).
2. **Privacy panel link: yes.** One paragraph in "Where your data lives" (§7a).
3. **Product names: kept.** Google Drive, OneDrive, iCloud Drive and Dropbox may be named, as plain text, in kit i18n strings under `ui.guide.cloud.*` (not on the denylist; guarded by a test). Direct cloud integration is stated neutrally as not part of this version, not as roadmap. Nothing is claimed as tested (C31, C35).
4. **Source code section: yes, neutral.** The human changed this decision: the repository stays a hackathon snapshot and OpenImmi will continue later in its own repository, where contributions will be invited. So this guide says only that the project is open source under the MIT licence and links to the repository. No invitation to contribute, fork or file issues, and no list of contribution areas. The repository URL comes from the optional `AppConfig.repositoryUrl` (§7b), never from kit source.
5. **Sequencing: after `glovebox-app-and-starter` lands.**

Remaining (for the human, at implementation time):

1. **Repository URL value.** The git remote is `https://github.com/igorbnd/skeleton-key.git`. Confirm that this is the public URL of the hackathon repository (without `.git`) before the apps' configs are edited. Not invented; read from `git remote get-url origin`.
1a. **Repository move.** When OpenImmi moves to its own repository, only `repositoryUrl` in the app config needs to change. No kit code, locale key or test changes.
2. **Renaming or moving the top-level folder (manual item 8).** The guide stays conservative until a human runs the checklist in Chrome; strengthen only what the result shows.
3. **Example override.** An app can already override `ui.guide.example.*` through its locale file (app strings merge over the kit's). Worth one sentence in `docs/foundation.md`; no code.
