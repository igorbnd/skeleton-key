# Kiro usage log

Notes on how Kiro was used, kept as I go. This is the source material for the Kiro write-up.

## 2026-11-30 · Phase 0: setup (Default agent)

**Kiro features used:** steering, agent hooks, MCP config, custom agent, plain shell for the scaffold.

**Produced**
- `.kiro/steering/`: 7 always-on files (`planning-input`, `product`, `tech`, `structure`, `privacy`, `boundaries`, `foundation`) and 4 fileMatch files (`dates`, `storage`, `ui`, `news`) plus `design.md` (fileMatch on kit UI and app themes). Planning docs are linked with `#[[file:...]]`, not copied.
- `.kiro/hooks/`: `core-tests`, `storage-tests`, `foundation-guard`, `ui-guard`, `i18n-sync`, `privacy-audit` (file-triggered); `usage-log`, `visual-check` (manual).
- `.kiro/settings/mcp.json`: `chrome-devtools` (`npx chrome-devtools-mcp@latest`) and `cloudflare-docs` (`https://docs.mcp.cloudflare.com/mcp`).
- `.kiro/agents/privacy-auditor.json`: read-only reviewer against `privacy.md`, `storage.md`, `foundation.md` and the threat model.
- Scaffold: pnpm workspace, `@skeleton-key/kit`, `tsconfig.base.json`, Vitest, fast-check, ESLint (`no-restricted-imports` for D-14), `foundation.denylist.json` and `foundation.test.ts` (D-13, D-14).

**Decisions and deviations**
- **TypeScript pinned to 6.0.x**, not the latest 7.0.2, because `typescript-eslint` 8.74 refuses TS 7 (peer range `<6.1.0`). Revisit when typescript-eslint supports 7.
- **pnpm** was not installed. Enabled it with `corepack enable` (ships with Node, no system install). `packageManager` is pinned to `pnpm@12.23.0`.
- **Design steering:** Source Sans 3 Variable (OFL, Cyrillic), Lucide icons, single teal accent on warm paper, status colours checked for AA by a future unit test.
- **Hook format:** `.kiro/hooks/*.kiro.hook` JSON (`fileEdited` / `userTriggered`, `askAgent`). The `privacy-audit` hook delegates to the agent in its prompt; it cannot invoke an agent directly.
- The i18n-sync hook writes new Ukrainian keys to `locales/uk.review.json` so human review is explicit.
- `.gitignore` explicitly keeps `.kiro/` and `planning/` out of the ignore list.

**Self-check: 12 rules for writing core code**
1. Core is pure: no DOM, I/O, `Math.random`, `Date.now()` (`dates.md`, D-2).
2. `today` and `now` are parameters, never read from a clock (`dates.md`, D-8).
3. Calendar dates are `YYYY-MM-DD` strings, with integer day arithmetic (`dates.md`).
4. Expected failures return `Result` with a code, and never throw (`storage.md` D-18, spec 1 convention).
5. Error values carry codes only, never file names, paths or titles (`privacy.md`).
6. Paths are built only through `toRelPath` (NFC, no `..`, no backslash) (D-6, `storage.md`).
7. No domain words in the kit. Run the denylist test (`foundation.md`, D-13).
8. Nothing imports from apps (D-14, ESLint).
9. A missing file is marked `missing` and never deleted. Reconcile loses no metadata (P5, P9, brief 4.4).
10. Derived dates are not stored. Derived IDs are deterministic (`exp:<docId>`) (D-9).
11. Serialisation is byte-stable with a stable key order (D-7, P3).
12. Every property test is named by its ID, uses shared arbitraries and `FC_NUM_RUNS` (`tech.md`).
Gap found while checking: no rule on `Result` shape or error-code naming. Added to the spec 1 planning pass (item 7).

## 2026-11-30 · Kiro planning pass: `skeleton-key-core`

Gaps and risks found in planning, with decisions (most important first):
1. **Rename tracking is under-specified.** Architecture says "name, size and last-modified match", but a renamed file has a new name. *Decision:* a missing file is re-linked to an unlinked new file when `size` and `lastModified` match and the match is **unique on both sides**. If a new file could match two missing entries (or two new files match one), nothing is re-linked: the originals are marked `missing` and the new files are `Unreviewed`. P8 states the uniqueness precondition. Same name is used only as a tie-breaker when the pair is unique anyway.
2. **`statusOf` edge days.** *Decision:* `done` wins. `date < today` is overdue. `date == today` is **due-soon** (still actionable). `today < date ≤ today + leadDays` is due-soon. Later is upcoming. `leadDays` may be 0, which gives due-soon only on the day itself. P12 fixes `leadDays` and `date` and varies `today`.
3. **DTSTAMP in ICS needs a clock.** RFC 5545 requires `DTSTAMP`, but core cannot call `Date.now()`. *Decision:* `toIcs(dates, { now, discreet, ... })` takes `now` as a parameter. P19 (stable UIDs) holds across different `now` values.
4. **Recurring dates in ICS.** `RRULE` with a month-end anchor skips short months, contradicting P16. *Decision:* export only the **next occurrence** (single event, no `RRULE`), computed by `nextOccurrence`.
5. **Dangling `memberIds` (P23) makes a vault unopenable.** *Decision:* keep the planned rejection (`MEMBER_NOT_FOUND`), because silently dropping references loses data. The UI spec must never let a member be removed while referenced.
6. **`parseVault(text)` has no AppConfig, but category checks need one.** *Decision:* `parseVault` is structural (Zod). Unknown category or date-kind ids are tolerated at parse time (an app may evolve) and `validateAgainstConfig(vault, config)` reports them as warnings. `categoriesFor(config, memberType)` backs the second half of P23.
7. **No `Result` and error-code convention.** *Decision:* `type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }`. Error codes are upper snake case strings (`INVALID_JSON`, `INVALID_SCHEMA`, `UNSUPPORTED_VERSION`, `MEMBER_NOT_FOUND`, `DUPLICATE_ID`, `DUPLICATE_PATH`, `INVALID_PATH`). Errors may include a JSON pointer to the field, never a value.
8. **v0 is not defined anywhere.** *Decision:* v0 = no `schemaVersion`; documents have a single `path`, `fingerprint` and `status` instead of `files[]`, and `expires` instead of `expiresOn`. A `schemaVersion` greater than the latest returns `UNSUPPORTED_VERSION` and is never rewritten.
9. **"Never drop the target's metadata" (P35) conflicts with merging notes and tags.** *Decision:* merge keeps every target field except `tags` (union, order-preserving) and `notes` (target's notes, then sources' notes separated by a blank line, empty ones skipped). The property checks the file-path multiset, the target `id` and all other fields.
10. **Category inference rule is vague** ("top-level folder name"). *Decision:* normalise the folder name (NFC, case-fold, strip a leading number prefix like `01 ` or `02-`, trim) and match against normalised `folderAliases`. First category in config order wins. No match gives `uncategorised`.
11. **ICS line folding can split a UTF-8 character** (Ukrainian text, 2 bytes each). *Decision:* fold on code point boundaries, at most 75 octets per line, continuation lines begin with one space (counted in the 75). P17 uses Cyrillic and emoji in its arbitraries.
12. **`sanitizeFileName` edge cases.** *Decision:* NFC, replace forbidden characters with `_`, strip control characters, trim trailing dots and spaces, prefix reserved Windows names (also when followed by an extension, such as `CON.txt`) with `_`, truncate the stem so the whole name is ≤ 255 UTF-8 bytes without splitting a code point and while keeping the extension, and fall back to `file` for an empty stem. Idempotent by construction.
13. **Search and Cyrillic.** *Decision:* case-fold and NFC both sides, fold Latin diacritics only (NFD then strip combining marks after Latin letters), so `й` stays `й`. Tokens are whitespace-separated and ANDed.
14. **Kit entry points.** *Decision:* spec 1 exposes `@skeleton-key/kit/core` (and re-exports from the root). Later specs add `storage`, `ui`, `news`. All cross-module imports go through `index.ts`.
15. **Tooling versions.** TypeScript is pinned to 6.0.x (see Phase 0). Zod 4 is used. Property tests read `FC_NUM_RUNS`.

## PBT findings

- **`dates` MAX_DAYS was wrong (fixed).** `MAX_DAYS` was `3_652_059`, but 9999-12-31 is day `2_932_896` since 1970-01-01 (checked with `Date.UTC(9999, 11, 31) / 86400000`). The old value let `addDays` return years above 9999, which `format` would pad to 5 digits. The edit to `2_932_896` is correct. No `dates` test file exists yet (task 4.1 landed without properties), so nothing exercised the upper bound. A property is needed: `addDays(d, n)` is `ok` iff the result lies within 0000-01-01..9999-12-31, and `diffDays(d, addDays(d, n)) === n`.
- **Unrelated failure in `foundation.test.ts`.** `dates/index.ts:4` imports `../schema/types` directly, which breaks the "all cross-module imports go through `index.ts`" rule. Fix: import `IsoDate` from `../schema`.

## 2026-11-30 Spec 1 tasks 3 to 8 (PBT run)
- Spec tasks executed: paths, dates, recurrence, migrations, schema (`parseVault`, `serializeVault`), Vault arbitraries, properties core-P1 to P12 and P24 to P32.
- **PBT findings:** no counterexamples against the implementation. Test-side fixes only: P31 searched 2000 occurrences but a 1900 anchor with a 2100 `today` needs about 2400 (limit raised to 3000); the first P26 draft returned the value of `expect(...)` from the property, which fast-check read as failure. A `filter` on the Vault arbitrary made P4 exceed the 5 s timeout at 1000 runs, so the filter was replaced by an early return, and `testTimeout` is now 60 s.
- Foundation guard caught the word "Passport" in a kit test fixture. Renamed to "Licence".

## 2026-11-30 Spec 1 tasks 9 to 12 (reconcile, documents, search, files)
- **PBT finding (core-P42, `sanitizeFileName` idempotence).** Shrunk counterexample: a long name with no usable extension, containing `..` followed by a short tail (`...x..x😀...`). The first pass truncated the whole name, which left a short tail after the last dot. The second pass read that tail as an extension and trimmed the dot before it, so the output changed. Fix: a split is ambiguous, and the whole name stays the stem, when the extension is empty or over 32 bytes or the stem ends in a dot or space. The ext-kept half of P41 now excludes stems that end in a dot or space (documented in the test), since such names deliberately have no extension.
- Merge notes decision: the target's notes are included only when non-empty after trimming, and unchanged when no source has notes.
- Environment: a few chained shell commands hung with exit -1 (heredoc plus typecheck). Writing files with the editor tool and running checks in separate calls avoided it.

## 2026-11-30 Spec 1 `skeleton-key-core` complete
- **Kiro features:** spec (requirements, design, tasks with a wave graph), steering (`dates.md` and the foundation guard shaped several tests), hooks (foundation-guard, core-tests), property-based testing (46 designed properties, named `core-P1` to `core-P46`).
- **Result:** 12 core modules, 157 tests, all passing at `FC_NUM_RUNS=1000`; lint and typecheck clean; the foundation guard passes (no domain words, core imports only `zod` and core files, no clock or I/O).
- **Privacy check (manual, the privacy-auditor sub-agent is not callable from this chat):** grep of `src/` for `console`, `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` and dynamic `import()` found nothing. No dependency was added beyond `zod` and `fast-check`. Error values carry codes and JSON pointers only, and a unit test asserts that a rejected path is not echoed.
- **PBT findings:** `MAX_DAYS` was wrong (fixed in task 4.1); the `sanitizeFileName` idempotence counterexample (see the earlier entry); test-side fixes for P31 (search bound), P4 (timeout from a `filter`) and P26 (returning an `expect`).
- **Deviations:** items 13 to 15 added to the requirements table (`uncategorised` exempt, ambiguous extension rule, merge notes).
- **Surprise:** fast-check reads a property function's return value as a boolean, so `return expect(...)` makes a passing property fail.

### Kiro planning pass: `vault-storage`
Gaps and decisions (most important first):
1. **Hashing.** Core forbids `crypto`, but `FileVersion.sha256` needs SubtleCrypto. *Decision:* hashing lives in `storage/` behind an injectable `sha256(bytes)` (default SubtleCrypto), so tests can use a deterministic stub.
2. **Clock and ids.** The session needs `now` for backup names and `nextId` for `reconcile`. *Decision:* `openSession(adapter, config, { today, now, nextId })`; the browser wiring supplies them.
3. **Backup names must sort chronologically** and avoid colons. *Decision:* `vault-YYYYMMDDTHHMMSSZ.json`; two saves in the same second get a `-2` suffix so rotation and "newest" stay well defined.
4. **P30 "newest backup equals content before the last save"** has no meaning on the first save, when no vault file exists. *Decision:* no backup then; the property is stated for saves after the first.
5. **Touch-only edits (P31).** *Decision:* the hash is the only authority. A matching hash never conflicts and a different hash always does, even if size and time are unchanged.
6. **`FileInputAdapter` has no write path.** *Decision:* `write: 'download'` returns `{ kind: 'downloaded' }` and never advances `expected`; the in-memory vault stays the source of truth until reload.
7. **Permission machine (P33)** is a pure reducer `(state, event) => { state, effects }`, so "no `requestPermission` without a user gesture" is checked on the reducer, not on browser calls.
8. **`FakeDirectoryHandle` fidelity.** Failures must be injectable at write, close and rename, by operation name and call index, to test P34.
9. **Demo manifest** is app data. *Decision:* `MemoryAdapter.fromManifest(url, fetchFn)` takes an injected `fetch`, so tests never touch the network.
10. **`addDocuments` ordering (P40).** Files are written, then the vault is saved. *Decision:* on a failed save the session keeps the new documents in memory and returns the error; the next reload shows the files as Unreviewed.
11. **Open item from spec 1 deviation 9:** marking a recurring date done and advancing it is a spec 3a design task.
## 2026-11-30 vault-storage progress (tasks 1 to 7, adapters checkpoint)
- **Kiro features:** spec tasks with a wave graph, property-based tests (P28, P32, P39 so far), steering (`storage.md`) and the foundation guard extended to `storage/` and `platform/`.
- **Result:** 340 tests pass at `FC_NUM_RUNS=1000`; lint and typecheck clean. Lint fix at the checkpoint: `FileInputAdapter` unsupported methods now declare no unused parameters.
- **PBT finding P39 (create-only `addFile`).** Two parallel `addFile` calls to the same new path both succeeded on `FsAccessAdapter`. Shrunk counterexample: `[parallelAddFile(c/d/e.txt)]`. The code was wrong: `writeAtomic` checked for existence and then created, so both calls passed the check. Fix: a per-adapter promise queue for `addFile` in `DirectAdapter`, so same-path creates run one after another and the second returns `ALREADY_EXISTS`.
- **Deviation (backup names):** `nextBackupName` continues after the highest counter used for the newest stamp, instead of the design's "first free" counter, and returns `null` past 999 (mapped to `BACKUP_FAILED`, or `WRITE_FAILED` for conflict copies). Reason: first-free could produce a name that sorts before an older backup, which rotation would then delete.
- **Deviation (scan cap):** `MemoryStore.walk` ignores the cap. `planScan` decides `FOLDER_TOO_LARGE`.
- **Decision:** `MemoryAdapter` default `displayName` is `'Demo'`.
- **Test harness note:** the conformance harness adds a `.keep` dotfile when the seed is empty, because `FileInputAdapter` returns `NOT_FOUND` for an empty file list. The scanner skips dotfiles, so the listing is unchanged.
## 2026-11-30 vault-storage progress (tasks 8 to 9, session checkpoint)
- **Result:** 384 tests pass at `FC_NUM_RUNS=1000`; lint and typecheck clean; no fixes needed at the checkpoint.
- **PBT finding P29 (no lost writes), the property was wrong.** Shrunk counterexample: `[externalEdit(""), reload()]`. `reload` returned a non-ok result because the external text is not a valid vault, and the property asserted that `reload` succeeds. What matters is that saved data stays recoverable, not that reload accepts any disk content. Fix: the property now checks recoverability of the last saved text (on disk, in `backups/` or in `conflicts/`) and no longer requires `reload` to be ok. No code change.
- **Bug found by unit test 8.6 (not by a property).** `addDocuments` ran its file writes outside the save queue, so a concurrent `reload` could reconcile in between and produce a path that belonged to two documents (breaks core P6 and D-23). Fix: the whole `addDocuments` body now runs as one queue job. A regression test was added.
- **P34 note.** An injected `BACKUP_FAILED` fires only when a `vault.json` already exists, so on the first save the injection stays queued until a later save.
- **Deviations:**
  - 8.11 defines `arbAddDocumentsCall` locally in the test file instead of in `test/arbitraries.ts`.
  - 8.1 added `readonly dataDir` to `VaultAdapter`, needed for the config `dataDir` check.
  - `preserveLastSaved` does one extra `readVault` in `reload` and `resolveConflict` to learn the hash on disk.
## 2026-11-30 vault-storage 13.1 (full verification)
- **Result:** 51 test files, 451 tests pass at `FC_NUM_RUNS=1000` (about 39 s) and at the default (100 runs, about 4 s). `pnpm lint` and `pnpm typecheck` (kit plus playground) are clean. The foundation guard (`foundation.test.ts`) is part of the suite and passes. `numRuns` in `test/arbitraries.ts` reads `FC_NUM_RUNS` with a default of 100.
- **PBT findings:** no new counterexamples. The three earlier findings stand: P39 `FsAccessAdapter.addFile` race, the P29 property fix, and the 8.6 `addDocuments` queue race.

## 2026-12 vault-storage 13.2: privacy-auditor on the spec diff

Feature: custom agent (`.kiro/agents/privacy-auditor.json`). It could not be invoked directly from the task subagent, so its checklist was applied by hand to `git diff b101ce1^..HEAD -- packages docs` (61 files).

Verdict: **no blockers, no warnings.**

Checked:
- Network: no `fetch`, XHR, WebSocket or beacon in `src/storage` or `src/platform`. The demo manifest loader takes an injected `fetchFn` and rejects any file URL whose origin differs from the manifest's. Tests never touch the network.
- Logging: no `console.*` in the kit or the playground. The playground shows result codes and counts only. Error values are codes.
- IndexedDB: `handle-store.ts` writes a record with exactly `handle`, `displayName`, `lastOpenedAt`, plus preference values in a separate store.
- User files: no delete or overwrite API is exposed. `addFile` is create-only. The only `removeEntry` calls remove (a) backups beyond the newest 10 inside the data folder and (b) an entry the same call just created after a failed write.
- Permissions: `requestPermission` is gated by a user-gesture flag in the reducer.
- Dependencies: runtime deps unchanged (`fast-check`, `zod`). New devDependencies `fake-indexeddb` (test only) and `vite` (playground only, no build script, nothing imports it) are acceptable. No change to `_headers` or the CSP.
## 2026-12 Spec 2 `vault-storage` complete
- **Kiro features:** spec (requirements, design, tasks with a wave graph), steering (`storage.md`, `privacy.md`), hooks (storage-tests, foundation-guard), property-based testing (storage-P28 to P34, P39, P40), privacy-auditor checklist. Kiro CLI not used in this spec.
- **Result:** 51 test files, 451 tests pass at `FC_NUM_RUNS=1000` and at the default 100; lint, typecheck and the foundation guard are clean. Public entries `@skeleton-key/kit/storage` and `/platform`; dev-only playground.
- **PBT findings (logged in earlier entries):** P39 same-path parallel `addFile` race (code bug, fixed with a per-adapter queue); P29 property wrongly required `reload` to accept any disk content (property fixed, no code change); `addDocuments` ran outside the save queue and could race `reload` (found by unit test 8.6, fixed). No new counterexamples at 13.1.
- **Deviations:** backup-name counter continues after the highest used (null past 999); `MemoryStore.walk` ignores the cap and `planScan` decides `FOLDER_TOO_LARGE`; `dataDir` added to `VaultAdapter`; `arbAddDocumentsCall` is local to its test file; `preserveLastSaved` does one extra `readVault`.
- **Surprises:** core `parseVault` already migrates. The privacy-auditor agent cannot be invoked from a task subagent, so its checklist was applied by hand (no violations).
### Kiro planning pass: `skeleton-key-ui` (spec 3a)
Gaps and decisions (most important first):
1. **Scope is large** (welcome, dashboard, library, timeline, members, settings, privacy panel, previews, HEIC, add flow, i18n). *Decision:* order tasks so the shell, i18n and pure selectors come first, screens next, preview and HEIC last. HEIC is cut first if behind.
2. **No React, Tailwind, Radix or router installed yet.** *Decision:* the design justifies each dependency (react, react-dom, react-router with hash routing, Radix primitives, tailwindcss v4, a self-hosted variable font with Cyrillic, a self-hosted icon set, a libheif WebAssembly build) and checks each for network calls and licence. Confirm the exact HEIC package and its LGPL-3.0 licence and record it in `THIRD_PARTY_LICENSES.md`; ask the human only if the licence is unclear.
3. **Component tests need a DOM.** *Decision:* keep logic in pure `.ts` modules with property tests (P41 onwards: dashboard selectors, timeline grouping, network-monitor grouping, preview LRU, number masking, plural selection). Use a DOM test environment for a few smoke tests only.
4. **i18n.** *Decision:* typed keys from the kit's `en` messages, a missing-key test (every `en` key in `uk`, same placeholders), Intl plural categories (Ukrainian one/few/many/other). Cover `storage.error.<CODE>` and `platform.mode.<REASON>` keys.
5. **Glovebox readiness (D-13).** *Decision:* labels, icons, member types and categories come from `AppConfig`; the denylist guard is extended to `src/ui/**`; kit strings use neutral wording ("document", "member", "date").
6. **Wiring storage to the UI.** `storage` and `platform` do not import each other. *Decision:* the UI layer owns a session provider combining the permission controller, handle store and `openSession`, and branches only on `capabilities` (D-19).
7. **Network monitor** uses resource timing grouped by origin. *Decision:* a pure grouping function takes entries as input; the browser observer lives in `platform/`. Expected result "0 requests to other sites".
8. **News slots.** Spec 4 builds news. *Decision:* spec 3a renders only an empty slot, hidden when `config.news` is null.
9. **Marking a recurring date done** (open item from spec 1 deviation 9). *Decision:* the design picks the behaviour: advance to the next occurrence through `nextOccurrence`, never computing legal deadlines.
10. **Demo vault belongs to the app (spec 3b).** *Decision:* spec 3a tests use `MemoryAdapter.fromFiles` fixtures; "Try demo" reads `config.demoVault`.
11. **Boundaries.** *Decision:* no "you must" wording in kit strings; the disclaimer footer takes the app name from config; official notes render as quote, link and "check the official guidance".
12. **Visual loop and CSP.** Browser MCP screenshots need a dev harness. *Decision:* a minimal test config in the kit's dev harness (not an `apps/` folder) drives checks until spec 3b. `style-src 'self'` forbids inline styles, so theming uses CSS variables in stylesheets only.

## 2026-12 Spec 3a `skeleton-key-ui`: requirements drafted
- **Kiro feature:** spec (requirements-first). 27 requirements, properties ui-P41 to ui-P59, applying planning-pass items 1 to 12.
- **Decisions:** see "Deviations from planning" in `.kiro/specs/skeleton-key-ui/requirements.md` (new entry points `./ui` and `./i18n`, recurring mark-done advances the date, ICS uid and product id derived from `config.id`, harness under `packages/skeleton-key/harness/`, HEIC last in task order).

## skeleton-key-ui 3.4 (ui-P45 masking)
- **Kiro features:** spec task, property-based testing. Test: `packages/skeleton-key/test/ui.mask.property.test.ts`.
- **PBT findings:** no counterexample against `maskNumber`. Requirement carve-out: Req 11.5 says masks of numbers longer than two code points "SHALL differ from the input". That is false when every code point before the last two is already `•` (for example `•••ab`), because the mask equals the input. The property excludes those inputs from the "differs from input" clause only. Length, last-two-kept and bullet-prefix clauses still hold for them. The requirement wording should be tightened to "unless the leading code points are all `•`".

### PBT findings: skeleton-key-ui task 3.2 (ui-P55)
- First run failed on `["1970-01-01","uk"]`: `format()` emitted a plain space before `р.` while `formatToParts()` joined with U+202F. This is an ICU whitespace difference, not a wrong day. The property was wrong in comparing exact text, so the test now normalises whitespace before comparing. The year, month and day assertions are unchanged. Passes at `FC_NUM_RUNS=1000`.

## skeleton-key-ui 4.2 (ui-P41 dashboard)
- **PBT findings:** no counterexamples against the implementation. Requirement 9.3 mismatch: it says `next` contains no date later than a left-out not-done date. `buildDashboardModel` uses `upcoming`, which drops dates before `today`, so an overdue not-done date is left out while later dates are listed. The property is stated over not-done dates on or after `today`, and a unit test pins the overdue case. Suggested requirement wording: "...no date later than a not-done date that is today or later and left out of the list." No code change made.
## skeleton-key-ui 4.4 (ui-P42 timeline)
- **Kiro features:** spec task, property-based testing. Test: `packages/skeleton-key/test/ui.timeline.property.test.ts` (arbitrary: `arbVaultWithConfig` plus `today`, `showDone` and an optional member filter, including an id that names no member).
- **PBT findings:** no counterexample against `buildTimelineModel`. Passes at the default numRuns.
## skeleton-key-ui 4.12 (ui-P51 mark-done)
- **Kiro features:** spec task, property-based testing. Test: `packages/skeleton-key/test/ui.mark-done.property.test.ts`.
- **PBT findings:** counterexample `date 1970-01-01, recurrence every 1 month, today 1970-01-01`. Core `nextOccurrence` returns the anchor when anchor >= today, so `markDone` returned the same date and "mark done" did nothing. Decision (code is wrong, property kept as written: result strictly later than the previous date): `markDone` now calls `nextOccurrence` with `max(today, entry.date + 1 day)`. Passes at the default numRuns and at FC_NUM_RUNS=1000.

## 2026-12-01 skeleton-key-ui 8.2: Dashboard smoke tests
- Feature: spec task execution, property test update.
- Decision: added `missingExpiry` and `missingFiles` boolean filters to the hash route codec instead of keeping the unfiltered Library link. Reason: the warnings otherwise land on a list that does not show the counted documents. Cost is small: two optional `true` fields, serialised as `key=1`, and P56's arbitrary gained two constant-true keys; all P56 properties still pass. Library filtering for them is deferred to task 9.1.
- Surprise: a demo fixture that lists files the vault does not link gets Unreviewed documents from reconcile, which changes the warning counts. Test fixtures derive file lists from the vault.
- PBT findings: none.

## 2026-12-01 skeleton-key-ui 17.4: HEIC decoder, native check, rendering
- **Licence re-check (Req 14.11, 14.12, 14.14):** `npm view libheif-js@1.23.5` reports `license: LGPL-3.0`; the tarball's `LICENSE` is the full LGPLv3 text and `libheif-wasm/LICENSE` is present. Dependencies: none at runtime. Greps on `libheif-bundle.js`/`.mjs`: `eval(` none, `new Function` none (the three `Function(` hits are identifiers such as `createFunction(`), no `https?://` strings, no `WebSocket`/`sendBeacon`. `fetch(`/`XMLHttpRequest`/`importScripts` exist only in Emscripten's wasm-loading path, which is skipped because the bundle passes `wasmBinary` from an embedded base64 literal. Result: licence clear, no network calls. Dependency added.
- **Decisions/deviations:** (1) `createHeicWorkerDecoder(createWorker, libheifUrl)` takes a worker factory, not a `URL`: Vite only bundles a worker when `new Worker(new URL(..., import.meta.url))` is a literal, so that literal lives in `heic-worker-factory.ts`. (2) `HeicDecoder` gained `terminate()`. (3) The native-check sample is embedded as base64 in `heic-sample.ts` (458 bytes, `sips` from a 16x16 grey PNG) instead of a file in an app's `public/`, so the kit needs no app asset and the probe makes no request. (4) The libheif bundle is the `.mjs` build loaded by dynamic `import()` in a module worker; Vite emits the worker as an IIFE chunk with `{type:'module'}`, which works.
- **Verification:** Chromium here lacks native HEIC, so the worker path ran. Dev server and a production build served with the CSP (enforced dev-relaxed plus strict Report-Only): worker and WebAssembly ran, JPEG preview 800x560. The only Report-Only `eval` message appears on every page load before any HEIC preview (Zod's `allowsEval` probe in a try/catch), not from the decoder.
- **Surprise:** `vite build` writes the worker as IIFE but keeps `type:'module'`; no config change needed in apps.

## 2026-12-01 skeleton-key-ui 17.5: HEIC smoke tests and the eval CSP report
- **Tests:** `test/ui.heic-smoke.test.tsx` (4 tests). The native probe runs the real `checkNativeHeic` against a stubbed `Image`; the real worker client runs against a fake `Worker`. Native support creates no worker; non-native creates one worker across two previews; a decoder error shows `HEIC_DECODE_FAILED`; a throwing worker factory shows `HEIC_UNSUPPORTED`.
- **Eval report:** confirmed as Zod 4.6.7. `util.allowsEval` (`zod/v4/core/util.js`) probes `new Function` when an object schema is built, and a strict CSP reports the caught throw. The probe is skipped when `globalConfig.jitless` is set (and `$ZodObject` only reads `allowsEval` when JIT is on). Only `core/schema/index.ts` imports zod.
- **Fix:** `z.config({ jitless: true })` at the top of `core/schema/index.ts`, before any schema is built. It is generic and safe: vault files are small, and jitless only selects the interpreted parse path with identical results. Not yet re-checked in a browser against the Report-Only CSP; the harness check is left for the next visual pass. Full suite (617 tests), lint and typecheck pass.

## 2026-12 skeleton-key-ui 20.1: full verification
- Ran the suite at `FC_NUM_RUNS=1000`: 99 files, 635 tests pass. Lint, typecheck clean. The kit has no build script, so `pnpm build` is a no-op.
- PBT findings: none in this run. No property changed or weakened.
## 2026-12 skeleton-key-ui 20.2: privacy-auditor on the spec diff
- **Feature:** custom agent definition `.kiro/agents/privacy-auditor.json` (its checklist), applied by hand over `git diff e9e2f8f^..HEAD` (packages, docs, root config).
- **Result: no violations.** Checked: (1) network: the only `fetch` is the demo manifest in `session-provider.tsx` (`MemoryAdapter.fromManifest`, same-origin demo vault); the HEIC worker is a same-origin module worker, and `libheif-bundle.mjs` has no URL strings. No XHR, beacon, WebSocket or EventSource in kit source. No `http(s)://` in non-test source or CSS; fonts are `@fontsource-variable` served same-origin. (2) Logging: no `console.*` in kit source or harness; `ui-guard.test.ts` enforces it. (3) Blob URLs: every `createObjectURL` is revoked (downloads right after click; document preview in effect cleanup; HEIC previews through the 20-entry LRU, revoked on eviction, same-key replacement, and session change, which also terminates the worker). (4) IndexedDB: `handle-store.ts` still has only `handles` and `preferences` stores; new preferences are the strings `locale` and `colorScheme`. (5) CSP: harness `csp.ts` keeps `connect-src 'self'` in the production policy (the `ws://` allowance exists only in the `dev` variant, which is Vite's HMR socket). `style-src-elem 'self'` plus exactly one hash, and `scripts/check-style-hash.ts` passes against the installed react-remove-scroll. (6) Dependencies: Radix primitives, React, react-dom, tailwindcss, eslint plugins (MIT), lucide-react (ISC), source-sans-3 font (OFL-1.1), libheif-js (LGPL-3.0, shipped unmodified and replaceable, listed in `THIRD_PARTY_LICENSES.md`). None phones home. (7) No `dangerouslySetInnerHTML` or `innerHTML` in source (guard test). (8) Errors: thrown errors are fixed codes (`SESSION_PROVIDER_MISSING`, etc.), UI errors are codes mapped to i18n, `network-monitor.ts` reads only origin and `initiatorType`. Storage/core changes in the diff add only code lists, `createFolders` passthrough (no delete/overwrite API) and `z.config({ jitless: true })`.
- **Decisions:** none. No code changed.
## 2026-12 Spec 3a `skeleton-key-ui`: complete (task 20.4 summary)
- **Kiro features used:**
  - *Spec workflow:* requirements-first, 27 requirements, design, 20 task groups run in order, phase reviews.
  - *Steering:* `ui.md`, `design.md`, `dates.md`, `foundation.md`, `privacy.md`, `boundaries.md` guided every screen. Task 20.3 updated `tech.md` and `structure.md`.
  - *Hooks:* ui-guard, foundation-guard, i18n-sync and core-tests ran on saves. The guards became tests (`ui-guard.test.ts`, extended `foundation.test.ts`).
  - *MCP:* Chrome DevTools MCP drove the harness for light and dark screenshots of every route, the HEIC preview, the CSP Report-Only console and the network list. It found real bugs: an empty live-region gap under headings, a translated "Saved." that did not follow the locale, Ukrainian chip overflow, and a scrim that lightened dark mode.
  - *PBT:* ui-P41 to ui-P59 (dashboard, timeline, i18n plural and interpolation, mask, format, mark-done, route codec, icons, contrast, preview pager and cache).
  - *Custom agent:* the `privacy-auditor` checklist was applied to the spec diff (task 20.2): no violations.
- **Output:** the `./ui` and `./i18n` entry points, `SkeletonKeyApp` with hash routing, 8 screens, session states, a preview pipeline with a HEIC worker, the add-documents flow, themed tokens, en and uk catalogues, and a dev harness. 635 tests in 99 files pass at `FC_NUM_RUNS=1000`; lint and typecheck are clean.
- **Decisions and deviations** (all in design.md "Deviations from planning", items 1 to 15):
  - Mark-done always advances at least one step (`max(today, date+1)`), because core `nextOccurrence` returns the anchor when anchor >= today.
  - `buildAddPlan` takes `memberTypes` so category validation stays a pure function.
  - The route codec gained `missingExpiry`, `missingFiles`, `unreviewed`, `doc` and `status=none` so warnings link to matching lists.
  - `DateKind.officialStaleNote` and `followUp` were added to the core AppConfig (generic, optional).
  - UI codes `INVALID_DATE`, `INVALID_RECURRENCE`, `INVALID_THEME_TOKEN`.
  - HEIC: worker factory argument, embedded 458-byte native-check sample, unmodified libheif-js 1.23.5 as its own asset.
  - Zod `jitless` to stop a CSP eval report.
  - Dashboard `next` excludes overdue dates. Req 9.3 wording does not match; rewording suggested, requirements not edited without approval.
  - Req 11.5 carve-out for masks whose leading code points are all bullets; rewording suggested.
  - The CSP gains one pinned `style-src-elem` hash for react-remove-scroll (Deviation 1).
- **PBT findings:** (1) ui-P55: `format()` and `formatToParts()` differ in ICU whitespace (U+202F), so the test normalises whitespace; the code was right. (2) ui-P51: counterexample `1970-01-01, every 1 month, today 1970-01-01`: mark-done returned the same date; the code was fixed. (3) ui-P41 and ui-P45: requirement wording gaps above, properties scoped, no code change. No property was weakened without a recorded reason.
- **Surprises:** Zod probes `new Function` at schema build time and trips a strict CSP. jsdom and Node use different `Uint8Array` classes, so tests patch `arrayBuffer`. Fixtures that omit files produce Unreviewed documents through reconcile. Mocked sessions must be referentially stable or preview effects loop. Vite emits the module worker as an IIFE but keeps `type: 'module'`.
## Kiro planning pass: openimmi-app (spec 3b)
1. **CSP `style-src-elem` hash.** Architecture §2's `_headers` lacks it, and Radix modals inject a react-remove-scroll stylesheet. *Decision:* `_headers` includes `style-src-elem 'self' 'sha256-…'` with the hash from `scripts/check-style-hash.ts`; `style-src 'self'` stays. Run the check as a build step.
2. **Scrollbar-gap caveat.** The hash assumes a 0 scrollbar gap. With a classic scrollbar the injected CSS differs and the hash misses. *Decision:* verify in Chrome with classic scrollbars during the wrangler dev check. If it misses, set `scrollbar-gutter: stable` in the stylesheet so the gap is 0, and keep the check script as the guard.
3. **`wasm-unsafe-eval` and the HEIC asset.** Production must serve the libheif bundle and wasm same-origin with the right MIME type. *Decision:* test under wrangler dev. `worker-src 'self'` already covers the module worker.
4. **Demo vault generation.** HEIC needs `heif-enc`. *Decision:* the generator uses `heif-enc` when present, otherwise stops and asks for `brew install libheif`. Generated files are committed so builds do not need it.
5. **Dates relative to today.** A static committed vault goes stale. *Decision:* generate `vault.json` and the manifest at build time from a template with day offsets (overdue, due soon, upcoming). The kit gets no runtime clock.
6. **Specimen safety.** *Decision:* every demo file carries a "SPECIMEN, NOT A REAL DOCUMENT" watermark, no emblems, no real document layouts.
7. **Pet facts and GOV.UK quotes.** *Decision:* `officialNote` text is copied word for word from `pet-travel-gb.md`. The Ukraine page gets `officialStaleNote` (last updated 30 March 2023). No computed deadlines. Suggested reminders use `followUp`, opt-in and labelled not a deadline.
8. **Ukrainian locale quality.** *Decision:* a terminology glossary in the spec design, non-literal translations, the i18n-sync hook marks new keys for review, and the existing completeness test covers plural forms.
9. **PWA versus CSP and API.** *Decision:* vite-plugin-pwa with the service worker as a same-origin file. Precache the shell, runtime-cache the decoder asset, never cache `/api/*`. Verify the generated registration needs no inline script.
10. **Theme.** *Decision:* `theme.css` overrides tokens only. Check AA contrast with the kit's contrast helpers in light and dark.
11. **Deploy and news.** *Decision:* spec 3b is assets-only (no KV, no cron). `news` is configured but the slot renders its empty state until spec 4. Ask the human for `wrangler login` when the deploy task is reached.
12. **`main.tsx` under 20 lines.** *Decision:* an app-level test counts the lines and checks imports come only from `@skeleton-key/kit` entry points (ESLint already enforces the imports).
13. **Workspace wiring.** This is the first app under `apps/`. *Decision:* add `apps/*` to the pnpm workspace, `pnpm --filter openimmi dev`, app typecheck, and run app tests from the root Vitest projects.
14. **Boundaries in locale files.** *Decision:* a test scans the app's `en.json` and `uk.json` with the kit's `boundary-phrases` so "you must" wording and eligibility language cannot enter.

## 2026-11-30: openimmi-app task 1.1 (scaffold)
- Feature: spec task execution. Output: `apps/openimmi/` build files, `pnpm install`.
- Gaps found in root config (design said none): (1) Vitest `node` include lacked `apps/*/scripts/**`, so `apps/openimmi/scripts/**/*.test.ts` would not run; added `scripts` to the apps glob. (2) pnpm 12 blocked install scripts for `esbuild` (needed by tsx/vite) and `workerd` (wrangler dev); approved both in `allowBuilds`. ESLint `apps/*` restriction already applies to `src` and `worker`; `scripts` are not covered, left as is.
- Deviation: `build` is `vite build` until the generator and style-hash scripts exist (tasks 6 and 10). Added `src/vite-env.d.ts` so `tsc` has an input before `config.ts` exists. No Tailwind plugin: kit CSS has no Tailwind directives.
- Dependencies (all devDependencies, build or dev time only, none shipped in `dist/`; no network calls at runtime):
  | Package | Version | Licence |
  |---|---|---|
  | vite | 8.4.0 (^8.4.0) | MIT |
  | @vitejs/plugin-react | 6.3.0 | MIT |
  | vite-plugin-pwa | 2.0.0 | MIT |
  | wrangler | 4.169.1 (^4.169.1) | MIT OR Apache-2.0 (contacts Cloudflare only on login/deploy) |
  | tsx | 4.23.15 (^4.19.0) | MIT |
  | pdf-lib | 1.17.1 | MIT |
  | pngjs | 7.0.0 | MIT |

## 2026-12-01: openimmi-app task 3.1 follow-up (kit re-export)
- Feature: spec task execution. openimmi-app needed a generic kit re-export; the "no kit change" claim is amended. `src/ui/index.ts` now re-exports `DESIGN_TOKEN_NAMES`, `isDesignTokenName`, `applyTheme`, `STATUS_TOKEN_PAIRS`, `contrastRatio`, `relativeLuminance` and their types. All symbols existed under the names design.md assumed; only the export was missing. No behaviour change.
- Recorded as Deviation 7 in `.kiro/specs/openimmi-app/design.md`.
## 2026-12-01: openimmi-app task 7.1 (headers at build time)
- Feature: spec task execution. `write-headers.ts` generates `public/_headers` from the kit harness CSP so the harness and deployed app cannot drift; `check-style-hash.ts` runs first and fails the build with `STYLE_HASH_MISMATCH`.
- Decision: no ESLint boundary change; the existing app import rule does not cover `apps/*/scripts`, so Deviation 4's exception needs none.

## 2026-12-01: openimmi-app 10.1, production checks (Chrome DevTools MCP, wrangler dev)
- Feature: browser MCP + `wrangler dev` against `dist/`. Browser Chrome 158.0.0.0 (macOS). CSP violations: 0 (PDF, two-page HEIC via worker, privacy panel). Request origins: only `http://127.0.0.1:8787`. Offline reload from the service worker works.
- Decisions: removed the `ASSETS` binding from an assets-only `wrangler.jsonc`; set `config.theme` to `{}` because `applyTheme` inline styles shadow dark overrides (found only by the dark-mode screenshot; unit tests missed it); added a `<link rel="icon">`.
- Surprise: contrast and token tests passed while dark mode was visibly broken, so a computed-style check in the real browser is worth keeping. Possible kit follow-up: `applyTheme` should not shadow scheme overrides.
- Open: missing icon names fall back to `?`; duplicate "Document number" field.
## 2026-12-01: openimmi-app 11.1, deploy and live smoke test (wrangler, Chrome DevTools MCP)
- Feature: wrangler CLI plus browser MCP against the live URL https://openimmi.bondarenko-12.workers.dev (assets only, observability off, no KV or cron). Added `apps/openimmi/scripts/check-wrangler-login.ts` and put it first in the `deploy` script.
- Decision: the task's `pnpm --filter openimmi deploy` is pnpm's built-in `deploy` and fails with `ERR_PNPM_INVALID_DEPLOY_TARGET`; the working command is `pnpm --filter openimmi run deploy`. The README task should use `run`.
- Results: security headers present, demo opens in 2.2 s, privacy panel shows no other-site requests, SPA fallback works for deep paths, 0 console messages.
- Surprise: for roughly 20 s after deploy the root returned 404 while deep paths returned 200 (edge propagation). Re-test before concluding a deploy failed.
- Not verified live: HEIC and PDF preview (verified under wrangler dev in 10.1), offline use on the live origin.

## 2026-12 openimmi-app 13.1 full verification
- `FC_NUM_RUNS=1000 pnpm test`: 115 files, 722 tests pass. `pnpm lint`, `pnpm typecheck`, `pnpm build` clean. `foundation.test.ts` passes with `apps/openimmi` present.
- Kit src diff since the first openimmi-app commit (2209f37^): one file, `ui/index.ts`, +5 lines of re-exports: `DESIGN_TOKEN_NAMES`, `applyTheme`, `isDesignTokenName`, `STATUS_TOKEN_PAIRS`, `contrastRatio`, `relativeLuminance`, `findBoundaryViolation` (and their types). All generic and denylist-clean.
- app-P61 cap raised from min(FC_NUM_RUNS, 40) to min(FC_NUM_RUNS, 200). At 1000 requested runs it takes about 17 s, which is acceptable.
- Licence check: upstream libheif README says libheif is LGPL and the sample applications (heif-enc) are MIT. `THIRD_PARTY_LICENSES.md` already says that, so no change.
- PBT findings: none. No counterexamples.
