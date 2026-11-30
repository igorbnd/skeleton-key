# Implementation Plan: skeleton-key-core

## Overview

Implementation language: TypeScript (strict, `noUncheckedIndexedAccess`), as used in design.md. Work in `packages/skeleton-key`. Modules are built bottom-up (result, types, paths, dates, recurrence, migrator, schema, then reconcile, documents, search, files, ICS, config), each followed by its property tests, so something is testable after every step. Each module lives in `src/core/<module>/` with an `index.ts` as its only public file; tests go in `test/<module>.test.ts` and `test/<module>.property.test.ts`.

Property numbers (P1 to P46) are the numbers in design.md "Correctness Properties". Name each test `core-P<n> <module>: <title>` (the `core-` prefix keeps IDs distinct from the news properties P24 to P27; see the mapping table in design.md "Planning IDs to design properties") and put a comment `Feature: skeleton-key-core, Property <n>: <text>` above it. Use `numRuns` from `test/arbitraries.ts`. Property tests are required tasks, not optional.

## Tasks

- [x] 1. Foundations: Result type, test configuration, guards
  - [x] 1.1 Create the `result` module
    - Add `src/core/result/index.ts` with `Result`, `ok`, `err` and `CoreError<Code>` (code plus optional JSON Pointer; no values, names, paths or titles)
    - Fix the `err` helper in design.md so it simply returns `{ ok: false, error }`
    - _Requirements: 1.2, 1.5_
  - [x] 1.2 Set the fast-check run count in Vitest config
    - Add a Vitest `setupFiles` entry that sets `process.env.FC_NUM_RUNS ??= process.env.CI ? '1000' : '100'`
    - Confirm `test/arbitraries.ts` exports `numRuns` reading `FC_NUM_RUNS`
    - _Requirements: 1.9, 1.11, 1.12_
  - [x] 1.3 Extend the Foundation_Guard tests
    - In `test/foundation.test.ts` add `findForbiddenImports` (core may import only `zod` and other core files, and only via a module's `index.ts`) and `findForbiddenApis` scanning `src/core/**` after stripping comments and string literals. Forbidden: `Date.now`, `new Date`, `Math.random`, `crypto.`, `performance.`, `fetch(`, `localStorage`, `indexedDB`, `globalThis`, `window.`, and DOM access matched narrowly as `\bdocument\.(getElementById|querySelector|querySelectorAll|createElement|body|cookie|location)`. A plain variable named `document` (a vault Document) must not trigger it. Add a self-test for that
    - Keep the denylist scan with file, line and word in failure messages
    - Add self-tests: a planted denylist word, forbidden API and forbidden import are detected; clean fixtures pass
    - _Requirements: 13.1, 13.2, 13.5, 13.6, 13.7, 1.6_
  - [x] 1.4 Add the ESLint import rules
    - In `eslint.config.js` (Phase 0 already added the base rules for `apps/*` and the kit; extend, do not recreate) add `no-restricted-imports` for `apps/*` and `templates/*` from `packages/skeleton-key`, and for deep Kit paths such as `@skeleton-key/kit/core/internal`
    - Make sure `pnpm lint` runs the rules
    - _Requirements: 13.3, 13.4, 13.8, 1.2_

- [x] 2. Data model types and shared arbitraries
  - [x] 2.1 Define the Vault types and base arbitraries
    - Add `src/core/schema/types.ts` and a type-only `src/core/schema/index.ts` exporting `Vault`, `Member`, `Document`, `DocFile`, `Fingerprint`, `DateEntry`, `RecurrenceRule`, `VaultSettings`, `DiskFile`, `DocumentStatus`, `Status`, `VaultError`, `VaultErrorCode`
    - Add `RelPath` and `IsoDate` branded types (in `paths` and `dates` indexes when those exist; declare here first and re-export later)
    - Extend `test/arbitraries.ts` with `relPathString`, `recurrenceRule` (valid and occasionally invalid), `dateEntry`, `unicodeStressString` (Cyrillic, combining marks, emoji)
    - _Requirements: 1.3, 1.10, 2.10_

- [x] 3. Path module
  - [x] 3.1 Implement `toRelPath` and `inferCategory`
    - Add `src/core/paths/index.ts` following the design algorithms (NFC, backslash to slash, drop empty and `.` segments, reject `..`, control characters and empty result)
    - Define the `CategoryConfig` type needed by `inferCategory` in a form `config` can reuse
    - _Requirements: 4.1, 4.2, 4.5, 4.6, 4.7_
  - [x] 3.2 Write property test for `toRelPath` safety
    - **Property 10: `toRelPath` output is always safe**
    - **Validates: Requirements 4.3**
  - [x] 3.3 Write property test for `toRelPath` idempotence
    - **Property 11: `toRelPath` is idempotent on RelPath values**
    - **Validates: Requirements 4.4**
  - [x] 3.4 Write property test for category inference
    - **Property 12: Category inference is deterministic and defaults safely**
    - **Validates: Requirements 4.8**
  - [x] 3.5 Write unit tests for paths
    - Concrete cases: leading slash, `a//b`, `./a`, `../a`, control character, number-prefixed folder alias (`01 Identity`), single segment returns `uncategorised`, first category wins on alias clash
    - _Requirements: 4.1, 4.2, 4.5, 4.6, 4.7_

- [x] 4. Date module
  - [x] 4.1 Implement ISO date arithmetic
    - Add `src/core/dates/index.ts` with `isValidIsoDate`, `addDays`, `diffDays`, `addMonths`, `compareIso` using integer days-from-civil, no `Date` object; month-end clamping
    - _Requirements: 7.1, 7.2, 7.4_
  - [x] 4.2 Write property test against a reference model
    - **Property 24: ISO date arithmetic matches a reference model**
    - Reference: independent day count since 1900-01-01 over 1900-01-01 to 2100-12-31, including 29 February
    - **Validates: Requirements 7.3**
  - [x] 4.3 Implement derived dates, status and ordering
    - Add `deriveDates`, `statusOf`, `resolveLeadDays`, `sortDates`, `upcoming` to the dates module
    - _Requirements: 7.5, 7.6, 7.7, 7.8, 7.10, 7.12_
  - [x] 4.4 Write property test for `deriveDates`
    - **Property 25: `deriveDates` is the stored dates plus one expiry per expiring document**
    - **Validates: Requirements 7.5**
  - [x] 4.5 Write property test for `statusOf` precedence and boundaries
    - **Property 26: `statusOf` follows the precedence rule, including its boundaries**
    - Cover `date === today`, `date === today + leadDays`, `leadDays === 0`
    - **Validates: Requirements 7.6, 7.7**
  - [x] 4.6 Write property test for `resolveLeadDays`
    - **Property 27: `resolveLeadDays` follows its precedence chain**
    - **Validates: Requirements 7.8**
  - [x] 4.7 Write property test for status monotonicity
    - **Property 28: Status only advances monotonically as time passes**
    - **Validates: Requirements 7.9**
  - [x] 4.8 Write property test for `sortDates`
    - **Property 29: `sortDates` is a stable, tie-free total order**
    - **Validates: Requirements 7.10, 7.11**
  - [x] 4.9 Write property test for `upcoming`
    - **Property 30: `upcoming` filters, sorts and limits correctly**
    - **Validates: Requirements 7.12**
  - [x] 4.10 Write unit tests for date errors and clamping
    - `2026-02-30` returns `INVALID_DATE`; 31 January plus one month clamps to 28/29 February; input arrays are not mutated
    - _Requirements: 7.2, 7.4_

- [x] 5. Recurrence module
  - [x] 5.1 Implement `nextOccurrence`
    - Add `src/core/recurrence/index.ts`: validate rule and dates, return anchor when on or after today, otherwise doubling search then step-back for minimal `k`
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 5.2 Write property test for valid future occurrence
    - **Property 31: `nextOccurrence` returns a valid future-or-present occurrence**
    - **Validates: Requirements 8.5**
  - [x] 5.3 Write property test for strictly increasing clamped occurrences
    - **Property 32: Recurrence occurrences strictly increase with month-end clamping**
    - **Validates: Requirements 8.6**
  - [x] 5.4 Write unit tests for recurrence errors and the 31 January example
    - `INVALID_RECURRENCE` (zero, negative, fractional `every`; unknown unit), `INVALID_DATE`, 31 Jan monthly gives 28/29 Feb then 31 Mar
    - _Requirements: 8.3, 8.4, 8.6_

- [x] 6. Migrator
  - [x] 6.1 Implement `migrate`
    - Add `src/core/migrations/index.ts` with `LATEST_SCHEMA_VERSION = 1`, v0 to v1 conversion (`path/fingerprint/status` into `files[0]`, `expires` to `expiresOn`), `UNSUPPORTED_VERSION` and `INVALID_SCHEMA`
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6_
  - [x] 6.2 Write property test for migration validity
    - **Property 8: Migration produces a schema-valid, correctly-shaped vault**
    - Generate v0 vaults inside the test file; validate the result with `parseVault`
    - **Validates: Requirements 3.2, 3.7**
  - [x] 6.3 Write property test for migration idempotence
    - **Property 9: Migration is idempotent**
    - **Validates: Requirements 3.4**

- [x] 7. Schema module
  - [x] 7.1 Implement `parseVault`
    - Add the Zod 4 schema with defaults, `migrate` before validation, and the ordered cross-field checks (`DUPLICATE_ID`, `INVALID_PATH`, `DUPLICATE_PATH`, `MEMBER_NOT_FOUND`) with JSON pointers; wrap `JSON.parse` in try/catch
    - Replace the type-only `schema/index.ts` with the full module, keeping type exports
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 3.7, 1.4_
  - [x] 7.2 Implement `serializeVault`
    - Fixed key order built by object-literal construction, 2-space indent, one trailing newline
    - _Requirements: 2.11_
  - [x] 7.3 Add Vault arbitraries
    - Extend `test/arbitraries.ts` with `member`, `document`, `vault` (consistent ids, paths and member references, parameterised so tests can mutate one field) and `diskFile` (including ones sharing `size`/`lastModified` with a given DocFile)
    - _Requirements: 1.10_
  - [x] 7.4 Write property test for the serialisation round trip
    - **Property 1: Serialisation round trip**
    - **Validates: Requirements 2.12**
  - [x] 7.5 Write property test that `parseVault` never throws
    - **Property 2: `parseVault` never throws**
    - Include arbitrary strings, truncated or mutated JSON, and valid JSON of the wrong shape
    - **Validates: Requirements 2.1, 2.2, 2.3**
  - [x] 7.6 Write property test for byte stability
    - **Property 3: Serialisation is byte-stable**
    - **Validates: Requirements 2.13**
  - [x] 7.7 Write property test for duplicate ids
    - **Property 4: Duplicate identifiers are rejected**
    - **Validates: Requirements 2.5**
  - [x] 7.8 Write property test for duplicate paths
    - **Property 5: Duplicate paths are rejected**
    - **Validates: Requirements 2.6**
  - [x] 7.9 Write property test for dangling member references
    - **Property 6: Dangling member references are rejected**
    - **Validates: Requirements 2.8**
  - [x] 7.10 Write property test for unknown categories and kinds
    - **Property 7: Unknown category and date-kind identifiers are accepted at parse time**
    - **Validates: Requirements 2.9**
  - [x] 7.11 Write unit tests for schema error codes
    - Fixtures for `INVALID_JSON`, `INVALID_SCHEMA` with pointer (bad date, zero files), `UNSUPPORTED_VERSION` (input not rewritten), `INVALID_PATH`, defaults applied, a v0 text parsed through `migrate`
    - _Requirements: 2.2, 2.3, 2.4, 2.7, 2.10, 3.7_

- [x] 8. Checkpoint - Ensure all tests pass
  - Run the full suite, lint and typecheck. Fix failures. Stop and ask only for the conditions in `.kiro/steering/planning-input.md`.

- [x] 9. Reconciler
  - [x] 9.1 Implement `reconcile`
    - Add `src/core/reconcile/index.ts` with exact-path match, unique `size:lastModified` rename detection, ambiguity rule, missing marking, new Documents (id from `options.nextId`, category from `inferCategory`), and the report (`added`, `relinked`, `newlyMissing`, `restored`); never mutate inputs
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.8, 5.13_
  - [x] 9.2 Write property test for document preservation
    - **Property 13: Reconciliation preserves every existing document**
    - **Validates: Requirements 5.7**
  - [x] 9.3 Write property test for disk coverage
    - **Property 14: Reconciliation covers disk files exactly once**
    - **Validates: Requirements 5.9**
  - [x] 9.4 Write property test for idempotence
    - **Property 15: Reconciliation is idempotent**
    - **Validates: Requirements 5.10**
  - [x] 9.5 Write property test for rename tracking
    - **Property 16: Unique fingerprint matches are tracked as renames**
    - **Validates: Requirements 5.3, 5.11**
  - [x] 9.6 Write property test for ambiguous matches
    - **Property 17: Ambiguous fingerprint matches relink nothing**
    - **Validates: Requirements 5.4**
  - [x] 9.7 Write property test for missing files
    - **Property 18: Missing files are never dropped**
    - **Validates: Requirements 5.5, 5.12**
  - [x] 9.8 Write unit test for the report shape
    - One scenario exercising `added`, `relinked`, `newlyMissing` and `restored` together; `members`, `dates`, `settings` unchanged
    - _Requirements: 5.8, 5.13_

- [x] 10. Document module
  - [x] 10.1 Implement `mergeDocuments`, `splitFile`, `documentStatus`
    - Add `src/core/documents/index.ts` per design, with errors `DOCUMENT_NOT_FOUND`, `INVALID_MERGE`, `FILE_NOT_FOUND`, `CANNOT_SPLIT_SINGLE_FILE`; merge re-points and de-duplicates `documentIds` in dates
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.13_
  - [x] 10.2 Write property test for path multiset and target metadata
    - **Property 19: Merge and split preserve the file-path multiset and target metadata**
    - **Validates: Requirements 6.2, 6.12**
  - [x] 10.3 Write property test for tag union
    - **Property 20: Merge unions tags in order, preserving first occurrence**
    - **Validates: Requirements 6.3**
  - [x] 10.4 Write property test for notes concatenation
    - **Property 21: Merge concatenates non-empty notes**
    - **Validates: Requirements 6.4**
  - [x] 10.5 Write property test for date re-pointing
    - **Property 22: Merge re-points date references without duplication**
    - **Validates: Requirements 6.5**
  - [x] 10.6 Write property test for `documentStatus`
    - **Property 23: `documentStatus` follows the precedence rule**
    - **Validates: Requirements 6.13**
  - [x] 10.7 Write unit tests for document error codes
    - Each of the four error codes plus empty and self-referencing source lists
    - _Requirements: 6.6, 6.7, 6.9, 6.10, 6.11_

- [ ] 11. Search module
  - [~] 11.1 Implement `filterDocuments`
    - Add `src/core/search/index.ts` with the Latin-only diacritic fold, token matching over file names, title, tags and notes (never `number`), and member, category and status filters
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_
  - [~] 11.2 Write property test for order-preserving subsequence
    - **Property 37: Search results are an order-preserving subsequence**
    - **Validates: Requirements 10.5, 10.6**
  - [~] 11.3 Write property test for folding
    - **Property 38: Search folding treats Latin diacritics and Cyrillic differently**
    - **Validates: Requirements 10.2**

- [ ] 12. File utilities
  - [~] 12.1 Implement `classifyFile`, `sanitizeFileName`, `uniqueName`
    - Add `src/core/files/index.ts` per design (HEIC signature first, length-checked byte access, 255-byte code-point-safe truncation keeping the extension)
    - _Requirements: 11.1, 11.2, 11.4, 11.5, 11.8_
  - [~] 12.2 Write property test for `classifyFile` totality
    - **Property 39: `classifyFile` always returns a valid kind, deterministically, without throwing**
    - **Validates: Requirements 11.3**
  - [~] 12.3 Write property test for HEIC signature detection
    - **Property 40: HEIC is recognised by signature regardless of extension**
    - **Validates: Requirements 11.1**
  - [~] 12.4 Write property test for sanitised output validity
    - **Property 41: `sanitizeFileName` output is always valid everywhere**
    - **Validates: Requirements 11.6**
  - [~] 12.5 Write property test for sanitiser idempotence
    - **Property 42: `sanitizeFileName` is idempotent**
    - **Validates: Requirements 11.7**
  - [~] 12.6 Write property test for `uniqueName`
    - **Property 43: `uniqueName` always avoids a collision, deterministically**
    - **Validates: Requirements 11.9**
  - [~] 12.7 Write unit tests for file utilities
    - Signature bytes for PDF, PNG, JPEG, GIF, WebP, HEIC; extension fallback; reserved names (`con.txt`); `(2)`, `(3)` suffix order
    - _Requirements: 11.2, 11.4, 11.8_

- [ ] 13. ICS exporter
  - [~] 13.1 Implement `toIcs`
    - Add `src/core/ics/index.ts`: VEVENT/VALARM per design, `TRIGGER:PT0S` for zero lead days, single next occurrence for recurring entries with warnings on error, escaping, UTF-8 safe folding at 75 octets, CRLF
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.9, 9.10, 9.13_
  - [~] 13.2 Write property test for escaping round trip
    - **Property 33: ICS text escaping round-trips**
    - Use a minimal test parser (unfold, unescape) kept in the test directory
    - **Validates: Requirements 9.8**
  - [~] 13.3 Write property test for line folding
    - **Property 34: ICS line folding is always valid UTF-8 within 75 octets**
    - **Validates: Requirements 9.11**
  - [~] 13.4 Write property test for UID stability
    - **Property 35: ICS UIDs are stable**
    - **Validates: Requirements 9.6, 9.12**
  - [~] 13.5 Write property test for discreet mode
    - **Property 36: Discreet mode leaks no identifying text**
    - **Validates: Requirements 9.13**
  - [~] 13.6 Write unit tests for the ICS fixture
    - One representative VEVENT/VALARM, `PT0S` boundary, `done` entries skipped, no `RRULE`, warning for an invalid recurring entry
    - _Requirements: 9.2, 9.3, 9.4, 9.5_

- [ ] 14. Config module
  - [~] 14.1 Implement `AppConfig` types and validators
    - Add `src/core/config/index.ts`: `AppConfig` and sub-types, `validateAppConfig` (collects all errors), `defineApp` (throws listing codes and pointers), `categoriesFor`, `validateAgainstConfig`
    - Add one valid fixture config in `test/fixtures/` (domain-neutral words only)
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.10, 12.11, 12.12_
  - [~] 14.2 Write property test for valid configs
    - **Property 44: Every generated valid `AppConfig` is accepted, and folder templates stay in bounds**
    - Define the `appConfig` arbitrary in `test/arbitraries.ts`; also assert the fixture config passes
    - **Validates: Requirements 12.9**
  - [~] 14.3 Write property test for `categoriesFor`
    - **Property 45: `categoriesFor` returns only allowed categories, in order**
    - **Validates: Requirements 12.10**
  - [~] 14.4 Write property test for `validateAgainstConfig`
    - **Property 46: `validateAgainstConfig` warns exactly on mismatches**
    - **Validates: Requirements 12.11, 12.12**
  - [~] 14.5 Write unit tests for config error codes
    - `DUPLICATE_ID`, `INVALID_DATA_DIR`, `UNKNOWN_MEMBER_TYPE`, `UNKNOWN_CATEGORY`, `INVALID_CONFIG` (negative lead days, non-https link, bad country); several errors returned together; `defineApp` throw message
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8_

- [~] 15. Checkpoint - Ensure all tests pass
  - Run the full suite, lint and typecheck. Fix failures. Stop and ask only for the conditions in `.kiro/steering/planning-input.md`.

- [ ] 16. Public entry and guard verification
  - [~] 16.1 Wire the public entry point
    - Export every module's public API from `src/core/index.ts` and re-export from `src/index.ts`; add a test importing from `@skeleton-key/kit/core` and checking each documented function exists
    - Run the foundation guard against all of `src/` and fix any violation
    - _Requirements: 1.1, 1.2, 13.1, 13.5, 13.6, 13.8_

- [~] 17. Final wrap-up
  - Run the full suite with `FC_NUM_RUNS=1000`, `pnpm lint`, `pnpm typecheck` (or `tsc --noEmit`) and the foundation guard; all must pass
  - Run the privacy-auditor agent on the spec's diff and fix violations
  - Update `.kiro/steering/tech.md` and `structure.md` if conventions changed (module layout, test naming, `FC_NUM_RUNS` setup)
  - Append a usage-log entry to `docs/kiro-usage-log.md`: Kiro features used, deviations from planning with reasons, PBT findings (shrunk counterexamples and fixes), anything surprising
  - Update `docs/progress.md` (spec 1 complete, next spec `vault-storage`) and run the planning pass for spec 2. The planning pass must include the open item from deviation 9: how the UI marks a recurring date done and advances it (spec 3a)
  - Commit with `skeleton-key-core: 17 wrap-up` and push
  - _Requirements: 1.11, 1.12, 13.8_

## Notes

- This spec has no optional tasks. Test sub-tasks, including every property test, must be implemented.
- Commit after each task with the message `skeleton-key-core: <task number> <summary>`. If tasks run in parallel waves, commit at the end of each wave.
- PBT findings: when a property fails, record the shrunk counterexample, decide whether the code or the property is wrong, fix it, and note it under "PBT findings" in `docs/kiro-usage-log.md`. Never weaken a property without writing down why.
- Design property numbers (P1 to P46) differ from the `[P…]` tags in requirements.md. The "Validates" lines give the requirement clause that each property checks.
- Core code must never use `Date`, `Math.random`, `crypto`, or any I/O. Pass `today` and an id generator as parameters.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1", "4.1", "6.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "3.4", "3.5", "4.2", "4.3", "4.10", "5.1", "6.3"] },
    { "id": 4, "tasks": ["4.4", "4.5", "4.6", "4.7", "4.8", "4.9", "5.2", "5.3", "5.4", "7.1"] },
    { "id": 5, "tasks": ["7.2", "7.3"] },
    { "id": 6, "tasks": ["6.2", "7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11"] },
    { "id": 7, "tasks": ["8"] },
    { "id": 8, "tasks": ["9.1", "10.1", "11.1", "12.1", "13.1", "14.1"] },
    { "id": 9, "tasks": ["9.2", "9.3", "9.4", "9.5", "9.6", "9.7", "9.8", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7", "11.2", "11.3", "12.2", "12.3", "12.4", "12.5", "12.6", "12.7", "13.2", "13.3", "13.4", "13.5", "13.6", "14.2", "14.3", "14.4", "14.5"] },
    { "id": 10, "tasks": ["15"] },
    { "id": 11, "tasks": ["16.1"] },
    { "id": 12, "tasks": ["17"] }
  ]
}
```
