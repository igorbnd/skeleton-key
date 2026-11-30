# OpenImmi / Skeleton Key — Architecture

> Input for Kiro's spec **design** phases. Product scope is in `planning/brief.md`.
> Decisions are marked **D-n** so that specs and steering can reference them.

## 1. Shape of the system

```
┌──────────────────────────── User's browser (the only runtime) ────────────────────────────┐
│                                                                                           │
│  apps/openimmi  or  apps/glovebox   (React UI + AppConfig: member types, categories,      │
│        │                             date kinds, folder template, locale strings, theme)  │
│        ▼                                                                                  │
│  packages/skeleton-key                                                                    │
│   ├─ core/      pure TypeScript, no DOM, no I/O  ← most logic + property-based tests      │
│   │    schema · reconcile · dates · recurrence · ics · search · files · templates          │
│   ├─ storage/   VaultAdapter + 3 adapters, VaultSession (core ⇄ storage glue)            │
│   │    FsAccessAdapter (rw) · FileInputAdapter (ro) · MemoryAdapter (demo, tests)         │
│   ├─ ui/        shared shell: layout, library, detail panel, dashboard, timeline,         │
│   │             privacy panel, onboarding (themable, all strings via i18n)                │
│   └─ platform/  capability detection, handle persistence (IndexedDB), network monitor     │
│                                                                                           │
│  IndexedDB: directory handle + preferences (incl. news country). Never documents/metadata.│
│  User's folder:  documents …  +  _openimmi/vault.json  +  _openimmi/backups/*.json        │
└───────────────────────────────────────────────────────────────────────────────────────────┘
            ▲ static files (HTML/JS/CSS/demo specimens)      ▲ GET /api/news?country=GB (same origin, no user data)
┌───────────┴──────────────────────────────────────────────┴────────┐
│ Cloudflare Worker (one per app): Static Assets + news handler      │   no analytics, no request logging
│   scheduled() hourly ──fetch──▶ GOV.UK Atom feeds + Content API    │
│   KV  news:<COUNTRY>  (normalised, filtered headlines)             │
└────────────────────────────────────────────────────────────────────┘
```

**D-1: No backend for user data.** All vault logic runs client side. The only server code is the public news service (D-11). It never receives documents, filenames, metadata or dates, and serves identical responses to everyone who asks for the same country. This is the core privacy claim, so every other decision must keep it true.

**D-2: Pure core.** Everything that can be pure (parsing, reconciliation, date maths, ICS, search) lives in `core/` with no browser APIs. Adapters and UI are thin. This makes property-based testing cheap and keeps Kiro's specs crisp.

## 2. Hosting: Cloudflare (recommended), with reasons

| Option | Verdict |
|---|---|
| **Cloudflare Workers Static Assets** ✅ | Free, global, `wrangler deploy` from CI or locally, supports a `_headers` file for **CSP and security headers** (essential for D-1), SPA fallback (`not_found_handling: "single-page-application"`), preview URLs, and **Cron Triggers + KV** for the news service in the same deployment. Static assets are served without invoking the Worker script, so only `/api/*` and the cron run code. Pages is being folded into Workers, so start on Workers. |
| Cloudflare Pages | Works too, but it is the legacy path. Use only if Workers assets cause trouble. |
| GitHub Pages | Simplest, but **no custom response headers** and no server code for news. CSP is possible only through `<meta>`, which can't set `frame-ancestors` or other security headers. That weakens the privacy story. |
| Vercel / Netlify | Fine technically. They don't add anything a static app needs, and the other hackathon project already uses Vercel. Cloudflare keeps this project distinct. |

**D-3:** Deploy each app as its own Worker (`openimmi` with assets, news handler and cron; `glovebox` assets-only) on `*.workers.dev`, with a custom domain if available. Turn Cloudflare Web Analytics **off**. Be honest in the privacy panel: the host sees standard request metadata (IP address and user agent) for the static files, as any website host does, and never sees file contents.

Example `apps/openimmi/wrangler.jsonc` (Glovebox omits `main`, `kv_namespaces` and `triggers`):
```jsonc
{
  "name": "openimmi",
  "main": "./worker/index.ts",
  "compatibility_date": "2026-11-01",
  "assets": { "directory": "./dist", "binding": "ASSETS", "not_found_handling": "single-page-application" },
  "kv_namespaces": [{ "binding": "NEWS", "id": "<created by wrangler>" }],
  "triggers": { "crons": ["7 * * * *"] },          // hourly, off the top of the hour
  "observability": { "enabled": false }            // no request logs. Errors only via `wrangler tail` when debugging
}
```

`public/_headers`:
```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  X-Content-Type-Options: nosniff
  Cross-Origin-Opener-Policy: same-origin
```
`connect-src 'self'` means the browser itself blocks any attempt to send data elsewhere. `'wasm-unsafe-eval'` lets the self-hosted HEIC decoder (WebAssembly) run. It allows compiling WebAssembly only, not JavaScript `eval`. Fonts are self-hosted. No third-party script or CDN is allowed.

**D-4: "OpenImmi Local" is the installable PWA** for the MVP (vite-plugin-pwa, precache everything). Once installed, it runs offline from the user's machine and gets better persistent-permission behaviour in Chromium. A `npx openimmi` static server is on the roadmap. It is cheap to add later because the build is plain static files.

## 3. Storage, sessions and platform

### 3.1 Adapter contract
```ts
type StorageError =
  | 'UNSUPPORTED' | 'ABORTED' | 'BLOCKED_FOLDER' | 'PERMISSION_PROMPT_NEEDED' | 'PERMISSION_DENIED'
  | 'NOT_FOUND' | 'CONFLICT' | 'BACKUP_FAILED' | 'WRITE_FAILED' | 'QUOTA_EXCEEDED' | 'FOLDER_TOO_LARGE'
  | 'ALREADY_EXISTS';

interface AdapterCapabilities {
  write: 'direct' | 'download' | 'memory';   // how a save is delivered
  createFolders: boolean;
  addFiles: boolean;                          // the app can copy new user files into the vault (fs-access, memory)
  backups: boolean;
  reconnect: boolean;                         // can re-request permission on a remembered handle
}

interface VaultAdapter {
  readonly kind: 'fs-access' | 'file-input' | 'memory';
  readonly capabilities: AdapterCapabilities;
  readonly displayName: string;               // the folder's own name only, never a full path
  listFiles(opts?: { maxFiles?: number }): Promise<Result<FileEntry[], StorageError>>;
  readFile(path: RelPath): Promise<Result<Blob, StorageError>>;
  readVault(): Promise<Result<{ text: string; version: FileVersion } | null, StorageError>>;
  writeVault(text: string, expected: FileVersion | null): Promise<Result<WriteOutcome, StorageError>>;
  writeConflictCopy(text: string): Promise<Result<RelPath, StorageError>>;
  createFolders(paths: RelPath[]): Promise<Result<void, StorageError>>;   // returns UNSUPPORTED when capabilities.createFolders is false
  addFile(path: RelPath, data: Blob): Promise<Result<FileEntry, StorageError>>; // create-only: ALREADY_EXISTS if anything is at path; UNSUPPORTED without addFiles
}
type FileEntry    = { path: RelPath; name: string; size: number; lastModified: number; type: string };
type FileVersion  = { lastModified: number; size: number; sha256: string };
type WriteOutcome = { kind: 'written'; version: FileVersion } | { kind: 'downloaded' } | { kind: 'in-memory'; version: FileVersion };
```
**D-18: Errors are values.** Adapters return `Result` for every expected failure: a cancelled picker, lost permission, a conflict, a full disk. They throw only on programmer bugs. This matches the core's `Result` convention from spec 1. Error codes map to i18n messages, and never carry paths or file names.

**D-19: The UI branches on capabilities, never on adapter kind.** For example it shows "Create recommended folders" only when `capabilities.createFolders` is true. A future adapter, such as a cloud drive API, then needs no UI changes.

**D-20: The data folder name comes from AppConfig.** `AppConfig.dataDir` sets it (`_openimmi` or `_glovebox`). The kit never hard-codes an app's name (D-13). Its layout is `<dataDir>/vault.json`, `<dataDir>/backups/vault-YYYYMMDDTHHMMSSZ.json` (no colons, so the names are safe on Windows and in sync clients), and `<dataDir>/conflicts/vault-<timestamp>.json`.

### 3.2 Adapters
| Adapter | Where | Notes |
|---|---|---|
| `FsAccessAdapter` | Chromium desktop | `showDirectoryPicker({ id: appId, mode: 'readwrite' })`. A cancelled picker returns `ABORTED`. A folder the browser refuses (system or home roots) returns `BLOCKED_FOLDER`. Writes use `createWritable()`. The browser writes to a swap file and replaces the original only on `close()`, so a failed write leaves the old file intact. |
| `FileInputAdapter` | Firefox, Safari, fallback | `<input type=file webkitdirectory>`. It strips the first segment of `webkitRelativePath` (the selected folder's name). It holds a snapshot of the folder. `write: 'download'`: a save downloads `vault.json`, and the UI explains where to put it. There are no backups, conflict checks or folder creation. |
| `MemoryAdapter` | Demo vault and all tests | Seeded from `demo-vault/manifest.json` (a static host can't list directories), which lists files fetched same-origin. For tests it is seeded from objects, and exposes `simulateExternalEdit(text)` and `simulateFailure(op, code)`. |

**Scanning rules (all adapters):**
- Skip the data folder, dotfiles, `*.crswap` (Chromium's swap files), `Thumbs.db`, `desktop.ini`, `.DS_Store`, and the placeholder files sync clients leave behind (`*.gdoc`, `*.gsheet`, `~$*`).
- Build every path with `toRelPath()`, which applies NFC so that macOS NFD names match.
- Stop at `maxFiles` (default 5,000) and return `FOLDER_TOO_LARGE`. This protects users who pick their whole home folder.
- Read file metadata with a concurrency limit of 8.

### 3.3 Saving: backups and conflicts (direct writes)
`writeVault(text, expected)`:
1. Read the current `vault.json`. If it is missing and `expected` is not null, that is a `CONFLICT` (the file was deleted elsewhere).
2. **D-5: Conflict detection.** If `lastModified` or `size` differs from `expected`, hash the content on disk (SHA-256 via SubtleCrypto). If the hash equals `expected.sha256`, the change was a metadata-only touch by a sync client, so continue. Otherwise return `CONFLICT`. Sync clients often change modification times without changing content, so comparing hashes avoids false alarms.
3. Copy the current file to `backups/` and delete backups beyond the 10 newest. If the backup fails, return `BACKUP_FAILED` and **don't write**.
4. Write the new text through `createWritable()`, then `close()`.
5. Return the new `FileVersion`, which becomes `expected` for the next save.

The UI responds to `CONFLICT` with "Reload from disk", or "Keep mine as a copy" (`writeConflictCopy`) and then reload. Nothing is overwritten silently. There is still a race between the check (step 2) and the write (step 4), because the File System Access API has no locks. It's documented as a known limitation.

### 3.4 Platform: handles, permissions, capabilities
- **Capability detection:** `detectCapabilities()` returns `{ fsAccess, directoryInput, secureContext, inCrossOriginFrame, persistentStorage }` using feature detection only, never user-agent sniffing. The welcome screen shows the resulting mode and why.
- **Handle store:** IndexedDB database `skeleton-key`, store `handles`, keyed by app ID, with a single remembered vault for the MVP. It holds `{ handle, displayName, lastOpenedAt }`. **It never stores documents, metadata or paths.** Preferences live in a separate store. After the first successful open, call `navigator.storage.persist()`.
- **D-21: Permission state machine.**
  `idle → picking → open` · `idle → remembered → (queryPermission) → open | needs-permission` · `needs-permission → (user click → requestPermission) → open | denied` · any state → `forgotten` (clears the store) · `open → needs-permission` when an operation returns `PERMISSION_*`.
  `requestPermission` and `showDirectoryPicker` run **only inside a user-gesture handler**. The state machine exposes `reconnect()` for the button's click handler, and never calls it on load.

### 3.5 Vault session (where core meets storage)
`openSession(adapter, appConfig, today)`:
1. `readVault`, then `parseVault` and `migrate` (core). If there's no file, create an empty vault from the template.
2. Check `vault.app === appConfig.id`, otherwise return `WRONG_APP`.
3. `listFiles`, then `reconcile` (core).
4. Return a `VaultSession` with `vault`, `report`, `capabilities`, `save(next)`, `reload()`, `resolveConflict('reload' | 'keep-copy')` and `readFile(path)`.

`save` serialises (core), calls `writeVault` with the session's current version, and updates the version on success. The session serialises its saves into a queue, so two quick edits never race each other.

**D-22: Adding user files is create-only.** `session.addDocuments(files, { memberIds, category, title, mode: 'one-document' | 'separate' })`:
1. Resolve the target folder: the category's `uploadFolder` from AppConfig, or else its first `folderAliases` entry. Create it if it's missing.
2. For each file, `sanitizeFileName` (core), then `uniqueName` against the folder's current listing (case-insensitive), then `addFile`. If `addFile` returns `ALREADY_EXISTS` (a race), pick the next unique name and retry up to 3 times.
3. Add the document records (with `status: linked`) and **then** save the vault.
4. If the vault save fails after the files were written, nothing is lost: the next reconcile shows the files as Unreviewed. The kit never deletes or overwrites a user file. The original stays where it was, because the app copies it.

**Testing:**
- `FakeDirectoryHandle` is an in-memory implementation of the subset of FileSystemHandle used. It supports permissions, `createWritable` with swap-then-commit semantics, and injectable failures. `FsAccessAdapter` runs against it in Vitest.
- One **adapter conformance suite** runs against all three adapters.
- Real-browser checks (a native picker, a Google Drive for desktop folder) are a manual checklist in `docs/testing/storage-manual.md`. Automation can't drive the native picker.

**Storage properties.** These are stateful property-based tests using fast-check's `asyncModelRun` and command sequences, checked against a simple model:
- **P28 Conformance:** for any seeded folder, all three adapters return the same `listFiles` result, sorted by path, with the same exclusions applied.
- **P29 No lost writes:** for any sequence of `save`, `simulateExternalEdit`, touch-only edits and `reload` commands, the last successful `save` is always either the content of `vault.json` or present in `backups/` or `conflicts/`. Nothing a user saved is ever unrecoverable.
- **P30 Backup rotation:** after any sequence of saves, `backups/` has at most 10 files, its newest backup equals the content before the last save, and backup names sort chronologically.
- **P31 Conflict accuracy:** `CONFLICT` is returned **if and only if** the content on disk differs from the last loaded or saved content. A touch-only change (new `lastModified`, same bytes) never conflicts, and a real external change always does.
- **P32 Scan hygiene:** `listFiles` never returns a path inside the data folder, a junk file or a duplicate path, and every path passes `toRelPath`. Above `maxFiles` it returns `FOLDER_TOO_LARGE` rather than a partial list.
- **P33 Permission state machine:** for any sequence of events, only the transitions listed in D-21 occur. `requestPermission` is never invoked unless the event is marked as a user gesture.
- **P34 Failure safety:** when `BACKUP_FAILED`, `WRITE_FAILED` or `QUOTA_EXCEEDED` is injected at any step, `vault.json` still holds its previous content, and the session's `expected` version does not change.
- **P39 Create-only:** for any sequence of `addFile` calls on any adapter with `addFiles`, an existing file's bytes and `lastModified` never change, and a successful `addFile` produces a file with exactly the given bytes.
- **P40 Add-then-fail safety:** when a vault save fails after `addDocuments` has written files, every written file is either linked in the in-memory vault or appears as Unreviewed after the next reconcile, and none is lost.

**D-6: Path safety.** `RelPath` is a branded string: forward slashes, no leading `/`, no `.` or `..` segments, NFC-normalised. It is built only through `toRelPath()`.

## 4. Data model (`<dataDir>/vault.json`, for example `_openimmi/vault.json`)

**D-7:** One human-readable JSON file, validated with Zod, with `schemaVersion` and forward migrations. It is pretty-printed with stable key order so that diffs stay small in synced folders and git.

```jsonc
{
  "schemaVersion": 1,
  "app": "openimmi",                       // AppConfig id. Glovebox refuses to open an OpenImmi vault (and vice versa) with a clear message
  "vault": { "id": "uuid", "name": "Kovalenko family", "createdAt": "2026-11-30T10:00:00Z", "template": "uk-ukraine-schemes" },
  "members": [
    { "id": "m1", "type": "person", "displayName": "Olena", "color": "amber", "fields": { "nationality": "UA" } },
    { "id": "m2", "type": "pet", "displayName": "Bublyk", "color": "teal", "fields": { "species": "dog", "microchip": "985112003456789" } }
  ],
  "documents": [
    {
      "id": "d1",
      "files": [                           // ordered. A document has 1..n files (D-23)
        { "path": "01 Identity/passport-olena-front.heic", "label": "front",
          "fingerprint": { "name": "passport-olena-front.heic", "size": 2182344, "lastModified": 1764496800000 },
          "status": "linked" },             // linked | missing (per file)
        { "path": "01 Identity/passport-olena-back.heic", "label": "back",
          "fingerprint": { "name": "passport-olena-back.heic", "size": 2034511, "lastModified": 1764496800000 },
          "status": "linked" }
      ],
      "reviewed": true,                    // false = created automatically from an unknown file (shown as "Unreviewed")
      "title": "Ukrainian passport",
      "category": "identity",
      "memberIds": ["m1"],
      "number": "FX123456",                // masked in UI by default
      "issuedOn": "2022-03-01",            // ISO calendar date, no time or timezone (D-8)
      "expiresOn": "2032-03-01",
      "tags": ["original"],
      "notes": ""
    }
  ],
  "dates": [
    {
      "id": "e1",
      "kind": "appointment",               // expiry | application | appointment | decision | renewal-window | custom
      "date": "2026-12-12",
      "title": "Biometrics appointment",
      "memberIds": ["m1"],
      "documentIds": ["d1"],
      "leadDays": 14,                      // optional override of the kind's default
      "recurrence": null,                  // or { "every": 12, "unit": "month" }
      "done": false
    }
  ],
  "settings": { "discreetCalendarTitles": true, "locale": "uk" }
}
```

**D-23: A document has one or more files.** Each file has its own path, fingerprint and status. A document's display status is derived: *missing* if all its files are missing, *partly missing* if some are, and *unreviewed* if `reviewed` is false. A file path belongs to at most one document. The core provides `mergeDocuments(target, sources)` (moves the files across, keeps the target's metadata, unions the tags, appends the notes) and `splitFile(doc, path)` (creates a new unreviewed document for that file).

**D-8: Calendar dates are `YYYY-MM-DD` strings,** compared as dates with no timezone conversion. "Today" is computed once from the local clock and passed into core functions as a parameter. Core never calls `Date.now()`. This avoids the classic off-by-one-day error around midnight, DST and timezones.

**D-9: Derived dates are not stored.** `deriveDates(vault)` = `vault.dates` ∪ { an expiry date for each document with `expiresOn` }. Derived IDs are deterministic (`exp:<docId>`).

## 5. Core modules and their property-based tests

PBT uses **fast-check** with Vitest. Each property below should become a requirement in the `skeleton-key-core` spec.

| Module | Responsibility | Properties (PBT) |
|---|---|---|
| `schema` | Zod schema, `parseVault(text) → Result<Vault, VaultError>`, `serializeVault(v) → string` | P1: `parseVault(serializeVault(v))` deep-equals `v` for any valid `v`. P2: `parseVault` never throws on arbitrary strings or JSON. P3: `serializeVault` output is byte-stable (serialising twice gives the same string). |
| `migrations` | `migrate(unknownVersion) → latest` | P4: for any generated v0 or v1 document, the result passes the latest schema, and migration is idempotent. |
| `reconcile` | `reconcile(vault, files) → { vault, report }` | P5 **No metadata loss**: every document ID in the input is in the output. P6 **Coverage**: every file on disk belongs to exactly one document file entry, and no path appears in two documents. P7 **Idempotent**: reconcile(reconcile(x)) = reconcile(x). P8 **Rename tracking**: a file moved to a new path with the same fingerprint keeps its document, position and label. P9: a file that is absent becomes `missing`, and is never removed from its document. |
| `documents` | `mergeDocuments`, `splitFile`, `documentStatus` | P35: merge and split never lose or duplicate a file (the multiset of file paths is unchanged), and never drop the target's metadata. |
| `files` | `classifyFile(name, firstBytes) → 'pdf' \| 'image' \| 'heic' \| 'text' \| 'other'`, `sanitizeFileName`, `uniqueName` | P36: `sanitizeFileName` output is non-empty, idempotent, keeps the extension, is ≤ 255 UTF-8 bytes, and is valid on Windows, macOS and Linux (no `<>:"/\\\|?*` or control characters, no trailing dot or space, no reserved names like `CON` or `NUL`). P37: `uniqueName(name, existing)` is never in `existing`, comparing case-insensitively after NFC, and is deterministic. P38: `classifyFile` never throws, is deterministic, and recognises HEIC by its signature (`ftypheic`, `ftypheix`, `ftypmif1`, `ftypmsf1`) even when the extension is wrong. |
| `paths` | `toRelPath`, category inference from top-level folder | P10: output never contains `..`, a leading `/` or a backslash. P11: inference is deterministic, and unknown folders map to `uncategorised`. |
| `dates` | `deriveDates`, `statusOf(date, today, leadDays)`, `upcoming(…)`, sorting | P12 **Monotonic**: as `today` advances, status only moves along upcoming → due-soon → overdue (`done` is fixed). P13: sort is total and stable, with ties broken by ID. P14: ISO date arithmetic matches a reference implementation over the years 1900–2100, including 29 Feb. |
| `recurrence` | `nextOccurrence(date, rule, today)` | P15: the result is ≥ today and is congruent with the rule. P16: month-end clamping (31 Jan + 1 month = 28 or 29 Feb) never skips a period. |
| `ics` | `toIcs(dates, opts) → string` | P17: every line is ≤ 75 octets after folding, and CRLF endings are used. P18: text escaping round-trips through a minimal test parser. P19: UIDs are stable across exports. P20: with `discreet: true`, no member name or document title appears in the output. |
| `search` | `filterDocuments(docs, query, filters)` | P21: the result is a subset of the input, and an empty query with no filters returns everything. |
| `templates` | `AppConfig` type plus validation | P22: every built-in template validates, and every category in the folder skeleton exists in the category list. P23: `parseVault` rejects any document or date whose `memberIds` point to a missing member, and the category picker for a member only offers categories allowed for that member's type. |

## 5a. The foundation contract (what Skeleton Crew judges look at)

The **submission is the template**. OpenImmi and Glovebox are evidence that it works. The boundary must be visible in the code, the README and the video.

| Layer | Lives in | OpenImmi adds | Glovebox adds |
|---|---|---|---|
| Vault data model, migrations, reconcile, dates, recurrence, ICS, search | `skeleton-key/core` | — | — |
| Storage adapters, permissions, backups, conflict detection | `skeleton-key/storage`, `platform` | — | — |
| UI shell: onboarding, dashboard, library, timeline, members, settings, privacy panel | `skeleton-key/ui` | — | — |
| i18n engine + generic strings (en, uk) | `skeleton-key/i18n` | domain strings | domain strings |
| Optional **news module**: pure normalise, filter and merge, `createNewsWorker()` | `skeleton-key/news` | GOV.UK sources config | not enabled (`news: null`) |
| Domain | `apps/*/src/config.ts` | person and pet member types, immigration categories, pet travel date kinds, folder template | vehicle and property member types, MOT, insurance, tax and service kinds, annual recurrence |
| Look | `apps/*/src/theme.css` | calm, document-like theme | its own theme |
| Demo | `apps/*/public/demo-vault/` | a family of three and a dog, including one two-page HEIC document (passport front and back) and one scanned PDF | a car and a flat |

**D-13: Domain-free foundation.** `packages/skeleton-key` contains **no domain vocabulary**. A test (`foundation.test.ts`) fails if the kit source contains any word from a denylist: `passport`, `visa`, `immigration`, `pet`, `rabies`, `vehicle`, `MOT`, `boiler` and so on. Domain words appear only in app configs and locale files.

**D-14: One-way dependency.** Apps import only from `@skeleton-key/*` public entry points (`core`, `storage`, `ui`, `news`). The kit never imports from apps, and apps never import from each other. This is enforced with ESLint `no-restricted-imports` and checked by a hook.

**D-15: An app is a config.** The kit exposes three entry points: `defineApp(config)` (validates the AppConfig at build time and in tests), `<SkeletonKeyApp config={…} />` (the whole UI), and `createNewsWorker(sources)` (an optional Worker handler). An app's `main.tsx` is under 20 lines.

**D-16: Prove it in the repo.**
- `templates/starter/` is a minimal third app: one member type, two categories, no theme. `pnpm create-app <name>` copies it to `apps/<name>`. The README walkthrough "Build your own app in 10 minutes" uses it.
- A script `pnpm foundation:stats` prints the line count of the kit versus each app. The README shows the result, for example "Skeleton Key: 4,800 lines · OpenImmi: 420 · Glovebox: 260", with the real numbers measured at submission.
- `docs/foundation.md` documents the public API, the AppConfig reference and the extension points.

## 6. AppConfig: the Skeleton Crew seam

**D-10:** Both apps are a thin `main.tsx`, an `AppConfig` and a theme. Everything else comes from `skeleton-key`.

```ts
interface AppConfig {
  id: 'openimmi' | 'glovebox' | string;
  name: string;
  locales: Record<LocaleCode, Messages>;        // app-specific strings merged over the kit's strings
  memberTypes: {                                // OpenImmi: person, pet. Glovebox: vehicle, property
    id: string; label: MessageKey; plural: MessageKey; icon: string;
    fields: FieldDef[];                         // e.g. species and microchip for pet, registration for vehicle
  }[];
  categories: { id: string; label: MessageKey; folderAliases: string[]; uploadFolder?: string; icon: string; memberTypes?: string[] }[]; // memberTypes limits where a category is offered. uploadFolder defaults to folderAliases[0] (D-22)
  dateKinds: { id: string; label: MessageKey; defaultLeadDays: number; recurringByDefault?: boolean; memberTypes?: string[] }[];
  documentFields: FieldDef[];                   // extra document fields, e.g. document number
  dataDir: `_${string}`;                         // D-20: '_openimmi' | '_glovebox'
  news: { defaultCountry: string; sources: string } | null;  // §6a
  folderTemplates: { id: string; label: MessageKey; folders: string[]; disclaimer?: MessageKey; officialLink?: string }[];
  theme: ThemeTokens;                           // CSS variables
  demoVault: string;                            // path under public/
}
```

**OpenImmi** has two member types. `person` covers identity, visas and permits, applications, correspondence and evidence. `pet` covers travel and residence papers only. The categories and date kinds are in `planning/research/pet-travel-gb.md`, checked against GOV.UK on 30 Nov 2026. Date kinds carry a quoted GOV.UK rule and a source link (`DateKind.officialNote`, `officialLink`), and never compute eligibility. OpenImmi's AppConfig also has `news: { defaultCountry: 'GB', sources: 'config/news-sources.json' }`; Glovebox has `news: null`.

**Glovebox** is the second app, from a clearly different area. Its member types are `vehicle` (registration, make and model) and `property` (address label). Categories are MOT, insurance, road tax, servicing, warranties, boiler and gas safety, and tenancy or mortgage papers. Most of its date kinds are **recurring annually** by default. It has its own theme and a demo vault with a car and a flat. Apart from config, it adds no code.

The "Skeleton Key" template name is the only Halloween nod. OpenImmi stays calm and serious, because the subject matters to real families.

## 6a. News module (in the kit, enabled by OpenImmi)

The pure functions live in `packages/skeleton-key/src/news/`. The Worker handler comes from `createNewsWorker(sources)`. `apps/openimmi/worker/index.ts` is just `export default createNewsWorker(sources)`. Any app can enable news with its own source config.

**D-11: News is the only server code, and it is public and user-agnostic.**
- `scheduled()` (hourly) reads `config/news-sources.json` and fetches each source politely: Atom feeds hourly, Content API watched pages once a day, at most 1 request per second (GOV.UK's limit is 10 per second), with a generic User-Agent naming the project repo. It then normalises, filters, de-duplicates and writes `news:<COUNTRY>` to KV as `{ updatedAt, items[], sources[] }`. If a fetch fails, the last good data is kept.
- `GET /api/news?country=GB` returns the KV JSON with `Cache-Control: public, max-age=900`. An unknown country returns `{ items: [], configured: false }`. The response depends only on the country code.
- `GET /api/where` returns `{ suggestedCountry }` from `request.cf.country`, with `Cache-Control: no-store`. It is called **only** when the user has never chosen a country. Nothing is logged or stored. The privacy panel explains this, and Settings has "Don't suggest my country" (D-12).
- Items are `{ id, title, url, publishedAt, source, kind: 'news' | 'page-updated', summary }`. `summary` is **plain text**: the HTML is stripped on the server, the UI renders text only and never uses `dangerouslySetInnerHTML`, and URLs must match the source's allowlisted host (`www.gov.uk`).

**D-12: Choosing the country.** Explicit user choice, then the `/api/where` suggestion (which the user confirms or changes in the banner), then the AppConfig `news.defaultCountry`. The choice is stored in IndexedDB preferences, and in vault settings when a vault is open. The CSP still says `connect-src 'self'`: the browser never contacts GOV.UK directly. Headlines are plain links with `rel="noopener noreferrer"`.

```jsonc
// apps/openimmi/config/news-sources.json
{
  "GB": {
    "label": "United Kingdom",
    "attribution": "Contains public sector information licensed under the Open Government Licence v3.0",  // verify wording before launch
    "feeds": [
      { "id": "ukvi-news", "url": "https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=uk-visas-and-immigration" },
      { "id": "ukvi-activity", "url": "https://www.gov.uk/government/organisations/uk-visas-and-immigration.atom",
        "include": ["visa", "immigration", "ukraine", "evisa", "settlement", "asylum", "citizenship", "immigration rules"],
        "exclude": ["register of licensed sponsors"] },
      { "id": "home-office-news", "url": "https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=home-office",
        "include": ["migration", "immigration", "visa", "asylum", "border", "ukraine"] }
    ],
    "watchedPages": ["/guidance/bringing-your-pet-to-the-uk-from-ukraine", "/bring-pet-to-great-britain"]  // add Ukraine scheme paths once confirmed
  }
}
```

The news functions are pure and tested with PBT:
- **P24:** `normalise(feedXml)` never throws on arbitrary input, and its output never contains `<` or `>` characters in `title` or `summary`.
- **P25:** `merge(old, new)` is idempotent, de-duplicates on canonical URL plus title, and sorts by `publishedAt` descending, with ties broken by ID.
- **P26:** `filter(items, rules)` returns a subset, and an item matching any `exclude` rule is never included.
- **P27:** every output URL's host is in the source allowlist.

## 7. UI

- **Stack:** React with TypeScript (strict), Vite, Tailwind CSS v4, Radix or shadcn primitives (accessible dialogs, menus and comboboxes), React Router (hash routes are fine), and a tiny custom i18n layer with typed keys. No i18n framework is needed.
- **Screens:** Welcome/Onboarding (capability check, privacy summary, "Open folder", "Try demo") → Dashboard → Library (tree, list and detail panel with preview) → Timeline → Members (people and pets) → Settings (language, news country, lead times, discreet titles, export and import, forget folder) → Privacy panel. The **public welcome page** works without a vault and shows the news panel, the privacy promise, "Open folder" and "Try demo".
- **Preview pipeline (D-24),** in `skeleton-key/ui/preview`. It is chosen by `classifyFile`, and pages through all of a document's files.
  - PDFs use `<iframe src=blobURL>` (the browser's built-in viewer, so no pdf.js, which also handles password prompts). Images use `<img>`, and browsers apply EXIF orientation by default. Text uses `<pre>` with the first 1 MB only. Everything else shows an icon, the file details and "Open / save a copy".
  - **HEIC:** first check whether the browser decodes HEIC natively (Safari) by test-decoding a tiny bundled HEIC sample once. If it doesn't, lazy-load a **self-hosted WebAssembly build of libheif** in a Web Worker. Decode to a JPEG or PNG blob in memory, downscaled to at most 2560 px. Cache up to 20 previews per session (LRU) and never write them to disk. Show a spinner while decoding, because a 12 MP photo takes a second or two.
  - The decoder is about 1–2 MB and is loaded only when the first HEIC preview is needed. The PWA caches it for offline use.
  - **Licence:** libheif is LGPL-3.0. Ship the decoder as a separate, unmodified, replaceable file with its licence notice in `THIRD_PARTY_LICENSES.md`. Kiro must confirm the exact package (for example `libheif-js`), its licence and its version before adding it.
  - Blob URLs are revoked when the preview closes.
- **Add documents (D-22):** a drop zone covering the whole Library, plus an "Add documents" button (`<input type=file multiple>`). A dialog then collects member, category, title and "one document / separate documents". It appears only when `capabilities.addFiles` is true; otherwise an explanation is shown.
- **Accessibility:** keyboard navigable, visible focus, WCAG AA contrast in both themes, and status shown as text and icon as well as colour.
- **Sensitive display:** document numbers are masked (`FX••••56`) with click to reveal. File names are never written to the console, and errors are logged as codes only.

## 8. Repo layout

```
skeleton-key/                  (public GitHub repo, MIT LICENSE. The repo name is the template; see the note below)
├─ .kiro/                      steering, specs, hooks. Generated by Kiro and committed, never ignored
├─ planning/                  input for Kiro, drafted with Claude, frozen after the first commit: README, brief, architecture, concept, research
├─ docs/                      Kiro-written: foundation.md, privacy.md, testing/, kiro-usage-log.md
├─ packages/skeleton-key/      THE FOUNDATION: src/{core,storage,platform,ui,i18n,news}, foundation.test.ts
├─ apps/openimmi/              src/{main.tsx,config.ts,theme.css,locales/{en,uk}.json}, public/{_headers,demo-vault/}, worker/index.ts, config/news-sources.json, wrangler.jsonc
├─ apps/glovebox/              same shape, no worker. This is the Skeleton Crew "second app folder"
├─ templates/starter/          minimal app copied by `pnpm create-app <name>`
├─ scripts/                    create-app.ts, foundation-stats.ts
├─ e2e/                        Playwright smoke tests against the demo vault (stretch)
├─ pnpm-workspace.yaml · package.json · tsconfig.base.json
└─ README.md                   leads with Skeleton Key (what's in the foundation, the stats, "build your own app"), then the OpenImmi and Glovebox sections with live URLs
```

**D-17: Each app can be extracted.** Everything an app needs lives inside its own `apps/<name>/` folder: config, theme, locales, demo vault, worker, `wrangler.jsonc` and deploy scripts. The root holds only workspace tooling. Apps depend on the kit through `"@skeleton-key/kit": "workspace:*"`, so after the hackathon an app can move to its own repo (with `git filter-repo`) and switch to a published npm version with no code changes.

**Repo name:** the repo is `skeleton-key`, which tells judges at a glance that the template is the entry. OpenImmi stays the flagship app and the pitch. The other option is to name the repo `openimmi` and keep the README structure the same. Either works, as long as the README opens with the foundation.

**Commands** (for Kiro's `tech.md` steering): `pnpm i`, `pnpm dev --filter openimmi`, `pnpm test` (Vitest with fast-check), `pnpm test -- -t "<name>"` for a single test, `pnpm build`, `pnpm --filter openimmi deploy` (`wrangler deploy`).

## 9. Threat model (summary for `docs/privacy.md`)

| Threat | Mitigation in MVP | Deferred |
|---|---|---|
| Server or host reads documents | Never transmitted (D-1). CSP `connect-src 'self'` | — |
| News service learns who reads what | The service has no user data. Responses depend only on the country, and are cached and identical for everyone. `/api/where` is used only until the user chooses, and is never logged. Worker observability is off | — |
| Malicious markup in feed content | Summaries become plain text on the server. The UI renders text only. URL host allowlist (P24, P27) | — |
| Malicious or malformed user files (for example a crafted HEIC) | Decoded in a Web Worker inside the WebAssembly sandbox, never executed. PDFs are rendered by the browser's own viewer | Keep the decoder updated |
| The app damaging the user's files | The kit has no delete or overwrite API for user files. `addFile` is create-only (D-22, P39) | — |
| Third-party script exfiltration | No third-party scripts, fonts or CDNs. CSP `script-src 'self'`. Dependencies reviewed by hook | SRI and reproducible builds |
| Supply-chain compromise of our static bundle | Open source, CI builds from a tagged commit | Signed releases |
| Someone else with access to the device or drive account | Documented: rely on OS disk encryption and account 2FA | Optional passphrase encryption of `vault.json` |
| Calendar provider sees deadlines | Discreet titles on by default | — |
| Silent data loss from sync conflicts | Conflict detection (D-5) and rolling backups | Three-way merge |
| Permission confusion | Explicit re-grant button, privacy panel, "Forget folder" | — |

## 10. Spec breakdown for Kiro (one spec per feature, in this order)

1. **`skeleton-key-core`**: §4 (including D-23 multi-file documents), §5 (P1–P23, P35–P38: documents and files modules) and D-13/D-14 (the domain-free and import-boundary checks start here). Pure TS and PBT. No UI. *Largest test value, cheapest credits.*
2. **`vault-storage`**: §3 (D-5, D-18 to D-22): the adapter contract including create-only `addFile`, `addDocuments`, the three adapters, scanning rules, backups and conflicts, capability detection, the handle store, the permission state machine and VaultSession. Includes P28–P34, P39 and P40 with FakeDirectoryHandle and the conformance suite, plus the manual browser checklist.
3. **`openimmi-app`**: §6 (OpenImmi config with person and pet member types), §7 UI including the preview pipeline with the HEIC decoder (D-24) and the add-documents flow, i18n en/uk, the privacy panel with network monitor, PWA, `_headers`, Cloudflare deploy, demo vault.
4. **`news-feed`**: §6a, built as a kit module (`skeleton-key/news`) and enabled by OpenImmi. Pure normalise, filter and merge with PBT (P24–P27), the Worker cron and KV, `/api/news` and `/api/where`, the welcome-page and dashboard panels, country picker, and privacy panel text. Use a recorded Atom fixture in tests, never live GOV.UK.
5. **`glovebox-app-and-starter`**: the second AppConfig (vehicles and property), theme, demo vault and deploy, plus `templates/starter`, `pnpm create-app`, `pnpm foundation:stats`, `docs/foundation.md` and the README foundation section (D-16).
6. *(stretch)* origin-country (UA) news sources, PDF thumbnails (self-hosted pdf.js), `npx` local runner, Playwright e2e.
