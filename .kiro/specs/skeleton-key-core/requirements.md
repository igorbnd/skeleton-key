# Requirements Document

## Introduction

`skeleton-key-core` is the first spec of Skeleton Key, a local-first, privacy-first records kit where the user's own folder is the database. This spec covers only the pure TypeScript core in `packages/skeleton-key/src/core`. The core has no DOM, no I/O, no clock and no randomness. It provides:

- the vault data model, parsing, serialisation and migrations;
- safe relative paths and category inference;
- per-file reconciliation of a vault against the files found in a folder;
- multi-file documents (merge, split, status);
- calendar-date arithmetic, date status, anchor-based recurrence and ICS export;
- metadata search;
- file classification, file-name sanitising and unique naming;
- the `AppConfig` types and their validation;
- the guards that keep the kit free of domain words and keep imports one-way.

Storage adapters, sessions, UI, and the news module are out of scope (specs 2, 3a, 3b and 4). Planning sources: `planning/architecture.md` §4, §5, §5a (D-2, D-6 to D-9, D-13, D-14, D-23) and `planning/brief.md` §4.4 to §4.7. Planning-pass decisions are in `docs/kiro-usage-log.md` under "Kiro planning pass: skeleton-key-core". Properties P1 to P23 and P35 to P38 each appear in at least one acceptance criterion, marked in brackets.

Result and error-code convention: every expected failure returns `{ ok: false; error }` and never throws. Error codes are upper snake case strings. Error values may carry a JSON pointer to the offending field and never carry a field value, a file name, a path or a title.

## Glossary

- **Core_Library**: The code under `packages/skeleton-key/src/core`, published as `@skeleton-key/kit/core` and re-exported from the package root.
- **Kit**: The package `@skeleton-key/kit` at `packages/skeleton-key`, which contains no domain vocabulary.
- **Result**: The type `{ ok: true; value: T } | { ok: false; error: E }`.
- **Schema_Module**: The core module providing `parseVault` and `serializeVault`.
- **Migrator**: The core module providing `migrate`.
- **Path_Module**: The core module providing `toRelPath` and `inferCategory`.
- **Reconciler**: The core module providing `reconcile`.
- **Document_Module**: The core module providing `mergeDocuments`, `splitFile` and `documentStatus`.
- **Date_Module**: The core module providing `deriveDates`, `statusOf`, `upcoming`, `sortDates`, `resolveLeadDays` and the ISO date arithmetic functions.
- **Recurrence_Module**: The core module providing `nextOccurrence`.
- **ICS_Exporter**: The core module providing `toIcs`.
- **Search_Module**: The core module providing `filterDocuments`.
- **File_Utils**: The core module providing `classifyFile`, `sanitizeFileName` and `uniqueName`.
- **Config_Module**: The core module providing the `AppConfig` types, `defineApp`, `validateAppConfig`, `validateAgainstConfig` and `categoriesFor`.
- **Foundation_Guard**: The automated tests and ESLint rules that enforce D-13 (no domain words) and D-14 (one-way imports).
- **Vault**: The parsed content of `<dataDir>/vault.json`: `schemaVersion`, `app`, `vault` (id, name, createdAt, template), `members`, `documents`, `dates` and `settings`.
- **Member**: A person, pet, vehicle or other entity in a Vault, with `id`, `type`, `displayName`, `color` and `fields`.
- **Document**: A Vault record with one or more DocFile entries, `reviewed`, `title`, `category`, `memberIds`, optional `number`, `issuedOn`, `expiresOn`, `tags`, `notes` and `fields`.
- **DocFile**: One file entry of a Document: `path`, optional `label`, `fingerprint` (name, size, lastModified) and `status` (`linked` or `missing`).
- **DiskFile**: A file found in the folder: `path`, `name`, `size`, `lastModified`. Core receives DiskFile lists from adapters and never reads the folder.
- **RelPath**: A branded string with forward slashes, NFC-normalised, with no leading `/`, no `.` or `..` segments and no backslash (D-6).
- **ISO_Date**: A calendar date string `YYYY-MM-DD` with no time and no timezone (D-8).
- **Today**: An ISO_Date passed in as a parameter. Core never reads a clock (D-8).
- **DateEntry**: A Vault date with `id`, `kind`, `date`, `title`, `memberIds`, `documentIds`, optional `leadDays`, `recurrence` and `done`.
- **Derived_Date**: A DateEntry computed by `deriveDates` from a Document's `expiresOn`, with id `exp:<documentId>` (D-9). Derived_Dates are never stored.
- **Lead_Days**: The number of days before a date at which the date becomes due soon.
- **Status**: One of `overdue`, `due-soon`, `upcoming`, `done`.
- **Recurrence_Rule**: `{ every: number; unit: "month" | "year" }` with `every` a positive integer.
- **Anchor**: The stored `date` of a recurring DateEntry. Every occurrence is computed from the Anchor, never from the previous occurrence.
- **Document_Status**: One of `ok`, `unreviewed`, `partly-missing`, `missing`.
- **File_Kind**: One of `pdf`, `image`, `heic`, `text`, `other`.
- **AppConfig**: The app description interface: `id`, `name`, `memberTypes`, `categories`, `dateKinds`, `documentFields`, `dataDir`, `news`, `folderTemplates`, `theme`, `demoVault` and locale messages.
- **Denylist**: The list of domain words in `packages/skeleton-key/foundation.denylist.json`.
- **Error_Codes**: `INVALID_JSON`, `INVALID_SCHEMA`, `UNSUPPORTED_VERSION`, `MEMBER_NOT_FOUND`, `DUPLICATE_ID`, `DUPLICATE_PATH`, `INVALID_PATH`, `INVALID_DATE`, `INVALID_RECURRENCE`, `DOCUMENT_NOT_FOUND`, `FILE_NOT_FOUND`, `INVALID_MERGE`, `CANNOT_SPLIT_SINGLE_FILE`, `INVALID_CONFIG`, `INVALID_DATA_DIR`, `UNKNOWN_MEMBER_TYPE`, `UNKNOWN_CATEGORY`.

## Requirements

### Requirement 1: Workspace and conventions

**User Story:** As a kit maintainer, I want the core packaged with strict tooling and shared test helpers, so that every later spec builds on the same conventions.

#### Acceptance Criteria

1. THE Core_Library SHALL be exported through `packages/skeleton-key/src/core/index.ts` as the entry point `@skeleton-key/kit/core` and re-exported from `packages/skeleton-key/src/index.ts`.
2. THE Core_Library SHALL import other Core_Library modules only through that module's `index.ts` file.
3. THE Core_Library SHALL compile under TypeScript 6.0.x with `strict` and `noUncheckedIndexedAccess` enabled.
4. THE Core_Library SHALL use Zod 4 for structural validation of the Vault.
5. THE Core_Library SHALL return a Result for every expected failure and SHALL throw only for programmer errors.
6. THE Core_Library SHALL NOT call `Date.now`, `new Date`, `Math.random`, `crypto.randomUUID`, `performance.now` or any browser, Node or network API.
7. WHEN a function needs the current day, THE Core_Library SHALL receive Today as a parameter.
8. WHEN a function needs a new identifier, THE Core_Library SHALL receive an identifier generator function as a parameter.
9. THE Core_Library SHALL define every property test in `packages/skeleton-key/test`, named by its property ID (for example `P5 reconcile: no metadata loss`).
10. THE Core_Library SHALL provide shared fast-check arbitraries in `packages/skeleton-key/test/arbitraries.ts`, including arbitraries for ISO_Date, RelPath, Member, Document, DateEntry, Vault, DiskFile, Recurrence_Rule and strings containing Cyrillic, combining marks and emoji.
11. WHEN the environment variable `FC_NUM_RUNS` is set, THE property tests SHALL use its value as `numRuns`.
12. WHILE the environment variable `CI` is set, THE test configuration SHALL default `FC_NUM_RUNS` to 1000.

### Requirement 2: Vault schema, parsing and serialisation

**User Story:** As a user, I want my `vault.json` to be a readable, validated file, so that my metadata survives round trips and a corrupt file never crashes the app.

#### Acceptance Criteria

1. WHEN `parseVault(text)` receives a string, THE Schema_Module SHALL return a Result of a Vault or a VaultError and SHALL NOT throw for any input string [P2].
2. IF the text is not valid JSON, THEN THE Schema_Module SHALL return the error code `INVALID_JSON` [P2].
3. IF the JSON does not match the structural schema (including an ISO_Date field that is not a valid calendar date, or a Document with zero files), THEN THE Schema_Module SHALL return the error code `INVALID_SCHEMA` with a JSON pointer to the first offending field [P2].
4. IF `schemaVersion` is greater than the latest supported version, THEN THE Schema_Module SHALL return the error code `UNSUPPORTED_VERSION` and SHALL NOT rewrite the input.
5. IF two members, two documents or two dates share an `id` within their collection, THEN THE Schema_Module SHALL return the error code `DUPLICATE_ID`.
6. IF a file path appears in more than one DocFile across all documents, THEN THE Schema_Module SHALL return the error code `DUPLICATE_PATH`.
7. IF a DocFile path is not a valid RelPath, THEN THE Schema_Module SHALL return the error code `INVALID_PATH`.
8. IF a `memberIds` entry of a Document or DateEntry does not match any Member `id`, THEN THE Schema_Module SHALL return the error code `MEMBER_NOT_FOUND` [P23].
9. THE Schema_Module SHALL accept unknown category identifiers and unknown date-kind identifiers at parse time and SHALL leave their checking to `validateAgainstConfig`.
10. THE Schema_Module SHALL apply the defaults `fields: {}` for Members and Documents, `tags: []`, `notes: ""`, `recurrence: null` and `done: false` when parsing, so that every parsed Vault is complete.
11. THE Schema_Module SHALL provide `serializeVault(vault)` returning pretty-printed JSON with 2-space indentation, a fixed key order and one trailing newline (D-7).
12. FOR ALL valid Vaults, THE Schema_Module SHALL produce a Vault deep-equal to the original when `serializeVault` output is passed to `parseVault` [P1].
13. FOR ALL valid Vaults, THE Schema_Module SHALL return an identical string when `serializeVault` is applied to the result of `parseVault(serializeVault(vault))` [P3].

### Requirement 3: Schema migrations

**User Story:** As a user with an older vault file, I want it upgraded safely, so that I never lose data when the app changes.

#### Acceptance Criteria

1. THE Migrator SHALL define version 0 as a vault JSON value with no `schemaVersion`, in which a Document has a single `path`, `fingerprint` and `status` instead of `files`, and an `expires` field instead of `expiresOn`.
2. WHEN `migrate(value)` receives a version 0 value, THE Migrator SHALL return a Result containing a value that passes the latest Vault schema, with each v0 Document converted to a Document with one DocFile [P4].
3. WHEN `migrate(value)` receives a value whose `schemaVersion` equals the latest version, THE Migrator SHALL return the value unchanged [P4].
4. FOR ALL generated version 0 or version 1 values, THE Migrator SHALL return a result where `migrate(migrate(value))` equals `migrate(value)` [P4].
5. IF `schemaVersion` is greater than the latest supported version, THEN THE Migrator SHALL return the error code `UNSUPPORTED_VERSION`.
6. IF the value is not an object or `schemaVersion` is not a non-negative integer, THEN THE Migrator SHALL return the error code `INVALID_SCHEMA`.
7. WHEN `parseVault` receives a version 0 JSON text, THE Schema_Module SHALL apply `migrate` before structural validation.

### Requirement 4: Paths and category inference

**User Story:** As a user with an existing folder layout, I want paths handled safely and categories guessed from folder names, so that any layout works and no path can escape the vault.

#### Acceptance Criteria

1. WHEN `toRelPath(input)` receives a string, THE Path_Module SHALL return a Result of a RelPath after converting backslashes to forward slashes, collapsing repeated slashes, removing `.` segments and any leading `/`, and applying NFC normalisation (D-6).
2. IF the input contains a `..` segment, a control character or an empty result, THEN THE Path_Module SHALL return the error code `INVALID_PATH`.
3. FOR ALL input strings, THE Path_Module SHALL return either the error code `INVALID_PATH` or a RelPath that contains no `..` segment, no leading `/` and no backslash [P10].
4. FOR ALL RelPaths, THE Path_Module SHALL return the same RelPath when `toRelPath` is applied to a RelPath [P10].
5. WHEN `inferCategory(categories, path)` receives a RelPath with at least two segments, THE Path_Module SHALL normalise the first segment and each `folderAliases` entry by applying NFC, lower-casing, removing a leading number prefix such as `01 ` or `02-`, and trimming whitespace.
6. WHEN a normalised first segment equals a normalised alias, THE Path_Module SHALL return the identifier of the first category in configuration order that has the alias.
7. IF no alias matches or the path has a single segment, THEN THE Path_Module SHALL return the identifier `uncategorised`.
8. FOR ALL category lists and RelPaths, THE Path_Module SHALL return the same identifier on repeated calls, and SHALL return `uncategorised` whenever the normalised first segment is not an alias of any category [P11].

### Requirement 5: Reconciliation of a vault with a folder

**User Story:** As a user, I want the app to match my folder's files to my records on every open, so that new files show up, renamed files stay linked and missing files are never silently lost.

#### Acceptance Criteria

1. WHEN `reconcile(vault, files, options)` receives a Vault and a DiskFile list, THE Reconciler SHALL return the updated Vault and a report, where `options` provides the category list and the identifier generator.
2. WHEN a DocFile path equals the path of a DiskFile, THE Reconciler SHALL set the DocFile `status` to `linked` and update its fingerprint from the DiskFile.
3. WHEN exactly one unmatched DocFile and exactly one unmatched DiskFile share the same `size` and `lastModified`, THE Reconciler SHALL move the DocFile to the DiskFile's path, update the fingerprint and set `status` to `linked`, keeping the Document, the position in `files` and the `label` [P8].
4. IF more than one unmatched DocFile or more than one unmatched DiskFile share the same `size` and `lastModified`, THEN THE Reconciler SHALL re-link none of them, SHALL mark the DocFiles `missing` and SHALL treat the DiskFiles as new files.
5. WHEN a DocFile path matches no DiskFile and no re-link applies, THE Reconciler SHALL set its `status` to `missing` and SHALL keep the DocFile in its Document [P9].
6. WHEN a DiskFile path matches no DocFile and no re-link applies, THE Reconciler SHALL add a new Document with one linked DocFile, `reviewed: false`, a title taken from the file name without its extension, a category from `inferCategory`, an empty `memberIds` list and an identifier from the generator.
7. THE Reconciler SHALL return every Document identifier of the input Vault, and SHALL leave every field of an existing Document other than its DocFile `path`, `fingerprint` and `status` unchanged [P5].
8. THE Reconciler SHALL leave `members`, `dates` and `settings` unchanged.
9. FOR ALL Vaults and DiskFile lists, THE Reconciler SHALL ensure that every DiskFile path appears in exactly one DocFile with status `linked`, and that no path appears in two Documents [P6].
10. FOR ALL Vaults and DiskFile lists, THE Reconciler SHALL return a Vault equal to its input and an empty change report when `reconcile` is applied to its own output with the same DiskFile list [P7].
11. FOR ALL Vaults in which a DocFile is moved to a new path while its `size` and `lastModified` are unchanged and no other DiskFile shares that `size` and `lastModified`, THE Reconciler SHALL keep that DocFile in the same Document at the same position with the same label [P8].
12. FOR ALL Vaults and DiskFile lists, THE Reconciler SHALL keep the number of DocFiles in each existing Document the same or larger, and SHALL NOT remove a DocFile whose path is absent from the DiskFile list [P9].
13. THE Reconciler SHALL return a report listing the identifiers of added Documents, re-linked DocFiles (old and new path), DocFiles newly marked `missing` and DocFiles restored from `missing` to `linked`.

### Requirement 6: Multi-file documents

**User Story:** As a user with documents of several pages, I want to merge and split files between documents, so that a passport photo page and back live in one record.

#### Acceptance Criteria

1. WHEN `mergeDocuments(vault, targetId, sourceIds)` receives valid identifiers, THE Document_Module SHALL append the DocFiles of each source to the target in the order given, remove the source Documents and keep the target `id`.
2. WHEN merging, THE Document_Module SHALL keep every target field other than `files`, `tags` and `notes` unchanged.
3. WHEN merging, THE Document_Module SHALL set the target `tags` to the order-preserving union of target tags followed by source tags.
4. WHEN merging, THE Document_Module SHALL set the target `notes` to the target notes followed by each non-empty source notes, separated by a blank line, and SHALL skip empty notes.
5. WHEN merging, THE Document_Module SHALL replace each source identifier in every DateEntry `documentIds` with the target identifier without duplicates.
6. IF the target or a source identifier is not in the Vault, THEN THE Document_Module SHALL return the error code `DOCUMENT_NOT_FOUND`.
7. IF the target identifier appears in the source list or the source list is empty, THEN THE Document_Module SHALL return the error code `INVALID_MERGE`.
8. WHEN `splitFile(vault, documentId, path, newId)` receives a path that belongs to a Document with at least two files, THE Document_Module SHALL remove the DocFile from that Document and add a new Document with identifier `newId`, that DocFile, `reviewed: false`, the category and `memberIds` of the original, and a title taken from the file name without its extension.
9. IF the Document is not in the Vault, THEN THE Document_Module SHALL return the error code `DOCUMENT_NOT_FOUND`.
10. IF the path is not a DocFile of the Document, THEN THE Document_Module SHALL return the error code `FILE_NOT_FOUND`.
11. IF the Document has exactly one file, THEN THE Document_Module SHALL return the error code `CANNOT_SPLIT_SINGLE_FILE`.
12. FOR ALL Vaults and valid merge or split operations, THE Document_Module SHALL keep the multiset of all DocFile paths in the Vault unchanged, and SHALL keep every target metadata field other than `tags` and `notes` unchanged [P35].
13. WHEN `documentStatus(doc)` receives a Document, THE Document_Module SHALL return `missing` if every DocFile is `missing`, otherwise `partly-missing` if at least one DocFile is `missing`, otherwise `unreviewed` if `reviewed` is false, otherwise `ok`.

### Requirement 7: Dates, derived dates and status

**User Story:** As a busy person, I want every date classified as overdue, due soon, upcoming or done, so that I know what needs attention.

#### Acceptance Criteria

1. THE Date_Module SHALL provide ISO date functions `addDays`, `diffDays`, `addMonths`, `isValidIsoDate` and `compareIso`, based on integer days-from-civil arithmetic without the JavaScript `Date` object.
2. IF an ISO date string does not denote a real calendar date (for example `2026-02-30`), THEN THE Date_Module SHALL return the error code `INVALID_DATE` from the functions that return a Result.
3. THE Date_Module SHALL give results equal to a reference implementation based on a day count since 1900-01-01, for every ISO_Date from 1900-01-01 to 2100-12-31 including 29 February in leap years [P14].
4. WHEN `addMonths(date, n)` produces a month with fewer days than the day of the input, THE Date_Module SHALL clamp the day to the last day of the target month.
5. WHEN `deriveDates(vault)` is called, THE Date_Module SHALL return the Vault `dates` followed by one Derived_Date of kind `expiry` for each Document with `expiresOn`, with id `exp:<documentId>`, the Document title, the Document `memberIds`, `documentIds` equal to the Document id, `recurrence` null and `done` false (D-9).
6. WHEN `statusOf(entry, today, leadDays)` is called, THE Date_Module SHALL return `done` if `entry.done` is true, otherwise `overdue` if `date` is before Today, otherwise `due-soon` if `date` is on or after Today and not after Today plus Lead_Days, otherwise `upcoming`.
7. WHEN Lead_Days is 0, THE Date_Module SHALL return `due-soon` only for a `date` equal to Today.
8. WHEN `resolveLeadDays(entry, settings, dateKinds)` is called, THE Date_Module SHALL return the entry `leadDays` if present, otherwise the `settings.leadDaysByKind` value for the kind if present, otherwise the `defaultLeadDays` of the kind, otherwise 0.
9. FOR ALL DateEntries and Lead_Days, THE Date_Module SHALL return a Status that only moves along `upcoming`, then `due-soon`, then `overdue` as Today advances, with `done` unchanged [P12].
10. WHEN `sortDates(entries)` is called, THE Date_Module SHALL order entries by `date` ascending and then by `id` ascending, using code point comparison.
11. FOR ALL lists of DateEntries, THE Date_Module SHALL return a total order that is stable, independent of the input order and has no ties [P13].
12. WHEN `upcoming(entries, today, limit)` is called, THE Date_Module SHALL return at most `limit` entries that are not `done` and whose `date` is on or after Today, sorted as `sortDates` does.

### Requirement 8: Recurrence

**User Story:** As a user with repeating deadlines, I want recurring dates computed from their original day, so that a date on the 31st never drifts.

#### Acceptance Criteria

1. WHEN `nextOccurrence(anchor, rule, today)` is called, THE Recurrence_Module SHALL return the earliest date among `addMonths(anchor, k × every × m)` for integers k ≥ 0 that is on or after Today, where `m` is 1 for unit `month` and 12 for unit `year`.
2. WHEN the Anchor is on or after Today, THE Recurrence_Module SHALL return the Anchor.
3. IF `every` is not a positive integer or `unit` is not `month` or `year`, THEN THE Recurrence_Module SHALL return the error code `INVALID_RECURRENCE`.
4. IF the Anchor is not a valid ISO_Date, THEN THE Recurrence_Module SHALL return the error code `INVALID_DATE`.
5. FOR ALL valid Anchors, Recurrence_Rules and Today values, THE Recurrence_Module SHALL return a date on or after Today that equals `addMonths(anchor, k × every × m)` for some integer k ≥ 0 [P15].
6. FOR ALL valid Anchors and Recurrence_Rules, THE Recurrence_Module SHALL produce strictly increasing occurrences in which each day-of-month equals the smaller of the Anchor day and the length of that month, so that a 31 January Anchor with a rule of 1 month gives 28 or 29 February and then 31 March [P16].

### Requirement 9: Calendar export (ICS)

**User Story:** As a user of Google or Apple Calendar, I want my dates exported as an `.ics` file with reminders, so that my phone reminds me without any server.

#### Acceptance Criteria

1. WHEN `toIcs(entries, options)` is called, THE ICS_Exporter SHALL return an iCalendar string (RFC 5545) where `options` provides `now` (a UTC timestamp), `today`, `discreet`, a Lead_Days resolver, a UID domain, a product identifier and a generic title used in discreet mode.
2. THE ICS_Exporter SHALL write one `VEVENT` per entry that is not `done`, with `DTSTART;VALUE=DATE` set to the event day, `DTEND;VALUE=DATE` set to the following day, `DTSTAMP` set from the `now` parameter, and a `VALARM` with `TRIGGER:-P<n>D`, where `n` is the resolved Lead_Days.
3. WHEN the resolved Lead_Days is 0, THE ICS_Exporter SHALL write `TRIGGER:PT0S`.
4. WHEN an entry has a Recurrence_Rule, THE ICS_Exporter SHALL write a single event on `nextOccurrence(date, rule, today)` and SHALL NOT write an `RRULE`.
5. IF `nextOccurrence` returns an error for a recurring entry, THEN THE ICS_Exporter SHALL skip that entry and SHALL list its identifier in the returned warnings with the error code `INVALID_RECURRENCE` or `INVALID_DATE`.
6. THE ICS_Exporter SHALL set each `UID` to `<entry id>@<UID domain>`, so that the UID depends only on the entry id and the UID domain [P19].
7. THE ICS_Exporter SHALL escape backslash, semicolon, comma and line breaks in text values, as RFC 5545 requires.
8. FOR ALL text values, THE ICS_Exporter SHALL produce output from which a minimal test parser that unfolds lines and unescapes text recovers the original text [P18].
9. THE ICS_Exporter SHALL terminate every line with CRLF and SHALL fold lines so that each physical line is at most 75 octets in UTF-8, with each continuation line starting with one space that counts toward the 75 octets.
10. THE ICS_Exporter SHALL fold lines only on code point boundaries.
11. FOR ALL entries with titles containing Cyrillic characters and emoji, THE ICS_Exporter SHALL produce only physical lines of at most 75 octets that decode as valid UTF-8, and a test parser unfolding them SHALL recover the original logical lines [P17].
12. FOR ALL entries exported twice with different `now` values and different list orders, THE ICS_Exporter SHALL produce the same UID for each entry [P19].
13. WHERE `discreet` is true, THE ICS_Exporter SHALL set each `SUMMARY` and `DESCRIPTION` to the supplied generic title only, and SHALL include no Member name, Document title or entry title in the output [P20].

### Requirement 10: Metadata search

**User Story:** As a user with many documents, I want to search and filter by member, category and status, so that I find a document fast without the app reading file contents.

#### Acceptance Criteria

1. WHEN `filterDocuments(docs, query, filters)` is called, THE Search_Module SHALL match the query against the file names of every DocFile, the title, the tags and the notes of each Document, and SHALL NOT match against document numbers or file contents.
2. THE Search_Module SHALL fold both the query and the searched text by applying NFC, lower-casing, and removing combining marks (U+0300 to U+036F) only where they follow a Latin letter, so that `é` matches `e` and `й` stays distinct from `и`.
3. THE Search_Module SHALL split the query on whitespace into tokens and SHALL require every token to be a substring of the folded searchable text.
4. WHERE a filter on member, category or Document_Status is given, THE Search_Module SHALL keep only the Documents matching every given filter.
5. WHEN the query is empty or only whitespace and no filter is given, THE Search_Module SHALL return all input Documents in their input order [P21].
6. FOR ALL Documents, queries and filters, THE Search_Module SHALL return a subsequence of the input Documents that preserves the input order [P21].

### Requirement 11: File classification, naming and uniqueness

**User Story:** As a user adding documents, I want file names made safe and never clashing, so that copies work on every operating system and nothing is overwritten.

#### Acceptance Criteria

1. WHEN `classifyFile(name, firstBytes)` is called, THE File_Utils SHALL return `heic` if bytes 4 to 11 are `ftypheic`, `ftypheix`, `ftypmif1` or `ftypmsf1`, regardless of the file extension [P38].
2. WHEN no HEIC signature is present, THE File_Utils SHALL return `pdf` for a `%PDF-` signature, `image` for a PNG, JPEG, GIF or WebP signature, and otherwise decide by extension: `pdf`, `image` (jpg, jpeg, png, webp, gif), `text` (txt, md) or `other`.
3. FOR ALL names and byte arrays, THE File_Utils SHALL return one of the five File_Kinds on every call, the same value for the same input, and SHALL NOT throw [P38].
4. WHEN `sanitizeFileName(name)` is called, THE File_Utils SHALL apply NFC, replace each of `< > : " / \ | ? *` with `_`, remove control characters, trim trailing dots and spaces, prefix a reserved Windows name (`CON`, `PRN`, `AUX`, `NUL`, `COM1` to `COM9`, `LPT1` to `LPT9`, case-insensitive, with or without an extension) with `_`, and use the stem `file` if the stem is empty.
5. WHEN the sanitised name exceeds 255 UTF-8 bytes, THE File_Utils SHALL truncate the stem on a code point boundary and keep the extension, so that the whole name is at most 255 bytes.
6. FOR ALL strings, THE File_Utils SHALL return a name that is non-empty, at most 255 UTF-8 bytes, free of forbidden characters, control characters, trailing dots, trailing spaces and reserved names, with the original extension kept [P36].
7. FOR ALL strings, THE File_Utils SHALL return the same name when `sanitizeFileName` is applied to its own output [P36].
8. WHEN `uniqueName(name, existing)` is called, THE File_Utils SHALL return the name unchanged if no existing name equals it after NFC and case-insensitive comparison, otherwise the name with the suffix ` (2)`, ` (3)` and so on inserted before the extension, using the smallest number that does not clash, and truncating the stem when needed to stay within 255 bytes.
9. FOR ALL names and existing lists, THE File_Utils SHALL return a name that is not in `existing` after NFC and case-insensitive comparison and the same name for the same inputs [P37].

### Requirement 12: AppConfig and configuration validation

**User Story:** As an app author, I want my app described by one validated config, so that mistakes are caught at build time and the kit stays domain-free.

#### Acceptance Criteria

1. THE Config_Module SHALL define `AppConfig` with: `id`, `name`, `memberTypes` (each with `id`, `label`, `plural`, `icon`, `fields`), `categories` (each with `id`, `label`, `folderAliases`, optional `uploadFolder`, `icon`, optional `memberTypes`), `dateKinds` (each with `id`, `label`, `defaultLeadDays`, optional `recurringByDefault`, optional `memberTypes`, optional `officialNote`, optional `officialLink`), `documentFields`, `dataDir`, `news` (an object with `defaultCountry` and `sources`, or null), `folderTemplates`, `theme` and `demoVault`.
2. WHEN `validateAppConfig(config)` is called, THE Config_Module SHALL return a Result of the config or a ConfigError list, each error with an Error_Code and a JSON pointer.
3. IF an identifier is duplicated within member types, categories, date kinds or folder templates, THEN THE Config_Module SHALL return the error code `DUPLICATE_ID`.
4. IF `dataDir` does not match `^_[a-z0-9-]+$`, THEN THE Config_Module SHALL return the error code `INVALID_DATA_DIR`.
5. IF a category or date kind lists a member type that is not in `memberTypes`, THEN THE Config_Module SHALL return the error code `UNKNOWN_MEMBER_TYPE`.
6. IF a folder in a folder template does not map to a category through `inferCategory`, THEN THE Config_Module SHALL return the error code `UNKNOWN_CATEGORY`.
7. IF `defaultLeadDays` is not a non-negative integer, a `officialLink` does not start with `https://`, or `news.defaultCountry` is not two upper-case letters, THEN THE Config_Module SHALL return the error code `INVALID_CONFIG`.
8. THE Config_Module SHALL provide `defineApp(config)`, which returns the config unchanged when `validateAppConfig` succeeds, and which throws an error that lists the Error_Codes and JSON pointers when validation fails.
9. FOR ALL generated valid configs and every shipped test config, THE Config_Module SHALL accept the config, and every category in a folder template's folder list SHALL exist in the category list [P22].
10. WHEN `categoriesFor(config, memberType)` is called, THE Config_Module SHALL return the categories whose `memberTypes` is absent or includes the member type, in configuration order [P23].
11. WHEN `validateAgainstConfig(vault, config)` is called, THE Config_Module SHALL return a list of warnings with the codes `UNKNOWN_CATEGORY` for a Document category that is not in the config, `UNKNOWN_DATE_KIND` for a DateEntry kind that is not in the config, `UNKNOWN_MEMBER_TYPE` for a Member type that is not in the config, and `CATEGORY_NOT_ALLOWED_FOR_MEMBER` for a Document whose category is not in `categoriesFor` of the type of any of its Members [P23].
12. THE Config_Module SHALL return an empty warning list for a Vault whose Documents use only categories offered by `categoriesFor` for their Members' types [P23].

### Requirement 13: Foundation guards

**User Story:** As a Skeleton Crew judge, I want proof that the kit holds no domain knowledge and that dependencies point one way, so that the template claim is verifiable.

#### Acceptance Criteria

1. THE Foundation_Guard SHALL fail the test run WHEN any file under `packages/skeleton-key/src` contains a Denylist word, matched case-insensitively on word boundaries (D-13).
2. THE Foundation_Guard SHALL read the Denylist from `packages/skeleton-key/foundation.denylist.json`, and a failure message SHALL name the file, line and word.
3. THE ESLint configuration SHALL report an error WHEN any file under `packages/skeleton-key` imports from `apps/*` or `templates/*` (D-14).
4. THE ESLint configuration SHALL report an error WHEN a file imports a Kit module through a path other than its public entry point, such as `@skeleton-key/kit/core/internal`.
5. THE Foundation_Guard SHALL fail the test run WHEN a file under `packages/skeleton-key/src/core` imports any module other than `zod` and other Core_Library files.
6. THE Foundation_Guard SHALL fail the test run WHEN a file under `packages/skeleton-key/src/core` contains `Date.now`, `new Date`, `Math.random`, `crypto.`, `performance.`, `window`, `document.`, `fetch(`, `localStorage` or `indexedDB`.
7. THE Foundation_Guard SHALL include a self-test that proves the denylist check detects a planted Denylist word in a fixture string and accepts a clean fixture string.
8. THE Foundation_Guard SHALL run as part of `pnpm test` and `pnpm lint`.

## Deviations from planning

| # | What | Why | Impact |
|---|---|---|---|
| 1 | P8 matches on `size` and `lastModified` only; the file name is not part of the match. | A renamed file has a different name, so the fingerprint-equality wording in `architecture.md` P8 cannot hold (planning pass item 1). | P8 gains the precondition that the pair is unique on both sides. |
| 2 | `reconcile` takes `options` with the category list and an identifier generator. | Core cannot generate identifiers (rule 6) and needs categories for inference. | Tests use a counter; spec 2's session supplies a real generator. |
| 3 | `toIcs` takes `now`, `today`, `discreet`, a Lead_Days resolver, a UID domain, a product identifier and a generic title. Recurring entries export only the next occurrence. | Core has no clock (planning pass items 3 and 4). | Discreet mode uses a caller-supplied generic title; the brief's initial ("Document renewal — O.") is left to the app layer so that [P20] can hold with no name-derived text. |
| 4 | `parseVault` is structural; unknown categories and date kinds produce warnings through `validateAgainstConfig`. | `parseVault` has no AppConfig (planning pass item 6). | `[P23]` is split between `MEMBER_NOT_FOUND` at parse time and `categoriesFor` / `CATEGORY_NOT_ALLOWED_FOR_MEMBER` at config time. |
| 5 | Added `settings.leadDaysByKind` (optional), `fields` on Members and Documents, and `resolveLeadDays`. | Brief §4.5 makes lead times user-configurable, and AppConfig `documentFields` needs somewhere to store values. | Schema gains optional fields. Round-trip [P1] covers them. |
| 6 | Added error codes `INVALID_DATE`, `INVALID_RECURRENCE`, `DOCUMENT_NOT_FOUND`, `FILE_NOT_FOUND`, `INVALID_MERGE`, `CANNOT_SPLIT_SINGLE_FILE`, `INVALID_CONFIG`, `INVALID_DATA_DIR`, `UNKNOWN_MEMBER_TYPE`, `UNKNOWN_CATEGORY`. | Every error path must name a code (§4 step 2); the planning pass listed only the seven vault codes. | Codes are exported as a union type for spec 2 and the UI. |
| 7 | `mergeDocuments` also re-points `documentIds` in dates; `splitFile` takes a caller-supplied `newId` and refuses to split a one-file Document. | Avoids dangling date links and a Document with zero files, and keeps core pure. | Extends [P35] only through the unchanged file-path multiset. |
| 8 | P22 "built-in templates" means the fixture configs in `packages/skeleton-key/test` plus generated configs. | The real apps do not exist until specs 3b and 5. | Each app spec adds its own `defineApp` check. |
| 9 | Recurring dates keep their stored date for `statusOf`. Marking a recurring date done and advancing it is left to the UI spec. | Anchor-based recurrence would drift if the stored date were advanced. | The UI spec must design "mark done" for recurring entries; core exposes only `nextOccurrence`. |
| 10 | The core forbids `Date.now`, `new Date` and similar by a source scan. | Enforces D-2 and D-8 mechanically (steering `dates.md`). | Test fixtures outside `src/core` may still use `Date`. |
| 11 | The Kit test config sets `numRuns` to 1000 when `CI` is set. | `tech.md` requires 1000 in CI, 100 locally. | None beyond test speed. |
| 12 | P24 to P27 (news) are not in this spec. | They belong to spec 4. | None. |
| 13 | `validateAgainstConfig` treats `uncategorised` as a reserved id that is always accepted. | `reconcile` assigns it to every file in an unmapped folder, so warning on it would flag every unreviewed file. | The UI never needs to filter it out. |
| 14 | `sanitizeFileName` keeps the whole name as the stem when the extension is empty, over 32 bytes, or the stem ends in a dot or space. | Found by [P42] (see the usage log): truncation could otherwise make a second pass read a different extension. | [P36] "keeps the extension" holds for ordinary names, not for these ambiguous ones. |
| 15 | `mergeDocuments` includes the target's notes only when non-empty after trimming, and leaves them untouched when no source has notes. | Avoids leading blank lines and needless edits. | Matches [P21] as tested. |
