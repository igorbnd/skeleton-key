# Design Document

## Overview

`skeleton-key-core` is a pure TypeScript library with no DOM, I/O, clock or randomness. It is the single source of truth for the Skeleton Key vault format and its invariants, shared by every later spec (storage, UI, both apps). Every function is deterministic given its explicit inputs: callers pass `today` and an identifier generator where needed (D-2, D-8).

The library ships as `@skeleton-key/kit/core`, built from ten modules plus the `AppConfig` types and the foundation guards:

- **Schema_Module** — `parseVault`, `serializeVault` (Zod 4 structural schema)
- **Migrator** — `migrate`
- **Path_Module** — `toRelPath`, `inferCategory`
- **Reconciler** — `reconcile`
- **Document_Module** — `mergeDocuments`, `splitFile`, `documentStatus`
- **Date_Module** — ISO date arithmetic, `deriveDates`, `statusOf`, `upcoming`, `sortDates`, `resolveLeadDays`
- **Recurrence_Module** — `nextOccurrence`
- **ICS_Exporter** — `toIcs`
- **Search_Module** — `filterDocuments`
- **File_Utils** — `classifyFile`, `sanitizeFileName`, `uniqueName`
- **Config_Module** — `AppConfig`, `defineApp`, `validateAppConfig`, `validateAgainstConfig`, `categoriesFor`
- **Foundation_Guard** — denylist test, source-scan test, ESLint rules

Every module follows the same `Result` convention and the same module layout, so the design below gives one detailed pass through `schema` (the most complex module) and signatures-plus-algorithm for the rest.

## Architecture

```mermaid
graph TD
  subgraph "packages/skeleton-key/src/core"
    idx["index.ts (public entry: @skeleton-key/kit/core)"]
    schema["schema/ (Vault, VaultError, parseVault, serializeVault)"]
    migrations["migrations/ (migrate)"]
    paths["paths/ (toRelPath, inferCategory)"]
    reconcile["reconcile/ (reconcile)"]
    documents["documents/ (mergeDocuments, splitFile, documentStatus)"]
    dates["dates/ (ISO arithmetic, deriveDates, statusOf, sortDates, upcoming, resolveLeadDays)"]
    recurrence["recurrence/ (nextOccurrence)"]
    ics["ics/ (toIcs)"]
    search["search/ (filterDocuments)"]
    files["files/ (classifyFile, sanitizeFileName, uniqueName)"]
    config["config/ (AppConfig, defineApp, validateAppConfig, validateAgainstConfig, categoriesFor)"]
    result["result/ (Result<T,E> type, ok/err helpers)"]
  end

  idx --> schema
  idx --> migrations
  idx --> paths
  idx --> reconcile
  idx --> documents
  idx --> dates
  idx --> recurrence
  idx --> ics
  idx --> search
  idx --> files
  idx --> config

  schema --> migrations
  schema --> paths
  schema --> result
  reconcile --> paths
  reconcile --> result
  documents --> result
  dates --> result
  recurrence --> dates
  recurrence --> result
  ics --> recurrence
  ics --> dates
  search --> result
  files --> result
  config --> paths
  config --> result
  migrations --> result
  paths --> result
```

Every arrow is an import through the target module's `index.ts` only (D-14, Requirement 1.2). `result/` has no dependencies and is imported by every other module. No module imports `zod` except `schema/` and `config/` (Zod validates the Vault and the AppConfig; nothing else needs structural validation).

### Module layout convention

Each module directory contains:
- `index.ts` — the public functions and types for that module (the only file other modules may import)
- an implementation file or files
- co-located unit tests in `packages/skeleton-key/test/<module>.test.ts` for examples and edge cases
- property tests in `packages/skeleton-key/test/<module>.property.test.ts`, named by property ID

## Components and Interfaces

### Shared `Result` type (`result/index.ts`)

```ts
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error: false ? undefined as never : error });
```

Error codes are upper-snake-case string literal unions (listed in the requirements glossary). Every error value has shape:

```ts
export interface CoreError<Code extends string> {
  code: Code;
  pointer?: string; // JSON Pointer (RFC 6901) to the offending field, e.g. "/documents/2/files/0/path"
}
```

No error value carries a field value, a file name, a path or a title (per the requirements' Result convention, and `privacy.md`).

### Schema_Module (`schema/index.ts`)

```ts
export type VaultErrorCode =
  | 'INVALID_JSON' | 'INVALID_SCHEMA' | 'UNSUPPORTED_VERSION'
  | 'MEMBER_NOT_FOUND' | 'DUPLICATE_ID' | 'DUPLICATE_PATH' | 'INVALID_PATH';
export type VaultError = CoreError<VaultErrorCode>;

export function parseVault(text: string): Result<Vault, VaultError>;
export function serializeVault(vault: Vault): string;
```

**`parseVault` algorithm:**
1. `JSON.parse(text)`. Catch any throw and return `{ code: 'INVALID_JSON' }`.
2. Read `schemaVersion` loosely (if present and not a non-negative integer, or if the overall value is not an object, go to step 4 with the migrator's own `INVALID_SCHEMA`/`UNSUPPORTED_VERSION` outcome). Otherwise call `migrate(value)` (Migrator). `migrate` performs the version check (Requirement 3.5/3.6) and returns `Result<unknown, MigrationError>`; a migration error is passed through unchanged (its codes are a subset of `VaultErrorCode`).
3. Validate the migrated value against the Zod schema (below). A Zod failure is mapped to `{ code: 'INVALID_SCHEMA', pointer: <first issue's path as a JSON Pointer> }`.
4. Apply defaults (`fields: {}`, `tags: []`, `notes: ''`, `recurrence: null`, `done: false`) — expressed directly in the Zod schema via `.default(...)`, so step 3 already returns a complete Vault.
5. Run cross-field checks in this order, returning the first failure:
   a. Duplicate `id` within `members`, within `documents`, within `dates` → `DUPLICATE_ID` with a pointer to the second occurrence.
   b. Any DocFile `path` that does not round-trip through `toRelPath` unchanged → `INVALID_PATH` with a pointer to that `files[i].path`. (The Zod schema's path field is a plain string; validity is checked here so the error carries a precise pointer rather than a generic Zod issue.)
   c. Duplicate file `path` across all documents' `files` → `DUPLICATE_PATH` with a pointer to the second occurrence.
   d. Any `memberIds` entry on a Document or DateEntry that is not a known Member `id` → `MEMBER_NOT_FOUND` with a pointer to that entry (Requirement 2.8, P23).
6. Return `ok(vault)`.

Category ids and date-kind ids are **not** checked here (Requirement 2.9); that is `validateAgainstConfig`'s job.

**Zod schema shape** (abbreviated; full field list matches the Glossary):

```ts
const RelPathLike = z.string(); // structural check only; semantic validity is step 5b above
const IsoDateLike = z.string().refine((s) => isValidIsoDate(s)); // Date_Module
const DocFileSchema = z.object({
  path: RelPathLike,
  label: z.string().optional(),
  fingerprint: z.object({ name: z.string(), size: z.number().int().nonnegative(), lastModified: z.number().int() }),
  status: z.enum(['linked', 'missing']),
});
const DocumentSchema = z.object({
  id: z.string(),
  files: z.array(DocFileSchema).min(1),
  reviewed: z.boolean(),
  title: z.string(),
  category: z.string(),
  memberIds: z.array(z.string()),
  number: z.string().optional(),
  issuedOn: IsoDateLike.optional(),
  expiresOn: IsoDateLike.optional(),
  tags: z.array(z.string()).default([]),
  notes: z.string().default(''),
  fields: z.record(z.string(), z.unknown()).default({}),
});
// MemberSchema, DateEntrySchema, VaultSchema follow the same pattern from the Glossary.
```

**`serializeVault` algorithm:** build a plain object with keys in the fixed order `schemaVersion, app, vault, members, documents, dates, settings` (and fixed sub-key order within each record type, matching the Glossary field order), then `JSON.stringify(obj, null, 2) + '\n'`. Fixed key order is implemented by constructing each object literal with keys written in that order (JavaScript objects preserve string-key insertion order), not by a generic sorter — this keeps numeric-looking keys (member/document ids) from being reordered by `JSON.stringify`'s numeric-key rule.

### Migrator (`migrations/index.ts`)

```ts
export type MigrationErrorCode = 'UNSUPPORTED_VERSION' | 'INVALID_SCHEMA';
export type MigrationError = CoreError<MigrationErrorCode>;
export const LATEST_SCHEMA_VERSION = 1;
export function migrate(value: unknown): Result<unknown, MigrationError>;
```

**Algorithm:**
1. If `value` is not a plain object → `INVALID_SCHEMA`.
2. Determine `v = value.schemaVersion`. If `schemaVersion` is absent, treat as version 0. Else if `v` is not a non-negative integer → `INVALID_SCHEMA`. Else if `v > LATEST_SCHEMA_VERSION` → `UNSUPPORTED_VERSION`.
3. If `v === LATEST_SCHEMA_VERSION` → return `ok(value)` unchanged (identity, no defensive copy needed since the caller treats it as read-only going forward into Zod parsing).
4. If `v === 0` → build a new object: for each `documents[i]`, replace `{ path, fingerprint, status }` with `{ files: [{ path, fingerprint, status }] }`, rename `expires` to `expiresOn`, and set `schemaVersion: 1`. Return `ok(migratedValue)`.
5. (Future versions insert additional `else if` branches here; version 1 is the only intermediate version today.)

Migration is a pure, total function over its documented domain, which gives idempotence "for free": a v0 input becomes a v1-shaped object on the first call and is returned unchanged on the second (step 3). No separate state is needed to prove P4's idempotence beyond this structure, but the test still asserts it directly (never trust the implementation's reasoning over the test).

### Path_Module (`paths/index.ts`)

```ts
export type RelPath = string & { readonly __brand: 'RelPath' };
export type PathErrorCode = 'INVALID_PATH';
export type PathError = CoreError<PathErrorCode>;
export function toRelPath(input: string): Result<RelPath, PathError>;
export function inferCategory(categories: readonly CategoryConfig[], path: RelPath): string;
```

**`toRelPath` algorithm:**
1. Apply Unicode NFC normalisation (`input.normalize('NFC')`).
2. Replace every `\` with `/`.
3. Split on `/`, drop empty segments (this collapses repeated slashes **and** strips a leading slash, since a leading `/` produces a leading empty segment — confirmed user decision).
4. Drop any segment equal to `.`.
5. If any remaining segment is `..`, contains a control character (code point < 0x20 or 0x7F), or the segment list is empty after steps 3–4 → return `err({ code: 'INVALID_PATH' })`.
6. Rejoin with `/` and return `ok(joined as RelPath)`.

Because step 3 already strips `.` segments and a leading slash and collapses repeated slashes, re-running `toRelPath` on its own output is a no-op beyond the (already-idempotent) NFC normalisation and rejoin — this is what makes P10's idempotence property hold by construction, verified directly by the property test.

**`inferCategory` algorithm:**
1. Split `path` on `/`. If fewer than 2 segments → return `'uncategorised'`.
2. Normalise the first segment: NFC → lower-case → strip a leading number prefix matching `/^\d+[\s.-]*/` → trim whitespace.
3. For each category in `categories` (in array order), for each of its `folderAliases` (normalised the same way), if it equals the normalised first segment, return that category's `id`.
4. If no category matched → return `'uncategorised'`.

### Reconciler (`reconcile/index.ts`)

```ts
export interface ReconcileOptions {
  categories: readonly CategoryConfig[];
  nextId: () => string; // identifier generator, supplied by the caller (Deviation 2)
}
export interface ReconcileReport {
  added: string[];                                            // new Document ids
  relinked: { path: RelPath; from: RelPath }[];                // new path, old path
  newlyMissing: RelPath[];
  restored: RelPath[];
}
export function reconcile(vault: Vault, files: readonly DiskFile[], options: ReconcileOptions): { vault: Vault; report: ReconcileReport };
```

**Algorithm:**
1. Build `docFilesByPath: Map<RelPath, { doc: Document; file: DocFile }>` from every DocFile in `vault.documents`, and `diskByPath: Map<RelPath, DiskFile>` from `files`.
2. **Exact path match:** for every DocFile whose path is in `diskByPath`, set `status: 'linked'` and `fingerprint` from the matching DiskFile. Record whether its previous status was `missing` (→ goes in `report.restored`). Remove both sides from further consideration (`unmatchedDocFiles`, `unmatchedDiskFiles`).
3. **Rename detection:** group `unmatchedDocFiles` and `unmatchedDiskFiles` by the key `` `${size}:${lastModified}` ``. For each key where **exactly one** DocFile and **exactly one** DiskFile share it, move that DocFile's `path` to the DiskFile's path, update its `fingerprint`, set `status: 'linked'`, and record `{ path: newPath, from: oldPath }` in `report.relinked`. Remove both from the unmatched sets. For any key with more than one DocFile or more than one DiskFile on either side, leave all of them unmatched (no relink) — this is the ambiguity rule (Requirement 5.4, Deviation 1).
4. **Still-unmatched DocFiles:** set `status: 'missing'`. If the previous status was `linked`, record the path in `report.newlyMissing`. The DocFile stays in its Document (Requirement 5.5/5.12).
5. **Still-unmatched DiskFiles:** for each, create a new Document: `id: options.nextId()`, one linked DocFile at that path, `reviewed: false`, `title` from the file name with its extension stripped, `category: inferCategory(options.categories, path)`, `memberIds: []`, and schema defaults for the rest (`tags: []`, `notes: ''`, `fields: {}`). Append to `vault.documents` and record the id in `report.added`.
6. Return the updated `vault` (`members`, `dates`, `settings` copied through unchanged, Requirement 5.8) and the accumulated `report`.

Steps are pure object transformations over structurally-cloned input (the function never mutates its `vault` or `files` arguments, consistent with every other core function).

### Document_Module (`documents/index.ts`)

```ts
export type DocumentErrorCode = 'DOCUMENT_NOT_FOUND' | 'INVALID_MERGE' | 'FILE_NOT_FOUND' | 'CANNOT_SPLIT_SINGLE_FILE';
export type DocumentError = CoreError<DocumentErrorCode>;
export function mergeDocuments(vault: Vault, targetId: string, sourceIds: readonly string[]): Result<Vault, DocumentError>;
export function splitFile(vault: Vault, documentId: string, path: RelPath, newId: string): Result<Vault, DocumentError>;
export function documentStatus(doc: Document): DocumentStatus;
```

**`mergeDocuments` algorithm:**
1. If `sourceIds.length === 0` or `sourceIds.includes(targetId)` → `INVALID_MERGE`.
2. If `targetId` or any `sourceIds[i]` is not a Document id in `vault` → `DOCUMENT_NOT_FOUND`.
3. Build the new target: `files` = target's files followed by each source's files **in source-list order** (Requirement 6.1); `tags` = order-preserving union (target tags, then each source's tags, skipping any tag already seen); `notes` = target's notes, then each source's non-empty notes joined with a blank-line separator (`\n\n`), skipping empty notes (after trimming); every other field (`id`, `reviewed`, `title`, `category`, `memberIds`, `number`, `issuedOn`, `expiresOn`, `fields`) copied from the target unchanged.
4. Remove the source Documents from `vault.documents`; replace the target in place.
5. For every DateEntry in `vault.dates`, replace any source id appearing in `documentIds` with `targetId`, then de-duplicate the array (preserving first occurrence order).
6. Return the updated `vault`.

**`splitFile` algorithm:**
1. If `documentId` is not in `vault` → `DOCUMENT_NOT_FOUND`.
2. If `path` is not one of that Document's DocFile paths → `FILE_NOT_FOUND`.
3. If the Document has exactly one file → `CANNOT_SPLIT_SINGLE_FILE`.
4. Remove the matching DocFile from the Document's `files`. Create a new Document: `id: newId`, `files: [thatDocFile]`, `reviewed: false`, `title` from the file name without its extension, `category` and `memberIds` copied from the original Document, schema defaults for the rest.
5. Append the new Document and return the updated `vault`.

**`documentStatus` algorithm:** `every(files, f => f.status === 'missing')` → `'missing'`; else `some(files, f => f.status === 'missing')` → `'partly-missing'`; else `!doc.reviewed` → `'unreviewed'`; else `'ok'`.

### Date_Module (`dates/index.ts`)

```ts
export type DateErrorCode = 'INVALID_DATE';
export type DateError = CoreError<DateErrorCode>;
export type IsoDate = string & { readonly __brand: 'IsoDate' };

export function isValidIsoDate(s: string): boolean;
export function addDays(date: IsoDate, n: number): Result<IsoDate, DateError>;
export function diffDays(a: IsoDate, b: IsoDate): Result<number, DateError>; // b - a, in days
export function addMonths(date: IsoDate, n: number): Result<IsoDate, DateError>;
export function compareIso(a: IsoDate, b: IsoDate): number; // -1, 0, 1 by code point / calendar order (equivalent for valid ISO dates)

export function deriveDates(vault: Vault): DateEntry[];
export function statusOf(entry: DateEntry, today: IsoDate, leadDays: number): Status;
export function resolveLeadDays(entry: DateEntry, settings: VaultSettings, dateKinds: readonly DateKindConfig[]): number;
export function sortDates(entries: readonly DateEntry[]): DateEntry[];
export function upcoming(entries: readonly DateEntry[], today: IsoDate, limit: number): DateEntry[];
```

**Day-count arithmetic:** all functions convert an ISO date to an integer day count via the days-from-civil algorithm (Howard Hinnant's `days_from_civil`, a closed-form proleptic-Gregorian day count with no library dependency), do integer arithmetic, and convert back with the inverse `civil_from_days`. `isValidIsoDate` parses `YYYY-MM-DD` with a regex, range-checks the month (1–12) and the day against the actual length of that month (accounting for leap years), and rejects anything else. Every Result-returning function calls `isValidIsoDate` first and returns `INVALID_DATE` on failure.

**`addMonths(date, n)` algorithm:** decompose `date` into `{ year, month, day }`; compute `totalMonths = (year * 12 + (month - 1)) + n`; `newYear = Math.floor(totalMonths / 12)`, `newMonth = (totalMonths % 12) + 1` (careful with negative `totalMonths` via a floor-mod helper); clamp `day` to `min(day, daysInMonth(newYear, newMonth))` (Requirement 7.4).

**`deriveDates(vault)` algorithm:** return `[...vault.dates, ...vault.documents.filter(d => d.expiresOn).map(d => ({ id: \`exp:${d.id}\`, kind: 'expiry', date: d.expiresOn!, title: d.title, memberIds: d.memberIds, documentIds: [d.id], leadDays: undefined, recurrence: null, done: false }))]`.

**`statusOf(entry, today, leadDays)` algorithm:** `entry.done` → `'done'`; `compareIso(entry.date, today) < 0` → `'overdue'`; `compareIso(entry.date, today) >= 0 && compareIso(entry.date, addDays(today, leadDays)) <= 0` → `'due-soon'`; else `'upcoming'`. (Confirmed: `date === today` is always `'due-soon'`, never `'overdue'`, even when `leadDays` is 0 — Requirement 7.6/7.7.)

**`resolveLeadDays` algorithm:** `entry.leadDays ?? settings.leadDaysByKind?.[entry.kind] ?? dateKinds.find(k => k.id === entry.kind)?.defaultLeadDays ?? 0`.

**`sortDates` algorithm:** stable sort by `(date, id)` lexicographic code-point comparison; returns a new array, input is never mutated.

**`upcoming` algorithm:** `sortDates(entries.filter(e => !e.done && compareIso(e.date, today) >= 0)).slice(0, limit)`.

### Recurrence_Module (`recurrence/index.ts`)

```ts
export type RecurrenceErrorCode = 'INVALID_RECURRENCE' | 'INVALID_DATE';
export type RecurrenceError = CoreError<RecurrenceErrorCode>;
export function nextOccurrence(anchor: IsoDate, rule: RecurrenceRule, today: IsoDate): Result<IsoDate, RecurrenceError>;
```

**Algorithm:**
1. Validate `rule.every` is a positive integer and `rule.unit` is `'month'` or `'year'` → else `INVALID_RECURRENCE`.
2. Validate `anchor` and `today` with `isValidIsoDate` → else `INVALID_DATE`.
3. If `compareIso(anchor, today) >= 0` → return `ok(anchor)`.
4. Let `m = rule.unit === 'year' ? 12 : 1`, `step = rule.every * m`. Compute `k = ceil(diffDays-based estimate)`; concretely, binary-search (or direct formula) the smallest integer `k ≥ 1` such that `addMonths(anchor, k * step)` is on or after `today`. Because `addMonths` is monotonic non-decreasing in its second argument (month-end clamping never makes a later `k` produce an earlier date — see Testing Strategy for the lemma this relies on), a linear or doubling search from `k = 1` terminates correctly; implementation uses a doubling search followed by linear step-back to find the minimal `k`, bounded by `O(log(span) )` calls to `addMonths`.
5. Return `ok(addMonths(anchor, k * step))`.

### ICS_Exporter (`ics/index.ts`)

```ts
export interface IcsOptions {
  now: string;                 // UTC timestamp, caller-supplied (ISO 8601 with time), used for DTSTAMP
  today: IsoDate;
  discreet: boolean;
  resolveLeadDays: (entry: DateEntry) => number;
  uidDomain: string;
  productId: string;
  genericTitle: string;
}
export interface IcsWarning { id: string; code: 'INVALID_RECURRENCE' | 'INVALID_DATE' }
export function toIcs(entries: readonly DateEntry[], options: IcsOptions): { text: string; warnings: IcsWarning[] };
```

**Algorithm:**
1. For each entry with `done === true`, skip.
2. If `entry.recurrence` is set, call `nextOccurrence(entry.date, entry.recurrence, options.today)`. On error, push `{ id: entry.id, code: error.code }` to `warnings` and skip the entry; otherwise use the returned date as `eventDate`. If no recurrence, `eventDate = entry.date`.
3. Build one `VEVENT`:
   - `UID:<entry.id>@<uidDomain>` (depends only on `id` and `uidDomain`, Requirement 9.6/P19)
   - `DTSTAMP:<now formatted as basic UTC, e.g. 20261130T100000Z>`
   - `DTSTART;VALUE=DATE:<eventDate without dashes>`
   - `DTEND;VALUE=DATE:<addDays(eventDate, 1) without dashes>`
   - `SUMMARY:<discreet ? genericTitle : entry.title>` (escaped)
   - `DESCRIPTION:<discreet ? genericTitle : entry.title>` (escaped) — discreet mode never includes a Member name or Document title, because the only text source in that branch is the caller-supplied generic title (Requirement 9.13/P20, Deviation 3)
   - `BEGIN:VALARM` / `TRIGGER:-P<n>D` (or `TRIGGER:PT0S` when `n === 0`) / `ACTION:DISPLAY` / `DESCRIPTION:<same text>` / `END:VALARM`
4. Escaping (`escapeText`): replace `\` → `\\`, then `;` → `\;`, then `,` → `\,`, then newline → `\n` (order matters: backslash first, so later escapes' backslashes are not re-escaped).
5. Line folding (`foldLine`): encode the logical line to UTF-8 bytes; while more than 75 octets remain, emit 75 octets ending on a code point boundary (never split a multi-byte UTF-8 sequence), terminate with CRLF, and start the continuation with a single space (counted toward the next line's 75-octet budget).
6. Join `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:<productId>`, each folded `VEVENT` block, `END:VCALENDAR`, each line CRLF-terminated.
7. Return `{ text, warnings }`.

### Search_Module (`search/index.ts`)

```ts
export interface DocumentFilters { memberId?: string; category?: string; status?: DocumentStatus }
export function filterDocuments(docs: readonly Document[], query: string, filters: DocumentFilters): Document[];
```

**Algorithm:**
1. `fold(s)`: `s.normalize('NFC').toLowerCase()`, then remove a combining mark (U+0300–U+036F) only when the preceding base character (pre-removal, checked on the lower-cased NFC string) is in `[a-z]` (ASCII Latin) — implemented by first expanding to NFD for the scan, stripping marks that directly follow a Latin letter, then re-composing (NFC) so non-Latin scripts such as Cyrillic are left untouched because their base letters never match `[a-z]`.
2. `tokens = query.trim().split(/\s+/).filter(Boolean).map(fold)`. If `tokens.length === 0` and no filter in `filters` is set, return `docs.slice()` unchanged, preserving order (Requirement 10.5/P21).
3. `searchableText(doc) = fold([...doc.files.map(f => f.fingerprint.name), doc.title, ...doc.tags, doc.notes].join(' '))` — never includes `doc.number` or file contents (Requirement 10.1).
4. A document matches the query iff every token in `tokens` is a substring of `searchableText(doc)`.
5. A document matches `filters` iff, for each filter key present, the corresponding document field equals it (`memberId` → `doc.memberIds.includes(filters.memberId)`; `category` → `doc.category === filters.category`; `status` → `documentStatus(doc) === filters.status`).
6. Return `docs.filter(d => matchesQuery(d) && matchesFilters(d))` — a native `Array.filter` over the input array, so the result is a subsequence in input order by construction (Requirement 10.6/P21).

### File_Utils (`files/index.ts`)

```ts
export type FileKind = 'pdf' | 'image' | 'heic' | 'text' | 'other';
export function classifyFile(name: string, firstBytes: Uint8Array): FileKind;
export function sanitizeFileName(name: string): string;
export function uniqueName(name: string, existing: readonly string[]): string;
```

**`classifyFile` algorithm:**
1. If `firstBytes.length >= 12` and bytes 4–11 (ASCII-decoded) equal one of `ftypheic`, `ftypheix`, `ftypmif1`, `ftypmsf1` → `'heic'` (checked before the extension, so a misnamed HEIC is still detected, Requirement 11.1/P38).
2. Else if `firstBytes` starts with `%PDF-` (as bytes) → `'pdf'`.
3. Else if `firstBytes` matches a PNG (`89 50 4E 47`), JPEG (`FF D8 FF`), GIF (`47 49 46 38`) or WebP (`RIFF....WEBP`) signature → `'image'`.
4. Else, by extension (case-insensitive, taken from `name`): `pdf` → `'pdf'`; `jpg`, `jpeg`, `png`, `webp`, `gif` → `'image'`; `txt`, `md` → `'text'`; anything else → `'other'`.
5. Never throws: all byte access is length-checked first; an empty or short `firstBytes` simply falls through to the extension branch.

**`sanitizeFileName` algorithm:**
1. Split `name` into `stem` and `ext` at the last `.` (if any; a name with no `.` or starting with `.` as its only dot has no extension — the whole string is the stem).
2. NFC-normalise `stem`.
3. Replace each of `< > : " / \ | ? *` with `_`; remove characters with code point < 0x20 or 0x7F.
4. Trim trailing `.` and ` ` characters from the end of `stem` (repeatedly, since trimming one may expose another).
5. If `stem` (case-insensitively, stripped of any trailing digits for `COM`/`LPT`) matches a reserved Windows device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`) → prefix with `_`.
6. If `stem` is empty → `stem = 'file'`.
7. If `stem + (ext ? '.' + ext : '')` exceeds 255 UTF-8 bytes, truncate `stem` from the end on a code point boundary until the whole name fits, keeping `ext` intact.
8. Return `stem + (ext ? '.' + ext : '')`.

Re-running this algorithm on its own output is a no-op: NFC of NFC is NFC, no forbidden/control characters remain to replace, there are no trailing dots/spaces left to trim, a name already prefixed with `_` does not re-match the reserved-name check (the check is on the pre-prefix stem, so idempotence requires checking the *already-safe* name against the reserved list and finding no match — verified by the property test rather than asserted here), and a name already ≤ 255 bytes is not truncated further.

**`uniqueName` algorithm:**
1. `fold(s) = s.normalize('NFC').toLowerCase()`.
2. If no entry in `existing` has `fold(entry) === fold(name)` → return `name` unchanged.
3. Else, split `name` into `stem`/`ext` as above. For `n = 2, 3, 4, ...`, build `candidate = \`${stem} (${n})${ext ? '.' + ext : ''}\`` and return the first `candidate` whose folded form is not in `existing`'s folded set. If a candidate would exceed 255 bytes, truncate `stem` first (same code-point-safe truncation as `sanitizeFileName`) so the suffixed name still fits.

### Config_Module (`config/index.ts`)

```ts
export interface AppConfig { /* per Requirement 12.1, Glossary */ }
export type ConfigErrorCode = 'DUPLICATE_ID' | 'INVALID_DATA_DIR' | 'UNKNOWN_MEMBER_TYPE' | 'UNKNOWN_CATEGORY' | 'INVALID_CONFIG';
export type ConfigError = CoreError<ConfigErrorCode>;
export function validateAppConfig(config: AppConfig): Result<AppConfig, ConfigError[]>;
export function defineApp(config: AppConfig): AppConfig; // throws a ConfigValidationError listing all ConfigError[] on failure
export function categoriesFor(config: AppConfig, memberType: string): CategoryConfig[];
export type ConfigWarningCode = 'UNKNOWN_CATEGORY' | 'UNKNOWN_DATE_KIND' | 'UNKNOWN_MEMBER_TYPE' | 'CATEGORY_NOT_ALLOWED_FOR_MEMBER';
export function validateAgainstConfig(vault: Vault, config: AppConfig): CoreError<ConfigWarningCode>[];
```

**`validateAppConfig` algorithm** (collects every error rather than stopping at the first, since config authoring benefits from seeing all problems at once):
1. Check `id` duplicates within `memberTypes`, within `categories`, within `dateKinds`, within `folderTemplates` → `DUPLICATE_ID` per duplicate.
2. Check `dataDir` against `/^_[a-z0-9-]+$/` → `INVALID_DATA_DIR`.
3. For each category/date-kind listing `memberTypes`, check every listed type exists in `config.memberTypes` → `UNKNOWN_MEMBER_TYPE`.
4. For each `folderTemplates[i].folders[j]`, call `inferCategory(config.categories, toRelPath(folder + '/x').value)` and check the result is not `'uncategorised'` and corresponds to an id in `config.categories` → `UNKNOWN_CATEGORY`.
5. For each date kind, check `defaultLeadDays` is a non-negative integer; for each date kind's `officialLink` (if present), check it starts with `https://`; check `news === null || /^[A-Z]{2}$/.test(news.defaultCountry)` → `INVALID_CONFIG` per violation.
6. Return `ok(config)` if no errors were collected, else `err(errors)`.

**`defineApp` algorithm:** call `validateAppConfig`; on success return `config.value`; on failure, throw an `Error` whose message lists every `{code, pointer}` pair, one per line.

**`categoriesFor` algorithm:** `config.categories.filter(c => !c.memberTypes || c.memberTypes.includes(memberType))`, preserving `config.categories` order.

**`validateAgainstConfig` algorithm:** for each Document whose `category` is not an id in `config.categories` → push `UNKNOWN_CATEGORY`; for each DateEntry whose `kind` is not an id in `config.dateKinds` → push `UNKNOWN_DATE_KIND`; for each Member whose `type` is not an id in `config.memberTypes` → push `UNKNOWN_MEMBER_TYPE`; for each Document whose `category` is not in the union of `categoriesFor(config, type)` over the types of its `memberIds`' Members → push `CATEGORY_NOT_ALLOWED_FOR_MEMBER`. Returns `[]` when none of these apply.

### Foundation_Guard

Not a core module consumed by other modules; it is test-only tooling that scans source files:

```ts
// packages/skeleton-key/test/foundation.test.ts
function findDenylistHits(sourceText: string, denylist: readonly string[]): { word: string; line: number }[];
function findForbiddenImports(sourceText: string, filePath: string): string[];
function findForbiddenApis(sourceText: string): string[];
```

- `findDenylistHits` scans each `.ts` file under `packages/skeleton-key/src`, matching each denylist word case-insensitively on word boundaries (`\b<word>\b`, case-insensitive flag), skipping string content inside the denylist JSON file itself.
- `findForbiddenApis` scans `packages/skeleton-key/src/core/**/*.ts` for the literal substrings `Date.now`, `new Date`, `Math.random`, `crypto.`, `performance.`, `window`, `document.`, `fetch(`, `localStorage`, `indexedDB`.
- Both are plain string/regex scanners with no dependency on a TypeScript parser, kept deliberately simple so the self-test (Requirement 13.7) can assert their behaviour directly.
- The ESLint half (`no-restricted-imports` for `apps/*`/`templates/*` and for deep Kit-internal paths) lives in `eslint.config.js` at the repo root and is exercised by ESLint's own test fixtures, not by Vitest.

## Data Models

The Vault JSON shape is defined in full in the requirements Glossary and `planning/architecture.md` §4; this design does not restate every field, only the TypeScript shapes used by signatures above:

```ts
export interface Vault {
  schemaVersion: 1;
  app: string;
  vault: { id: string; name: string; createdAt: string; template: string };
  members: Member[];
  documents: Document[];
  dates: DateEntry[];
  settings: VaultSettings;
}
export interface Member { id: string; type: string; displayName: string; color: string; fields: Record<string, unknown> }
export interface DocFile { path: RelPath; label?: string; fingerprint: Fingerprint; status: 'linked' | 'missing' }
export interface Fingerprint { name: string; size: number; lastModified: number }
export interface Document {
  id: string; files: DocFile[]; reviewed: boolean; title: string; category: string; memberIds: string[];
  number?: string; issuedOn?: IsoDate; expiresOn?: IsoDate; tags: string[]; notes: string; fields: Record<string, unknown>;
}
export interface DateEntry {
  id: string; kind: string; date: IsoDate; title: string; memberIds: string[]; documentIds: string[];
  leadDays?: number; recurrence: RecurrenceRule | null; done: boolean;
}
export interface RecurrenceRule { every: number; unit: 'month' | 'year' }
export interface VaultSettings { discreetCalendarTitles: boolean; locale: string; leadDaysByKind?: Record<string, number> }
export interface DiskFile { path: RelPath; name: string; size: number; lastModified: number }
export type DocumentStatus = 'ok' | 'unreviewed' | 'partly-missing' | 'missing';
export type Status = 'overdue' | 'due-soon' | 'upcoming' | 'done';
export type FileKind = 'pdf' | 'image' | 'heic' | 'text' | 'other';
```

`RelPath` and `IsoDate` are branded `string` types; the brand exists only at the type level (zero runtime cost) and is applied by `toRelPath`/the ISO date validators, never by a type assertion elsewhere in the codebase.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

This module is almost entirely pure functions over structured data (parsers, serialisers, transformations, date arithmetic, text formatting), which is exactly where property-based testing earns its keep. Every property below is implemented as a single fast-check-based test with a minimum of 100 iterations (1000 in CI, confirmed via `FC_NUM_RUNS`/`CI`, see Testing Strategy).

**Property reflection performed before finalising this list:** several prework candidates were folded together because one subsumes the other —
- P10's "no `..`/leading-`/`/backslash" invariant and its idempotence law are kept as **two** properties (an invariant and a round-trip-style law are different proof obligations), but the finer-grained steps (slash conversion, dot removal) are not separately asserted since they are implied by the invariant plus the idempotence law together.
- P9 ("missing file stays, never removed") and the "DocFile count per Document is same-or-larger" statement (Requirement 5.12) are the same property restated; merged into one P9 statement.
- P35's "multiset of paths unchanged" and "target metadata unchanged except tags/notes" are kept as one property (they are proved by the same generator and the same test), while tag-union order and notes-concatenation get their own dedicated properties (P35a, P35b) since P35 explicitly carves tags/notes out of its "unchanged" guarantee — something has to specify what *does* happen to them.
- P36's "valid output" invariant and its self-idempotence are kept as two properties for the same reason as P10.
- The per-acceptance-criterion matching behaviour of `classifyFile` (HEIC-by-signature, PDF/image-by-signature, extension fallback) is subsumed into P38's single "always returns one of five kinds, deterministic, never throws" property plus the HEIC-specific property, since the signature/extension cascade is exhaustively exercised by varying the generator's byte/name combinations rather than needing one property per branch.
- `documentStatus`'s precedence rule, `resolveLeadDays`'s precedence chain, and `inferCategory`'s determinism are each kept as their own property (P11, plus two new properties below) because they are independent pure functions with their own input space, not restatements of an existing requirement property.

### Property 1: Serialisation round trip

For all valid Vaults `v`, `parseVault(serializeVault(v))` returns `ok(value)` where `value` is deep-equal to `v`.

**Validates: Requirements 2.12**

### Property 2: `parseVault` never throws

For all strings `s` (arbitrary bytes, truncated/mutated JSON, and valid JSON of the wrong shape), calling `parseVault(s)` returns a `Result` and never throws.

**Validates: Requirements 2.1**

### Property 3: Serialisation is byte-stable

For all valid Vaults `v`, `serializeVault(v)` and `serializeVault(parseVault(serializeVault(v)).value)` are the identical string.

**Validates: Requirements 2.13**

### Property 4: Duplicate identifiers are rejected

For all valid Vault-shaped values in which a generator duplicates one `id` within `members`, within `documents`, or within `dates`, `parseVault(serializeVault(...))`-equivalent structural parsing returns `err({ code: 'DUPLICATE_ID' })`.

**Validates: Requirements 2.5**

### Property 5: Duplicate paths are rejected

For all valid Vault-shaped values in which a generator duplicates one DocFile `path` across two documents, parsing returns `err({ code: 'DUPLICATE_PATH' })`.

**Validates: Requirements 2.6**

### Property 6: Dangling member references are rejected

For all valid Vault-shaped values in which a generator sets a Document's or DateEntry's `memberIds` entry to an id that is not any Member's `id`, parsing returns `err({ code: 'MEMBER_NOT_FOUND' })`.

**Validates: Requirements 2.8**

### Property 7: Unknown category and date-kind identifiers are accepted at parse time

For all valid Vault-shaped values in which a generator sets a Document's `category` or a DateEntry's `kind` to an arbitrary string not drawn from any particular configuration, parsing succeeds.

**Validates: Requirements 2.9**

### Property 8: Migration produces a schema-valid, correctly-shaped vault

For all generated version-0 values, `migrate(value)` returns `ok(result)` where `result` passes the latest Vault schema and each v0 document's single `path`/`fingerprint`/`status` became a one-element `files` array with `expires` renamed to `expiresOn`.

**Validates: Requirements 3.2**

### Property 9: Migration is idempotent

For all generated version-0 or version-1 values, `migrate(migrate(value))` deep-equals `migrate(value)`.

**Validates: Requirements 3.4**

### Property 10: `toRelPath` output is always safe

For all input strings, `toRelPath` returns either `err({ code: 'INVALID_PATH' })` or `ok(p)` where `p` contains no `..` segment, no leading `/` and no backslash.

**Validates: Requirements 4.3**

### Property 11: `toRelPath` is idempotent on `RelPath` values

For all `RelPath` values `p` (i.e., values already produced by `toRelPath`), `toRelPath(p)` returns `ok(p)` unchanged.

**Validates: Requirements 4.4**

### Property 12: Category inference is deterministic and defaults safely

For all category lists and `RelPath` values, repeated calls to `inferCategory` return the same identifier, and the identifier is `'uncategorised'` whenever the normalised first path segment is not a `folderAliases` entry of any category.

**Validates: Requirements 4.8**

### Property 13: Reconciliation preserves every existing document

For all Vaults and DiskFile lists, `reconcile` returns a Vault containing every Document id present in the input Vault, with every field other than DocFile `path`, `fingerprint` and `status` unchanged from the input.

**Validates: Requirements 5.7**

### Property 14: Reconciliation covers disk files exactly once

For all Vaults and DiskFile lists, in the output of `reconcile`, every DiskFile path appears in exactly one DocFile with status `'linked'`, and no path appears in two Documents.

**Validates: Requirements 5.9**

### Property 15: Reconciliation is idempotent

For all Vaults and DiskFile lists, applying `reconcile` to its own output Vault with the same DiskFile list returns that same Vault and an empty-effect report (no additions, relinks, or status changes).

**Validates: Requirements 5.10**

### Property 16: Unique fingerprint matches are tracked as renames

For all Vaults in which exactly one DocFile is unmatched by path and exactly one DiskFile is unmatched by path, and their `size` and `lastModified` are equal and that pairing is unique on both sides, `reconcile` moves that DocFile to the DiskFile's path, keeping the same Document, the same position within `files`, and the same `label`.

**Validates: Requirements 5.3, 5.11**

### Property 17: Ambiguous fingerprint matches relink nothing

For all Vaults in which two or more unmatched DocFiles, or two or more unmatched DiskFiles, share the same `size` and `lastModified`, `reconcile` relinks none of that group: every such DocFile becomes `'missing'` and every such DiskFile becomes a new Document.

**Validates: Requirements 5.4**

### Property 18: Missing files are never dropped

For all Vaults and DiskFile lists, `reconcile` never removes a DocFile whose path is absent from the DiskFile list from its Document (each Document's DocFile count is unchanged or larger), and marks it `'missing'`.

**Validates: Requirements 5.5, 5.12**

### Property 19: Merge and split preserve the file-path multiset and target metadata

For all Vaults and valid `mergeDocuments` or `splitFile` operations, the multiset of all DocFile paths across the whole Vault is unchanged, and every target Document field other than `tags` and `notes` is unchanged by a merge.

**Validates: Requirements 6.12**

### Property 20: Merge unions tags in order, preserving first occurrence

For all target and source tag lists, `mergeDocuments` sets the target's `tags` to the target's tags followed by each source's tags in source order, with any tag already seen dropped (first occurrence wins, no duplicates).

**Validates: Requirements 6.3**

### Property 21: Merge concatenates non-empty notes

For all target and source notes strings, `mergeDocuments` sets the target's `notes` to the target's notes followed by each source's notes that is non-empty after trimming, each separated by a blank line, skipping empty notes entirely.

**Validates: Requirements 6.4**

### Property 22: Merge re-points date references without duplication

For all Vaults with DateEntries whose `documentIds` reference a Document being merged away as a source, after `mergeDocuments`, no DateEntry's `documentIds` contains a removed source id, every occurrence has been replaced by the target id, and `documentIds` contains no duplicate.

**Validates: Requirements 6.5**

### Property 23: `documentStatus` follows the precedence rule

For all Documents (varying the `status` of each DocFile and the `reviewed` flag), `documentStatus` returns `'missing'` iff every DocFile is `'missing'`, else `'partly-missing'` iff at least one DocFile is `'missing'`, else `'unreviewed'` iff `reviewed` is false, else `'ok'`.

**Validates: Requirements 6.13**

### Property 24: ISO date arithmetic matches a reference model

For all `IsoDate` values from 1900-01-01 to 2100-12-31 (including every 29 February in a leap year), `addDays`, `diffDays`, `addMonths` and `compareIso` agree with a reference implementation based on a day count since 1900-01-01.

**Validates: Requirements 7.3**

### Property 25: `deriveDates` is the stored dates plus one expiry per expiring document

For all Vaults, `deriveDates(vault)` returns an array equal to `vault.dates` followed by, for each Document with `expiresOn` set, exactly one Derived_Date with id `` `exp:${doc.id}` ``, `kind: 'expiry'`, the Document's `title` and `memberIds`, `documentIds: [doc.id]`, `recurrence: null` and `done: false`.

**Validates: Requirements 7.5**

### Property 26: `statusOf` follows the precedence rule, including its boundaries

For all DateEntries, `today` values and non-negative `leadDays` (including `leadDays === 0` and `entry.date === today`), `statusOf` returns `'done'` when `entry.done`, else `'overdue'` iff `entry.date` is before `today`, else `'due-soon'` iff `entry.date` is on or after `today` and on or before `today + leadDays`, else `'upcoming'`.

**Validates: Requirements 7.6, 7.7**

### Property 27: `resolveLeadDays` follows its precedence chain

For all combinations of an entry's own `leadDays` (present or absent), a matching `settings.leadDaysByKind` entry (present or absent) and a date kind's `defaultLeadDays`, `resolveLeadDays` returns the first present value in that order, or `0` if none are present.

**Validates: Requirements 7.8**

### Property 28: Status only advances monotonically as time passes

For all DateEntries and `leadDays`, as `today` advances across a sequence of ISO dates, the sequence of `statusOf` results only ever moves along `'upcoming'` → `'due-soon'` → `'overdue'`, and never backwards, while `'done'` stays fixed regardless of `today`.

**Validates: Requirements 7.9**

### Property 29: `sortDates` is a stable, tie-free total order

For all lists of DateEntries and all permutations of that list, `sortDates` returns the same resulting order (by `date` ascending, then `id` ascending, code-point comparison), and that order has no ties (no two adjacent entries compare equal).

**Validates: Requirements 7.11**

### Property 30: `upcoming` filters, sorts and limits correctly

For all lists of DateEntries, a `today` and a `limit`, `upcoming` returns at most `limit` entries, every returned entry has `done === false` and `date >= today`, and the returned entries are in `sortDates` order.

**Validates: Requirements 7.12**

### Property 31: `nextOccurrence` returns a valid future-or-present occurrence

For all valid Anchors, Recurrence_Rules and `today` values, `nextOccurrence` returns a date on or after `today` that equals `addMonths(anchor, k * every * m)` for some integer `k ≥ 0` (`m` is 1 for `'month'`, 12 for `'year'`).

**Validates: Requirements 8.5**

### Property 32: Recurrence occurrences strictly increase with month-end clamping

For all valid Anchors and Recurrence_Rules, calling `nextOccurrence` repeatedly with `today` advanced just past each returned occurrence produces a strictly increasing sequence of dates, where each occurrence's day-of-month equals the smaller of the Anchor's day and the length of that occurrence's month.

**Validates: Requirements 8.6**

### Property 33: ICS text escaping round-trips

For all text values (including empty strings, and strings containing backslash, semicolon, comma and line breaks in combination), unfolding and unescaping the `toIcs` output with a minimal RFC-5545-aware test parser recovers the original text exactly.

**Validates: Requirements 9.8**

### Property 34: ICS line folding is always valid UTF-8 within 75 octets

For all DateEntries with titles containing Cyrillic characters and emoji, every physical line produced by `toIcs` is at most 75 octets, decodes as valid UTF-8, and a test parser that unfolds continuation lines recovers the original logical lines.

**Validates: Requirements 9.11**

### Property 35: ICS UIDs are stable

For all DateEntries exported twice with different `now` values and the entries given in different list orders, `toIcs` produces the same `UID` for each entry both times.

**Validates: Requirements 9.6, 9.12**

### Property 36: Discreet mode leaks no identifying text

For all DateEntries exported with `discreet: true`, every `SUMMARY` and `DESCRIPTION` in the output equals the supplied `genericTitle`, and no Member name, Document title or entry title appears anywhere in the output text.

**Validates: Requirements 9.13**

### Property 37: Search results are an order-preserving subsequence

For all Document lists, queries and filter combinations, `filterDocuments` returns a subsequence of the input list that preserves the input's relative order; when the query is empty or whitespace-only and no filter is given, the result equals the input list exactly.

**Validates: Requirements 10.5, 10.6**

### Property 38: Search folding treats Latin diacritics and Cyrillic differently

For all strings containing a Latin letter with a combining diacritical mark, the search fold function removes the mark (so `"é"` folds the same as `"e"`); for all strings containing Cyrillic letters with combining marks, the fold function leaves the base letter distinguishable (so `"й"` never folds to the same text as `"и"`).

**Validates: Requirements 10.2**

### Property 39: `classifyFile` always returns a valid kind, deterministically, without throwing

For all file names and byte arrays (including empty arrays and arrays shorter than any signature), `classifyFile` returns one of `'pdf' | 'image' | 'heic' | 'text' | 'other'`, returns the same value for the same inputs on repeated calls, and never throws.

**Validates: Requirements 11.3**

### Property 40: HEIC is recognised by signature regardless of extension

For all byte arrays whose bytes 4–11 equal `ftypheic`, `ftypheix`, `ftypmif1` or `ftypmsf1`, `classifyFile` returns `'heic'` regardless of the file name or its extension.

**Validates: Requirements 11.1**

### Property 41: `sanitizeFileName` output is always valid everywhere

For all strings, `sanitizeFileName` returns a name that is non-empty, at most 255 UTF-8 bytes, contains none of `< > : " / \ | ? *` or control characters, has no trailing dot or space, is not a bare reserved Windows device name, and keeps the original extension.

**Validates: Requirements 11.6**

### Property 42: `sanitizeFileName` is idempotent

For all strings `s`, `sanitizeFileName(sanitizeFileName(s))` equals `sanitizeFileName(s)`.

**Validates: Requirements 11.7**

### Property 43: `uniqueName` always avoids a collision, deterministically

For all names and lists of existing names, `uniqueName` returns a name that does not equal (after NFC and case-insensitive comparison) any entry in `existing`, and returns the same result for the same inputs on repeated calls.

**Validates: Requirements 11.9**

### Property 44: Every generated valid `AppConfig` is accepted, and folder templates stay in bounds

For all generated valid `AppConfig` values, and for every shipped fixture config in `packages/skeleton-key/test`, `validateAppConfig` returns `ok`, and every folder listed in every `folderTemplates[i].folders` maps (through `inferCategory`) to a category id present in that config's `categories`.

**Validates: Requirements 12.9**

### Property 45: `categoriesFor` returns only allowed categories, in order

For all `AppConfig` values and member-type ids, `categoriesFor` returns exactly the categories whose `memberTypes` is absent or includes the given type, in the same relative order as `config.categories`.

**Validates: Requirements 12.10**

### Property 46: `validateAgainstConfig` warns exactly on mismatches

For all Vault/`AppConfig` pairs, `validateAgainstConfig` includes an `UNKNOWN_CATEGORY`, `UNKNOWN_DATE_KIND` or `UNKNOWN_MEMBER_TYPE` warning exactly when a Document category, DateEntry kind or Member type (respectively) is absent from the config, includes a `CATEGORY_NOT_ALLOWED_FOR_MEMBER` warning exactly when a Document's category is outside every one of its Members' `categoriesFor` result, and returns an empty list when none of these conditions hold.

**Validates: Requirements 12.11, 12.12**

## Error Handling

Every function that can fail in an expected way returns a `Result`; nothing in `core/` throws for anything other than a programmer error (an invariant the function's own contract guarantees can't happen — for example, `addMonths` receiving a value already validated by its caller). This is enforced three ways:

1. **By construction:** `parseVault` wraps `JSON.parse` in a `try`/`catch` as its very first step (Property 2), and every other function that might encounter malformed input (migration, recurrence, date arithmetic) validates its own preconditions before doing arithmetic rather than letting a `NaN` or `undefined` propagate.
2. **By test:** Property 2 (`parseVault` never throws on arbitrary strings) and the edge-case unit tests for each documented error code (Requirement rows ending "SHALL return the error code ...") are run both as generated-input property tests (where the condition varies meaningfully, e.g. "any string that duplicates an id") and as concrete unit tests (for fixed malformed-JSON and malformed-date fixtures), per the Decision Guide in this workflow: deterministic yes/no error conditions with a small number of cases are unit tests; conditions that vary with structure get a property.
3. **By the Foundation_Guard:** the source-scan test (Property-adjacent, but classified as an example test — see Property Creation Process) fails the build if any core file uses a forbidden non-deterministic or environment API, which would otherwise be a way an "expected" error turns into an uncaught exception or flaky behaviour.

Error codes never carry a field value, a file name, a path or a title (Requirements, "Result and error-code convention"). Where a pointer is included, it is a JSON Pointer string computed from the structural position of the offending value, never from its content.

## Testing Strategy

### Dual approach

- **Property tests** (`packages/skeleton-key/test/*.property.test.ts`) cover every property listed above, each as a single fast-check-based test named by its property ID, e.g. `test('core-P1 schema: round trip', ...)`. Each test includes a comment tag in the format **Feature: skeleton-key-core, Property {number}: {property text}** immediately above the `test(...)` call, referencing this design document's numbering.
- **Unit tests** (`packages/skeleton-key/test/*.test.ts`) cover: every named error code with at least one concrete fixture (e.g. a literal malformed-JSON string for `INVALID_JSON`, a literal `2026-02-30` for `INVALID_DATE`); the v0 fixture format itself (Requirement 3.1 is definitional, not a property); specific signature bytes and extensions for `classifyFile` (Requirement 11.2's concrete cases); the ICS `VEVENT`/`VALARM` field shape and the `TRIGGER:PT0S` boundary (Requirement 9.2/9.3) as one representative fixture, since the *text-safety* half of ICS output is already covered by Properties 33–34; the reconciliation report's shape across one scenario exercising all four report categories at once (Requirement 5.13); and the Foundation_Guard's self-test (Requirement 13.7: a planted denylist word is detected, a clean fixture is accepted).

This keeps unit tests few and targeted (specific examples, integration points, and the small number of fixed error conditions) while property tests do the heavy lifting on anything whose correctness depends on the shape of arbitrary input (Requirement 1.9's naming convention, `tech.md`'s PBT conventions).

### Library and configuration

- **fast-check** (already a dependency, `^4.11.0`) is the property-based testing library. It is not reimplemented; every property test calls `fc.assert(fc.property(...))` or `fc.assert(fc.asyncProperty(...))`.
- **Zod 4** (`^4.6.7`) provides the Vault structural schema (`.default()` for the documented defaults, `.refine()` for ISO-date and RelPath-shape checks feeding into Schema_Module's own cross-field pass). Zod is justified because Requirement 1.4 mandates it, and because Zod's safe-parse API naturally returns a result object rather than throwing, matching the `Result` convention with minimal glue code.
- **numRuns:** every `fc.assert` call passes `{ numRuns }` from `packages/skeleton-key/test/arbitraries.ts`'s exported `numRuns` constant, which reads `FC_NUM_RUNS` when set (Requirement 1.11) and otherwise defaults based on `CI`: **100 when `CI` is unset, 1000 when `CI` is set** (Requirement 1.12, confirmed). `vitest.config.ts` or a `vitest.setup.ts` sets `process.env.FC_NUM_RUNS ??= process.env.CI ? '1000' : '100'` before tests run, so `arbitraries.ts` only needs to read `FC_NUM_RUNS`.

### Arbitraries (`packages/skeleton-key/test/arbitraries.ts`)

Extends the existing `isoDate` arbitrary with (Requirement 1.10):

- `relPathString`: generates strings likely to be valid or near-valid RelPaths (mixing `/`, `\`, `.`, `..`, control characters, and valid segments) to exercise both the accept and reject paths of `toRelPath`.
- `member`, `document`, `dateEntry`, `vault`: structured generators matching the Data Models above, each parameterised so callers can constrain ids (needed for the duplicate-id and dangling-reference properties, which start from a valid generated instance and mutate one field).
- `diskFile`: generates `DiskFile` values, including ones constructed to share `size`/`lastModified` with a given DocFile (needed for the rename and ambiguity properties).
- `recurrenceRule`: generates `{ every, unit }` with `every` a positive integer and occasionally an invalid `every`/`unit` for the edge-case tests.
- `unicodeStressString`: generates strings containing Cyrillic, combining marks and emoji, used by the ICS folding properties and the search-folding property.

Each of these is exported individually so property tests can compose them (e.g. "a Vault with a duplicate id" is `vault().map(duplicateOneId)`, not a separate generator from scratch).

### Planning IDs to design properties

This spec numbers its properties 1 to 46. Planning (`architecture.md` §5) uses P1 to P23 and P35 to P38 for the same checks, and P24 to P27 for the news spec. To keep IDs unambiguous across specs, **test names and comment tags use the prefix `core-`** (for example `core-P13 reconcile: no metadata loss`). Spec 4 keeps the plain `P24` to `P27` for news.

| Planning ID | Meaning | Design property (`core-P<n>`) |
|---|---|---|
| P1, P2, P3 | round trip, never throws, byte-stable | 1, 2, 3 |
| P4 | migration valid and idempotent | 8, 9 |
| P5 | reconcile: no metadata loss | 13 |
| P6 | reconcile: coverage | 14 |
| P7 | reconcile: idempotent | 15 |
| P8 | reconcile: rename tracking | 16, 17 |
| P9 | missing files never removed | 18 |
| P10 | `toRelPath` safety | 10, 11 |
| P11 | category inference | 12 |
| P12 | status monotonic | 28 (with 26) |
| P13 | sort total and stable | 29 |
| P14 | date arithmetic vs reference | 24 |
| P15, P16 | recurrence result and clamping | 31, 32 |
| P17 | ICS line length and CRLF | 34 |
| P18 | ICS escaping round trip | 33 |
| P19 | ICS stable UIDs | 35 |
| P20 | ICS discreet mode | 36 |
| P21 | search subset | 37 (with 38) |
| P22 | `AppConfig` validation | 44, 46 |
| P23 | dangling `memberIds`, category picker | 6, 45 |
| P35 | merge and split keep files | 19 (with 20 to 22) |
| P36 | `sanitizeFileName` | 41, 42 |
| P37 | `uniqueName` | 43 |
| P38 | `classifyFile` | 39, 40 |

### Test-to-property traceability

Every property test file name matches its module (`schema.property.test.ts`, `reconcile.property.test.ts`, etc.), and every test name embeds the property number from this document so a failing test's shrunk counterexample can be traced back to this design and to the requirement it validates, per the Testing Strategy Requirements' tag format.

## Deviations from planning

| # | What | Why | Impact |
|---|---|---|---|
| 1 | `toRelPath` treats a leading `/` as producing a leading empty path segment, which is then dropped by the same empty-segment-collapsing step used for repeated slashes — there is no separate "strip leading slash" step. | Confirmed by the user; keeps the algorithm to a single segment-filtering pass instead of a special case, and still satisfies Requirement 4.1's "removing... any leading `/`". | None beyond implementation simplicity; behaviour matches the requirement exactly. |
| 2 | The CI/local `FC_NUM_RUNS` default (100 local, 1000 in CI) is set once in a Vitest setup step rather than computed inside `arbitraries.ts` on every import. | Confirmed by the user; keeps `arbitraries.ts` simple (`Number(process.env.FC_NUM_RUNS ?? 100)`, already written) and puts the `CI`-dependent default where test configuration belongs. | `vitest.config.ts` gains a `setupFiles` entry; no change to the existing `arbitraries.ts` export. |
| 3 | `nextOccurrence`'s search for the minimal `k` uses a doubling-then-step-back search rather than a closed-form formula. | `addMonths`'s month-end clamping makes a closed-form "divide the day gap by days-per-step" formula unsafe near month boundaries; a monotonic search is simple to prove correct against Property 31/32 and cheap at the sizes involved (at most a few hundred steps for a multi-decade span). | None observable; purely an implementation choice, called out here because the requirements describe the *result* ("the earliest date among...") rather than the search algorithm. |
| 4 | `validateAppConfig` collects every violation instead of returning only the first. | The requirements say `validateAppConfig` returns "a Result of the config or a ConfigError list" (plural), implying multiple errors are expected; collecting all of them is more useful for config authors and doesn't conflict with any acceptance criterion. | `ConfigError[]`, as already typed in the requirements' signature; no change to error codes. |
| 5 | Property IDs are renumbered 1 to 46 and prefixed `core-` in test names. | Planning IDs P24 to P27 belong to the news spec, and the new numbering splits several planning properties into more than one (see the mapping table). | `tech.md` says test names carry the spec prefix when numbers collide. |
