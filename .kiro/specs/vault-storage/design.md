# Design Document

## Overview

`vault-storage` connects the pure core (spec 1) to the user's folder. It adds two modules to `@skeleton-key/kit`:

- `src/storage/`, exported as `@skeleton-key/kit/storage`: the `VaultAdapter` contract, the shared scanning and save logic, three adapters (File System Access, file input, memory), `openSession`, and `VaultSession`.
- `src/platform/`, exported as `@skeleton-key/kit/platform`: capability detection, the IndexedDB handle store, and the permission reducer with its effect runner.

The design rests on five decisions.

1. **One save algorithm, written once.** The conflict check, backup, rotation, and create-only logic live in a single `DirectAdapter` class that works over a small internal `FileStore` primitive (read bytes, atomic write, list, mkdir, remove). `FsAccessAdapter` and `MemoryAdapter` are `DirectAdapter` over `FsStore` and `MemoryStore`. The conformance suite then compares real behaviour differences (the store layer), not three copies of the same algorithm. `FileInputAdapter` is separate because it cannot write.
2. **Scanning is a pure function.** `planScan` and `resolveEntries` decide which entries are kept, how paths normalise, how duplicates collapse and when `FOLDER_TOO_LARGE` applies. All three adapters call them (Req 3.10).
3. **Everything impure is injected.** Hashing (`Hasher`), time (`now`), ids (`nextId`), `fetch`, `download`, `indexedDB`, `showDirectoryPicker` and the permission environment come in through `deps` objects. Tests pass a stub hasher, a fixed clock and a counter. No module reads a clock or `Math.random` (Req 1.5, PP-1, PP-2).
4. **Browser types are structural.** The kit's `tsconfig` does not depend on the DOM lib for these APIs. `DirHandleLike`, `FileHandleLike`, `WritableLike` and `FileLike` are minimal structural interfaces. The real browser objects satisfy them, and so does `FakeDirectoryHandle`.
5. **The permission machine is a pure reducer** with an effect runner on the outside (PP-7). User gestures are a flag on the event, and the reducer refuses to emit a prompting effect without it.

### Research summary

- **File System Access API.** `FileSystemWritableFileStream` writes to a swap file and replaces the target only on `close()`. A failed write or an `abort()` leaves the original intact. `getFileHandle(name, { create: true })` creates an empty file at once in Chromium, so a create-only write that fails afterwards leaves an empty file unless we remove it ourselves (design of `addFile`, below). There is no exclusive-create flag and no locking, which is why the check-then-write race stays a documented limitation (D-5, Req 7.21). Sources: [MDN, FileSystemFileHandle.createWritable](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createWritable), [MDN, FileSystemDirectoryHandle](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemDirectoryHandle).
- **Permissions.** `queryPermission` and `requestPermission` live on the handle. `requestPermission` and `showDirectoryPicker` need transient user activation, which is why the reducer carries `userGesture` (D-21). Source: [MDN, FileSystemHandle.requestPermission](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemHandle/requestPermission).
- **Directory input.** `webkitRelativePath` starts with the selected folder's name, so stripping the first segment gives the in-vault path (architecture §3.2).
- **Hashing.** `crypto.subtle.digest('SHA-256', bytes)` is available in browsers (secure contexts) and in Node 20 as `globalThis.crypto`, so the default `Hasher` needs no dependency, and tests can run in the `node` Vitest environment with no DOM shim.
- **Backup names.** Plain `-<n>` suffixes do not sort chronologically as strings (see "Backup names" below). The design fixes this with a padded suffix and a stem-based comparison.

## Architecture

```mermaid
flowchart TB
  subgraph platform["platform/ (browser glue, no vault knowledge)"]
    cap["detectCapabilities / chooseMode"]
    perm["permissionReducer + createPermissionController"]
    hs["HandleStore (IndexedDB: handles, preferences)"]
  end
  subgraph storage["storage/"]
    sess["openSession → VaultSession (save queue, addDocuments)"]
    contract["VaultAdapter contract + StorageError"]
    direct["DirectAdapter (conflict check, backups, create-only)"]
    scan["scan.ts: planScan, resolveEntries (pure)"]
    fsA["FsAccessAdapter = DirectAdapter + FsStore"]
    memA["MemoryAdapter = DirectAdapter + MemoryStore"]
    inA["FileInputAdapter (read-only, download)"]
  end
  core["core/ (pure): parseVault, serializeVault, migrate, reconcile, toRelPath, sanitizeFileName, uniqueName, defineApp"]
  sess --> contract
  sess --> core
  direct --> scan
  inA --> scan
  fsA --> direct
  memA --> direct
  contract -.implemented by.-> direct
  contract -.implemented by.-> inA
  perm --> hs
  sess -. "never imports" .-> platform
```

`storage/` does not import `platform/`. The UI (spec 3a) wires them: the permission controller produces a handle, `FsAccessAdapter.fromHandle` wraps it, `openSession` loads it. Both modules import core only through `../core` (index) and each other only through `index.ts` files (Req 1.3).

### File layout

```
packages/skeleton-key/src/storage/
  index.ts            public entry (types, adapters, openSession, error keys)
  errors.ts           StorageError, SessionError, storageErrorKey, mapDomError
  types.ts            VaultAdapter, AdapterCapabilities, FileEntry, FileVersion, WriteOutcome, deps types
  hash.ts             Hasher type, subtleSha256, toHex
  scan.ts             isJunkName, planScan, resolveEntries, DEFAULT_MAX_FILES
  backup-names.ts     formatStamp, backupName, compareBackupNames, nextBackupName
  pool.ts             mapLimit(items, limit, fn)
  file-store.ts       FileStore interface (internal)
  direct-adapter.ts   DirectAdapter
  fs-access/
    types.ts          DirHandleLike, FileHandleLike, WritableLike
    fs-store.ts       FsStore implements FileStore
    adapter.ts        FsAccessAdapter (pick, fromHandle)
  memory/
    memory-store.ts   MemoryStore implements FileStore (+ failure/touch hooks)
    adapter.ts        MemoryAdapter (fromFiles, fromManifest, simulate*)
  file-input/
    adapter.ts        FileInputAdapter.fromFileList
  session/
    session.ts        openSession, VaultSession
    add-documents.ts  addDocuments
    empty-vault.ts    createEmptyVault
packages/skeleton-key/src/platform/
  index.ts
  capabilities.ts     detectCapabilities, chooseMode
  permissions.ts      permissionReducer, createPermissionController
  handle-store.ts     createHandleStore
packages/skeleton-key/test/
  support/fake-directory-handle.ts   FakeDirectoryHandle (+ failure injection, permission state, call counters)
  support/stubs.ts                   stubHasher, fixedClock, counterIds, testConfig
  support/conformance.ts             adapter factories used by the suite
  arbitraries.ts                     (extended) seeded folders, command generators, permission events
  storage.*.test.ts / platform.*.test.ts
packages/skeleton-key/playground/    dev-only page (not part of `exports`, not built for apps)
docs/testing/storage-manual.md
```

Module export names in `storage/index.ts` are checked by a test: none starts with `remove`, `delete`, `rename`, `overwrite` or `truncate` (Req 2.10).

## Components and Interfaces

All code below is TypeScript strict with `noUncheckedIndexedAccess`. `Result`, `ok`, `err`, `RelPath` and friends come from core.

### Errors

```ts
// storage/errors.ts
export type StorageError =
  | 'UNSUPPORTED' | 'ABORTED' | 'BLOCKED_FOLDER' | 'PERMISSION_PROMPT_NEEDED' | 'PERMISSION_DENIED'
  | 'NOT_FOUND' | 'CONFLICT' | 'BACKUP_FAILED' | 'WRITE_FAILED' | 'QUOTA_EXCEEDED'
  | 'FOLDER_TOO_LARGE' | 'ALREADY_EXISTS';

export type SessionError =
  | StorageError
  | 'WRONG_APP' | 'NO_CATEGORY' | 'NO_FILES' | 'SESSION_CLOSED'
  | { code: 'INVALID_VAULT'; cause: VaultErrorCode | MigrationErrorCode; pointer?: string };
```

`INVALID_VAULT` is the only structured error. It carries the core code and JSON pointer, never a value (Req 13.3). To keep call sites uniform, `SessionResult<T> = Result<T, SessionError>` and a helper `errorCode(e: SessionError): string` returns `'INVALID_VAULT'` for the object form.

```ts
export const storageErrorKey = (e: StorageError | SessionError): MessageKey =>
  `storage.error.${errorCode(e)}`;            // Req 2.9: stable i18n key, no values
```

`mapDomError(e: unknown, ctx: 'read' | 'write' | 'pick', permission?: PermissionState): StorageError` maps a thrown value by its `name` only (never `message`, which can contain a file name):

| `name` | `ctx = read` / `write` | `ctx = pick` |
|---|---|---|
| `NotAllowedError` | `PERMISSION_PROMPT_NEEDED` if `permission === 'prompt'`, otherwise `PERMISSION_DENIED` | `BLOCKED_FOLDER` |
| `SecurityError` | `PERMISSION_DENIED` | `BLOCKED_FOLDER` |
| `NotFoundError` | `NOT_FOUND` | `NOT_FOUND` |
| `QuotaExceededError` | `QUOTA_EXCEEDED` | `QUOTA_EXCEEDED` |
| `TypeMismatchError` | `ALREADY_EXISTS` (a folder where a file was expected, or the reverse) | `UNSUPPORTED` |
| `AbortError` | `WRITE_FAILED` | `ABORTED` |
| `TypeError` (picker missing) | `WRITE_FAILED` | `UNSUPPORTED` |
| anything else | `NOT_FOUND` for `read`, `WRITE_FAILED` for `write` | `UNSUPPORTED` |

The `pick` column for `NotAllowedError` and `SecurityError` is an inference about how Chromium reports a refused system folder. The manual checklist verifies it (Req 18.2).

### Contract and shared types

```ts
// storage/types.ts
export interface AdapterCapabilities {
  write: 'direct' | 'download' | 'memory';
  createFolders: boolean; addFiles: boolean; backups: boolean; reconnect: boolean;
}
export type FileEntry   = { path: RelPath; name: string; size: number; lastModified: number; type: string };
export type FileVersion = { lastModified: number; size: number; sha256: string };   // sha256: lower-case hex
export type WriteOutcome =
  | { kind: 'written'; version: FileVersion }
  | { kind: 'downloaded' }
  | { kind: 'in-memory'; version: FileVersion };

export interface VaultAdapter {            // as architecture §3.1
  readonly kind: 'fs-access' | 'file-input' | 'memory';
  readonly capabilities: AdapterCapabilities;
  readonly displayName: string;            // the folder's own name, never a path (Req 2.2)
  listFiles(opts?: { maxFiles?: number }): Promise<Result<FileEntry[], StorageError>>;
  readFile(path: RelPath): Promise<Result<Blob, StorageError>>;
  readVault(): Promise<Result<{ text: string; version: FileVersion } | null, StorageError>>;
  writeVault(text: string, expected: FileVersion | null): Promise<Result<WriteOutcome, StorageError>>;
  writeConflictCopy(text: string): Promise<Result<RelPath, StorageError>>;
  createFolders(paths: RelPath[]): Promise<Result<void, StorageError>>;
  addFile(path: RelPath, data: Blob): Promise<Result<FileEntry, StorageError>>;
}

export interface AdapterDeps {
  dataDir: `_${string}`;                   // from AppConfig, validated by defineApp (D-20)
  sha256: Hasher;                          // default: subtleSha256
  now: () => number;                       // epoch ms, injected (Req 7.9)
}
export type Hasher = (bytes: Uint8Array) => Promise<string>;
```

`displayName` of `FsAccessAdapter` is `handle.name`. A name containing a path separator cannot occur on real handles, and `fromHandle` replaces one with the empty string defensively.

### Scanning (pure, shared)

```ts
// storage/scan.ts
export const DEFAULT_MAX_FILES = 5_000;

/** Junk by file name only: Thumbs.db, desktop.ini (case-insensitive), *.crswap, *.gdoc, *.gsheet, ~$*, dotfiles. */
export function isJunkName(name: string): boolean;

export interface RawEntry<T> { segments: readonly string[]; ref: T }   // ref: handle, File, or memory key
export interface PlannedEntry<T> { path: RelPath; refs: readonly T[] } // refs: more than one when names collide after NFC

export function planScan<T>(
  raw: readonly RawEntry<T>[],
  dataDir: string,
  maxFiles: number,
): Result<PlannedEntry<T>[], 'FOLDER_TOO_LARGE'>;

export function resolveEntries<T>(
  planned: readonly PlannedEntry<T>[],
  meta: ReadonlyMap<T, { size: number; lastModified: number; type: string; rawName: string }>,
): FileEntry[];
```

`planScan` algorithm:

1. Drop an entry when its first segment equals `dataDir` after NFC and case-folding (macOS and Windows file systems are case-insensitive), when any segment starts with `.`, or when `isJunkName(last segment)`.
2. Build the path with `toRelPath(segments.join('/'))`. A failed result drops that entry (Req 3.5).
3. Group by path. If the number of groups exceeds `maxFiles`, return `FOLDER_TOO_LARGE` (Req 3.7). The count is taken before any metadata is read, so a huge folder fails fast. Walkers stop collecting once `maxFiles * 2 + 1` raw entries are seen, since a larger raw count can still collapse after dedupe only through NFC collisions, which are rare. If the walker hits that cap, it returns `FOLDER_TOO_LARGE` directly.
4. Return groups sorted by code-point order of `path` (compare with `a < b` on strings, which is UTF-16 order; for an exact code-point order the comparator iterates `codePointAt`. A unit test pins the difference using an astral-plane name).

`resolveEntries` picks, per group, the ref with the greatest `lastModified`, then the smallest `size`, then the smallest `rawName` by code point (Req 3.4, deterministic), and builds the `FileEntry` with `name` = last path segment. The scan result of every adapter is `resolveEntries(planScan(...))`, so P28 compares only walkers and metadata readers.

`mapLimit<T, R>(items, limit, fn)` in `pool.ts` runs at most `limit` async calls at once and preserves order. `FsStore` calls it with `limit = 8` and records the high-water mark of concurrent calls, which a unit test asserts (Req 3.8).

### FileStore (internal primitive)

```ts
// storage/file-store.ts  (not exported from index.ts)
export interface StoredFile { bytes: Uint8Array; lastModified: number; type: string }

export interface FileStore {
  /** Every file in the folder (all depths), unfiltered. Aborts early with FOLDER_TOO_LARGE past `cap`. */
  walk(cap: number): Promise<Result<RawEntry<unknown>[], StorageError>>;
  stat(refs: readonly unknown[]): Promise<Result<Map<unknown, { size: number; lastModified: number; type: string; rawName: string }>, StorageError>>;
  read(path: RelPath): Promise<Result<StoredFile, StorageError>>;              // NOT_FOUND when missing
  blob(ref_or_path: RelPath | unknown): Promise<Result<Blob, StorageError>>;
  /** Replace-or-create. All-or-nothing: on any error the previous content is untouched. */
  writeAtomic(path: RelPath, data: Blob | Uint8Array, mode: 'replace' | 'create-only'): Promise<Result<{ lastModified: number }, StorageError>>;
  mkdirs(paths: readonly RelPath[]): Promise<Result<void, StorageError>>;
  list(dir: RelPath): Promise<Result<string[], StorageError>>;                // file names in one folder; [] when the folder is missing
  /** Internal only. DirectAdapter calls it for backups/ rotation and for cleanup of a file it just created. */
  remove(path: RelPath): Promise<Result<void, StorageError>>;
}
```

`DirectAdapter` enforces that `remove` is called only for (a) a path under `<dataDir>/backups/`, or (b) a path it created itself in the same call (`addFile` cleanup). No other call site exists, and a unit test greps `direct-adapter.ts` for `.remove(` call sites to keep it that way.

`writeAtomic` in `create-only` mode returns `ALREADY_EXISTS` when a file or a folder is at the path. A per-store `Set<RelPath>` of in-flight create-only paths makes a second concurrent call to the same path return `ALREADY_EXISTS` without touching the disk (Req 9.6, in-process only; a race with another browser tab or process cannot be excluded, because the API has no exclusive create, and the manual checklist says so).

### DirectAdapter

```ts
// storage/direct-adapter.ts
export class DirectAdapter implements VaultAdapter {
  constructor(args: {
    kind: 'fs-access' | 'memory';
    store: FileStore;
    displayName: string;
    capabilities: AdapterCapabilities;
    deps: AdapterDeps;
  });
}
```

Paths: `vaultPath = <dataDir>/vault.json`, `backupsDir = <dataDir>/backups`, `conflictsDir = <dataDir>/conflicts`, all built by `toRelPath`.

**`listFiles(opts)`**: `store.walk(cap)`, `planScan`, `store.stat` (the store applies `mapLimit(…, 8)` internally), `resolveEntries`.

**`readVault()`**: `store.read(vaultPath)`. `NOT_FOUND` becomes `ok(null)` (Req 8.2). Otherwise decode UTF-8 once, hash the same bytes (Req 8.4), and return `{ text, version: { lastModified, size: bytes.length, sha256 } }`.

**`writeVault(text, expected)`**, decision table (Req 7.1 to 7.7):

| On disk | `expected` | Result |
|---|---|---|
| missing | `null` | write, no backup (Req 7.3) |
| missing | not null | `CONFLICT`, no write (7.2) |
| present | `null` | `CONFLICT`, no write (7.4) |
| present | not null, hash equals `expected.sha256` | proceed (7.6), even if `lastModified` or `size` differ |
| present | not null, hash differs | `CONFLICT`, no write (7.7), even if `lastModified` and `size` match |

```mermaid
flowchart TD
  A[writeVault text, expected] --> B[store.read vault.json]
  B -->|PERMISSION / other error| X[return error, nothing written]
  B --> C{decision table}
  C -->|CONFLICT| Z[return CONFLICT]
  C -->|missing and expected null| W
  C -->|hash matches| D[list backups/ → pick name]
  D --> E[writeAtomic backups/name, create-only, bytes read in step B]
  E -->|error| F[BACKUP_FAILED, or the permission code; vault.json untouched]
  E --> G[rotate: remove oldest until 10 remain; failure ignored]
  G --> W[writeAtomic vault.json, replace]
  W -->|error| H[WRITE_FAILED / QUOTA_EXCEEDED / permission code]
  W --> I[version = sha256 of written bytes, size, lastModified from store]
  I --> J[written, version]
```

Details:

- The bytes that are backed up are the bytes read in step B, not a second read. Backup content therefore equals what the hash was checked against (Req 7.15, 8.4).
- A backup error maps to `BACKUP_FAILED`, except a permission code, which passes through so the session can move to `needs-permission` (D-21). Both leave `vault.json` untouched (Req 7.12, 7.13).
- Rotation lists `backups/`, keeps names that match the backup pattern, sorts with `compareBackupNames`, and removes the oldest beyond 10. A failed removal is ignored, and the next save tries again. P30 does not inject `remove` failures.
- The returned version uses the `lastModified` that `writeAtomic` reports (`getFile()` after `close()` for `FsStore`) and the hash of the bytes just written (Req 7.14).

**`writeConflictCopy(text)`**: name from `nextBackupName(now, existingConflictNames)`, then `writeAtomic(conflicts/<name>, 'create-only')`. `ALREADY_EXISTS` (a race on the name) retries with the next suffix, up to 3 times, then `WRITE_FAILED`. Errors map to `WRITE_FAILED` or `QUOTA_EXCEEDED`. A copy is never overwritten (Req 7.17, 7.18).

**`createFolders(paths)`**: `store.mkdirs`. Existing folders and their content stay unchanged (Req 5.11).

**`addFile(path, data)`**:

1. If `path` is inside `<dataDir>/` return `UNSUPPORTED` (Req 9.3).
2. `store.mkdirs([parent])`, then `store.writeAtomic(path, data, 'create-only')`.
3. On `ALREADY_EXISTS`, return it and touch nothing (Req 9.2).
4. If `writeAtomic` fails after the file entry was created, `FsStore` calls `remove` on the entry it created and returns `WRITE_FAILED` or `QUOTA_EXCEEDED` (Req 9.4). `FsStore` knows it created the entry because the create-only pre-check proved nothing existed. If the cleanup itself fails, the code is still returned and the empty file is reported by the next reconcile as an unreviewed file, which the user can see.
5. On success, return the `FileEntry` (`path`, `name`, `size = data.size`, `lastModified` from the store, `type = data.type`).

When `capabilities.addFiles` is false, `createFolders` and `addFile` return `UNSUPPORTED` before any other work (Req 2.6, 2.7).

### Backup names

```ts
// storage/backup-names.ts
export function formatStamp(ms: number): string;                  // 'YYYYMMDDTHHMMSSZ', UTC, from new Date(ms) fields (an argument is given, so no clock read)
export function backupName(stamp: string, n: number): string;     // n = 1 → 'vault-<stamp>.json'; n ≥ 2 → 'vault-<stamp>-<nnn>.json' (3-digit zero padded)
export function parseBackupName(name: string): { stamp: string; n: number } | null;
export function compareBackupNames(a: string, b: string): number; // by stamp, then n
export function nextBackupName(nowMs: number, existing: readonly string[]): string | null;
```

**Why the padded suffix and a comparator.** Requirement 7.11 asks that the lexicographic order of backup names equal chronological order. Two plain-string problems break that: `vault-…Z-2.json` sorts before `vault-…Z.json` because `-` (0x2D) is below `.` (0x2E), and `-10` sorts before `-2`. The design pads the counter to three digits (`-002`) and defines the sort key as the name without the `.json` extension. On those keys, string order equals chronological order: the unsuffixed stem is a prefix of the suffixed ones, so it sorts first, and `-002` < `-010`. `compareBackupNames` implements exactly that key, and it is the single comparator used for rotation, for "newest", and in P30. See Deviation 15.

`nextBackupName` computes `stamp = max(formatStamp(nowMs), newest existing stamp)`, so a clock that moves backwards never creates a name that sorts before an older backup (rotation could otherwise delete the backup just written). It returns the first `n` from 1 to 999 whose name is free, and `null` when all are taken. `null` becomes `BACKUP_FAILED` (backups) or `WRITE_FAILED` (conflicts).

### FsAccessAdapter and FsStore

```ts
// storage/fs-access/types.ts  (structural; no DOM lib needed)
export interface WritableLike { write(data: Blob | Uint8Array): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }
export interface FileHandleLike { kind: 'file'; name: string; getFile(): Promise<FileLike>; createWritable(): Promise<WritableLike> }
export interface DirHandleLike {
  kind: 'directory'; name: string;
  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<DirHandleLike>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string, o?: { recursive?: boolean }): Promise<void>;
  entries(): AsyncIterable<[string, DirHandleLike | FileHandleLike]>;
  queryPermission(d?: { mode: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission(d?: { mode: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
}
export interface FileLike extends Blob { name: string; lastModified: number }

// storage/fs-access/adapter.ts
export interface FsAccessDeps extends AdapterDeps {
  showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<DirHandleLike>;
}
export const FsAccessAdapter: {
  pick(appId: string, deps: FsAccessDeps): Promise<Result<VaultAdapter, StorageError>>;   // call only from a user gesture
  fromHandle(handle: DirHandleLike, deps: AdapterDeps): VaultAdapter;                    // never prompts (Req 5.5)
};
```

`pick` returns `UNSUPPORTED` if `deps.showDirectoryPicker` is missing, otherwise calls it with `{ id: appId, mode: 'readwrite' }` and maps a rejection with `mapDomError(e, 'pick')`: `AbortError` gives `ABORTED`, `NotAllowedError` or `SecurityError` gives `BLOCKED_FOLDER`. The adapter is not given the user-gesture flag itself: the caller (the permission controller or the playground click handler) is the only code that calls `pick`, and the reducer gates it (Req 12.15, 12.16).

`FsStore` details:

- `walk`: recursive `for await (const [name, h] of dir.entries())`. Directories whose name starts with `.` and the root-level `dataDir` are skipped while walking (an optimisation: `planScan` still applies the same rules, so the result is identical). It stops at the cap.
- `stat`: `mapLimit(refs, 8, h => h.getFile())`. `rawName` is the handle name before NFC.
- `read` and `blob`: resolve the folders from the path, `getFile()`, and `arrayBuffer()` or return the file itself as the `Blob` (no copy into a store, Req 5.12).
- `writeAtomic`: `getFileHandle(name, { create: true })` (after the create-only pre-check), `createWritable()`, `write`, `close()`. If `write` or `close` throws, call `abort?.()` best-effort so the swap is discarded. The `lastModified` returned comes from `getFile()` after `close()`.
- Errors: every `catch` calls `mapDomError(e, ctx, await handle.queryPermission({ mode: 'readwrite' }).catch(() => undefined))`.

### MemoryAdapter and MemoryStore

```ts
export interface MemoryFileSeed { bytes: Uint8Array | string; lastModified?: number; type?: string }
export const MemoryAdapter: {
  fromFiles(files: Record<string, MemoryFileSeed>, deps: AdapterDeps & { displayName?: string }): MemoryAdapter;
  fromManifest(url: string, fetchFn: FetchLike, deps: AdapterDeps & { displayName?: string }): Promise<Result<MemoryAdapter, StorageError>>;
};
export interface MemoryAdapter extends VaultAdapter {
  simulateExternalEdit(text: string): void;
  simulateTouch(): void;
  simulateFailure(op: 'backup' | 'write' | 'addFile' | 'createFolders' | 'listFiles' | 'readFile', code: StorageError): void;
  snapshot(): ReadonlyMap<string, Uint8Array>;      // tests only: raw view for assertions
}
type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; arrayBuffer(): Promise<ArrayBuffer>; headers?: { get(n: string): string | null } }>;
```

`MemoryStore` keeps `Map<string, StoredFile>` keyed by the raw path string (so NFC and NFD siblings can coexist, as on a Linux disk) and a `Set<string>` of folders. File times come from `deps.now()`. A write sets `lastModified = max(previous + 1, now())` so that two writes in the same millisecond still change `lastModified`, which keeps touch-only and real edits distinguishable by time in tests.

`simulateFailure(op, code)` stores a one-shot entry. The store infers the op from the target path: a write under `<dataDir>/backups/` is `backup`, a write to `<dataDir>/vault.json` is `write`, any other write is `addFile`. `simulateExternalEdit` replaces the bytes of `vault.json` with a new `lastModified` from the clock. `simulateTouch` changes `lastModified` only.

`fromManifest(url, fetchFn)`:

1. Resolve `url` with `new URL(url, base)` where `base` is `deps.baseUrl` or the URL itself if absolute. Anything that does not resolve to the same origin as `url` returns `UNSUPPORTED`. The check runs on the manifest URL and on every listed file URL, before any fetch of that URL (Req 4.2, 4.3).
2. Manifest shape: `{ files: { path: string; type?: string; lastModified?: number }[] }`, validated by a hand-written guard (no Zod import in `storage/`, to keep the dependency one-way and small). A failed fetch, a non-OK status, invalid JSON, or the wrong shape returns `NOT_FOUND` (Req 4.4).
3. Files are fetched with `mapLimit(…, 8)`. A failed file fetch returns `NOT_FOUND`.

### FileInputAdapter

```ts
export interface FileInputDeps extends AdapterDeps {
  download: (name: string, text: string) => void;         // the UI supplies an <a download> implementation
}
export const FileInputAdapter: {
  fromFileList(files: ArrayLike<FileLike & { webkitRelativePath: string }>, deps: FileInputDeps): Result<VaultAdapter, StorageError>;
};
```

- `fromFileList` copies the list into an array (a snapshot, Req 6.2). An empty list returns `NOT_FOUND` (Req 6.7). The first segment of the first `webkitRelativePath` is `displayName`. The first segment is stripped from every path (Req 6.1).
- `listFiles`: `planScan` and `resolveEntries` over the snapshot. `readFile` returns the `File` itself. `readVault` reads the snapshot's `<dataDir>/vault.json` file, if present, and hashes its bytes.
- `writeVault(text, _expected)`: `deps.download('vault.json', text)`, return `{ kind: 'downloaded' }`. A throw returns `WRITE_FAILED`. It never changes the snapshot, so `readVault` is unchanged (Req 6.3 to 6.5). No backup, no conflict check.
- `writeConflictCopy`, `createFolders`, `addFile` return `UNSUPPORTED` (Req 6.6, 2.6, 2.7).

### Demo manifest

The manifest lists files by RelPath and optional `type` and `lastModified`. Its content belongs to apps (spec 3b). The kit only defines the shape and the loader.

### VaultSession

```ts
// storage/session/session.ts
export interface SessionContext {
  today: IsoDate;               // reserved for UI selectors; the session does not read it
  now: () => number;            // epoch ms (createdAt, backup and conflict names)
  nextId: () => string;         // ids for reconcile, empty vault, new documents
}

export function openSession(
  adapter: VaultAdapter, config: AppConfig, ctx: SessionContext,
): Promise<SessionResult<VaultSession>>;

export interface VaultSession {
  readonly vault: Vault;
  readonly report: ReconcileReport;
  readonly capabilities: AdapterCapabilities;
  readonly expectedVersion: FileVersion | null;     // for tests and the playground; hashes only
  readonly pendingVault: Vault | null;              // unsaved edit held after CONFLICT
  readonly hasUnsavedChanges: boolean;
  save(next: Vault): Promise<SessionResult<void>>;
  reload(): Promise<SessionResult<void>>;
  resolveConflict(choice: 'reload' | 'keep-copy'): Promise<SessionResult<void>>;
  readFile(path: RelPath): Promise<Result<Blob, StorageError>>;
  addDocuments(files: readonly File[], opts: AddOptions): Promise<SessionResult<{ documentIds: string[] }>>;
  close(): void;
}
export interface AddOptions { memberIds: string[]; category: string; title: string; mode: 'one-document' | 'separate' }
```

`File` here is the structural `FileLike`, which is also a `Blob`.

#### `openSession` and `reload` (one shared `load` routine)

1. `validateAppConfig(config)` must pass; the adapter's `dataDir` must equal `config.dataDir`, otherwise `UNSUPPORTED` (Req 13.7). A mismatch is a programmer error and is checked first.
2. `adapter.readVault()`. On error return it.
3. If `null`: `createEmptyVault(config, ctx)`:
   `{ schemaVersion: LATEST_SCHEMA_VERSION, app: config.id, vault: { id: ctx.nextId(), name: config.name, createdAt: <ISO from ctx.now(), seconds precision>, template: config.folderTemplates[0]?.id }, members: [], documents: [], dates: [], settings: {} }`. Nothing is written (Req 13.2). `expected = null`.
4. Else `JSON.parse` through core: `parseVault(text)` already runs `migrate` internally in spec 1 (`parseVault` accepts older versions through `migrate`; the task verifies this and, if not, calls `migrate` before `parseVault`). Failure returns `{ code: 'INVALID_VAULT', cause: code, pointer }`, with no file modified (Req 13.3).
5. `vault.app !== config.id` returns `WRONG_APP` (Req 13.4).
6. `adapter.listFiles()`; return its error unchanged, including `FOLDER_TOO_LARGE` (Req 13.5).
7. `reconcile(vault, diskFiles, { categories: config.categories, nextId: ctx.nextId })`, where `diskFiles` map `FileEntry` to core's `DiskFile` (`path`, `name`, `size`, `lastModified`).
8. State: `vault`, `report`, `expected` (the version from step 2, or `null`), `lastKnown = { sha256 }` of the loaded text (or `null`). The reconciled vault is not saved (Req 13.10).

`reload()` runs the same routine and replaces `vault`, `report`, `expected`. Before replacing, it runs `preserveLastSaved()` (see conflict handling) when the disk hash differs from the hash of the session's last own save.

#### Save queue

```ts
let tail: Promise<unknown> = Promise.resolve();
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job);           // a failed earlier job never blocks later ones (Req 14.6)
  tail = run.then(() => undefined, () => undefined);
  return run;
}
```

`save`, `reload`, `resolveConflict` and `addDocuments`' final save all go through `enqueue`, so they run one at a time in call order (Req 14.2). `expected` is read when a job starts, not when it is queued (Req 14.6).

Inside the job:

1. If closed, return `SESSION_CLOSED`.
2. `text = serializeVault(next)`; `outcome = adapter.writeVault(text, expected)`.
3. `written` or `in-memory`: `expected = outcome.version; vault = next; lastSaved = { text, sha256: version.sha256 }; pendingVault = null`.
4. `downloaded`: `vault = next`; `expected` unchanged (Req 14.4).
5. Error: return the code, leave `expected` and `vault` unchanged (Req 14.5, P34). On `CONFLICT`, set `pendingVault = next` and call `preserveLastSaved()` (below).

#### Conflict handling and P29

Reading P29 literally ("the last successful save is always recoverable") fails in one window: save A succeeds, a sync client overwrites `vault.json` with E, and nothing has yet noticed. A is no longer on disk and was not backed up (a backup is made only by a later successful write). No algorithm can protect A before it notices E. The design closes the window at the moment the session observes the disk:

`preserveLastSaved()`: if `lastSaved` exists and the disk content hash differs from `lastSaved.sha256`, call `adapter.writeConflictCopy(lastSaved.text)`. On success set `lastSaved = null` (so repeated reloads do not create duplicates). On failure return the error and keep `lastSaved`. It runs:

- on `CONFLICT` in `save` (best-effort here: a failure is ignored, because the later `resolveConflict` retries it),
- at the start of `reload()` and `resolveConflict('reload')` (a failure aborts the reload and returns the error, so nothing is lost),
- in `resolveConflict('keep-copy')`, after writing `pendingVault`.

Whether the disk hash differs is known from the `CONFLICT` path or from the `readVault` at the start of `reload`, so `preserveLastSaved` never needs an extra read. P29 is then stated for the moments after any session operation that reads the disk: a successful save, a `CONFLICT`, `reload` and `resolveConflict` (Deviation 16). The model asserts it after each such command and always ends a command sequence with `reload`.

`resolveConflict('reload')`: no `pendingVault` returns `NOT_FOUND` (Req 14.11). Otherwise `preserveLastSaved()`, drop `pendingVault`, run `load`. `resolveConflict('keep-copy')`: `adapter.writeConflictCopy(serializeVault(pendingVault))`; on failure return the error and keep `pendingVault` and `expected` (Req 14.10). On success `preserveLastSaved()` then `load`.

#### `addDocuments` (D-22)

```mermaid
flowchart TD
  A[addDocuments files, opts] --> B{capabilities.addFiles?}
  B -->|no| U[UNSUPPORTED]
  B -->|yes| C{files empty?}
  C -->|yes| NF[NO_FILES]
  C -->|no| D{category in config with a folder?}
  D -->|no| NC[NO_CATEGORY]
  D -->|yes| E[folder = uploadFolder ?? folderAliases 0, via toRelPath]
  E --> F[listFiles → names in folder, case-insensitive set]
  F --> G[createFolders folder]
  G --> H[for each file: sanitizeFileName, uniqueName vs set, addFile]
  H -->|ALREADY_EXISTS| R[add name to set, uniqueName again, up to 3 retries]
  R -->|exhausted| P[stop: ALREADY_EXISTS]
  H -->|other error| P2[stop: that code]
  H -->|ok| H
  H -->|all done| S[build documents, add to vault, save]
  P --> S2[build documents for files already written, add, save, return the error]
  P2 --> S2
  S -->|save error| K[keep documents in memory, return the save error]
```

Order of checks (Req 15.2 to 15.4): `UNSUPPORTED` (no `addFiles`) first, then `NO_FILES`, then `NO_CATEGORY`. `listFiles` is called once, and the set of used names in the folder is kept up to date across the files of one call, so two files with the same name in one drop get `(2)` without another listing. If `listFiles` fails, its error is returned and nothing is written.

Document building:

- `FileEntry` to `DocFile`: `{ path, fingerprint: { name, size, lastModified }, status: 'linked' }`.
- `one-document`: one `Document` with all written files in the dropped order, `title = opts.title`.
- `separate`: one `Document` per file. `title` is `opts.title` when exactly one file was dropped, otherwise the file name without extension (as `reconcile` does).
- Every document: `id = ctx.nextId()`, `reviewed: true`, `category`, `memberIds`, `tags: []`, `notes: ''`, `fields: {}`. Source `File` objects are only read (`file.name`, `file.type`, passed as the `Blob`), never changed (Req 15.15).

After files are written the session adds the documents to a copy of the vault and calls `save` (queued). If `save` fails, the session adopts the copy as its in-memory `vault` anyway, sets `hasUnsavedChanges = true`, leaves `expected` unchanged, and returns the save's error (Req 15.13). The written files are therefore linked in memory (P40). After the next `reload`, `reconcile` finds them on disk and, when the vault file never got the documents, creates unreviewed documents for them. If the vault file did get a later successful save, they are linked.

### Platform: capabilities

```ts
// platform/capabilities.ts
export interface CapabilityEnv {
  showDirectoryPicker?: unknown;
  isSecureContext?: boolean;
  document?: { createElement(tag: 'input'): { webkitdirectory?: unknown } };
  self?: unknown; top?: { location?: { href?: unknown } } | null;
  storage?: { persist?: unknown };
}
export interface CapabilityReport { fsAccess: boolean; directoryInput: boolean; secureContext: boolean; inCrossOriginFrame: boolean; persistentStorage: boolean }
export function detectCapabilities(env: CapabilityEnv): CapabilityReport;
export type Mode = 'read-write' | 'read-only' | 'demo-only';
export type ModeReason = 'FS_ACCESS' | 'FS_ACCESS_BLOCKED' | 'NO_FS_ACCESS' | 'NO_DIRECTORY_SUPPORT';
export function chooseMode(r: CapabilityReport): { mode: Mode; reason: ModeReason; key: MessageKey };   // key = `platform.mode.${reason}`
```

- `secureContext = env.isSecureContext === true`. `persistentStorage = typeof env.storage?.persist === 'function'`.
- `inCrossOriginFrame`: false when `env.top === env.self` or either is missing; otherwise true when reading `env.top.location.href` throws (cross-origin access throws `SecurityError`), false when it does not.
- `fsAccess = typeof env.showDirectoryPicker === 'function' && secureContext && !inCrossOriginFrame` (Req 10.3, 10.7).
- `directoryInput`: create an input through `env.document`, and report `'webkitdirectory' in input`. Any throw gives `false`.
- The function wraps every probe in `try/catch`, never reads `navigator.userAgent`, and returns all-false for `{}` (Req 10.2, 10.6).
- `chooseMode`: `fsAccess` gives `read-write/FS_ACCESS`. Otherwise `directoryInput` gives `read-only`, with reason `FS_ACCESS_BLOCKED` when the picker exists but the context is insecure or framed (the report cannot tell this apart from a missing picker, so the rule is "`!secureContext || inCrossOriginFrame`"), else `NO_FS_ACCESS`. Otherwise `demo-only/NO_DIRECTORY_SUPPORT`.

### Platform: handle store

```ts
export interface HandleRecord { handle: unknown; displayName: string; lastOpenedAt: number }
export interface HandleStoreDeps { indexedDB: IDBFactoryLike; now: () => number }
export interface HandleStore {
  saveHandle(appId: string, r: { handle: unknown; displayName: string }): Promise<Result<void, StorageError>>;
  loadHandle(appId: string): Promise<Result<HandleRecord | null, StorageError>>;
  getPreference(appId: string, key: string): Promise<Result<unknown | null, StorageError>>;
  setPreference(appId: string, key: string, value: string | number | boolean): Promise<Result<void, StorageError>>;
  forget(appId: string): Promise<Result<void, StorageError>>;
}
export function createHandleStore(deps: HandleStoreDeps): HandleStore;
```

Database `skeleton-key`, version 1, stores `handles` (key = app id) and `preferences` (key = `<appId>:<key>`). `saveHandle` writes exactly `{ handle, displayName, lastOpenedAt: deps.now() }`. Preference values are limited to string, number or boolean, so no vault data can be placed there by type, and a runtime guard rejects other types with `UNSUPPORTED`. `forget` deletes the handle and every preference whose key starts with `<appId>:` in one transaction. IndexedDB failures map to `WRITE_FAILED` (writes) and `NOT_FOUND` (reads when the database cannot be opened), and nothing throws (Req 11.6). `persistOnce(env)` calls `env.storage.persist()` at most once per page load and ignores the answer (Req 11.7). `IDBFactoryLike` is the structural subset (`open`) so tests inject `fake-indexeddb`'s `indexedDB`.

### Platform: permission reducer and controller

```ts
// platform/permissions.ts
export type PermissionState = 'idle' | 'picking' | 'remembered' | 'needs-permission' | 'open' | 'denied' | 'forgotten';
export type PermissionAnswer = 'granted' | 'prompt' | 'denied';
export type PermissionEvent =
  | { type: 'pick'; userGesture: boolean }
  | { type: 'picked' } | { type: 'pick-failed' }
  | { type: 'handle-found' }
  | { type: 'permission-queried'; result: PermissionAnswer }
  | { type: 'reconnect'; userGesture: boolean }
  | { type: 'permission-requested'; result: PermissionAnswer }
  | { type: 'operation-failed'; code: StorageError }
  | { type: 'forget' };
export type PermissionEffect = 'showDirectoryPicker' | 'queryPermission' | 'requestPermission' | 'clearStore';
export function permissionReducer(s: PermissionState, e: PermissionEvent): { state: PermissionState; effects: PermissionEffect[] };
```

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> picking: pick (gesture) / showDirectoryPicker
  picking --> open: picked
  picking --> idle: pick-failed
  idle --> remembered: handle-found / queryPermission
  remembered --> open: permission-queried granted
  remembered --> needs_permission: permission-queried prompt or denied
  needs_permission --> needs_permission: reconnect (gesture) / requestPermission
  needs_permission --> open: permission-requested granted
  needs_permission --> denied: permission-requested denied
  open --> needs_permission: operation-failed PERMISSION_*
  idle --> forgotten: forget / clearStore
  picking --> forgotten: forget / clearStore
  remembered --> forgotten: forget / clearStore
  needs_permission --> forgotten: forget / clearStore
  open --> forgotten: forget / clearStore
  denied --> forgotten: forget / clearStore
```

Transition table (every cell not listed here is a no-op: same state, no effects, including `pick`/`reconnect` without `userGesture: true`, Req 12.13, 12.14):

| State | Event | New state | Effects |
|---|---|---|---|
| `idle` | `pick` (gesture) | `picking` | `showDirectoryPicker` |
| `picking` | `picked` | `open` | — |
| `picking` | `pick-failed` | `idle` | — |
| `idle` | `handle-found` | `remembered` | `queryPermission` |
| `remembered` | `permission-queried` granted | `open` | — |
| `remembered` | `permission-queried` prompt/denied | `needs-permission` | — |
| `needs-permission` | `reconnect` (gesture) | `needs-permission` | `requestPermission` |
| `needs-permission` | `permission-requested` granted | `open` | — |
| `needs-permission` | `permission-requested` denied | `denied` | — |
| `open` | `operation-failed` (`PERMISSION_PROMPT_NEEDED`/`PERMISSION_DENIED`) | `needs-permission` | — |
| any | `forget` | `forgotten` | `clearStore` |

`permissionReducer` is a pure switch over `(state, event.type)`; events without `userGesture: true` on `pick` or `reconnect`, and any `(state, event)` pair not in the table, return `{ state, effects: [] }` unchanged (Req 12.13, 12.14). Only `pick` and `reconnect` ever appear with a `userGesture` field, and only those two event types ever produce `showDirectoryPicker` or `requestPermission` (Req 12.15), which a unit test checks by inspecting every entry of the table above.

```ts
export interface PermissionControllerDeps {
  pickFolder: (gesture: boolean) => Promise<Result<VaultAdapter, StorageError>>;   // wraps FsAccessAdapter.pick
  queryPermission: () => Promise<PermissionAnswer>;
  requestPermission: (gesture: boolean) => Promise<PermissionAnswer>;             // throws if gesture is false (defensive)
  clearStore: () => Promise<void>;
}
export interface PermissionController {
  readonly state: PermissionState;
  pick(): Promise<void>;           // caller: a click handler. Sets userGesture: true itself.
  reconnect(): Promise<void>;      // caller: a click handler. Sets userGesture: true itself.
  reportFailure(code: StorageError): void;
  forget(): Promise<void>;
  subscribe(fn: (s: PermissionState) => void): () => void;
}
export function createPermissionController(initial: PermissionState, deps: PermissionControllerDeps): PermissionController;
```

The controller is the only place that sets `userGesture: true`, and it does so only inside `pick()` and `reconnect()`, which the UI calls directly from a DOM click handler (Req 12.16, 16.5). It never calls `reconnect()` on load or from a timer. `requestPermission` in the deps is defensive: a real browser call requires transient activation anyway, so a `false` gesture here would already fail at the browser level; the controller's own gating is what the property tests check.

## Data Models

No new persisted shape. `VaultSession` operates on core's `Vault` (spec 1). New runtime-only shapes, already typed above: `AdapterCapabilities`, `FileEntry`, `FileVersion`, `WriteOutcome`, `HandleRecord`, `CapabilityReport`, `PermissionState`/`PermissionEvent`. None of them is serialised to `vault.json`; `HandleRecord` is the only one persisted, and only in IndexedDB (Req 11.3).

The Backup_Name grammar: `vault-\d{8}T\d{6}Z(-\d{3})?\.json`, matched by `parseBackupName` with a regular expression; a `backups/` entry that does not match is ignored by rotation and by "newest" (so a user's own file placed there by mistake is never deleted or treated as a version).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

All properties use fast-check with Vitest. Pure-function properties use plain `fc.assert(fc.property(...))`. The adapter- and session-level properties are **stateful**, built with `fc.asyncModelRun` (or `fc.asyncModelRun`-compatible hand-rolled command interpreters where the model is simpler than a full command class hierarchy — see each property). Shared arbitraries live in `packages/skeleton-key/test/arbitraries.ts`; `numRuns` reads `FC_NUM_RUNS`, default 100.

A shared **reference model** (`test/support/storage-model.ts`) tracks, for a hypothetical folder: a map of path to bytes, a map of backup name to bytes, a map of conflict name to bytes, the permission state and the last error injected. Every stateful property runs the same command set against both the real adapter (over `FakeDirectoryHandle`, `MemoryAdapter`, or the reducer) and the model, and compares the two after each command and at the end.

### Property 28: Conformance

*For any* seeded folder (a set of file paths with bytes, including junk files, dotfiles, nested folders and NFC/NFD name variants) and *for any* `maxFiles` at or above the seeded file count, listing it through `FsAccessAdapter` (over `FakeDirectoryHandle`), `FileInputAdapter`, and `MemoryAdapter` SHALL return the same array of `FileEntry` (by `path`, `size`, `lastModified`, `type`), sorted the same way, with the same files excluded.

**Validates: Requirements 3.1, 3.2, 3.3, 3.9, 3.10**

- **Arbitrary:** `arbSeededFolder()` generates a `Record<RelPath-ish string, { bytes, lastModified, type }>` plus junk entries (one of the fixed junk names, placed at a random depth) and plus an NFC/NFD pair for a Latin+combining-mark name, from the same seed. A sibling arbitrary builds the three adapters from the same seed via `test/support/conformance.ts`.
- **Check:** not stateful; a single-shot property (`fc.property`, not `asyncModelRun`) that builds the folder once per run and compares three `listFiles()` results.
- **Test file:** `test/storage.conformance.property.test.ts`, named `storage-P28 conformance: adapters agree`.

### Property 29: No lost writes

*For any* sequence of commands drawn from `save(vault)`, `simulateExternalEdit(text)`, `simulateTouch()` and `reload()` run against a `MemoryAdapter`-backed session, after every command that reads the disk (a successful `save`, a `save` returning `CONFLICT`, or a `reload`) the text last successfully saved by this session SHALL be recoverable: it SHALL equal the current `vault.json` content, or appear byte-for-byte in `backups/`, or appear byte-for-byte in `conflicts/`.

**Validates: Requirements 7.19, 14.9**

- **Model:** the reference model's `diskVaultText`, `backups: Map<name, text>`, `conflicts: Map<name, text>`, plus the test harness's own `lastSessionSave: string | null` (set after a successful `save`, cleared by nothing — it is the oracle, not session state).
- **Commands:** `SaveCommand(serialisedVaultFromArb())`, `ExternalEditCommand(text)`, `TouchCommand()`, `ReloadCommand()`. Each command's `run(model, real)` calls the matching session method, updates the model's disk/backup/conflict maps from the model's own copy of the algorithm (a simplified reimplementation: conflict-by-hash, backup-before-write, rotate-to-10), and the postcondition checks the invariant above against the real `MemoryAdapter`'s snapshot.
- **Arbitraries:** `arbVault()` (from spec 1's `test/arbitraries.ts`) for save payloads; a `fc.string()` for raw external edits; `fc.commands([...], { maxCommands: 30 })`.
- **Test file:** `test/storage.session.no-lost-writes.property.test.ts`, named `storage-P29 session: no lost writes`.

### Property 30: Backup rotation

*For any* sequence of `save(vault)` commands (at least one) run against a `MemoryAdapter`-backed session, after each save that writes to an existing `vault.json`: `backups/` SHALL contain at most 10 files, every name SHALL match the Backup_Name grammar, the names SHALL be totally ordered by `compareBackupNames` consistent with the order the backups were created in, and the newest backup's content SHALL equal the `vault.json` content from immediately before that save.

**Validates: Requirements 7.8, 7.9, 7.10, 7.11, 7.15**

- **Model:** a simple array of `{ name, text }` in creation order, capped at 10 by dropping the oldest after each push.
- **Commands:** `SaveCommand(vault)` only, with a clock arbitrary that can repeat or go backwards (`fc.array(fc.integer(), …)` mapped into a non-strictly-increasing sequence) to exercise the `-002` suffix and the backwards-clock guard in `nextBackupName`.
- **Postcondition:** reads `backups/` from the `MemoryAdapter` snapshot after each command (skipped for the first save, which has nothing to back up) and compares count, name order and newest content against the model.
- **Test file:** `test/storage.backup-rotation.property.test.ts`, named `storage-P30 backups: rotation`.
- A plain-value unit property (not stateful) also covers `compareBackupNames` directly: *for any* two valid timestamps and suffix numbers, `compareBackupNames(backupName(t1, n1), backupName(t2, n2)) < 0` iff `(t1, n1) <(lexicographic) (t2, n2)`. Same test file, a second `it`.

### Property 31: Conflict accuracy

*For any* sequence of commands drawn from `save(vault)`, `simulateExternalEdit(text)` and `simulateTouch()` run against a `MemoryAdapter`-backed session, a `save` call SHALL return `CONFLICT` if and only if the bytes of `vault.json` on disk at that moment differ from the bytes the session last loaded or saved — regardless of whether `simulateTouch()` ran in between.

**Validates: Requirements 7.5, 7.6, 7.7, 14.14**

- **Model:** `diskText: string`, `sessionKnownText: string | null` (updated on load, successful save, and `reload`).
- **Commands:** `SaveCommand`, `ExternalEditCommand(text)` (sets `diskText` to a value possibly equal to or different from the current one — the arbitrary includes a "same text" branch deliberately), `TouchCommand` (no text change).
- **Postcondition:** `save`'s result is `CONFLICT` iff `model.diskText !== model.sessionKnownText` at the time of the call (checked against the real session's returned `Result`).
- **Test file:** `test/storage.conflict-accuracy.property.test.ts`, named `storage-P31 conflict: iff content differs`.

### Property 32: Scan hygiene

*For any* seeded folder containing a mix of ordinary files, junk files (by the fixed junk-name list), dotfiles, and files inside the configured data folder, and *for any* `maxFiles` from 0 up to twice the ordinary-file count: `listFiles()` SHALL never return a path that starts with the data folder segment, a junk file, or a duplicate path; every returned path SHALL satisfy `toRelPath` unchanged; and when the number of non-excluded files exceeds `maxFiles`, the result SHALL be `FOLDER_TOO_LARGE` with no partial list, otherwise the result SHALL list every non-excluded file exactly once.

**Validates: Requirements 3.2, 3.3, 3.4, 3.5, 3.6, 3.7**

- **Arbitrary:** `arbScanFolder()` — a map from path segments to a flag (`'ordinary' | 'junk' | 'in-data-dir' | 'dotfile-dir'`), plus a chosen `dataDir` name, plus an occasional duplicate pair of paths differing only by NFC/NFD.
- **Check:** single-shot property over `planScan` + `resolveEntries` directly (the pure functions), run once per adapter kind to confirm each adapter calls them unchanged (three assertions per case, cheap since no I/O is needed beyond the `MemoryAdapter`/`FakeDirectoryHandle` seeding already built for P28).
- **Test file:** `test/storage.scan-hygiene.property.test.ts`, named `storage-P32 scan: hygiene and maxFiles`.

### Property 33: Permission state machine

*For any* sequence of `PermissionEvent` values, *for any* assignment of `userGesture` on `pick` and `reconnect` events, running them one at a time through `permissionReducer` starting from `idle` SHALL only ever produce `(state, event) → newState` pairs listed in the transition table, SHALL emit `showDirectoryPicker` or `requestPermission` only for events carrying `userGesture: true`, and, when the same sequence drives a `createPermissionController` wired to a `FakeDirectoryHandle`, `requestPermission` SHALL be called on the handle only as many times as the reducer emitted that effect from a gestured event.

**Validates: Requirements 12.2 to 12.16, 16.5**

- **Model:** the transition table itself, encoded as a lookup; the "model" and "real" are the same function for the pure half, so this half is a single-shot property (`fc.property`) checking the implementation against the literal table, not `asyncModelRun`.
- **Stateful half:** `fc.commands` over `{ type: 'event'; event: PermissionEvent }` driving a `PermissionController` built from a `FakeDirectoryHandle`; the model tracks expected state and a running count of ungestured `pick`/`reconnect` calls (always 0 effects); the postcondition asserts `controller.state` matches and `fakeHandle.requestPermissionCallCount` only increased on gestured `reconnect` events that the table says produce the effect.
- **Arbitrary:** `arbPermissionEvent()` generates every event type with `userGesture` skewed towards both `true` and `false` (`fc.boolean()`), and `permission-queried`/`permission-requested` results across all three `PermissionAnswer` values.
- **Test file:** `test/platform.permission-reducer.property.test.ts`, named `storage-P33 permissions: only listed transitions and gesture-only prompts`.

### Property 34: Failure safety

*For any* sequence of `save(vault)` commands run against a `MemoryAdapter`-backed session where, before each save, at most one of `BACKUP_FAILED`, `WRITE_FAILED` or `QUOTA_EXCEEDED` is injected for that save's backup-or-write step, a save that returns one of those codes SHALL leave `vault.json`'s content and the session's `expected` version exactly as they were immediately before the call.

**Validates: Requirements 7.12, 7.13, 14.5**

- **Model:** `diskText`, `expectedVersion` snapshotted before each command; the postcondition on a failing command asserts both are unchanged; on a succeeding command the model updates normally (reusing the P29/P31 update logic).
- **Commands:** `SaveCommand(vault, injectedFailure?: { op: 'backup' | 'write'; code })`, which calls `adapter.simulateFailure(...)` immediately before `session.save(vault)`.
- **Test file:** `test/storage.failure-safety.property.test.ts`, named `storage-P34 failure: vault.json and expected unchanged`.

### Property 39: Create-only

*For any* sequence of `addFile(path, bytes)` calls (including repeats of the same path and concurrent pairs targeting the same path, modelled by issuing both before resolving either) run against an adapter with `capabilities.addFiles`, a file that existed before the sequence SHALL keep its original bytes and `lastModified` throughout, and every call that returns `ok` SHALL have produced a file whose bytes exactly equal the bytes passed to that call.

**Validates: Requirements 9.1, 9.2, 9.5, 9.6**

- **Model:** `Map<path, { bytes, lastModified, owner: callIndex }>`, seeded with a few pre-existing files. A command either targets a fresh random path or, with higher weight, an already-used path (to force `ALREADY_EXISTS`).
- **Commands:** `AddFileCommand(path, bytes)`; a `ParallelAddFileCommand(path, bytesA, bytesB)` issues two `addFile` calls on the same path without awaiting the first, to model the race in Req 9.6, and asserts exactly one resolves `ok`.
- **Real target:** run once against `MemoryAdapter` and once against `FsAccessAdapter` over `FakeDirectoryHandle` (both declare `addFiles: true`), reusing `test/support/conformance.ts`.
- **Test file:** `test/storage.add-file-create-only.property.test.ts`, named `storage-P39 addFile: create-only`.

### Property 40: Add-then-fail safety

*For any* `addDocuments(files, opts)` call on a valid category, where the vault's `save` step is made to fail with an injected `WRITE_FAILED`, every file that was written to disk before the save was attempted SHALL, after that call returns, be linked in the session's in-memory vault, and SHALL, after a subsequent `reload()`, appear in the vault either linked to a document or as the file of a new unreviewed document — and in neither case SHALL the file's bytes be missing or altered.

**Validates: Requirements 15.13, 15.14**

- **Model:** not a full command sequence; this property composes two deterministic steps (`addDocuments` then `reload`) over randomised inputs, so it is a single-shot property (`fc.asyncProperty`) rather than `asyncModelRun`.
- **Arbitrary:** `arbAddDocumentsCall()` — 1 to 4 small file blobs, a category from a small fixed test `AppConfig`, `mode` either value, and a boolean for whether the injected failure fires on the first or a later `save` retry (always the one and only save `addDocuments` makes, since there is no retry of the vault save itself — the boolean instead chooses whether `simulateFailure('write', 'WRITE_FAILED')` is one-shot or or persists, to also cover a session that keeps failing).
- **Test file:** `test/storage.add-then-fail.property.test.ts`, named `storage-P40 addDocuments: add-then-fail safety`.

### Non-PBT testing (examples and integration)

The following are unit/example tests, not properties, because they check fixed infrastructure behaviour or one-shot scenarios rather than a universal relationship (per the PBT applicability guidance):

- `FsAccessAdapter.pick`: cancelled picker → `ABORTED`; missing `showDirectoryPicker` → `UNSUPPORTED`; each `mapDomError` row (one example per row).
- `detectCapabilities`/`chooseMode`: one example per capability combination (8 combinations of the 3 booleans that matter).
- `HandleStore`: save/load/forget round trip on `fake-indexeddb`; a closed/missing database returns `NOT_FOUND`/`WRITE_FAILED` without throwing.
- `Storage_Playground` and `docs/testing/storage-manual.md`: manual, not automated (Req 17, 18).
- Foundation guard and import-boundary checks (extending spec 1's `foundation.test.ts`) for `storage/` and `platform/`.

## Error Handling

- Every public function returns `Result`; nothing in `storage/` or `platform/` throws except a documented programmer error (an invalid `AppConfig`, which `defineApp`/`validateAppConfig` already catches in core, or calling a session method after passing a adapter whose `dataDir` disagrees with `config.dataDir`, which is checked once at `openSession` and never again).
- `mapDomError` is the single place that interprets a caught exception's `name`. No other code inspects `error.message` (which can contain OS-specific path text) or re-throws.
- `storageErrorKey`/i18n mapping is total: every `StorageError` and `SessionError` code has an entry, and a unit test asserts the map's key set equals the union of the two code types (so a newly added code cannot ship without a message key).
- Logging: `storage/` and `platform/` call `console.*` nowhere; a grep-based unit test (reused from spec 1's approach) asserts this over the new source directories (Req 1.8).
- The one known, accepted race (check-then-write with no OS lock) is not "handled"; it is documented in `docs/testing/storage-manual.md` and in the `writeVault` doc comment (Req 7.21).

## Testing Strategy

- **Unit tests** for pure helpers: `isJunkName`, `planScan`, `resolveEntries`, `backup-names.ts` functions, `mapDomError`, `detectCapabilities`, `chooseMode`, the i18n key totality check, the foundation/import-boundary extension, and the `remove()` call-site grep.
- **Property tests**: storage-P28 through storage-P34, storage-P39, storage-P40, as specified above, each ≥ 100 runs locally and 1000 in CI (`FC_NUM_RUNS=1000`), named exactly as listed, one file per property except P30 which shares a file with its `compareBackupNames` unit property.
- **Conformance suite** (Req 16.6): a parametrised `describe.each` over the three adapter factories in `test/support/conformance.ts`, running every capability-independent behaviour (scanning, reading, error-code shape) against all three, and the write-dependent behaviours (save, backup, create-only) against the two that declare them.
- **Integration-style tests**: `openSession`/`reload`/`addDocuments` wired to a real `MemoryAdapter` (no fakes needed, since `MemoryAdapter` has no browser dependency) covering the session-level examples in the requirements (WRONG_APP, INVALID_VAULT, empty-vault creation, NO_CATEGORY, NO_FILES).
- **Manual**: `docs/testing/storage-manual.md`, run before each deploy milestone, not part of `pnpm test`.
- All test files import shared arbitraries from `test/arbitraries.ts` (extended with `arbSeededFolder`, `arbScanFolder`, `arbPermissionEvent`, `arbAddDocumentsCall`) and the shared stubs (`stubHasher`, `fixedClock`, `counterIds`, `testConfig`) from `test/support/stubs.ts`, so no test reads a real clock or a real hash implementation.

## Dependencies

No new runtime dependency. `storage/` and `platform/` use only `@skeleton-key/kit/core`, the browser's own `SubtleCrypto` and `indexedDB` (both injected, never imported), and TypeScript/Vitest/fast-check already present from spec 1.

- **`fake-indexeddb`** (dev dependency only, test-only, MIT, no network calls, no browser APIs beyond the IndexedDB surface it polyfills) is added so `HandleStore` tests run under Node. Justification recorded here per the dependency rule; it never ships in `dist`.
- No HTTP client is added: `fromManifest` takes an injected `fetch`-shaped function, so the real `fetch` (already global in browsers and in Node 20+) is used in the app, and a hand-written stub is used in tests.
- No path, hashing, or IndexedDB wrapper library is added; the functionality needed is small enough to write directly and keeps the one-way dependency rule simple to audit.

## Deviations from planning

| # | Planning said | This spec does | Why | Impact |
|---|---|---|---|---|
| 1 | `sha256` computed via SubtleCrypto in the adapter. | Hashing goes through an injected `Hasher` with a SubtleCrypto default (PP-1). | Core forbids `crypto`; tests need a deterministic hash. | Adapters take a `deps.sha256`. |
| 2 | `openSession(adapter, appConfig, today)`. | `openSession(adapter, config, { today, now, nextId })` (PP-2). | Backup/conflict names, `createdAt` and reconcile ids need time and ids; core and storage forbid clocks and randomness. | Browser wiring (spec 3a) supplies the context. |
| 3 | D-5: compare hashes only when `lastModified` or `size` differ. | Always compare the hash (Req 7.5 to 7.7, PP-5). | A same-size, same-time edit would pass the shortcut and break "if and only if" (P31). | One extra read per save; negligible for a metadata file. |
| 4 | Missing `vault.json` with `expected: null` not specified. | Missing + `null` writes without a backup; present + `null` returns `CONFLICT` (Req 7.3, 7.4). | Both cases must be defined so `openSession` can initialise a folder without risk of overwriting an unexpected existing file. | None. |
| 5 | P30: "newest backup equals the content before the last save." | Stated from the second save on (Req 7.15, PP-4). | No file exists before the first save, so there is nothing to back up. | Test skips the assertion on the first save. |
| 6 | Backup names `vault-YYYYMMDDTHHMMSSZ.json`. | A zero-padded `-<nnn>` suffix from 002 for same-second saves, plus a dedicated comparator (PP-3, and this design's "Backup names" section). | A bare `-2` suffix does not sort chronologically as a string (`-` < `.`, and `-10` < `-2`); rotation and "newest" must stay well defined. | Names still read as the architecture's format with an optional suffix; `compareBackupNames` is the only code that orders them. |
| 7 | FileInputAdapter "a save downloads `vault.json`". | The download never advances `expected`, and `readVault` is unchanged (Req 6.3, 6.4, PP-6). | There is no disk write to confirm against. | The session keeps the in-memory vault as the source of truth until the user reloads the (edited) folder. |
| 8 | P33 stated on "the browser permission state machine". | P33 is checked on the pure `permissionReducer` plus a call count on `FakeDirectoryHandle`/`PermissionController` (PP-7). | Pure functions are cheap and deterministic to property-test; the browser calls themselves are mocked at the edge. | The browser wiring (`showDirectoryPicker`, `requestPermission`) stays thin glue, covered by unit examples, not properties. |
| 9 | `MemoryAdapter` "seeded from a manifest". | `fromManifest(url, fetchFn)` with an injected fetch and a same-origin check on every URL (Req 4.2, 4.3, PP-9). | Tests must never touch the network, and the CSP (`connect-src 'self'`) only allows same-origin fetches in the real app. | Bad or cross-origin manifests return `UNSUPPORTED` or `NOT_FOUND`, never a thrown error. |
| 10 | On a failed vault save after `addDocuments`, "the next reconcile shows files as Unreviewed". | The in-memory vault keeps the new documents immediately; a later `reload` shows them linked (if a retried save succeeded) or Unreviewed (if not) (Req 15.13, 15.14, PP-10). | The user sees their just-added files right away instead of losing them from view until a reload. | P40 allows either outcome after reload, both of which keep the files safe. |
| 11 | Architecture lists 12 adapter `StorageError` codes. | Adds session-only codes `WRONG_APP`, `INVALID_VAULT` (structured, carries a core cause code), `NO_CATEGORY`, `NO_FILES`, `SESSION_CLOSED`, and an adapter-level `simulateTouch` on `MemoryAdapter` for tests. | The session layer and the touch-only P31 case need them; they are not disk-adapter errors so they do not belong in `StorageError` itself. | `storageErrorKey`/i18n mapping covers the union of both code sets (Error Handling section). |
| 12 | Architecture does not forbid `addFile` inside `Data_Dir`. | `addFile` into a path under `dataDir` returns `UNSUPPORTED` (Req 9.3). | Keeps user-added files out of the app's own data folder, which the scanner always ignores, so an added "document" could otherwise vanish from the library silently. | None; `addDocuments` never targets `Data_Dir` in practice. |
| 13 | Capability report only lists booleans. | `chooseMode(report)` maps the report to a mode and a reason code with an i18n key (Req 10.8). | The welcome screen (spec 3a) needs one mode plus a human reason, not five raw booleans to interpret itself. | Spec 3a consumes `chooseMode`'s output directly. |
| 14 | Spec 1 deviation 9 (marking a recurring date done and advancing it) left open. | Not addressed in this spec. | It is a vault-editing/UI concern, not storage. | Carried forward to spec 3a's design. |
| 15 | (New, not in planning.) Backup name ordering needs a custom comparator rather than plain string sort. | `compareBackupNames` defined explicitly and used everywhere names are ordered (rotation, "newest", P30). | Plain string sort of `vault-...Z.json` vs `vault-...Z-2.json` vs `vault-...Z-10.json` is not chronological, which would silently break P30 and the rotation guarantee. | Isolated to `backup-names.ts`; no other module compares names itself. |
| 16 | P29 planning text: "the last successful save is always ... recoverable" with no stated timing. | P29 is proven at specific observation points (after a save, a CONFLICT, or a reload) via `preserveLastSaved()`, not at every instant. | Between an external overwrite and the session's next disk read, the previous save is briefly unprotected by any possible algorithm (no lock exists); the property must be stated about when the session can act, not about physical time. | Test harness always ends command sequences with a `reload` so the final state is checked after the session has had a chance to react. |
