# Implementation Plan: vault-storage

## Overview

Implementation language: TypeScript (strict, `noUncheckedIndexedAccess`), as used in design.md. Work in `packages/skeleton-key`, in `src/storage/` and `src/platform/`. Build bottom-up so something is testable after every step: shared types and guards, pure helpers (scan, backup names), the memory store with `DirectAdapter`, `FakeDirectoryHandle` with `FsAccessAdapter`, `FileInputAdapter`, the conformance suite, then `VaultSession`, then the platform module, then the public API, playground and manual checklist.

Conventions:

- Commit after each completed task (or after each wave when tasks run in parallel) with the message `vault-storage: <task number> <summary>`. Update `docs/progress.md` after every task.
- Property numbers (P28 to P34, P39, P40) are the numbers in design.md "Correctness Properties". Name each test as in the design (`storage-P<n> <module>: <title>`) and put a comment `Feature: vault-storage, Property <n>: <text>` above it. Use `numRuns` from `test/arbitraries.ts` (100 locally, 1000 with `FC_NUM_RUNS=1000`). Property tests are required tasks, not optional.
- Tests never read the clock, generate random ids or touch the network. They use `stubHasher`, `fixedClock`, `counterIds` and `testConfig` from `test/support/stubs.ts`.
- When a property fails, record the shrunk counterexample under "PBT findings" in `docs/kiro-usage-log.md`, decide whether the code or the property is wrong, and never weaken a property without saying why.
- No domain words, no app names, no `console.*`, no clock or `Math.random` in `src/storage` or `src/platform`.
- Where a task touches `src/core`, keep it minimal. Spec 1 is closed.

## Tasks

- [x] 1. Scaffolding, shared types and guards
  - [x] 1.1 Create module scaffolding, error types and the adapter contract
    - Add `src/storage/{index,errors,types,hash,pool}.ts` and a stub `src/platform/index.ts`; add `./storage` and `./platform` to the `exports` of `packages/skeleton-key/package.json` and to the tsconfig/Vitest path aliases
    - `errors.ts`: `StorageError`, `SessionError` (with structured `INVALID_VAULT`), `errorCode`, `storageErrorKey` (`storage.error.<CODE>`), `mapDomError(e, ctx, permission?)` mapping by `error.name` only, per the design table
    - `types.ts`: `AdapterCapabilities`, `FileEntry`, `FileVersion`, `WriteOutcome`, `VaultAdapter`, `AdapterDeps`, `Hasher`
    - `hash.ts`: `toHex`, default `subtleSha256` over `globalThis.crypto.subtle`
    - `pool.ts`: `mapLimit(items, limit, fn)` preserving order and tracking the concurrency high-water mark for tests
    - Add `fake-indexeddb` as a dev dependency (justified in design.md: test-only, MIT, no network)
    - Unit tests: `mapDomError` one example per table row, `storageErrorKey` totality over the union of `StorageError` and `SessionError` codes, `mapLimit` order and limit
    - _Requirements: 1.1, 1.2, 2.1, 2.8, 2.9, 16.9_
  - [x] 1.2 Add shared test support
    - Create `test/support/stubs.ts` with `stubHasher` (deterministic, not SHA-256), `fixedClock` (settable, can move backwards), `counterIds`, and `testConfig` (a domain-free `AppConfig` with `dataDir: '_testdata'`, two categories with `uploadFolder` and `folderAliases`, one folder template), validated by `defineApp`
    - _Requirements: 16.9_
  - [x] 1.3 Extend the Foundation_Guard for `storage/` and `platform/`
    - In `test/foundation.test.ts` scan `src/storage/**` and `src/platform/**` for denylist words and hard-coded app or data folder names
    - Forbid `Date.now`, `new Date()` without arguments, `Math.random`, `console.`, `navigator.userAgent`; allow `crypto.subtle` only in `src/storage/hash.ts` and `fetch` only as an injected parameter in `src/storage/memory/adapter.ts`
    - Check imports: core only through `../core` index, `storage` and `platform` import each other only through `index.ts`, and `storage` does not import `platform`
    - Assert no `storage/index.ts` export name starts with `remove`, `delete`, `rename`, `overwrite` or `truncate`
    - Add self-tests with planted violations and clean fixtures
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.10, 10.2_

- [x] 2. Pure helpers: scanning and backup names
  - [x] 2.1 Implement the shared scanning logic
    - `src/storage/scan.ts`: `DEFAULT_MAX_FILES`, `isJunkName`, `RawEntry`, `PlannedEntry`, `planScan` (drop the data folder case-insensitively, dotfile folders, junk names, invalid `toRelPath`; group by path; `FOLDER_TOO_LARGE` before any metadata read), `resolveEntries` (greatest `lastModified`, then smallest `size`, then smallest raw name; code-point sort)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.10_
  - [x] 2.2 Write unit tests for scanning
    - Junk names and case variants, data folder in different case, NFC/NFD collision tie-breaks, invalid names skipped without failing the rest, `maxFiles` boundary (equal passes, one over fails), astral-plane code-point ordering
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
  - [x] 2.3 Implement backup and conflict names
    - `src/storage/backup-names.ts`: `formatStamp` (UTC, `YYYYMMDDTHHMMSSZ`, takes a ms argument), `backupName(stamp, n)` with the three-digit suffix from `-002`, `parseBackupName` (grammar `vault-\d{8}T\d{6}Z(-\d{3})?\.json`), `compareBackupNames` (key without `.json`), `nextBackupName(nowMs, existing)` using `max(stamp, newest existing stamp)` and returning `null` when 999 names are taken
    - _Requirements: 7.9, 7.11_
  - [x] 2.4 Write unit tests for backup names
    - No colons in names, same-second suffix, backwards clock, non-matching names ignored, `null` when exhausted
    - _Requirements: 7.9, 7.11_
  - [x] 2.5 Write property test for backup name ordering
    - **Property 30 (comparator part): `compareBackupNames` is chronological**
    - In `test/storage.backup-rotation.property.test.ts`, test named `storage-P30 backups: name order`: for any two `(stamp, n)` pairs, the comparator agrees with lexicographic order of the pairs and with plain string order of the names without `.json`
    - **Validates: Requirements 7.11**

- [x] 3. Memory store, DirectAdapter and MemoryAdapter
  - [x] 3.1 Define `FileStore` and implement `MemoryStore`
    - `src/storage/file-store.ts` (internal, not exported from the index) and `src/storage/memory/memory-store.ts`: `walk`, `stat`, `read`, `blob`, `writeAtomic` (`replace` and `create-only`, in-flight set for same-path races, `lastModified = max(previous + 1, now())`), `mkdirs`, `list`, `remove`
    - One-shot failure hooks inferred from the target path (`backup`, `write`, `addFile`), plus `touch` and external replace hooks
    - _Requirements: 4.1, 4.7, 4.9, 9.6_
  - [x] 3.2 Implement `DirectAdapter`
    - `src/storage/direct-adapter.ts`: `listFiles`, `readVault` (one read, hash the same bytes), `writeVault` following the decision table (always hash-compare; backup from the bytes already read; no write if the backup fails; rotate to 10; permission codes pass through), `writeConflictCopy` (create-only with up to 3 name retries), `createFolders`, `addFile` (`UNSUPPORTED` inside the data folder, cleanup of a file it just created on failure)
    - Return `UNSUPPORTED` for `createFolders` and `addFile` when the capability is false
    - `remove` is called only for `<dataDir>/backups/` paths and for cleanup of a path created in the same call
    - _Requirements: 2.6, 2.7, 3.1, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.10, 7.12, 7.13, 7.14, 7.16, 7.17, 7.18, 8.1, 8.2, 8.3, 8.4, 9.1, 9.2, 9.3, 9.4, 5.11_
  - [x] 3.3 Implement `MemoryAdapter` (`fromFiles` and simulation hooks)
    - `src/storage/memory/adapter.ts`: capabilities `{ write: 'memory', createFolders, addFiles, backups: true, reconnect: false }`, `fromFiles`, `simulateExternalEdit`, `simulateTouch`, `simulateFailure(op, code)`, `snapshot()`; `writeVault` returns `{ kind: 'in-memory', version }`
    - _Requirements: 2.5, 4.1, 4.5, 4.6, 4.7, 4.8, 4.9_
  - [x] 3.4 Implement `MemoryAdapter.fromManifest`
    - Same-origin check on the manifest URL and every listed file URL before fetching it (`UNSUPPORTED`), hand-written manifest guard, `NOT_FOUND` for failed fetches or bad shape, files fetched with `mapLimit(…, 8)`, injected `fetchFn`
    - _Requirements: 1.6, 4.2, 4.3, 4.4_
  - [x] 3.5 Write unit tests for `DirectAdapter` on `MemoryAdapter`
    - Every row of the `writeVault` decision table, touch-only save succeeds, same-size same-time external edit conflicts, failed backup leaves `vault.json` untouched, failed write keeps the old content, first save makes no backup, rotation to 10, conflict copy never overwrites, `readVault` missing returns `ok(null)`, `addFile` existing path and Data_Dir path, `createFolders` keeps existing content, no capability returns `UNSUPPORTED`
    - _Requirements: 2.5, 2.6, 2.7, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.10, 7.12, 7.13, 7.14, 7.17, 7.18, 8.1, 8.2, 8.4, 9.1, 9.2, 9.3, 9.4_
  - [x] 3.6 Write unit tests for `fromManifest`
    - Same-origin success with a stub fetch, cross-origin manifest and cross-origin file entry return `UNSUPPORTED`, failed fetch, invalid JSON and wrong shape return `NOT_FOUND`, no fetch for a rejected URL
    - _Requirements: 4.2, 4.3, 4.4_

- [x] 4. FakeDirectoryHandle and FsAccessAdapter
  - [x] 4.1 Implement `FakeDirectoryHandle`
    - `test/support/fake-directory-handle.ts`: structural `DirHandleLike` and `FileHandleLike`, `create` option semantics, `createWritable` with swap-then-commit (content replaced only at `close()`, discarded on `abort` or earlier failure), failure injection by operation (`write`, `close`, `rename`, `getFile`, `getFileHandle`, `entries`) and call index with error names `NotAllowedError`, `NotFoundError`, `QuotaExceededError`, `UnknownError`, permission state that leaves `prompt` only through `requestPermission`, and a `requestPermission` call counter
    - Create the structural types first in `src/storage/fs-access/types.ts` (`DirHandleLike`, `FileHandleLike`, `WritableLike`, `FileLike`)
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_
  - [x] 4.2 Write unit tests for `FakeDirectoryHandle`
    - Swap semantics (original intact until `close`), injected failures at a given call index, permission transitions, call counter, nested folder creation
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_
  - [x] 4.3 Implement `FsStore` and `FsAccessAdapter`
    - `src/storage/fs-access/fs-store.ts` and `adapter.ts`: `FsStore` over `DirHandleLike` (recursive walk with early cap, `stat` through `mapLimit(…, 8)`, `writeAtomic` through `createWritable`/`write`/`close` with `abort` on failure and create-only pre-check, removal of an entry it just created if the write fails, `Blob` reads via `getFile()` with no copy)
    - `FsAccessAdapter.pick(appId, deps)` (`UNSUPPORTED`, `ABORTED`, `BLOCKED_FOLDER`) and `fromHandle` (never prompts), capabilities `{ write: 'direct', createFolders: true, addFiles: true, backups: true, reconnect: true }`, `displayName` from `handle.name`
    - Every catch maps through `mapDomError` with the handle's permission state
    - _Requirements: 2.2, 2.3, 3.8, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12_
  - [x] 4.4 Write unit tests for `FsAccessAdapter`
    - `pick`: cancelled, refused folder, missing picker, picker called with `{ id, mode: 'readwrite' }`; `fromHandle` makes no picker and no `requestPermission` call; permission `prompt` versus `denied` codes; `NotFoundError`, `QuotaExceededError` and unknown write errors; metadata reads never exceed 8 at once; failed `close()` leaves the old `vault.json`; failed `addFile` leaves no file at the path
    - _Requirements: 3.8, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 9.4_

- [x] 5. FileInputAdapter
  - [x] 5.1 Implement `FileInputAdapter`
    - `src/storage/file-input/adapter.ts`: `fromFileList(files, deps)` snapshots the list, strips the first `webkitRelativePath` segment and uses it as `displayName`, `NOT_FOUND` for an empty list; scanning through `planScan` and `resolveEntries`; `readFile` returns the `File`; `readVault` reads the snapshot; `writeVault` calls the injected `download('vault.json', text)` and returns `{ kind: 'downloaded' }` with no backup and no conflict check; `writeConflictCopy`, `createFolders` and `addFile` return `UNSUPPORTED`; capabilities `{ write: 'download', createFolders: false, addFiles: false, backups: false, reconnect: false }`
    - _Requirements: 2.2, 2.4, 2.6, 2.7, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
  - [x] 5.2 Write unit tests for `FileInputAdapter`
    - First-segment stripping and `displayName`, empty list, snapshot does not follow later changes, download called once and `readVault` unchanged after it, download throw returns `WRITE_FAILED`, unsupported operations
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

- [x] 6. Conformance suite and adapter properties
  - [x] 6.1 Build the conformance harness and storage arbitraries
    - `test/support/conformance.ts`: factories that build `FsAccessAdapter` (over `FakeDirectoryHandle`), `FileInputAdapter` and `MemoryAdapter` from the same seed, plus a `describe.each` suite running capability-independent behaviour against all three and write behaviour only where capabilities allow
    - Extend `test/arbitraries.ts` with `arbSeededFolder` (nested paths, junk files, dotfile folders, NFC/NFD pairs) and `arbScanFolder` (ordinary, junk, in-data-dir, dotfile-dir, duplicate pairs, plus `maxFiles`)
    - _Requirements: 16.6, 16.7, 16.9_
  - [x] 6.2 Write property test for adapter conformance
    - **Property 28: Conformance: adapters list the same files**
    - File `test/storage.conformance.property.test.ts`, named `storage-P28 conformance: adapters agree`
    - **Validates: Requirements 3.9, 19.1**
  - [x] 6.3 Write property test for scan hygiene
    - **Property 32: Scan hygiene and maxFiles**
    - File `test/storage.scan-hygiene.property.test.ts`, named `storage-P32 scan: hygiene and maxFiles`; check `planScan`/`resolveEntries` and each adapter's `listFiles`
    - **Validates: Requirements 3.2, 3.3, 3.4, 3.7, 19.5**
  - [x] 6.4 Write property test for create-only `addFile`
    - **Property 39: `addFile` is create-only**
    - File `test/storage.add-file-create-only.property.test.ts`, named `storage-P39 addFile: create-only`; run with `asyncModelRun` against `MemoryAdapter` and `FsAccessAdapter` over `FakeDirectoryHandle`, including a parallel same-path command where exactly one call succeeds
    - **Validates: Requirements 9.1, 9.2, 9.5, 9.6, 19.8**

- [x] 7. Checkpoint: adapters
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. VaultSession
  - [x] 8.1 Implement `openSession`, `reload` and `createEmptyVault`
    - `src/storage/session/{session,empty-vault}.ts`: the shared `load` routine in the order `readVault`, parse and migrate (verify whether core `parseVault` already migrates; call `migrate` first if not), `WRONG_APP`, `listFiles`, `reconcile` with `ctx.nextId`; empty vault from config when no file exists (no write); `INVALID_VAULT` carrying only the core code and pointer; adapter `dataDir` must equal `config.dataDir`; `capabilities`, `expectedVersion`, `hasUnsavedChanges`, no automatic save after reconcile
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 14.12, 14.15_
  - [x] 8.2 Implement save queue, conflict handling and `close`
    - In `session.ts`: FIFO `enqueue` (later jobs run after a failed one, `expected` read at job start), `save` (serialise, `writeVault`, update `expected` and `vault` per outcome kind, `pendingVault` on `CONFLICT`), `preserveLastSaved` (write a conflict copy of the last saved text when the disk hash differs, clear it on success), `resolveConflict('reload' | 'keep-copy')` (`NOT_FOUND` when nothing is pending, keep `pendingVault` and `expected` if the copy fails), `reload` using `preserveLastSaved`, `SESSION_CLOSED` after `close()`
    - _Requirements: 7.19, 7.20, 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 14.11, 14.13_
  - [x] 8.3 Implement `addDocuments`
    - `src/storage/session/add-documents.ts` and wiring in `session.ts`: check order `UNSUPPORTED`, `NO_FILES`, `NO_CATEGORY`; folder from `uploadFolder` or first `folderAliases` through `toRelPath`; one `listFiles` and a case-insensitive name set kept current across the drop; `createFolders`; `sanitizeFileName`, `uniqueName`, `addFile` with up to 3 retries on `ALREADY_EXISTS`; build `DocFile`s from the returned `FileEntry`; `one-document` and `separate` modes; ids from `ctx.nextId`; on a mid-way error keep documents for files already written; add documents to the in-memory vault and then `save`; on save failure keep the documents in memory, set `hasUnsavedChanges`, return the save error; never modify the source `File` objects
    - _Requirements: 9.1, 9.2, 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13, 15.14, 15.15, 15.16_
  - [x] 8.4 Write unit tests for opening and reloading
    - Empty folder creates an empty vault and writes nothing, invalid JSON returns `INVALID_VAULT` with the core code, `WRONG_APP` modifies nothing, `FOLDER_TOO_LARGE` passes through, `dataDir` mismatch, reconcile changes are not auto-saved, `expected` equals the read version, `readFile` passes through unchanged
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.10, 14.12, 14.15_
  - [x] 8.5 Write unit tests for saving and conflict resolution
    - Queue order with a failing job in the middle, `expected` read at job start, `downloaded` outcome leaves `expected`, `pendingVault` set on `CONFLICT`, `resolveConflict` both choices, failed conflict copy keeps state, `NOT_FOUND` with nothing pending, `SESSION_CLOSED`, `preserveLastSaved` writes one copy and not repeated copies
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 14.11, 14.13, 7.19_
  - [x] 8.6 Write unit tests for `addDocuments`
    - Check order of `UNSUPPORTED`, `NO_FILES`, `NO_CATEGORY`; missing folder created; same name twice in one drop gets a suffix; `ALREADY_EXISTS` retry then give-up after 3; mid-way `addFile` error keeps documents for written files; both modes; vault save failure keeps documents in memory; source files untouched; read-only adapter returns `UNSUPPORTED`
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13, 15.15, 15.16_
  - [x] 8.7 Write property test for conflict accuracy
    - **Property 31: `CONFLICT` if and only if content differs**
    - File `test/storage.conflict-accuracy.property.test.ts`, named `storage-P31 conflict: iff content differs`; `asyncModelRun` with `save`, `simulateExternalEdit` (including a same-text branch) and `simulateTouch`
    - **Validates: Requirements 7.5, 7.6, 7.7, 14.14, 19.4**
  - [x] 8.8 Write property test for failure safety
    - **Property 34: `vault.json` and `expected` unchanged on failure**
    - File `test/storage.failure-safety.property.test.ts`, named `storage-P34 failure: vault.json and expected unchanged`; inject `BACKUP_FAILED`, `WRITE_FAILED` and `QUOTA_EXCEEDED` before each save
    - **Validates: Requirements 7.12, 7.13, 7.20, 14.5, 19.7**
  - [x] 8.9 Write property test for no lost writes
    - **Property 29: No lost writes**
    - File `test/storage.session.no-lost-writes.property.test.ts`, named `storage-P29 session: no lost writes`; commands `save`, `simulateExternalEdit`, `simulateTouch`, `reload`; check the last saved text after every command that reads the disk and always finish with `reload`; if it fails, decide between a code bug and the observation-point wording in design Deviation 16, and log it
    - **Validates: Requirements 7.19, 14.9, 19.2**
  - [x] 8.10 Write property test for backup rotation
    - **Property 30: Backup rotation**
    - In `test/storage.backup-rotation.property.test.ts`, test named `storage-P30 backups: rotation`: stateful saves with a repeating or backwards clock; at most 10 backups, valid names in creation order, newest equals the content before the last save (checked from the second save on)
    - **Validates: Requirements 7.8, 7.9, 7.10, 7.11, 7.15, 19.3**
  - [x] 8.11 Write property test for add-then-fail safety
    - **Property 40: `addDocuments` add-then-fail safety**
    - File `test/storage.add-then-fail.property.test.ts`, named `storage-P40 addDocuments: add-then-fail safety`; add `arbAddDocumentsCall` to `test/arbitraries.ts`; inject a one-shot or persistent `WRITE_FAILED` on the vault save; every written file is linked in memory and, after `reload`, linked or unreviewed with unchanged bytes
    - **Validates: Requirements 15.13, 15.14, 19.9**

- [x] 9. Checkpoint: session
  - Ensure all tests pass, ask the user if questions arise.

- [x] 10. Platform module
  - [x] 10.1 Implement capability detection and `chooseMode`
    - `src/platform/capabilities.ts`: `detectCapabilities(env)` by feature detection only, every probe in `try/catch`, `fsAccess` false when insecure or in a cross-origin frame, all false for `{}`; `chooseMode` returning mode, reason and key `platform.mode.<REASON>`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8_
  - [x] 10.2 Implement the handle store
    - `src/platform/handle-store.ts`: `createHandleStore({ indexedDB, now })` with database `skeleton-key`, stores `handles` and `preferences`; `saveHandle` stores exactly `{ handle, displayName, lastOpenedAt }`; `loadHandle` returns `ok(null)` when absent; preferences limited to string, number or boolean (`UNSUPPORTED` otherwise); `forget` removes the handle and the app's preferences in one transaction; failures return `WRITE_FAILED` or `NOT_FOUND`; `persistOnce(env)`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_
  - [x] 10.3 Implement the permission reducer and controller
    - `src/platform/permissions.ts`: pure `permissionReducer` following the transition table (anything not listed, and `pick` or `reconnect` without `userGesture: true`, returns the same state and no effects); `createPermissionController` that sets `userGesture: true` only inside `pick()` and `reconnect()`, never on load, and exposes `reportFailure`, `forget` and `subscribe`
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14, 12.15, 12.16_
  - [x] 10.4 Write unit tests for capabilities
    - One example per combination of the three booleans that matter, empty env, throwing probes, cross-origin `top` access throwing, no user-agent read, `chooseMode` reason codes
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8_
  - [x] 10.5 Write unit tests for the handle store
    - Round trip on `fake-indexeddb`, exact stored shape, `lastOpenedAt` from the injected clock, `forget` clears handle and preferences, bad preference value type, closed or missing database returns codes without throwing, `persistOnce` calls once and ignores `false`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8_
  - [x] 10.6 Write unit tests for the reducer and controller
    - Every row of the transition table, a check over the table that only `pick` and `reconnect` produce prompting effects, controller never calls the deps on construction, `reportFailure` with `PERMISSION_*`, `forget` clears the store
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 12.13, 12.14, 12.15, 12.16_
  - [x] 10.7 Write property test for the permission state machine
    - **Property 33: Only listed transitions and gesture-only prompts**
    - File `test/platform.permission-reducer.property.test.ts`, named `storage-P33 permissions: only listed transitions and gesture-only prompts`; add `arbPermissionEvent` to `test/arbitraries.ts`; a single-shot property checks the reducer against the literal table, and an `asyncModelRun` half drives a `PermissionController` wired to a `FakeDirectoryHandle` and asserts its `requestPermission` call count
    - **Validates: Requirements 12.2, 12.8, 12.13, 12.14, 12.15, 12.16, 16.5, 19.6**

- [x] 11. Public API, playground and manual checklist
  - [x] 11.1 Finalise the public entry points
    - Complete `src/storage/index.ts` and `src/platform/index.ts` exports (adapters, `openSession`, types, error keys, `detectCapabilities`, `chooseMode`, handle store, reducer and controller; no internal `FileStore`, no removal functions); re-export from `src/index.ts` only if spec 1 does the same for core
    - Extend `test/public-api.test.ts` to pin the export lists and check the `@skeleton-key/kit/storage` and `/platform` subpaths resolve
    - _Requirements: 1.1, 1.2, 1.3, 2.10_
  - [x] 11.2 Build the dev-only storage playground
    - `packages/skeleton-key/playground/` with its own `index.html` and entry, started by a `pnpm --filter @skeleton-key/kit playground` script, excluded from `exports`, the package `files` and every production build
    - Buttons: pick folder (read-write), open folder (read-only), memory demo, reconnect, save, simulate external edit (memory only), add test file, forget folder; show the capability report, permission state, adapter capabilities and result codes and counts only
    - Call the picker and `reconnect()` only from click handlers; use `testConfig` with no domain words; no file names, paths or vault values on screen or in the console
    - Extend the guard test to confirm the playground is absent from the build output and from `exports`
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 1.8_
  - [x] 11.3 Write the manual browser checklist
    - `docs/testing/storage-manual.md`: steps and expected result codes for the native picker (accept, cancel, blocked system folder), re-grant after a browser restart, a Google Drive for desktop folder, an external edit by a sync client, a touch-only change, a full disk, and a Firefox or Safari read-only open
    - State the check-then-write race and the in-process-only guard for same-path creates; per item, empty fields for browser, version and date of last run
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 7.21_

- [x] 12. Checkpoint: spec complete before wrap-up
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 13. Spec wrap-up
  - [x] 13.1 Run the full verification
    - Run the full suite with `FC_NUM_RUNS=1000 pnpm test`, then `pnpm lint`, `pnpm typecheck` and the foundation guard; confirm all ten properties run 100 runs by default and 1000 with the variable set
    - Fix failures; for each property failure record the shrunk counterexample, the decision and the fix under "PBT findings" in `docs/kiro-usage-log.md`
    - _Requirements: 16.7, 16.8, 19.1, 19.2, 19.3, 19.4, 19.5, 19.6, 19.7, 19.8, 19.9, 19.10_
  - [x] 13.2 Run the privacy-auditor agent on the spec's diff
    - Review `src/storage`, `src/platform`, the playground and `package.json`/lockfile changes against `privacy.md`, `storage.md` and the threat model (architecture §9): no network calls apart from the injected same-origin fetch, no logging, IndexedDB holds only handle and preferences, no delete or overwrite of user files, `fake-indexeddb` is dev-only
    - Fix every violation it reports and record the result in the usage log
    - _Requirements: 1.4, 1.6, 1.8, 2.10, 11.3_
  - [-] 13.3 Update steering, usage log and progress, then push
    - Update `.kiro/steering/tech.md` and `structure.md` for the new modules, test naming (`storage-P<n>`), `test/support/` and the playground script
    - Append a dated entry to `docs/kiro-usage-log.md` (features used, decisions and deviations, PBT findings, surprises); update `docs/progress.md`
    - Run the planning pass for the next spec (`skeleton-key-ui`), log it, commit as `vault-storage: 13.3 wrap-up`, push, and give the human the next-spec prompt from `planning/00-START-HERE.md` §2
    - _Requirements: 16.8_

## Notes

- All tests, including unit tests, are required in this plan. Property tests are never optional.
- Each task names the requirements it covers for traceability. Property tasks carry the property number from design.md and the matching Requirement 19 criterion.
- Tasks 2.5 and 8.10 share one test file (the comparator `it` and the stateful `it`); they are in different waves.
- `test/arbitraries.ts` is edited in tasks 6.1, 8.11 and 10.7, in separate waves.
- Checkpoints sit between the adapter, session and platform stages so a failure is caught before the next stage builds on it.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1", "2.3"] },
    { "id": 2, "tasks": ["2.2", "2.4", "2.5", "3.1", "4.1"] },
    { "id": 3, "tasks": ["3.2", "4.2", "5.1"] },
    { "id": 4, "tasks": ["3.3", "4.3", "5.2"] },
    { "id": 5, "tasks": ["3.4", "3.5", "4.4"] },
    { "id": 6, "tasks": ["3.6", "6.1"] },
    { "id": 7, "tasks": ["6.2", "6.3", "6.4"] },
    { "id": 8, "tasks": ["7"] },
    { "id": 9, "tasks": ["8.1"] },
    { "id": 10, "tasks": ["8.2"] },
    { "id": 11, "tasks": ["8.3", "8.4"] },
    { "id": 12, "tasks": ["8.5", "8.6", "8.7", "8.8"] },
    { "id": 13, "tasks": ["8.9", "8.10", "8.11"] },
    { "id": 14, "tasks": ["9"] },
    { "id": 15, "tasks": ["10.1", "10.2", "10.3"] },
    { "id": 16, "tasks": ["10.4", "10.5", "10.6", "10.7"] },
    { "id": 17, "tasks": ["11.1", "11.3"] },
    { "id": 18, "tasks": ["11.2"] },
    { "id": 19, "tasks": ["12"] },
    { "id": 20, "tasks": ["13.1"] },
    { "id": 21, "tasks": ["13.2"] },
    { "id": 22, "tasks": ["13.3"] }
  ]
}
```
