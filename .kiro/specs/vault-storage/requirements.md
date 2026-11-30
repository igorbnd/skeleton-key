# Requirements Document

## Introduction

`vault-storage` is the second spec of Skeleton Key. It connects the pure core (spec 1) to the user's folder. It covers `packages/skeleton-key/src/storage` and `packages/skeleton-key/src/platform`, and exposes them as `@skeleton-key/kit/storage` and `@skeleton-key/kit/platform`. It provides:

- the `VaultAdapter` contract and three adapters (File System Access, file input, memory);
- scanning rules shared by all adapters;
- the save algorithm: hash-confirmed conflict detection, backup before write, no write when the backup fails, conflict copies;
- create-only `addFile` and `session.addDocuments`;
- capability detection, the IndexedDB handle store and the permission reducer;
- `VaultSession`, where core and storage meet;
- `FakeDirectoryHandle`, the adapter conformance suite, a dev-only storage playground page, and the manual browser checklist `docs/testing/storage-manual.md`.

UI screens, the preview pipeline, the demo vault content, and the news module are out of scope (specs 3a, 3b and 4). Planning sources: `planning/architecture.md` §3 (D-5, D-6, D-13, D-18 to D-22) and `planning/brief.md` §4.1, §4.2, §4.4b, §4.9. Planning-pass decisions are in `docs/kiro-usage-log.md` under "Kiro planning pass: vault-storage" (items 1 to 11, cited below as PP-n). Properties P28 to P34, P39 and P40 each appear in at least one acceptance criterion, marked in brackets. Tests are named `storage-P<n> <module>: <property>`, following the `core-P<n>` convention, and use fast-check `asyncModelRun` for the stateful ones.

Result and error-code convention (D-18): every expected failure returns `{ ok: false; error: <code> }` and never throws. Codes are upper snake case strings and never carry a path, file name, title or any vault value. Browser exceptions are mapped to codes at the adapter edge. The adapter `StorageError` codes are `UNSUPPORTED`, `ABORTED`, `BLOCKED_FOLDER`, `PERMISSION_PROMPT_NEEDED`, `PERMISSION_DENIED`, `NOT_FOUND`, `CONFLICT`, `BACKUP_FAILED`, `WRITE_FAILED`, `QUOTA_EXCEEDED`, `FOLDER_TOO_LARGE` and `ALREADY_EXISTS`. The session adds `WRONG_APP`, `INVALID_VAULT` (wrapping a core `VaultError` code), `NO_CATEGORY`, `NO_FILES` and `SESSION_CLOSED`.

## Glossary

- **Storage_Module**: The code under `packages/skeleton-key/src/storage`, exported as `@skeleton-key/kit/storage`.
- **Platform_Module**: The code under `packages/skeleton-key/src/platform`, exported as `@skeleton-key/kit/platform`.
- **Core_Library**: The pure module `@skeleton-key/kit/core` from spec 1 (`parseVault`, `serializeVault`, `migrate`, `reconcile`, `toRelPath`, `sanitizeFileName`, `uniqueName`, `Result`).
- **VaultAdapter**: The interface in architecture §3.1 with `kind`, `capabilities`, `displayName`, `listFiles`, `readFile`, `readVault`, `writeVault`, `writeConflictCopy`, `createFolders` and `addFile`.
- **FsAccessAdapter**: The VaultAdapter over a `FileSystemDirectoryHandle` (Chromium desktop, read-write).
- **FileInputAdapter**: The VaultAdapter over a snapshot of files from `<input type=file webkitdirectory>` (read-only, saves by download).
- **MemoryAdapter**: The VaultAdapter that keeps all files in memory, for the demo vault and for tests.
- **Adapter_Capabilities**: `{ write: 'direct' | 'download' | 'memory'; createFolders; addFiles; backups; reconnect }`.
- **RelPath**: The branded path type from Core_Library (D-6). Every path in this spec is a RelPath built by `toRelPath`.
- **Data_Dir**: The folder name `AppConfig.dataDir` (D-20). It holds `vault.json`, `backups/` and `conflicts/`.
- **FileEntry**: `{ path; name; size; lastModified; type }`.
- **FileVersion**: `{ lastModified; size; sha256 }` describing a `vault.json` as last loaded or saved. `sha256` is lower-case hex.
- **WriteOutcome**: `{ kind: 'written'; version } | { kind: 'downloaded' } | { kind: 'in-memory'; version }`.
- **Hasher**: The injectable function `sha256(bytes) => Promise<string>`. The default uses SubtleCrypto (PP-1).
- **Junk_File**: A file the scanner skips: a dotfile, `*.crswap`, `Thumbs.db`, `desktop.ini`, `.DS_Store`, `*.gdoc`, `*.gsheet`, or a name starting with `~$`.
- **Backup_Name**: `vault-YYYYMMDDTHHMMSSZ.json`, or `vault-YYYYMMDDTHHMMSSZ-<n>.json` with `n` from 2 when the same second is already taken (PP-3). Names contain no colon.
- **Manifest**: The JSON file `manifest.json` in a demo vault folder listing the files to fetch same-origin.
- **FakeDirectoryHandle**: An in-memory implementation of the subset of `FileSystemDirectoryHandle` used by FsAccessAdapter, with permission states, swap-then-commit `createWritable`, and injectable failures (PP-8).
- **Conformance_Suite**: One test suite run against all three adapters.
- **Capability_Report**: `{ fsAccess; directoryInput; secureContext; inCrossOriginFrame; persistentStorage }`, produced by `detectCapabilities`.
- **Handle_Store**: The IndexedDB database `skeleton-key`, with store `handles` (keyed by app id) and a separate preferences store.
- **Permission_Reducer**: The pure function `(state, event) => { state, effects }` implementing D-21 (PP-7).
- **Permission_State**: One of `idle`, `picking`, `remembered`, `needs-permission`, `open`, `denied`, `forgotten`.
- **User_Gesture**: An event flagged `userGesture: true` by the caller, which the caller sets only from inside a click, key or drop handler.
- **VaultSession**: The object returned by `openSession`, with `vault`, `report`, `capabilities`, `save`, `reload`, `resolveConflict`, `readFile` and `addDocuments`.
- **Session_Context**: `{ today; now; nextId }` supplied by the caller (PP-2). Neither the Storage_Module nor the Platform_Module reads a clock or generates ids by itself.
- **Save_Queue**: The FIFO queue that makes a VaultSession run one `save` at a time.
- **Storage_Playground**: A dev-only page that exercises the adapters and a session in a real browser.
- **Manual_Checklist**: `docs/testing/storage-manual.md`.

## Requirements

### Requirement 1: Module layout and boundaries

**User Story:** As a kit maintainer, I want storage and platform code in separate, domain-free modules with clear entry points, so that apps and the UI depend on a stable surface.

#### Acceptance Criteria

1. THE Storage_Module SHALL expose its public API only through `packages/skeleton-key/src/storage/index.ts` as `@skeleton-key/kit/storage`.
2. THE Platform_Module SHALL expose its public API only through `packages/skeleton-key/src/platform/index.ts` as `@skeleton-key/kit/platform`.
3. THE Storage_Module and THE Platform_Module SHALL import Core_Library only through `@skeleton-key/kit/core` or its `src/core/index.ts`, and SHALL import each other only through `index.ts` files.
4. THE Storage_Module and THE Platform_Module SHALL contain no word from `foundation.denylist.json` and no hard-coded app name or data folder name (D-13, D-20).
5. THE Storage_Module SHALL NOT call `Date.now()` or `new Date()` without arguments, SHALL NOT use `Math.random`, and SHALL obtain the time and identifiers only from the Session_Context.
6. THE Storage_Module and THE Platform_Module SHALL make no network request, except that `MemoryAdapter.fromManifest` calls an injected `fetch` function for same-origin URLs.
7. WHEN `foundation.test.ts` runs, THE Foundation_Guard SHALL pass for the new modules with no denylist word and no import that breaks D-14.
8. THE Storage_Module SHALL write no file name, path, title or vault value to the console, and SHALL log nothing except error codes.

### Requirement 2: Adapter contract and capabilities

**User Story:** As a UI developer, I want one adapter interface with declared capabilities, so that screens branch on what an adapter can do, not on its kind.

#### Acceptance Criteria

1. THE VaultAdapter SHALL provide `listFiles`, `readFile`, `readVault`, `writeVault`, `writeConflictCopy`, `createFolders` and `addFile`, each returning a `Promise<Result<…, StorageError>>`.
2. THE VaultAdapter SHALL expose `displayName` as the selected folder's own name only, with no path separator.
3. THE FsAccessAdapter SHALL declare capabilities `{ write: 'direct', createFolders: true, addFiles: true, backups: true, reconnect: true }`.
4. THE FileInputAdapter SHALL declare capabilities `{ write: 'download', createFolders: false, addFiles: false, backups: false, reconnect: false }`.
5. THE MemoryAdapter SHALL declare capabilities `{ write: 'memory', createFolders: true, addFiles: true, backups: true, reconnect: false }`.
6. IF `createFolders` is called on an adapter whose `capabilities.createFolders` is false, THEN THE VaultAdapter SHALL return `UNSUPPORTED`.
7. IF `addFile` is called on an adapter whose `capabilities.addFiles` is false, THEN THE VaultAdapter SHALL return `UNSUPPORTED`.
8. THE VaultAdapter SHALL return a Result for every expected failure and SHALL throw only for programmer errors (D-18).
9. THE Storage_Module SHALL provide a function that maps each StorageError code to a stable i18n message key, and SHALL put no path, file name or value in the error.
10. THE Storage_Module SHALL NOT export any function that deletes, truncates, renames or overwrites a user file (a file outside Data_Dir).

### Requirement 3: Scanning rules

**User Story:** As a user, I want the app to see my documents and ignore junk and its own data, so that the library lists real files only.

#### Acceptance Criteria

1. WHEN `listFiles` runs, THE VaultAdapter SHALL walk the folder recursively and return one FileEntry per file, sorted by `path` in code-point order.
2. WHEN `listFiles` runs, THE VaultAdapter SHALL omit every file inside the Data_Dir folder, every Junk_File, and every file inside a folder whose name is a dotfile name. [P32]
3. WHEN `listFiles` runs, THE VaultAdapter SHALL build every `path` with `toRelPath`, so that NFD names from macOS appear as NFC. [P32]
4. WHEN two files normalise to the same RelPath, THE VaultAdapter SHALL return the path once and SHALL keep the entry with the greater `lastModified`, breaking ties by the smaller `size`. [P32]
5. IF a file name cannot form a valid RelPath, THEN THE VaultAdapter SHALL skip that file and SHALL NOT return an error for the rest of the listing.
6. WHERE `opts.maxFiles` is omitted, THE VaultAdapter SHALL use 5,000 as the limit.
7. IF the number of listable files exceeds `maxFiles`, THEN THE VaultAdapter SHALL return `FOLDER_TOO_LARGE` and no partial list. [P32]
8. WHEN `listFiles` reads file metadata, THE FsAccessAdapter SHALL run at most 8 metadata reads at a time.
9. WHEN the same seeded folder is listed through the FsAccessAdapter over a FakeDirectoryHandle, the FileInputAdapter and the MemoryAdapter, THE three adapters SHALL return equal `listFiles` results. [P28]
10. THE Storage_Module SHALL apply the scanning rules from one shared pure function, so that every adapter uses the same exclusion logic. [P28]

### Requirement 4: MemoryAdapter and demo manifest

**User Story:** As a judge or tester, I want a vault that lives in memory, so that I can try the app in any browser and tests run without a browser.

#### Acceptance Criteria

1. THE MemoryAdapter SHALL be constructible from an object mapping RelPath to bytes, `lastModified` and MIME type.
2. WHEN `MemoryAdapter.fromManifest(url, fetchFn, opts)` is called, THE MemoryAdapter SHALL fetch the Manifest and each listed file through the injected `fetchFn`, and SHALL accept only URLs that resolve to the same origin as `url`.
3. IF a Manifest URL, or a file URL listed in it, resolves to another origin, THEN `MemoryAdapter.fromManifest` SHALL return `UNSUPPORTED`.
4. IF the Manifest request fails or the response is not valid JSON of the Manifest shape, THEN `MemoryAdapter.fromManifest` SHALL return `NOT_FOUND`.
5. THE MemoryAdapter SHALL expose `simulateExternalEdit(text)` that replaces the vault file content with a new `lastModified` and a new hash.
6. THE MemoryAdapter SHALL expose `simulateTouch()` that changes the vault file's `lastModified` without changing its bytes.
7. THE MemoryAdapter SHALL expose `simulateFailure(op, code)` that makes the named operation return that StorageError code once, where `op` is one of `backup`, `write`, `addFile`, `createFolders`, `listFiles` and `readFile`.
8. WHEN `writeVault` succeeds, THE MemoryAdapter SHALL return `{ kind: 'in-memory', version }`.
9. THE MemoryAdapter SHALL persist nothing outside memory.

### Requirement 5: FsAccessAdapter

**User Story:** As a Chromium user, I want to pick a folder and have the app read and write it safely, so that my files stay where they are.

#### Acceptance Criteria

1. WHEN `FsAccessAdapter.pick(appId, deps)` is called from a User_Gesture, THE FsAccessAdapter SHALL call `showDirectoryPicker({ id: appId, mode: 'readwrite' })`.
2. IF the user cancels the picker, THEN `FsAccessAdapter.pick` SHALL return `ABORTED`.
3. IF the browser refuses the chosen folder (a system folder or a home folder), THEN `FsAccessAdapter.pick` SHALL return `BLOCKED_FOLDER`.
4. IF `showDirectoryPicker` is missing from the environment, THEN `FsAccessAdapter.pick` SHALL return `UNSUPPORTED`.
5. WHEN `FsAccessAdapter.fromHandle(handle)` is called, THE FsAccessAdapter SHALL use the given handle and SHALL NOT call `showDirectoryPicker` or `requestPermission`.
6. IF a handle operation fails with a `NotAllowedError`, THEN THE FsAccessAdapter SHALL return `PERMISSION_PROMPT_NEEDED` when the permission state is `prompt` and `PERMISSION_DENIED` when the state is `denied`.
7. IF a handle operation fails with a `NotFoundError`, THEN THE FsAccessAdapter SHALL return `NOT_FOUND`.
8. IF a handle operation fails with a `QuotaExceededError`, THEN THE FsAccessAdapter SHALL return `QUOTA_EXCEEDED`.
9. IF any other write operation throws, THEN THE FsAccessAdapter SHALL return `WRITE_FAILED`.
10. WHEN the FsAccessAdapter writes a file, THE FsAccessAdapter SHALL write through `createWritable()` and `close()`, so that the original is replaced only when `close()` succeeds.
11. WHEN `createFolders(paths)` is called, THE FsAccessAdapter SHALL create each missing folder, including parents, and SHALL leave existing folders and their content unchanged.
12. THE FsAccessAdapter SHALL read `readFile` as a `Blob` through `getFile()` and SHALL NOT copy the file into any store.

### Requirement 6: FileInputAdapter

**User Story:** As a Firefox or Safari user, I want a read-only way to open my folder, so that I can still see my documents and keep my metadata by downloading `vault.json`.

#### Acceptance Criteria

1. WHEN `FileInputAdapter.fromFileList(files, deps)` is called, THE FileInputAdapter SHALL strip the first segment of each `webkitRelativePath` (the selected folder's name) and SHALL use that segment as `displayName`.
2. THE FileInputAdapter SHALL hold a snapshot of the folder taken at creation and SHALL NOT observe later changes on disk.
3. WHEN `writeVault` is called, THE FileInputAdapter SHALL hand the text to an injected `download(name, text)` function and SHALL return `{ kind: 'downloaded' }`.
4. WHEN `writeVault` returns `{ kind: 'downloaded' }`, THE FileInputAdapter SHALL leave `readVault` unchanged, so that the in-memory vault stays the source of truth until reload (PP-6).
5. THE FileInputAdapter SHALL perform no backup and no conflict check on `writeVault`.
6. WHEN `writeConflictCopy` is called, THE FileInputAdapter SHALL return `UNSUPPORTED`.
7. IF the file list is empty, THEN `FileInputAdapter.fromFileList` SHALL return `NOT_FOUND`.

### Requirement 7: Saving, backups and conflict detection

**User Story:** As a user, I want every save to keep my previous version and refuse to overwrite changes made elsewhere, so that I never lose work.

#### Acceptance Criteria

1. WHEN `writeVault(text, expected)` is called on a direct-write adapter, THE VaultAdapter SHALL read the current `<Data_Dir>/vault.json` first.
2. IF `vault.json` is missing and `expected` is not null, THEN `writeVault` SHALL return `CONFLICT` and SHALL write nothing.
3. IF `vault.json` is missing and `expected` is null, THEN `writeVault` SHALL write the file without a backup and SHALL return the new FileVersion.
4. IF `vault.json` exists and `expected` is null, THEN `writeVault` SHALL return `CONFLICT` and SHALL write nothing.
5. WHEN `vault.json` exists and `expected` is not null, THE VaultAdapter SHALL compare the SHA-256 of the bytes on disk with `expected.sha256`, regardless of whether `lastModified` and `size` match (D-5, PP-5).
6. IF the SHA-256 of the bytes on disk equals `expected.sha256`, THEN THE VaultAdapter SHALL proceed with the save, including when `lastModified` or `size` differ. [P31]
7. IF the SHA-256 of the bytes on disk differs from `expected.sha256`, THEN `writeVault` SHALL return `CONFLICT` and SHALL write nothing, including when `lastModified` and `size` equal the expected values. [P31]
8. WHEN the conflict check passes and `vault.json` exists, THE VaultAdapter SHALL copy the current `vault.json` to `<Data_Dir>/backups/<Backup_Name>` before writing the new text. [P30]
9. WHEN a backup is written, THE VaultAdapter SHALL derive the Backup_Name from an injected `now` function supplied to the adapter at construction, in UTC, with no colon, and SHALL append `-<n>` for `n` from 2 when the name already exists (PP-3). [P30]
10. WHEN more than 10 backups exist after a backup is written, THE VaultAdapter SHALL delete the oldest backups, ordered by Backup_Name, until 10 remain. [P30]
11. THE VaultAdapter SHALL keep backup names in an order where the lexicographic order of Backup_Names equals chronological order, including the `-<n>` suffix for same-second saves. [P30]
12. IF the backup copy fails, THEN `writeVault` SHALL return `BACKUP_FAILED` and SHALL leave `vault.json` unchanged. [P34]
13. IF writing the new text fails, THEN `writeVault` SHALL return `WRITE_FAILED`, or `QUOTA_EXCEEDED` when the cause is a full disk, and SHALL leave `vault.json` with its previous content. [P34]
14. WHEN `writeVault` succeeds, THE VaultAdapter SHALL return `{ kind: 'written', version }` where `version` is computed from the bytes just written and the file's new `lastModified` and `size`.
15. WHEN a save follows a first save, THE newest backup SHALL equal the `vault.json` content from before that save. [P30]
16. THE VaultAdapter SHALL compute hashes only through the injected Hasher, so that tests can use a deterministic stub (PP-1).
17. WHEN `writeConflictCopy(text)` is called on a direct-write adapter, THE VaultAdapter SHALL write `<Data_Dir>/conflicts/vault-<timestamp>.json` using the Backup_Name timestamp format, SHALL never overwrite an existing conflict copy, and SHALL return its RelPath.
18. IF writing a conflict copy fails, THEN `writeConflictCopy` SHALL return `WRITE_FAILED`, or `QUOTA_EXCEEDED` when the cause is a full disk.
19. WHEN any sequence of saves, external edits, touch-only edits and reloads has run, THE last successfully saved text SHALL be the content of `vault.json`, or a file in `backups/`, or a file in `conflicts/`. [P29]
20. WHEN a save returns `BACKUP_FAILED`, `WRITE_FAILED` or `QUOTA_EXCEEDED`, THE VaultSession SHALL leave its stored `expected` FileVersion unchanged. [P34]
21. THE Storage_Module SHALL document in `docs/testing/storage-manual.md` that a race remains between the conflict check and the write, because the File System Access API has no locks.

### Requirement 8: Reading the vault file

**User Story:** As a user, I want an existing vault to open and a new folder to start empty, so that I can adopt any folder.

#### Acceptance Criteria

1. WHEN `readVault` is called and `<Data_Dir>/vault.json` exists, THE VaultAdapter SHALL return its text and a FileVersion computed through the Hasher.
2. WHEN `readVault` is called and `<Data_Dir>/vault.json` does not exist, THE VaultAdapter SHALL return `ok` with `null`.
3. IF `readVault` cannot read the file because of a permission failure, THEN THE VaultAdapter SHALL return `PERMISSION_PROMPT_NEEDED` or `PERMISSION_DENIED` as defined in Requirement 5.
4. THE VaultAdapter SHALL read the bytes of `vault.json` once per call and SHALL compute the hash over those same bytes.

### Requirement 9: Create-only file addition

**User Story:** As a user, I want files I add through the app copied into my folder without ever replacing anything, so that my existing documents stay untouched.

#### Acceptance Criteria

1. WHEN `addFile(path, data)` is called and nothing exists at `path`, THE VaultAdapter SHALL create the file with exactly the bytes of `data`, creating missing parent folders, and SHALL return its FileEntry. [P39]
2. IF anything (a file or a folder) exists at `path`, THEN `addFile` SHALL return `ALREADY_EXISTS` and SHALL leave the existing item's bytes and `lastModified` unchanged. [P39]
3. IF `path` lies inside Data_Dir, THEN `addFile` SHALL return `UNSUPPORTED` and SHALL write nothing.
4. IF `addFile` fails after it has created a partial file, THEN THE VaultAdapter SHALL return `WRITE_FAILED` (or `QUOTA_EXCEEDED`) and SHALL leave no file at `path`.
5. WHEN any sequence of `addFile` calls runs on an adapter with `addFiles`, THE VaultAdapter SHALL never change the bytes or `lastModified` of a file that existed before the sequence. [P39]
6. WHEN two `addFile` calls target the same path with a race, THE VaultAdapter SHALL let at most one succeed and SHALL return `ALREADY_EXISTS` for the other. [P39]

### Requirement 10: Capability detection

**User Story:** As a user opening the welcome screen, I want to know which mode my browser supports and why, so that I know what to expect.

#### Acceptance Criteria

1. WHEN `detectCapabilities(env)` is called, THE Platform_Module SHALL return a Capability_Report using feature detection on the injected `env` object only.
2. THE Platform_Module SHALL NOT read the user-agent string.
3. WHEN `env` has `showDirectoryPicker`, THE Platform_Module SHALL report `fsAccess: true`.
4. WHEN the `webkitdirectory` attribute is supported on an input element in `env`, THE Platform_Module SHALL report `directoryInput: true`.
5. THE Platform_Module SHALL report `secureContext`, `inCrossOriginFrame` and `persistentStorage` from `env.isSecureContext`, a cross-origin check on `env.top`, and `env.storage.persist`.
6. WHEN `detectCapabilities` is called with an empty `env`, THE Platform_Module SHALL return all fields false and SHALL NOT throw.
7. WHEN `inCrossOriginFrame` is true or `secureContext` is false, THE Platform_Module SHALL report `fsAccess: false`.
8. THE Platform_Module SHALL provide `chooseMode(report)` that returns `'read-write'`, `'read-only'` or `'demo-only'` and a reason code that maps to an i18n message key.

### Requirement 11: Handle store and preferences

**User Story:** As a returning user, I want the app to remember my folder, so that I only re-grant access instead of picking again.

#### Acceptance Criteria

1. THE Handle_Store SHALL use the IndexedDB database `skeleton-key` with the object store `handles` keyed by app id, and a separate store `preferences`.
2. WHEN `saveHandle(appId, { handle, displayName })` is called, THE Handle_Store SHALL store exactly `{ handle, displayName, lastOpenedAt }` where `lastOpenedAt` comes from the injected clock.
3. THE Handle_Store SHALL store no document, no vault metadata, no file name other than `displayName`, and no path.
4. WHEN `loadHandle(appId)` finds no entry, THE Handle_Store SHALL return `ok` with `null`.
5. WHEN `forget(appId)` is called, THE Handle_Store SHALL delete the handle entry and the preferences for that app id.
6. IF an IndexedDB operation fails, THEN THE Handle_Store SHALL return `WRITE_FAILED` for writes and `NOT_FOUND` for reads of a missing database, and SHALL NOT throw.
7. WHEN the first folder open succeeds, THE Platform_Module SHALL call `navigator.storage.persist()` once through the injected `env`, and SHALL ignore a `false` answer.
8. THE Handle_Store SHALL accept an injected IndexedDB factory, so that tests run against an in-memory implementation.

### Requirement 12: Permission state machine

**User Story:** As a returning user, I want the app to ask me to re-grant access only when I click, so that the browser never shows a surprise prompt.

#### Acceptance Criteria

1. THE Permission_Reducer SHALL be a pure function `(state, event) => { state, effects }` with no I/O.
2. WHEN the state is `idle` and event `pick` arrives with `userGesture: true`, THE Permission_Reducer SHALL move to `picking` and emit effect `showDirectoryPicker`. [P33]
3. WHEN the state is `picking` and event `picked` arrives, THE Permission_Reducer SHALL move to `open`.
4. WHEN the state is `picking` and event `pick-failed` arrives, THE Permission_Reducer SHALL move to `idle`.
5. WHEN the state is `idle` and event `handle-found` arrives, THE Permission_Reducer SHALL move to `remembered` and emit effect `queryPermission`.
6. WHEN the state is `remembered` and event `permission-queried` arrives with `granted`, THE Permission_Reducer SHALL move to `open`.
7. WHEN the state is `remembered` and event `permission-queried` arrives with `prompt` or `denied`, THE Permission_Reducer SHALL move to `needs-permission`.
8. WHEN the state is `needs-permission` and event `reconnect` arrives with `userGesture: true`, THE Permission_Reducer SHALL emit effect `requestPermission` and keep the state until the result arrives. [P33]
9. WHEN the state is `needs-permission` and event `permission-requested` arrives with `granted`, THE Permission_Reducer SHALL move to `open`.
10. WHEN the state is `needs-permission` and event `permission-requested` arrives with `denied`, THE Permission_Reducer SHALL move to `denied`.
11. WHEN the state is `open` and event `operation-failed` arrives with a code `PERMISSION_PROMPT_NEEDED` or `PERMISSION_DENIED`, THE Permission_Reducer SHALL move to `needs-permission`.
12. WHEN any event `forget` arrives in any state, THE Permission_Reducer SHALL move to `forgotten` and emit effect `clearStore`.
13. IF event `pick` or `reconnect` arrives without `userGesture: true`, THEN THE Permission_Reducer SHALL return the same state and no effects. [P33]
14. IF an event arrives that is not a transition listed in this requirement for the current state, THEN THE Permission_Reducer SHALL return the same state and no effects. [P33]
15. THE Permission_Reducer SHALL emit the effects `showDirectoryPicker` and `requestPermission` only in response to an event with `userGesture: true`. [P33]
16. THE Platform_Module SHALL expose `reconnect()` for a click handler and SHALL NOT call `requestPermission` or `showDirectoryPicker` on load, on a timer, or from any code path that has no User_Gesture flag. [P33]

### Requirement 13: Opening a VaultSession

**User Story:** As an app, I want one call that loads the vault, checks it belongs to this app, and reconciles it with the folder, so that the UI starts from consistent data.

#### Acceptance Criteria

1. WHEN `openSession(adapter, config, ctx)` is called, THE Storage_Module SHALL call `readVault`, then `parseVault` and `migrate`, then check `vault.app`, then `listFiles`, then `reconcile`, in that order.
2. WHEN `readVault` returns `null`, THE Storage_Module SHALL create an empty Vault from `config` (its `id`, a template from `config.folderTemplates`, `ctx.now` as `createdAt` and `ctx.nextId` for the vault id) and SHALL NOT write it until the first `save`.
3. IF `parseVault` or `migrate` fails, THEN `openSession` SHALL return `INVALID_VAULT` carrying the core error code, and SHALL NOT modify any file.
4. IF `vault.app` differs from `config.id`, THEN `openSession` SHALL return `WRONG_APP` and SHALL NOT modify any file.
5. IF `listFiles` fails, THEN `openSession` SHALL return that StorageError, including `FOLDER_TOO_LARGE`.
6. WHEN `listFiles` succeeds, THE Storage_Module SHALL pass `ctx.nextId` to `reconcile` and SHALL return the reconciled vault and report.
7. THE Storage_Module SHALL use `config.dataDir` for the Data_Dir and SHALL accept it only if it passes core `defineApp` validation.
8. WHEN `openSession` finishes, THE VaultSession SHALL hold the FileVersion returned by `readVault` as its `expected` version, or null when no file existed.
9. THE VaultSession SHALL expose `capabilities` equal to the adapter's capabilities.
10. WHEN reconcile changed the vault, THE VaultSession SHALL NOT save automatically, and SHALL leave the saving to an explicit `save` call.

### Requirement 14: Saving through the session

**User Story:** As a user making quick edits, I want saves to run one after another, so that two edits never race each other.

#### Acceptance Criteria

1. WHEN `session.save(next)` is called, THE VaultSession SHALL serialise `next` with `serializeVault` and SHALL call `writeVault(text, expected)` once.
2. THE VaultSession SHALL put every `save` call into the Save_Queue and SHALL start a save only after the previous one has finished, in call order.
3. WHEN `writeVault` returns `{ kind: 'written' | 'in-memory', version }`, THE VaultSession SHALL set `expected` to `version` and `vault` to `next`.
4. WHEN `writeVault` returns `{ kind: 'downloaded' }`, THE VaultSession SHALL set `vault` to `next` and SHALL leave `expected` unchanged.
5. IF `writeVault` returns a StorageError, THEN `save` SHALL return that code and SHALL leave `expected` unchanged. [P34]
6. IF an earlier save in the Save_Queue fails, THEN THE VaultSession SHALL still run the later queued saves, each with the `expected` valid at its start.
7. WHEN `save` returns `CONFLICT`, THE VaultSession SHALL keep the unsaved `next` in memory as `pendingVault` until `resolveConflict` runs.
8. WHEN `resolveConflict('reload')` is called, THE VaultSession SHALL discard `pendingVault`, re-read the vault, and reconcile it as in `reload`.
9. WHEN `resolveConflict('keep-copy')` is called, THE VaultSession SHALL write `pendingVault` through `writeConflictCopy`, and then reload. [P29]
10. IF `writeConflictCopy` fails, THEN `resolveConflict('keep-copy')` SHALL return that StorageError and SHALL keep `pendingVault` and the current `expected`.
11. IF `resolveConflict` is called when no conflict is pending, THEN THE VaultSession SHALL return `NOT_FOUND`.
12. WHEN `reload()` is called, THE VaultSession SHALL read the vault, check it as in `openSession`, list files, reconcile, and replace `vault`, `report` and `expected`.
13. IF `save` is called after `session.close()`, THEN THE VaultSession SHALL return `SESSION_CLOSED`.
14. WHEN any sequence of `save`, `simulateExternalEdit`, touch-only edits and `reload` commands runs on a MemoryAdapter, THE VaultSession SHALL return `CONFLICT` if and only if the vault file content on disk differs from the last content that the session loaded or saved. [P31]
15. THE VaultSession SHALL expose `readFile(path)` that returns the adapter's `readFile` result unchanged, and SHALL NOT cache file bytes.

### Requirement 15: Adding documents through the session

**User Story:** As a user in read-write mode, I want to drop files onto the app and have them copied into the right folder, so that my originals stay where they are and nothing is overwritten.

#### Acceptance Criteria

1. WHEN `session.addDocuments(files, opts)` is called, THE VaultSession SHALL resolve the target folder as `uploadFolder` of the category, or the first `folderAliases` entry when `uploadFolder` is absent, from `config`.
2. IF the category does not exist in `config`, or has no folder, THEN `addDocuments` SHALL return `NO_CATEGORY` and SHALL write nothing.
3. IF `files` is empty, THEN `addDocuments` SHALL return `NO_FILES`.
4. IF `capabilities.addFiles` is false, THEN `addDocuments` SHALL return `UNSUPPORTED` and SHALL write nothing.
5. WHEN the target folder is missing, THE VaultSession SHALL create it through `createFolders` before the first `addFile`.
6. WHEN a file is added, THE VaultSession SHALL apply `sanitizeFileName`, then `uniqueName` against the folder's current listing compared case-insensitively, and then `addFile`.
7. IF `addFile` returns `ALREADY_EXISTS`, THEN THE VaultSession SHALL choose the next unique name and retry, up to 3 retries per file.
8. IF `addFile` still returns `ALREADY_EXISTS` after 3 retries, THEN `addDocuments` SHALL stop and SHALL return `ALREADY_EXISTS`, keeping the documents for files already written.
9. IF `addFile` returns another StorageError, THEN `addDocuments` SHALL stop and SHALL return that code, keeping the documents for files already written.
10. WHERE `opts.mode` is `'one-document'`, THE VaultSession SHALL create one Document with every added file in order, with `reviewed: true`, `status: 'linked'` and a fingerprint from the returned FileEntry.
11. WHERE `opts.mode` is `'separate'`, THE VaultSession SHALL create one Document per added file.
12. WHEN files are written, THE VaultSession SHALL add the document records to the in-memory vault and THEN call `save`.
13. IF the vault `save` fails after files were written, THEN `addDocuments` SHALL return that StorageError, SHALL keep the new documents in the in-memory vault, and SHALL NOT delete or modify any written file (PP-10). [P40]
14. WHEN the vault save fails after files were written, THE VaultSession SHALL guarantee that every written file is linked in the in-memory vault, and that after the next `reload` every written file appears in the vault, linked or as an unreviewed document. [P40]
15. THE VaultSession SHALL NOT modify, move or delete the source `File` objects given to `addDocuments`.
16. THE VaultSession SHALL create Document ids with `ctx.nextId`.

### Requirement 16: FakeDirectoryHandle and test infrastructure

**User Story:** As a maintainer, I want the real adapter to run against a faithful in-memory directory, so that browser-only code is tested without a browser.

#### Acceptance Criteria

1. THE FakeDirectoryHandle SHALL implement `getDirectoryHandle`, `getFileHandle`, `removeEntry`, `entries`, `queryPermission`, `requestPermission`, and file handles with `getFile` and `createWritable`, with the `create` option semantics of the real API.
2. WHEN a FakeDirectoryHandle writable is closed, THE FakeDirectoryHandle SHALL replace the file content at that moment only, and SHALL discard the swap content when the writable is aborted or the write fails before `close`.
3. THE FakeDirectoryHandle SHALL accept injected failures by operation name (`write`, `close`, `rename`, `getFile`, `getFileHandle`, `entries`) and by call index, with an error name of `NotAllowedError`, `NotFoundError`, `QuotaExceededError` or `UnknownError`. [P34]
4. THE FakeDirectoryHandle SHALL keep a permission state of `granted`, `prompt` or `denied`, and SHALL change it from `prompt` only through `requestPermission`.
5. THE FakeDirectoryHandle SHALL count calls to `requestPermission` so that tests can assert it was not called. [P33]
6. THE Conformance_Suite SHALL run every adapter-independent test against the FsAccessAdapter over a FakeDirectoryHandle, the FileInputAdapter, and the MemoryAdapter, and SHALL run write tests only for adapters whose capabilities allow them. [P28]
7. THE stateful tests SHALL use fast-check `asyncModelRun` with command sequences checked against a simple in-memory model, using the shared arbitraries in `packages/skeleton-key/test/arbitraries.ts` and `numRuns` from `FC_NUM_RUNS`.
8. WHEN a property fails, THE test author SHALL record the shrunk counterexample under "PBT findings" in `docs/kiro-usage-log.md`.
9. THE test suite SHALL use a deterministic Hasher stub, a fixed clock and a counter-based `nextId`, and SHALL make no network request.

### Requirement 17: Storage playground

**User Story:** As a developer, I want a small page that exercises the storage layer in a real browser, so that I can check behaviour the fake cannot reproduce.

#### Acceptance Criteria

1. THE Storage_Playground SHALL be a page that loads only in development builds and SHALL be excluded from production builds.
2. THE Storage_Playground SHALL provide buttons to pick a folder (read-write), open a folder (read-only), start the memory demo, reconnect, save, simulate an external edit (memory only), add a test file, and forget the folder.
3. THE Storage_Playground SHALL show the capability report, the permission state, the adapter capabilities, and the result codes of each action.
4. THE Storage_Playground SHALL show no file name, path or vault value, and SHALL show result codes and counts only.
5. WHEN a button needs a permission prompt or the picker, THE Storage_Playground SHALL call it from that button's click handler and SHALL set `userGesture: true` only there. [P33]
6. THE Storage_Playground SHALL be domain-free and SHALL use a test AppConfig with no domain words.

### Requirement 18: Manual browser checklist

**User Story:** As a maintainer, I want a written checklist for what automation cannot drive, so that real-browser behaviour is checked before release.

#### Acceptance Criteria

1. THE Manual_Checklist SHALL exist at `docs/testing/storage-manual.md`.
2. THE Manual_Checklist SHALL list steps and expected result codes for the native folder picker (accept, cancel, a blocked system folder), re-granting after a browser restart, a Google Drive for desktop folder, an external edit by a sync client, a touch-only change, a full disk, and a Firefox or Safari read-only open.
3. THE Manual_Checklist SHALL state the known race between the conflict check and the write (Requirement 7).
4. THE Manual_Checklist SHALL record, for each item, the browser, version and date of the last run, with an empty value until the item is run.

### Requirement 19: Property coverage

**User Story:** As a maintainer, I want each planned storage property to be a named test, so that the guarantees in the architecture are executable.

#### Acceptance Criteria

1. THE test suite SHALL include a property named `storage-P28 conformance: adapters list the same files` run against all three adapters. [P28]
2. THE test suite SHALL include a stateful property named `storage-P29 session: no lost writes` over the commands `save`, `simulateExternalEdit`, `simulateTouch` and `reload`. [P29]
3. THE test suite SHALL include a stateful property named `storage-P30 backups: rotation` over sequences of saves. [P30]
4. THE test suite SHALL include a property named `storage-P31 conflict: if and only if content differs`. [P31]
5. THE test suite SHALL include a property named `storage-P32 scan: hygiene and maxFiles`. [P32]
6. THE test suite SHALL include a property named `storage-P33 permissions: only listed transitions and gesture-only prompts`. [P33]
7. THE test suite SHALL include a property named `storage-P34 failure: vault.json and expected unchanged` with injected `BACKUP_FAILED`, `WRITE_FAILED` and `QUOTA_EXCEEDED` at each step. [P34]
8. THE test suite SHALL include a property named `storage-P39 addFile: create-only`. [P39]
9. THE test suite SHALL include a property named `storage-P40 addDocuments: add-then-fail safety`. [P40]
10. WHEN `FC_NUM_RUNS` is unset, THE test suite SHALL run 100 runs per property, and WHEN it is set to 1000, THE test suite SHALL run 1000.

## Deviations from planning

| # | Planning said | This spec does | Why | Impact |
|---|---|---|---|---|
| 1 | `sha256` computed via SubtleCrypto in the adapter. | Hashing goes through an injected Hasher with a SubtleCrypto default (PP-1). | Core forbids `crypto`, and tests need a deterministic hash. | Adapters take a `deps` object. |
| 2 | `openSession(adapter, appConfig, today)`. | `openSession(adapter, config, { today, now, nextId })` (PP-2). | Backup names, `createdAt` and reconcile ids need time and ids, and core forbids clocks and randomness. | The browser wiring supplies the context. |
| 3 | D-5: compare hashes only when `lastModified` or `size` differ. | Always compare the hash (Req 7.5 to 7.7, PP-5). | A same-size, same-time edit would pass the shortcut and break the "if and only if" in P31. | One extra read per save. |
| 4 | Missing `vault.json` with `expected: null` is not specified. | Missing and `expected: null` writes without a backup. Present and `expected: null` returns `CONFLICT` (Req 7.3, 7.4). | Both cases must be defined. | A new folder can be initialised, and an unexpected existing file is never overwritten. |
| 5 | P30: "newest backup equals the content before the last save." | The property applies from the second save on (Req 7.15, PP-4). | No file exists before the first save. | None. |
| 6 | Backup names `vault-YYYYMMDDTHHMMSSZ.json`. | A `-<n>` suffix from 2 for same-second saves (PP-3). | Rotation and "newest" must stay well defined. | Names still sort chronologically. |
| 7 | FileInputAdapter "a save downloads `vault.json`". | The download never advances `expected`, and `readVault` is unchanged (Req 6.3, 6.4, PP-6). | There is no disk write to confirm. | The session keeps the in-memory vault as the source of truth. |
| 8 | P33 stated on the browser state machine. | P33 is checked on a pure Permission_Reducer plus a call count on the FakeDirectoryHandle (PP-7). | Pure functions suit property tests. | The browser wiring stays thin. |
| 9 | `MemoryAdapter` seeded from a manifest. | `fromManifest(url, fetchFn)` with an injected fetch, same-origin only (PP-9). | Tests must never touch the network, and the CSP allows same-origin only. | `UNSUPPORTED` or `NOT_FOUND` for bad manifests. |
| 10 | On failed vault save after `addDocuments`, the next reconcile shows files as Unreviewed. | The in-memory vault keeps the new documents, and a later reload shows them linked or Unreviewed (Req 15.13, 15.14, PP-10). | The user sees their files at once, and P40 allows either state. | None. |
| 11 | Architecture lists 12 StorageError codes. | Adds session codes `WRONG_APP`, `INVALID_VAULT`, `NO_CATEGORY`, `NO_FILES`, `SESSION_CLOSED`, plus `simulateTouch` on MemoryAdapter. | The session and the P31 touch-only case need them. | Mapped to i18n keys in spec 3a. |
| 12 | `addFile` forbids nothing about Data_Dir. | `addFile` into Data_Dir returns `UNSUPPORTED` (Req 9.3). | Keeps user files out of the app's data folder, which the scanner ignores. | None. |
| 13 | Capability reports "persistentStorage" only. | `chooseMode` maps a report to a mode and reason code (Req 10.8). | The welcome screen shows the mode and why. | Used by spec 3a. |
| 14 | Open item from spec 1 (marking a recurring date done and advancing it). | Not covered here. | It is a UI design task (PP-11). | Spec 3a. |
