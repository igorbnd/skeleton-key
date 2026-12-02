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
- Feature: wrangler CLI plus browser MCP against the live URL https://openimmi.bond777.workers.dev (assets only, observability off, no KV or cron). Added `apps/openimmi/scripts/check-wrangler-login.ts` and put it first in the `deploy` script.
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
## 2026-12-01: openimmi-app 13.2 wrap-up (privacy audit, conventions, push)
- Kiro features: custom agent definition (`.kiro/agents/privacy-auditor.json`), steering (`tech.md`, `structure.md`), spec design deviations, git.
- Privacy audit: `privacy-auditor` exists but the task runner cannot call it as a named sub-agent, so the same review was done by hand against `privacy.md`, `storage.md` and architecture §9 on app `package.json`, lockfile, `public/_headers`, `wrangler.jsonc`, `pwa-options.ts` and `scripts/`. Result: no violations. The app's own source has no `fetch`, `XMLHttpRequest`, `console.*` of vault data or non-GOV.UK URL (the two `gov.uk` links are config data). Service worker: `/api/*` is `NetworkOnly`, demo vault and decoder are same-origin `CacheFirst`. New dependencies are build or dev time only (vite-plugin-pwa, workbox-window, wrangler, pdf-lib, pngjs, tsx, testing-library).
- Decisions and deviations (full list in the spec's design.md, Deviations 7 to 18): generic kit re-exports from `ui/index.ts` (the only kit change); `config.theme = {}` because the kit's `applyTheme` inline styles beat dark-mode CSS; `ASSETS` binding removed from the assets-only `wrangler.jsonc` (spec 4 re-adds it with `main`); `pnpm --filter openimmi run deploy` instead of the built-in `deploy`; app-P61 capped at 200 runs; hashed decoder file name matched by regex; demo manifest lists `vault.json`.
- PBT findings across the spec: no counterexamples in app-P60 to app-P64. Real bugs came from non-property checks: a bad IDAT CRC in the probe PNG (6.5), the dark-mode shadowing bug (browser screenshot only), a theme.test selector that matched `:not([data-theme='light'])` (2.2), and the demo manifest missing `vault.json` (8.2).
- Surprises: unit and contrast tests passed while dark mode was visibly broken; the root URL returned 404 for about 20 s after deploy; Zod's `allowsEval` probe was the only eval CSP report.
- Follow-ups: kit icon set lacks `paw-print`, `stamp`, `folder-open`; duplicate "Document number" field in the detail panel; `applyTheme` shadowing; 603 kB chunk warning.

## 2026-12-01: Kiro planning pass: news-feed
Inputs read: brief §4.11, architecture §6a (D-11, D-12), `planning/research/news-sources.md`, kit `NewsSlot` (`ui/app/news-slot.tsx`), `AppConfig.news`, openimmi-app state. Gaps, risks and decisions, most important first:
1. **Kit has no `news` entry point.** `package.json` exports lack `./news` although structure.md lists it. Decision: add `./news` (`src/news/index.ts`), export the pure functions and `createNewsWorker`. The module must stay React-free and DOM-free, and be importable from a Worker. The foundation denylist must still pass (the module may say "news", "feed", "item", never "visa", "immigration", "gov.uk" in source; GOV.UK hosts live only in the app's `news-sources.json`).
2. **The Worker needs Cloudflare types and a `wrangler.jsonc` rewrite.** Spec 3b removed `ASSETS` because there was no `main`. Decision: re-add `main: ./worker/index.ts`, `assets.binding: "ASSETS"`, `kv_namespaces`, `triggers.crons` (`7 * * * *`), keep `observability.enabled: false`. Use `run_worker_first: ["/api/*"]` so static assets still bypass the Worker. Add `@cloudflare/workers-types` as a type-only devDependency (MIT/Apache, no runtime code) or declare minimal local types; prefer minimal local interfaces for `KVNamespace` and `ExecutionContext` to avoid a dependency.
3. **KV namespace creation needs the human** (`wrangler kv namespace create NEWS`, requires login). Decision: stop and ask once at that task with the exact command; develop and test with an in-memory KV fake meanwhile. Local `wrangler dev` uses a local KV simulation, no login needed.
4. **Atom parsing in a Worker.** No `DOMParser` in Workers. Decision: write a small tolerant Atom parser (regex/tokenizer over `<entry>`, `<title>`, `<link href>`, `<updated>`, `<summary>`/`<content>`, `<id>`), no XML dependency. It must never throw (P24), decode the five XML entities and numeric entities, strip tags and CDATA, then drop any remaining `<` and `>` so titles and summaries contain none. Cap field lengths (title 200, summary 300 characters).
5. **Host allowlist and URL canonicalisation (P27, P25).** Decision: items whose URL host is not in the source's allowlist (`www.gov.uk`) are dropped, not rewritten. Only `https:` accepted. Canonical URL strips fragment, tracking query and trailing slash; dedupe key is canonical URL plus normalised title (the UKVI feed's entry ids have a `#timestamp` suffix). The allowlist comes from the sources config (`allowedHosts`, default derived from feed URLs), never hard-coded in the kit.
6. **Watched pages: the confirmed paths.** The two pet pages exist (`/api/content/bring-pet-to-great-britain` returned 200 today). Decision: at the confirmation task, curl each candidate path through the Content API and add only those that return 200 with `public_updated_at`; record results in the usage log. First fetch of a page stores its `public_updated_at` without emitting an item; later changes emit `page-updated`. State (last seen timestamps) lives in KV under `news:state:<COUNTRY>`, never per user. Daily cadence means the cron handler checks `updatedAt` per page rather than a second cron.
7. **Politeness and failure handling.** At most 1 request per second, generic User-Agent naming the repo, 10 s timeout per fetch. A failed source keeps the previous items for that source; a total failure does not overwrite KV. Decision: the scheduled handler is a pure orchestration function taking `fetch`, `kv`, `now` and `sleep` as parameters, so tests use fixtures and fake time.
8. **`/api/where` and `/api/news` response contracts (privacy-critical).** `/api/news` depends only on the `country` query value: validate `^[A-Z]{2}$` after upper-casing, return `{ items: [], configured: false }` otherwise, `Cache-Control: public, max-age=900`, no `Set-Cookie`, no request headers echoed, no logging. `/api/where` returns `{ suggestedCountry }` from `request.cf?.country` (null or absent when unknown), `no-store`. Decision: add a test that the handler never reads or varies on cookies, `Authorization`, `Accept-Language` or the IP, and that two requests with different headers get byte-identical bodies.
9. **Service worker interplay.** `/api/*` is already `NetworkOnly` and excluded from navigate fallback. Decision: keep it; offline the panel shows a "News unavailable offline" state rather than stale cached headlines. The `_headers` file applies to assets only; set security headers in the Worker's own `/api` responses (`X-Content-Type-Options: nosniff`, `Content-Type: application/json`).
10. **UI work lives in the kit and touches shared screens.** `NewsSlot` is currently an inert placeholder in Welcome, Dashboard and Settings. Decision: implement the panel, country picker banner ("Showing news for X · Change"), and Settings control in the kit, driven by `config.news` and a `newsClient` using same-origin `fetch`. Text only (no `dangerouslySetInnerHTML`), links with `rel="noopener noreferrer"` and `target="_blank"`, a visible "Opens GOV.UK" cue taken from config rather than hard-coded. Country display names via `Intl.DisplayNames`, so no domain list in the kit.
11. **Country preference storage (D-12).** IndexedDB preferences currently hold `locale` and `colorScheme`. Decision: add `newsCountry` and `newsSuggestionDisabled` preferences (strings and booleans only, no vault data), mirrored to vault settings when a vault is open. Adding `settings` fields needs a schema change: make them optional so schemaVersion 1 stays valid and no migration is needed; check P1 and P4 still hold.
12. **`/api/where` call timing.** Called only when no explicit choice exists and suggestions are not disabled, once per session, before showing the banner. Decision: property test on the pure "which country, which source" resolver (explicit, suggestion, default) with `fast-check`; the UI test asserts zero `/api/where` requests after a choice or after "Don't suggest my country".
13. **Dependency choice for the panel.** None needed (plain `fetch`, `Intl`). Confirm no new runtime dependency; add `@cloudflare/workers-types` only if minimal local types prove too awkward.
14. **OGL attribution wording is unconfirmed.** Decision: fetch `https://www.gov.uk/help/reuse-govuk-content` and the National Archives OGL v3.0 page at the attribution task; if the official statement differs, use it and record the source URL in `news-sources.json` comments and the log. The attribution string is data in the app config (`attribution`), shown in the panel.
15. **Tests never touch the network.** Decision: record Atom fixtures once with curl (UKVI news, UKVI activity, Home Office news) and one Content API JSON per watched page into `packages/skeleton-key/test/fixtures/news/`; a test fails on any `fetch` to a non-injected function. Fixtures contain public GOV.UK text only. Add a fixture with hostile content (script tags, `javascript:` links, CDATA, off-host link) for P24 and P27.
16. **Deploy risks.** First deploy with a Worker and cron: verify that `/` and assets are still served without invoking the Worker (check via `wrangler tail` that only `/api/*` runs) and that the `_headers` CSP is still applied. Run `scripts/check-wrangler-login.ts` first. After deploy, trigger the scheduled handler once (`wrangler dev --test-scheduled` locally; on the live Worker wait for the first cron or use the dashboard trigger) and confirm `/api/news?country=GB` returns items.

Properties: P24 to P27 as in architecture §6a, named `news-P<n>`-style per convention (`P24 news: normalise never throws and strips markup`, etc.), plus a resolver property and the response-independence test from item 8 (proposed IDs `news-P65`, `news-P66`, to be defined in the spec's design).

## 2026-12 news-feed task 2.3: OGL attribution verified
- Feature: spec task execution, web fetch (both pages fetched successfully, so nothing is "unverified").
- Sources: https://www.gov.uk/help/reuse-govuk-content (says reuse requires meeting the Open Government Licence conditions; gives no separate attribution statement) and https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/ (if the Information Provider gives no specific statement, use the one below; also link to the licence where possible).
- Planned wording (planning/research/news-sources.md, marked unconfirmed): `Contains public sector information licensed under the Open Government Licence v3.0` (no full stop).
- Final wording: `Contains public sector information licensed under the Open Government Licence v3.0.` Only difference is the trailing full stop. Apply in `apps/openimmi/config/news-sources.json` in task 14.1, and link to the OGL v3.0 URL above from the panel where possible.

## 2026-12-01: news-feed 2.1 watched-page paths confirmed (Content API)

Checked with `curl -A "skeleton-key-news-research" https://www.gov.uk/api/content<path>`, one request per path, 1.2 s apart, on 2026-12-01. Keep rule: HTTP 200 and JSON with `public_updated_at` and `title`. `planning/research/news-sources.md` gives no concrete paths for the Ukraine schemes or eVisa, so the non-listed paths below are my guesses.

| Path | Status | public_updated_at | title | Decision |
|---|---|---|---|---|
| `/guidance/bringing-your-pet-to-the-uk-from-ukraine` | 200 | 2023-03-30T16:00:00+01:00 | present | keep |
| `/bring-pet-to-great-britain` | 200 | 2024-10-24T16:00:05+01:00 | present | keep |
| `/evisa` | 200 | 2025-07-15T10:07:02+01:00 | present | keep |
| `/homes-for-ukraine` | 200 | 2022-03-29T15:01:32+01:00 | missing | drop (no `title`) |
| `/ukraine-family-scheme` | 200 | 2022-03-04T12:54:19+00:00 | missing | drop (no `title`) |
| `/guidance/ukraine-permission-extension-scheme` | 404 | n/a | n/a | drop |
| `/ukraine-permission-extension` | 404 | n/a | n/a | drop |
| `/guidance/support-for-family-members-of-british-nationals-and-people-settled-in-the-uk-ukraine-family-scheme-and-ukraine-extension-scheme` | 404 | n/a | n/a | drop |

Result: `watchedPages` = the two architecture paths plus `/evisa`. The Ukraine scheme paths stay unconfirmed. The Ukraine pet page was last updated 2023-03-30, consistent with the UI's out-of-date flag.

### 2026-12-01 news-feed 3.3: sources parser property test
- PBT findings: none. Property 8 passed first run (valid configs accepted with upper-case keys and feed hosts allowlisted; 8 mutation kinds all rejected with `INVALID_SOURCES_CONFIG`, no sentinel in the error; `fc.anything()` never throws).
### 2026-12-01 news-feed 8.2: country resolver tests and D-13 guard decision
- Decision: the D-13 scan flagged gov.uk, ukvi, visa, immigration in news tests. Reworded the neutral data in `test/arbitraries.ts` (`www.example.test`, `main-news`). Exempted only `test/news.atom.test.ts` and `test/news.filter.test.ts` through a documented `FIXTURE_TEST_ALLOWLIST` in `foundation.test.ts`, because they assert against recorded real feeds and the real config terms. `src/` is still scanned in full; a new self-test pins the allowlist shape.
- PBT findings: none. news-P65 passed first run.
### 2026-12-01 news-feed 15.2: news locale strings
- Added to `packages/skeleton-key/src/i18n/locales/{en,uk}.json` (generic, no domain words). Existing `ui.settings.news.heading`, `ui.settings.saved`, `ui.privacy.news.heading|text`, `ui.privacy.host`, `ui.action.retry` stay usable.
- Panel: `ui.news.title`, `.list.label`, `.loading`, `.error`, `.retry`, `.empty.title|body`, `.unconfigured.title|body` (names news-sources.json), `.pageUpdated`, `.external`, `.published {date}`, `.source {source}`, `.updatedAt {when}`, `.notAdvice`, plural `ui.news.count.{one,few,many,other}` (use `tPlural('ui.news.count', n)`).
- Banner and picker: `ui.news.banner.showing {country}` (render the "Change" button after it, `ui.news.banner.change`), `.banner.suggested {country}`, `.banner.use`, `ui.news.picker.title|description|list|current|close`, `ui.news.announce.country {country}`.
- Settings: `ui.settings.news.current {country}`, `.change`, `.noSuggest`, `.noSuggest.help`, `.saved`.
- Privacy: `ui.privacy.news.api`, `.where`, `.sources` (plus existing heading/text/host).
- OpenImmi `apps/openimmi/src/locales/{en,uk}.json`: `c.news.source.<feedId>` (ukvi-news, ukvi-activity, home-office-news), `c.news.source.watched`, `c.news.attribution.label`, `c.news.external` ("Opens GOV.UK"). Kit should look up `c.news.source.<id>` and fall back to the raw id, and prefer `c.news.external` over `ui.news.external` when present.
- Decision: the banner is two keys (text + button) rather than one string with an embedded "Change", so the button stays a real button. No test changes needed; kit and app completeness, boundary and foundation tests pass.

## news-feed 13.2: core settings re-check (PBT)
- Re-ran core-P1, core-P3, core-P4 (and the rest of `schema.property` / `migrations.property`) with `FC_NUM_RUNS=1000` against the `Vault` arbitrary that now generates `newsCountry` and `newsSuggestionDisabled`. All 39 tests in the four schema/migration files pass. No counterexamples, no code changes.
- Surprise: at 1000 runs the default 5 s Vitest timeout fails the heavier schema properties (core-P6, core-P7 and others). This is a time limit, not a property failure. Passing `--testTimeout=300000` fixes it; CI-strength runs of these files need that flag.
- Added unit tests in `test/schema.test.ts`: a vault without the new fields parses and serialises without adding them and is byte-stable; valid fields round-trip; bad `newsCountry` (`gb`, `GBR`, `G`, empty, `G1`) is rejected with `INVALID_SCHEMA` at `/settings/newsCountry`.

## news-feed 14.5: Glovebox needs no change (Requirement 10.10)
- `apps/glovebox` does not exist yet (spec 5 creates it), so there is no Glovebox typecheck or test suite to run. `ls apps` shows only `openimmi`.
- Check: `git log --stat --oneline 9358d77..HEAD -- apps/glovebox templates` prints nothing across the 41 commits since 9358d77, and `git status --short -- apps/glovebox` is empty. No file under `apps/glovebox` changed in this spec.
- Kit changes are generic and config-driven (`config.news === null` renders no news UI), so a future Glovebox with `news: null` needs no change. Re-run its typecheck and tests when spec 5 adds it.

## news-feed 14.4: scheduled handler run locally against fixtures (Requirements 10.7, 10.9)
- Kiro feature: shell plus the Cloudflare local runtime (`wrangler dev --test-scheduled`, local KV, no login). No live GOV.UK request was made: the harness replaced `globalThis.fetch` and answered only `www.gov.uk` URLs from the committed fixtures (status 599 for any other host).
- Harness lived in `/tmp/news-14-4` (deleted afterwards): `entry.ts` wrapped the real `apps/openimmi/worker/index.ts` and set the stub fetch inside `scheduled`; `wrangler.jsonc` pointed `assets.directory` at the real `apps/openimmi/dist`, kept `run_worker_first: ["/api/*"]`, bound a local KV `NEWS` and a `Text` rule for `*.xml`. Nothing was added to app source or committed.
- Commands: `wrangler dev --test-scheduled --port 8799 --persist-to /tmp/news-14-4/state` (run from that folder), then `curl localhost:8799/api/news?country=GB`, `curl 'localhost:8799/cdn-cgi/handler/scheduled?cron=7+*+*+*+*'`, `curl localhost:8799/api/news?country=GB`, `curl -i localhost:8799/`.
- Result:
  - Before the trigger: `{"configured":true,"items":[],"updatedAt":null}` (200, `public, max-age=900`).
  - After the trigger (about 6 s because of the 1 s request gap): 17 items, all `kind: news`, all on `www.gov.uk`, with an `updatedAt`.
  - `/` returned the static app (`id="root"` present). Its `Content-Security-Policy` is byte-identical to the line in `dist/_headers`, `connect-src 'self'` unchanged. After a restart with the same persisted state the snapshot was still served.
- Surprises:
  - `/__scheduled` does not reach the Worker here. With `run_worker_first: ["/api/*"]` it is served by the assets SPA fallback (HTTP 200, no run). `/cdn-cgi/handler/scheduled` is the working trigger in this wrangler version.
  - No `page-updated` items appeared. This matches the refresh rule that a watched page's first sight emits nothing (task 10.1, tested in 10.2).
- No code changes.

## news-feed 18.1: visual and CSP check through the browser MCP (Requirements 12.12, 15.2, 10.7)
- Kiro feature: Chrome DevTools MCP plus the Cloudflare local runtime. No live GOV.UK request.
- Setup: `pnpm --filter openimmi build`, then `wrangler dev --test-scheduled` on a throwaway config in `/tmp/news-18-1` (deleted afterwards, nothing committed). Its entry wrapped the real `apps/openimmi/worker/index.ts` and, inside `scheduled`, replaced `fetch` with a stub that answers `www.gov.uk` URLs from the committed Atom fixtures (599 for any other host). Triggered with `/cdn-cgi/handler/scheduled`, which seeded local KV (17 items; the dashboard shows 5, Welcome 10).
- Checked (viewport 1280x900): Welcome and Dashboard (demo vault) in light and dark, English and Ukrainian (language switched in Settings, so the Welcome uk/dark view was reached in the same session). Banner "Suggested country … Use this country / Change" and the picker dialog (focus lands on the radio, Close button, current country marked).
- Finding, fixed: `screens/news/news.css` used undefined tokens (`--space-*`, `--accent`, `--text-muted`, `--surface`; the kit's tokens are `--sk-space-*`, `--sk-color-*`). Effects: no gap between the banner buttons, banner text not muted, picker radio ring and background invisible (computed `border 0px`, `gap: normal`). Renamed to the `--sk-*` tokens; re-checked in the browser (gap 8px). The jsdom tests and ui-guard could not see it because jsdom does not resolve CSS. Added `test/ui.css-tokens.test.ts`, which fails when kit CSS uses `var(--x)` with no definition.
- Privacy and CSP: the privacy panel (uk) shows "No requests to other sites", one origin (`http://localhost:8798`, this site). Resource timing fetches: `/api/where` once (before a choice), `/api/news?country=GB` (4 times across Welcome, Dashboard and route changes, each a fresh panel mount), the demo-vault files and `vault.json`, all same-origin. Console: no CSP violation; one unrelated Chrome issue "form field should have an id or name" (not investigated, no CSP involvement).
- Observations, not changed: `/api/news` is requested again whenever a panel mounts (the response is `max-age=900`, so the browser cache absorbs it in production); a "Saved." live-region message from the language change stays in English until replaced.
- Result: Requirements 12.12 and 15.2 met; 10.7 (production bundle served with the Worker over seeded KV) met.

## news-feed 19.3: live check (2026-12-01), stopped at empty news
- Kiro feature: shell (`curl`) against https://openimmi.bond777.workers.dev.
- `/api/news?country=GB`: HTTP 200, `content-type: application/json; charset=utf-8`, `cache-control: public, max-age=900`, `x-content-type-options: nosniff`. Body `{"configured":true,"items":[],"updatedAt":null}`: the route and header contract work, but KV holds no `news:GB` snapshot.
- `/api/where`: HTTP 200, `cache-control: no-store`.
- Conclusion: the hourly cron has not populated KV (not yet fired, failed on every source, or the KV id differs). Per the task, I stopped before the browser checks (banner, attribution, CSP, privacy panel, Glovebox). Needs a dashboard cron trigger or `wrangler tail` to diagnose, then a re-run.

## 2026-12-01 news-feed 19.3: PBT/test finding, Illegal invocation in scheduled()
- Live `/api/news?country=GB` returned `items: []`, `updatedAt: null` after deploy. Cause: `worker.ts` passed the bare global `fetch` as `RefreshEnv.fetch`; `refresh.ts` calls `env.fetch(...)`, so `this` was the env object and Workers throws "Illegal invocation". Every feed fetch was caught as FETCH_FAILED, so KV was never written.
- Unit tests missed it because they inject fakes that ignore `this`.
- Fix: `fetch: (input, init) => fetch(input, init)` in `worker.ts`. Regression test in `test/news.worker.test.ts` stubs `globalThis.fetch` to throw unless `this` is undefined/globalThis. It fails without the fix and passes with it. Test uses an inline Atom entry (the foundation denylist rejects domain words in kit tests).
- Redeployed (version 4efa250b). KV still empty at 23:12 UTC; waiting for the :07 cron or a manual dashboard trigger. 19.3 live checks pending.

## 2026-12-01: news-feed 19.3 live check
- Kiro features: Chrome DevTools MCP (isolated context) plus curl against the live Worker (4efa250b).
- Result: all of checks 1 to 5 pass (see docs/progress.md). The privacy panel's "Requests made by this page" list showed one origin and no other sites.
- Observation: the "Showing news for United Kingdom · Change" banner appears only after the user confirms the suggestion; before that the welcome page shows "Suggested country: United Kingdom" with Use this country and Change. This matches D-12 (the suggestion is confirmed by the user).
- Glovebox is not built yet, so check 6 is not applicable.

## 2026-12-01: news-feed 20.1 full-suite check at FC_NUM_RUNS=1000
- Kiro features: PBT run at CI strength, lint, typecheck, foundation guard (`foundation.test.ts`, `public-api.test.ts`).
- Results: `pnpm lint` clean, `pnpm typecheck` clean (kit, harness, playground, apps). Foundation guard and public-api tests pass. `FC_NUM_RUNS=1000 pnpm test`: 141 of 142 files passed on the first run; the one failure is below. After the fix that file passes at 1000 runs (41 s).
- Run counts: every news property file (P24, P25, P26, P27, news-P65, news-P66, news-P67 and the unnumbered sources, canonicalUrl, snapshot, refresh ones) takes `numRuns` from `test/arbitraries.ts`, which is `Number(process.env.FC_NUM_RUNS ?? 100)`. None hard-codes a count, so they run 100 by default and 1000 with the variable set. core-P1/P3/P4 (`schema.property.test.ts`, run against the extended settings arbitrary) pass.
- **PBT findings:** no counterexample. `news sources: never throws, rejects invalid, no leak` failed at 1000 runs with `TestTimeoutError: Test timed out in 60000ms` (74 s). Cause: the test holds four `fc.assert` calls (the valid arbitrary, the invalid arbitrary with mutations, `fc.anything()`, `fc.jsonValue()`), each at 1000 runs, so the total passed the shared 60 s `testTimeout`. Decision: the test is right and the code is right; only the time budget was too small. Fix: a 300 s timeout on that one test. No property was weakened and the run count is unchanged.

## 2026-12-01: news-feed 20.2 privacy-auditor pass
- Kiro feature: custom agent `privacy-auditor` (`.kiro/agents/privacy-auditor.json`). I applied its checklist by hand over the spec diff (base `9358d77^..HEAD`) with `git diff`, `grep` and targeted reads, because the agent cannot be launched from a subagent session. The agent file was not changed.
- Scope: `packages/skeleton-key/src/news/**` (including the `worker.ts` fetch-wrapper fix), `src/ui/screens/news/**`, `src/ui/forms/news-settings.ts`, the settings and privacy-panel news sections, `apps/openimmi/{worker,config,wrangler.jsonc}`, `package.json` files and `pnpm-lock.yaml`.
- Checks and results (no blockers, no warnings, nothing to fix):
  - Response depends only on the country: `/api/news` reads only `?country=`; no header, cookie or `cf` field is read there. `/api/where` reads only `request.cf.country`. Covered by news-P66.
  - `/api/where`: called by the UI once per page load (module-level memo, in memory only), only when no explicit choice exists and suggestions are on. The suggestion is never written to Preferences or vault settings. The Worker stores and logs nothing for it. `Cache-Control: no-store`.
  - Plain text and allowlist: no `dangerouslySetInnerHTML` or `innerHTML` in the news code. Items are re-filtered by `allowedHosts` in the Worker, and `parseSnapshot` drops non-https URLs and strips `<` and `>`.
  - Network: the only fetches are same-origin `/api/news` and `/api/where` (`credentials: 'omit'`, `referrerPolicy: 'no-referrer'`) in the UI, and the scheduled refresh to allowlisted hosts (manual redirects, blocked off-host hops). No XHR, WebSocket, beacon or storage API.
  - Fetch-wrapper fix: `(input, init) => fetch(input, init)` calls only the global fetch. No new target, no change in what is sent or logged.
  - CSP and headers: `apps/openimmi/public/_headers`, root and app `package.json` and `pnpm-lock.yaml` are unchanged since the spec began. `connect-src 'self'` is intact.
  - Wrangler: `observability.enabled` is false. The KV id is a namespace id, not a secret. KV holds only `news:<COUNTRY>` and `news:state:<COUNTRY>` (paths and timestamps).
  - Logging: no `console.*` in `src/news`, `src/ui/screens/news` or `apps/openimmi/worker`. Errors carry codes only (`NEWS_UNAVAILABLE`, `REDIRECT_BLOCKED`).
  - IndexedDB: only the preference keys `newsCountry` and `newsSuggestionDisabled` are added, through the existing `setPreference`. No new IndexedDB code.
  - Dependencies: the kit `package.json` change is only the `./news` export. No new dependency, no lockfile change.
- Verification: news and foundation test files pass (24 files, 208 tests); eslint clean on `src/news` and `apps/openimmi/worker`.
## 2026-12-01: news-feed spec wrap-up (task 20.3)
- **Kiro features used:** spec workflow (requirements, design, tasks, 20 task groups), PBT with fast-check (P24 to P27, news-P65 to news-P67 and five unnumbered properties), steering (`news.md`, `privacy.md`, `foundation.md` guards), `privacy-auditor` checklist applied by hand, Chrome DevTools MCP for the local and live browser checks, `wrangler` and `curl` through the shell, the foundation guard extended to `src/news/**`.
- **Output:** kit module `src/news/` (normalise, filter, merge, snapshot, resolver, watched pages, scheduled refresh, `createNewsWorker`); news UI (panel, banner, picker, Settings section, privacy text); `apps/openimmi/{worker,config}` and the KV/cron wiring in `wrangler.jsonc`; optional vault settings `newsCountry` and `newsSuggestionDisabled`. Deployed: https://openimmi.bond777.workers.dev (version 4efa250b).
- **Confirmed watched paths (GOV.UK Content API, 2026-12-01):** `/guidance/bringing-your-pet-to-the-uk-from-ukraine`, `/bring-pet-to-great-britain`, `/evisa`. The Ukraine scheme paths I tried were dropped (404 or no `title`) and stay unconfirmed.
- **Attribution:** sources https://www.gov.uk/help/reuse-govuk-content and https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/. Final wording: `Contains public sector information licensed under the Open Government Licence v3.0.` (only change from the planning text is the trailing full stop).
- **Decisions and deviations:** `/api/news` filters items to the country's `allowedHosts` in the Worker as well as at parse time (design Deviation 11). `wrangler.jsonc` keeps the KV id without wrangler's added `"remote": true` so `wrangler dev` stays local. Scheduled trigger path is `/cdn-cgi/handler/scheduled`, not `/__scheduled`. The "Showing news for … · Change" banner appears only after the user confirms the suggestion (D-12). Core schema gained two optional settings with no `schemaVersion` bump. The Foundation guard allows `new Date()` and the global `fetch` only in `worker.ts`. `privacy-auditor` was applied as a checklist because a task subagent cannot launch it. The next-spec planning pass for `glovebox-app-and-starter` was not run in this task.
- **PBT findings:** no counterexample from any news property. One test failure at CI strength: `news sources: never throws, rejects invalid, no leak` hit `TestTimeoutError` (74 s against the 60 s shared limit) at `FC_NUM_RUNS=1000` because it holds four `fc.assert` calls. The code and property were right. Fix: a 300 s timeout on that test. Nothing weakened.
- **Surprises:** (1) The "Illegal invocation" bug. `worker.ts` passed the bare global `fetch` into `RefreshEnv`; `refresh.ts` calls `env.fetch(...)`, so `this` was the env object and Workers rejected every feed fetch. Each failure was caught as `FETCH_FAILED`, so KV stayed empty and the live API returned `items: []`. Unit fakes ignore `this`, so tests missed it. Fixed with `(input, init) => fetch(input, init)` plus a regression test that throws unless `this` is undefined or `globalThis`. (2) The test timeout above. (3) `stripTags` kept `<script>` body text until the hostile fixture exposed it (fixed in task 4.2). (4) Undefined CSS tokens in `news.css` found by the browser check; `test/ui.css-tokens.test.ts` now guards this.

## 2026-12 ui-visual-refresh 1.1: Source Serif 4 display font
- **Feature:** spec task execution (CLI-free shell checks).
- **Output:** `@fontsource-variable/source-serif-4` 5.3.1 (OFL-1.1) added to `packages/skeleton-key`; `src/ui/fonts-display.css` declares 8 `@font-face` rules (latin, latin-ext, cyrillic, cyrillic-ext; normal and italic; unicode ranges copied from the package's `wght.css` and `wght-italic.css`), imported from `tokens.css`. `--sk-font-display` token added to `tokens.css` and `DESIGN_TOKEN_NAMES` with a system serif fallback. Entry added to `THIRD_PARTY_LICENSES.md`.
- **Checks:** package has no `preinstall`/`install`/`postinstall` script. `grep -RnE 'fetch\(|XMLHttpRequest|sendBeacon|https?://' <pkg> --exclude='*.woff2'` matched only LICENSE, README, CHANGELOG, metadata.json, package.json (homepage, repository) and `scss/mixins.scss` (a comment). No code or CSS contains a remote URL. `pnpm --filter openimmi build` passes (style-hash check included), emits the 8 woff2 files, and `apps/openimmi/public/_headers` is unchanged.
- **Decision:** the subset rules live in a kit CSS file with relative `url()` into the package instead of importing the package's `wght.css`, which would bundle greek and vietnamese subsets too. Trade-off: the relative path assumes the package sits in the kit's own `node_modules` (true under pnpm workspaces).

## 2026-12 ui-visual-refresh 1.2: country-flag-icons
- **Feature:** spec task execution (shell checks).
- **Output:** `country-flag-icons` 1.6.20 (MIT) added to `packages/skeleton-key`. Entry added to `THIRD_PARTY_LICENSES.md`. No type shim needed: the package ships `index.d.ts` for `country-flag-icons/react/3x2` and per-flag declarations.
- **Checks:** `package.json` has no `preinstall`/`install`/`postinstall` script. `grep -RnE 'fetch\(|XMLHttpRequest|sendBeacon|https?://' react/3x2 --include='*.js' --include='*.cjs'` matched nothing (the only URLs in that tree are comments in `.d.ts` files linking to StackOverflow and a cheatsheet). Top-level `index.js` and `index.cjs.js` contain none of `fetch(`, `XMLHttpRequest`, `sendBeacon`.

## 2026-12 ui-visual-refresh 8.1: Glovebox theme
- **Feature:** spec task execution.
- **Output:** `apps/glovebox/src/theme.css` (cool slate page, rust-orange accent #b3430b light / #ff9a5c dark; light, system-dark and `data-theme` blocks, tokens only). The glovebox entries are enabled in the `ui-P61` matrix through `appThemeMatrix` in `ui.contrast.property.test.ts`; all pairs pass.
- **Deviation:** `apps/glovebox` does not exist as a workspace package yet (spec 5 builds it). Only the theme file was created, as the design's deviations table allows. The theme defines every matrix token itself, so the test passes empty kit base values.

## ui-visual-refresh task 10 checkpoint
- Foundation guard failed: kit test `ui.contrast.property.test.ts` named the apps `openimmi` and `glovebox`. Moved the app matrix checks into `apps/openimmi/src/theme.property.test.ts` (new `app-P64` matrix test via the kit's `matrixFromTokens`). Glovebox already had its own matrix test. Removed the now-unused `test/support/theme-css.ts`. No property weakened.
- PBT findings: none. Full suite (978 tests), lint and typecheck pass.

## 2026-12 ui-visual-refresh 11.1: build and bundle size
- **Feature:** spec task execution, plain shell.
- **Build:** `pnpm --filter openimmi build` passes. The style-hash check ran first (it is the head of the build chain) and passed with no re-pin. `apps/openimmi/public/_headers` is byte-identical before and after the build and has no diff against HEAD, so the CSP is unchanged and no inline style is needed. All 15 `.woff2` files are in the PWA precache (`sw.js`).
- **Glovebox:** `apps/glovebox` has only `src/theme.css` (no package, no build), so nothing to build there. Spec 5 will add it.
- **Baseline:** built `e791907` (last commit before the spec) in a temporary git worktree, then removed it. No stash used.
- **Numbers (before -> after):**
  - `dist` on disk: 2,932 kB -> 3,492 kB (+560 kB, +19%)
  - PWA precache: 17 entries, 816.69 KiB -> 25 entries, 1359.77 KiB
  - main JS: 639.87 kB (187.21 kB gzip) -> 885.57 kB (244.67 kB gzip). Includes the flag icons.
  - CSS: 32.43 kB (5.70 kB gzip) -> 45.76 kB (7.74 kB gzip)
  - `.woff2`: 7 files, 152,824 bytes -> 15 files, 449,912 bytes (+297 kB; Source Serif 4 normal and italic, five subsets each)
  - libheif decoder (2,044 kB) unchanged and loaded lazily, so first-load cost is the JS, CSS and fonts actually requested by the page.
- **Note:** the 500 kB chunk warning persists (already a known follow-up). `design.md` of the spec is untracked in git, so the "Measured bundle size" note there is not part of this commit.

## 2026-12 ui-visual-refresh 12.1: welcome page vs reference
- Kiro feature: Chrome DevTools MCP (screenshots of the Kept reference and local welcome page at 1280 px, light).
- Decisions: fixed h1 style (the `.sk-heading` rule overrode the display-font base rule), main width and padding, card alignment and step number style, in CSS only. Details in `docs/visual-check/welcome-vs-reference.md`.
- Deviation: the MCP refused file paths in the repo (outside its workspace roots), so screenshots were not saved to `docs/visual-check/`. Eyebrow-above-h1 ordering needs markup and is deferred.
## 2026-12 ui-visual-refresh 12.2: route sweep
- Kiro feature: Chrome DevTools MCP with in-page audit scripts (overflow, clipped text, focus ring, heading font) over 7 routes at 1280, 390 and 640 px (200% zoom), light and dark, en and uk. Notes in `docs/visual-check/sweep-notes.md`, issues in `docs/visual-check/issues.md`.
- Findings: no horizontal scroll, clipping or missing focus ring. Open: brand name wraps at 390 px, demo banner icon stacks above text, kit icon map lacks `stamp`, `scan-line`, `syringe`, `folder-open`, narrow privacy column, small native inputs, no mobile nav scroll cue, h1 focus box.
- Deviation: no screenshots saved (MCP cannot write into the repo). Session-state screens are unreachable with the demo vault, so they were not swept. `emulate` reloads the page and drops the demo vault, so the demo was reopened after each viewport change. No code changes made.

## ui-visual-refresh 12.3 (visual fixes)
- Chrome DevTools MCP re-check at 390 px (emulate viewport). Fixed header wrap, banner layout, icon resolver (neutral Lucide names), privacy width, h1 focus box, touch targets, nav scroll cue. Deferred: eyebrow-before-heading (h1 lives in the shell). Surprise: resize_page does not change the viewport; emulate does.

## ui-visual-refresh 12.4 (third-party requests and CSP)
- Chrome DevTools MCP against the production build served by `wrangler dev` (port 8799, started and stopped by this task) so the real `_headers` CSP applied. Privacy panel, `performance` resource entries and DevTools font/image requests all show one origin; fonts load from `/assets/`; flags are inline SVG; console has no CSP violation. `_headers` has an empty `git diff` after the build. Dev server on 5173 untouched. Vault rewrite from the build was reverted before commit. Details in `docs/visual-check/issues.md`.
- Surprise: Chrome logs a form-field id/name issue (6 fields), noted as a follow-up.
## ui-visual-refresh 13.1: Privacy audit
- Kiro feature: privacy-auditor checklist (`.kiro/agents/privacy-auditor.json`, `privacy.md`, `storage.md`, architecture §9), applied manually. The custom agent could not be invoked from the task-execution sub-agent, so the checklist was run by hand over `git diff 23a55a2^..HEAD` (the `ui-visual-refresh:` commits, 64 files).
- Checked, no violations (0 blockers, 0 warnings):
  - Dependencies: two added, `@fontsource-variable/source-serif-4` 5.3.1 (OFL-1.1) and `country-flag-icons` 1.6.20 (MIT), both pinned, in `THIRD_PARTY_LICENSES.md`. The flag package's runtime SVG components contain no URLs, `fetch`, `XMLHttpRequest` or `sendBeacon`. Fontsource ships only static `.woff2` and CSS.
  - Fonts: `fonts-display.css` uses only relative `url(../../node_modules/...woff2)`, bundled to same-origin `/assets/`. No remote `@import` or `https://` URL in any added line.
  - CSP: `_headers` has no diff. `connect-src 'self'` and `font-src 'self'` are unchanged. 12.4 confirmed 0 third-party requests under the real CSP.
  - Added code has no `fetch`, XHR, WebSocket, beacon, `console.*`, `dangerouslySetInnerHTML`, `indexedDB` or blob URL use. (The only XHR hit is a spy in `flag-icon.network.test.tsx` asserting none is made.)
  - No storage, adapter or permission code touched, so create-only and user-gesture rules are unaffected. No new error values.
  - Foundation: no domain words in the kit (guard test passes). Flag icons render inline SVG and are keyed by country code from config, not by vault data.
- Fixes needed: none.

## 2026-12-02 ui-visual-refresh 14.1: full verification
- Ran `FC_NUM_RUNS=1000 pnpm test` (150 files, 978 tests passed), `pnpm lint`, `pnpm typecheck`, `pnpm build`: all clean. Foundation denylist, ESLint import rules, missing-key, boundary-phrase and jsdom smoke tests pass.
- PBT findings: none. No properties weakened, no assertions changed.
- The build's rewrite of `apps/openimmi/public/demo-vault/_openimmi/vault.json` was reverted with git checkout.
## 2026-12-02 ui-visual-refresh: spec closed
- **Kiro features used:** spec workflow (requirements, design, tasks with a wave graph; `tasks.meta.json` tracks it), steering (`design.md` rewritten, `tech.md` extended in 15.1), property-based testing (fast-check, `ui-P60` to `ui-P66`), Chrome DevTools MCP (reference capture, route sweeps, CSP and network checks), the `privacy-auditor` checklist (applied by hand), plain shell for builds and git.
- **Output:** warm palette and token set (light and dark), Source Serif 4 display face (Cyrillic subsets), 18px cards, layered shadows, pill buttons and a segmented nav, a restructured welcome page, restyled screens, `FlagIcon` with `flagsForCountries` and `FlagProvider`, optional `AppConfig.tagline`, a OpenImmi theme and a Glovebox theme file, a contrast matrix (`CONTRAST_MATRIX`, `checkContrastMatrix`) and a guard test for colour literals, inline styles and motion. Two new dependencies only: `@fontsource-variable/source-serif-4` (OFL-1.1) and `country-flag-icons` (MIT). The CSP in `_headers` is byte-unchanged.
- **Decisions and deviations:**
  - `apps/glovebox` is not a package yet, so only `src/theme.css` and its parity test exist (spec 5 builds the app).
  - The app matrix checks live in the app tests, not the kit tests, because the foundation guard rejects app names in kit tests (task 10 checkpoint).
  - Font subsets come from a kit CSS file with relative `url()` rather than the package's `wght.css`, to skip greek and vietnamese.
  - The MCP cannot write into the repo, so no screenshots were saved. Evidence is the written notes in `docs/visual-check/`.
  - The `privacy-auditor` agent cannot be invoked from the task sub-agent, so its checklist was run manually.
- **PBT findings:** none. `ui-P60` to `ui-P66` passed first time at 1000 runs. No property was weakened and no assertion changed.
- **Visual comparison with the reference (Kept, 1280 px light):** the welcome page was brought close in h1 display style, main width and padding, card alignment and outlined step numbers (CSS only). The sweep of 7 routes at 1280, 390 and 640 px (200% zoom), light and dark, en and uk found no horizontal scroll, clipped text or missing focus ring. Seven issues were fixed and re-checked in 12.3. Production build under the real CSP: 0 third-party requests, no CSP violation. Details in `docs/visual-check/`.
- **Bundle size:** `dist` 2,932 kB to 3,492 kB (+19%), mostly fonts (+297 kB) and flags in the main chunk. Details in the 11.1 entry.
- **Final verification (14.1):** `FC_NUM_RUNS=1000 pnpm test` 150 files and 978 tests, lint, typecheck and build all clean.
- **Surprises:** the `.sk-heading` rule overrode the display-font base rule on h1. `resize_page` does not change the viewport, `emulate` does (and it drops the demo vault). The `ui-P61` matrix first named the apps inside kit tests and tripped the foundation guard. The build rewrites `demo-vault/_openimmi/vault.json` each time, so it must be reverted before commits.
- **Deferred items:**
  - Eyebrow before the heading on Welcome (the h1 lives in the shell, so it needs a markup change).
  - One unnamed small touch target found in the sweep, not yet identified.
  - Chrome's form-field id/name hint on 6 fields.
  - Session-state screens not swept (unreachable with the demo vault).
  - The 500 kB chunk warning.
  - Glovebox app package and build (spec 5).
- **Next:** spec 5 `glovebox-app-and-starter`. No push (the human runs `git push`).

## 2026-12-02: Kiro planning pass: glovebox-app-and-starter

Feature used: context-gatherer sub-agent plus direct reads of `apps/openimmi/scripts/*`, `core/config`, `eslint.config.js` and `ui/primitives/flag-icon.ts`. Findings and decisions, most important first.

1. **Demo-vault generator is about 700 lines of generic code inside `apps/openimmi/scripts`.** Copying it into Glovebox would undercut the "an app is a config" claim. Decision: move the generator, lock logic and CLI runner to root `scripts/demo-vault/`, parameterised by `{ config, template, outDir }`. Root `scripts/` is outside the D-13 scan and already reaches into the kit harness (`check-style-hash.ts`). Each app keeps a thin `scripts/write-demo-vault.ts` (its template plus a call). Fix the `'_openimmi'` literal (use `config.dataDir`) and widen `DemoTemplate.members[].type` from `'person' | 'pet'` to `string`. OpenImmi's existing tests move with the code and must stay green. Trade-off: an extracted app needs the root scripts (document in `docs/foundation.md`).
2. **`check-wrangler-login.ts` fails every assets-only app** (`KV_NAMESPACE_MISSING` when no NEWS binding exists). Decision: shared root `scripts/check-deploy.ts`; the KV check runs only when `wrangler.jsonc` declares a NEWS binding.
3. **`write-headers.ts` and `pwa-options.ts` are generic apart from name and colours.** Decision: shared root `scripts/write-headers.ts <appDir>` and `scripts/pwa-options.ts` exporting `makePwaOptions({ name, shortName, themeColor, backgroundColor })`. Apps keep one-line wrappers. Use explicit `.ts` extensions in every `vite.config.ts` import (Vite 8 native config loader warning seen in the dev server).
4. **`apps/glovebox` has only a theme and a test, no package.** Needs `package.json` (`@skeleton-key/kit` `workspace:*`), `tsconfig.json`, `index.html`, `main.tsx` under 20 lines, `config.ts`, `locales/{en,uk}.json`, icons, generated `_headers`, assets-only `wrangler.jsonc` (name `glovebox`; no `main`, no `ASSETS` binding, no `run_worker_first`, no KV, no cron). Its theme test restates kit contrast maths and parses kit source as text; once the package links, import `matrixFromTokens`, `contrastRatio` and `DESIGN_TOKEN_NAMES` from `@skeleton-key/kit/ui` and delete the copy. Also remove its read of `../../openimmi/src/theme.css` (cross-app coupling, breaks D-17); assert accent difference against a literal instead.
5. **Flags are bundled in every app.** `flag-icon.ts` imports the whole `country-flag-icons/react/3x2` namespace, so Glovebox (`news: null`, `codes=[]`) still ships it; main chunk grew 640 to 886 kB. Decision: first task group fixes this in the kit. Verify whether per-country modules exist in the package export map; if so use `import.meta.glob` lazy loading per requested code, otherwise lazy-load the namespace as one chunk only when `codes.length > 0`. Keep the resolver pure and ui-P63 to ui-P65 green (adjust to async provider state). Re-measure and record sizes.
6. **Glovebox content must not invent official claims.** `boundaries.md` only authorises verified GOV.UK facts for pet travel. Decision: Glovebox date kinds and templates carry no `officialNote`/`officialLink`. The persistent footer still says the app organises records and is not advice. Annual recurring kinds use `recurringByDefault`. Domain words (MOT, insurance, road tax, servicing, warranty, boiler and gas safety, tenancy and mortgage) appear only in `config.ts` and locales.
7. **Glovebox demo vault:** a car and a flat, PDF, PNG and EML only (no HEIC, so no `heif-enc` and no media lock for HEIC), watermarked "SPECIMEN, NOT A REAL DOCUMENT", dates relative to today so overdue, due-soon and upcoming all show, at least one recurring annual date.
8. **Starter and `create-app`:** `templates/starter` is a workspace member (glob exists), one member type, two categories, one date kind, one folder template, `news: null`, `theme: {}`, a tiny hand-written static demo vault with no dated items (so it never ages). `scripts/create-app.ts <name>` copies it to `apps/<name>` and rewrites id, display name, `dataDir`, package name, wrangler name, `index.html` title and manifest names; validates the name (`^[a-z][a-z0-9-]{1,30}$`), refuses an existing folder and never overwrites. Needs a TS runner at root: add `tsx` as a root devDependency (already in the tree through `apps/openimmi`, MIT, no network calls). Test: generate into `apps/`, run typecheck and build, clean up; long timeout.
9. **Vitest does not include `templates/*`** and nothing scans apps or templates for kit-internal imports. Decision: add `templates/*/{src,scripts}/**/*.test.ts(x)` to both projects; extend ESLint apps block to `apps/*/scripts/**` and `vite.config.ts` where it does not conflict with the harness reuse, and add a test that the starter contains no domain words from the denylist.
10. **Denylist:** `property`, `flat` and `gas` are ordinary programming words; do not add them. Add only unambiguous Glovebox words (`servicing`, `mileage`, `tyre`, `roadtax`) and run the foundation test.
11. **`foundation:stats`:** counts non-blank lines of kit `src/**` (excluding tests, fixtures, locale JSON) against each app's `src`, `worker`, `config`, `scripts` and `locales`, excluding `public/`, `dist/`, generated vault and `node_modules`. Prints one line like "Skeleton Key: N lines · OpenImmi: N · Glovebox: N". Unit-test the counter on a fixture folder. Real numbers go into the README at the end.
12. **README facts to verify before writing:** README shows `openimmi.bond777.workers.dev`, `docs/progress.md` shows `openimmi.bondarenko-12.workers.dev`, and progress notes `glovebox.bond777.workers.dev` returns 404. Read the real URL from the `wrangler deploy` output; do not guess. README, `docs/progress.md` and this log have uncommitted edits: commit or preserve them before rewriting the README, never overwrite.
13. **Deploy:** `wrangler whoami` was already logged in for openimmi; stop and ask only if the guard returns `WRANGLER_NOT_LOGGED_IN`. Observability off, Web Analytics off. Smoke-test the live URL through the browser MCP: demo opens in 30 s, 0 third-party requests, CSP intact, theme visibly different from OpenImmi.
14. **Build side effect:** every build rewrites `apps/openimmi/public/demo-vault/_openimmi/vault.json` with today's dates, dirtying the tree. Not committed per task; commit once at deploy time so the deployed vault matches. Same rule for Glovebox.
15. **Schedule and cuts:** due Thu 3 Dec midday, now Wed 2 Dec. Cut order if behind: the starter generator's build test, then `create-app` polish; never cut Glovebox deploy, the README foundation section, `docs/foundation.md` or the foundation guard.

Deviations from planning to record in the spec: shared generator and scripts live in root `scripts/` rather than per app; flags change is a kit fix inside this spec; Glovebox has no official notes.

## 2026-12-02: glovebox-app-and-starter task 2.1 (lazy flag loading)
- Baseline `pnpm --filter openimmi build` (before the change): main chunk `index-*.js` 888.20 kB (245.63 kB gzip).
- After: main chunk 652.16 kB (190.88 kB gzip); the flag namespace is its own lazy chunk `3x2-*.js` 235.84 kB (53.93 kB gzip), fetched only when `codes` is non-empty.
- `flag-icon.ts` now exports the pure `projectFlags(namespace, codes)` and an async `flagsForCountries(codes)` (returns `{}` with no import for empty codes; one dynamic `import()`, cached, a failed load is not cached). `FlagProvider` starts with an empty map and fills it after the effect resolves; a rejected import logs only the code `FLAG_LOAD_FAILED` and the country name stays as text.
- Tests kept green minimally: `ui.flag-resolver.property.test.ts` now targets `projectFlags` (full retarget is task 2.2); `flag-icon.property.test.tsx` waits for the async flag (task 2.3 refines).
- Build in this task ran while task 1.1 was moving scripts; it succeeded. Root `typecheck` and `lint` currently fail only in `apps/openimmi/scripts` and `src/app.smoke.test.tsx` from that in-flight move; the kit typecheck passes.

## 2026-12-03 glovebox-app-and-starter 4.8: Glovebox build verified
- `pnpm --filter glovebox build` passes. `dist/` has `_headers` (CSP with `connect-src 'self'`), `demo-vault/manifest.json`, the seven category folders and `_glovebox/vault.json`, icons, manifest and the service worker.
- No other origin: `index.html` has only same-origin script, stylesheet, icon and manifest links; the CSS has no `url(http...)`; fonts are self-hosted woff2 files under `assets/`.
- Flag chunk (`3x2-*.js`, 235.84 kB): `index.html` has no modulepreload or script for it. The entry JS references it once, as a dynamic `import()` inside a memoised loader that runs only when a flag is requested. Glovebox has `news: null` and no country codes, so it is never requested at runtime. The service worker precaches it (26 entries, 1355.66 KiB) so offline use works; this is a background install download, not a page load.
- Chunk sizes: OpenImmi main chunk 888.20 kB -> 652.16 kB (task 2.1). Glovebox main chunk 644.76 kB (gzip 188.62 kB). The 500 kB warning remains (known, deferred).
- The build rewrote `apps/openimmi/public/demo-vault/_openimmi/vault.json` (date shifts only); left uncommitted, as with OpenImmi. No fixes needed.

## 2026-12-03: glovebox-app-and-starter 11.1 full suite, lint, typecheck, build

- `FC_NUM_RUNS=1000 pnpm test`: 169 files, 1069 tests pass. `pnpm lint`, `pnpm typecheck`, `pnpm build` pass. Foundation guard passes.
- Failures found and fixed (not property failures, so no PBT findings; no property was weakened):
  - `ui-guard` "no console.* calls" failed on `flag-icon-view.tsx` (task 2.1 logged `FLAG_LOAD_FAILED` with `console.error` in the kit). The guard is right: the kit never logs. `FlagProvider` now takes an optional `onError(code)` callback (kept in a ref); the test asserts the callback and that nothing reaches `console`.
  - Root `pnpm build` ran `templates/starter` build, which fails because its config holds `__DATA_DIR__` tokens until `create-app` rewrites them. Root build now uses `--filter '!starter'`. A generated app's build is covered by the 6.4 integration test.
- Kit diff since the spec's first commit (`d36c59e`): flag change (`flag-icon.ts`, `flag-icon-view.tsx`, and now the `onError` prop) and `foundation.denylist.json` (words added in 4.7). No other kit source changed.
- `ui.flag-resolver.property.test.ts` has an uncommitted edit that only changes the feature comment from `glovebox-app-and-starter` to `ui-visual-refresh`. Task 2.2 committed the glovebox tag, so this is not a completion of 2.2; left uncommitted for the human.
- `apps/openimmi/public/demo-vault/_openimmi/vault.json` date shifts are build-rewritten and not committed.
## 2026-12-03: glovebox-app-and-starter 11.2 privacy-auditor on the spec diff
- Scope: `git diff d36c59e..HEAD` (107 files), checked against `.kiro/agents/privacy-auditor.json` checklist, privacy.md, storage.md and architecture §9. The agent was not invocable from this subagent, so its checklist was applied directly.
- Dependencies: no new package resolutions in `pnpm-lock.yaml` (only new importer entries for `apps/glovebox`, `templates/starter` and the root). Root `tsx ^4.19.0` is the allowed addition. Root devDependencies `@skeleton-key/kit` (workspace link), `pdf-lib` 1.17.1 and `pngjs` 7.0.0 were added in 1.1 for the shared demo-vault scripts. Versions match OpenImmi's exactly, both are MIT (checked in node_modules), build-time only (never imported by kit or app runtime code), and make no network calls. Accepted.
- CSP: OpenImmi, Glovebox and starter `_headers` are identical in policy: `connect-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `style-src 'self'`, the one pinned style-src-elem hash, no third-party origin. Not loosened.
- Code: no `fetch`, XHR, WebSocket, beacon, `dangerouslySetInnerHTML` or IndexedDB use in new runtime code. The only dynamic `import()` is the bundled same-origin flag chunk. `console` use is limited to build/deploy scripts (`check-deploy.ts` prints fixed message codes; `write-demo-vault.ts` prints codes and counts); the kit has none (fixed in 11.1). Existing ast-guard tests enforce no network or console in both apps.
- Result: no violations, no fixes needed.

## 2026-12-03: glovebox-app-and-starter complete (spec 5)

**Kiro features used:** spec workflow (requirements, design, tasks with waves), planning pass (15 findings, above), property-based testing (app-P61 to P64 reused for Glovebox, new app-P66 and app-P67), steering and the foundation guard (denylist, ESLint boundaries, new `ast-guard`), hooks (foundation-guard, ui-guard), Chrome DevTools MCP (live smoke test), the privacy-auditor checklist (11.2), wrangler for deploy.

**Outputs:** `apps/glovebox` (config, en/uk locales, rust/slate theme, demo vault with a car and a flat, assets-only Worker, live at https://glovebox.bond777.workers.dev); `templates/starter`; `pnpm create-app`; `pnpm foundation:stats` (`Skeleton Key: 14135 lines · Glovebox: 355 · Openimmi: 438`); shared root scripts; `docs/foundation.md` with doc-coverage tests; README rewritten to lead with the foundation.

**Deviations from planning (with reasons):**
- Shared root `scripts/` (demo-vault generator, write-headers, pwa-options, check-deploy) instead of per-app copies: copying about 700 lines would undercut "an app is a config". Cost: an extracted app needs these scripts (documented). Root devDependencies `tsx`, `pdf-lib`, `pngjs` and `@skeleton-key/kit` added so they resolve; pins match OpenImmi.
- Flag fix inside this spec, in the kit: `flagsForCountries` became async and lazy, `projectFlags` is the pure part. Reason: every app bundled all flags. `FlagProvider` gained `onError(code)` because the kit may not use `console` (ui-guard caught it in 11.1).
- No `officialNote` or `officialLink` in Glovebox: `boundaries.md` only authorises verified GOV.UK facts.
- No HEIC in the Glovebox demo vault (PDF, PNG, EML), so no `heif-enc` and no HEIC media lock.
- Property numbering: app-P61 to P64 are reused by name in `apps/glovebox`; new numbers app-P66 (create-app) and app-P67 (foundation-stats). app-P65 is not used.
- Starter `package.json` keeps the literal `"name": "starter"` because `__PACKAGE_NAME__` is not a valid package name, so `create-app` replaces that literal. The starter has its own small `scripts/write-demo-vault.ts` writing a static, undated vault.
- `create-app` skips `*.test.ts(x)` files. The 6.4 integration test (create, install, typecheck, build, also in a fresh copy of the tree) found that the copied `starter.test.ts` became invalid syntax after token substitution.
- Root build excludes the starter (`--filter '!starter'`) because its config holds tokens until `create-app` runs.

**PBT findings:** no counterexample from any property. Failures were not property failures: the ui-guard `console` finding (fixed with `onError`) and the starter-in-root-build failure (fixed with the filter). No property was weakened.

**Bundle sizes (main chunk, gzip):** OpenImmi before the flag change 888.20 kB (245.63); after 652.16 kB (190.88), with the flags as a separate lazy chunk 235.84 kB (53.93). Glovebox main chunk 644.76 kB (188.62); it never requests the flag chunk at runtime, though the service worker precaches it. The 500 kB chunk warning remains (known, deferred).

**Surprises:** the 6.4 integration test caught a real `create-app` bug that unit tests missed. The Glovebox URL is under `bond777`, not `bondarenko-12` as an older progress note said. Every build rewrites the OpenImmi demo-vault dates, which dirties the tree.
## 2026-12-03: folder-guide 6.1 copy review against the claims ledger
Every `ui.guide.*` English string was read against ledger rows C1 to C37 (design.md). One change: `ui.guide.format.numbers` said disk encryption "is the way to protect" the numbers, which goes beyond C20; it now says "Use disk encryption and account protection on your device and drive" (uk the same).
| Section | Ledger rows | Result |
|---|---|---|
| choose | C1, C4, C5, C6, C21 | within ledger. Refused folders: "may refuse some system folders", none named. Limit comes from `DEFAULT_MAX_FILES`. |
| structure | C2, C3 | within ledger. The create action is described in the Library empty state, read-write only, folders only, after confirmation. Category rule limited to new files. |
| contents | C7, C8, C9 | within ledger. No claim about browsers per mode. |
| writes | C10 to C13 | within ledger. Paths and counts from constants (`MAX_BACKUPS`, `BACKUP_NAME_PATTERN`). |
| format | C14 to C22 | within ledger after the change above. Hand-editing guidance follows `parseVault` rules. |
| moves | C23 to C27 | rename detection says size and modified time only. Nothing about what the browser does after a rename or move (C26 stays a plain "choose the folder again"). |
| cloud | C6, C27 to C31, C35 | "works today" and "not covered" are separate. No "tested", "supported", "certified" or "works with" (a test bans them in en and uk). One neutral sentence: direct cloud integration is not part of this version. |
| modes | C32, C33 | reuses `platform.mode.*`. No browser names, no mobile. |
| boundaries | C12, C34 | within ledger. |
| source | C36, C37 | one licence sentence and the link. No invitation words (test-enforced). |
Welcome start block: C1, C2, C7, C9, within ledger.
## 2026-12-03: folder-guide 7.1 Ukrainian guide copy
Reviewed every uk string under `ui.guide.*`, `ui.nav.guide`, `ui.welcome.start.*` and `ui.privacy.guideLink`. Glossary used: тека (folder), файл даних (data file), сховище (vault), відсутній (Missing), непереглянутий (Unreviewed), «Перезавантажити з диска» and «Зберегти мою версію як копію» (match `ui.session.conflict.*`), «Додати документи» (matches `ui.add.button`), «Головна» (matches `ui.nav.dashboard`). Rewrote the back links, the moves text ("відсутній", not "зниклий"), the conflict labels, the add-documents sentence and the vault.json key-order sentence. Plural groups (one, few, many, other) for the file limit and backup count are complete. A native-speaker read is still advisable.
## 2026-12-03: folder-guide 10.1 privacy audit of the spec diff
Applied `.kiro/agents/privacy-auditor.json` by hand to `git diff 0254ba3..HEAD` (35 files; the agent was not invocable from this session). Result: no violations.
- Network: no `fetch`, XHR, WebSocket or beacon in the new code. The Guide is static; its tests stub `fetch` and assert it is never called. The repository link is a plain anchor (`rel="noopener noreferrer"`, no `target`); following it is a navigation, not a `connect-src` request.
- Dependencies and CSP: no `package.json`, `pnpm-lock.yaml` or `_headers` change. Icons come from the installed `lucide-react`.
- Logging and storage: no `console`, no IndexedDB or other storage, no blob URLs, no `dangerouslySetInnerHTML`. Errors stay codes (`EXAMPLE_INVALID`, `INVALID_CONFIG` at `/repositoryUrl`).
- Files: no delete or overwrite API; the only storage change exports `MAX_BACKUPS` (value 10).
- Only `target="_blank"` is on the config-supplied folder-template link, with `noopener noreferrer`, the same pattern as the Library's create-folders dialog.
- Kit source holds no repository URL (a test scans `src` for `github.com`); the URL lives in the two app configs.
## 2026-12-03: folder-guide complete
**Kiro features used:** spec workflow (requirements, design with a claims ledger, tasks), property-based testing (core-P47, ui-P56 extended, ui-P67 to ui-P74), steering, Chrome DevTools MCP for a partial visual check.
**Outputs:** `#/guide` screen (ten sections, TOC, annotated example vault, field reference tables), "Where do I start?" welcome block, privacy panel link, `AppConfig.repositoryUrl`, `MAX_BACKUPS` export, manual checklist item 8, about 180 en and uk strings.
**Deviations and decisions:**
- Added `MEMBER_KEY_DOCS` (seventh record) because the example shows a member; the requirement named six.
- The example sets every optional key so runtime key sets equal the typed records (settings carries `newsCountry: ZZ`).
- The `repositoryUrl` row in `docs/foundation.md` landed in task 1.3, not 5.2, because the doc-coverage test failed right after 1.2.
- `HEADING_KEY.guide` and two keys were added in 1.1 so the `Record<Screen, ...>` type compiled before the Shell wiring.
- Sticky TOC got `max-height` and `overflow-y: auto` after the visual check.
- Repository URL `https://github.com/igorbnd/skeleton-key` is the origin remote without `.git`; to be confirmed by the human.
**PBT findings:** ui-P72 first version expected an alias shadowed by an earlier category to appear in the later category's row. The design says the opposite (`inferCategory` first match wins; a shadowed alias is never advertised under the later category), so the property was wrong. Corrected to assert the alias is absent from the later row; code unchanged. No other counterexamples at 1000 runs.
**Surprises:** the MCP browser tool could not save screenshots into the repository (workspace roots). The shell wrapper rejected a command that combined a heredoc with file edits and commits; separate calls worked.
**Verification:** `FC_NUM_RUNS=1000 pnpm test` 177 files, 1098 tests pass; lint, typecheck, build and style-hash check pass; both apps' `_headers` unchanged.

## 2026-12-03 news-page
- **Features:** spec execution (requirements, design, tasks, one added requirement), PBT (ui-P75 to ui-P79, news-P68), Chrome DevTools MCP (partial visual check), privacy-auditor checklist by hand.
- **Output:** `#/news` screen, link cards on Welcome and Dashboard, `suggest` option, `NewsSlot` removed, privacy/footer copy reworded, Ukrainian copy reviewed, OpenImmi recoloured to Glovebox's palette (theme, PWA colours, icons).
- **Decisions and deviations:** Requirement 13 and task 10 added by human decision: OpenImmi takes Glovebox's colours, superseding the ui-visual-refresh rule that Glovebox keeps a visibly different accent. Tasks 10 to 13 were renumbered 11 to 14. Glovebox's "differs from OpenImmi" assertions were removed; each theme is still tested for completeness and contrast. `news.privacy.test.tsx` network test left unchanged (design Deviation 2). The root `FlagProvider` still loads the default country's flag chunk on every screen (pre-existing, not changed).
- **Changed existing tests (reason):** news.panel and news.country-ui mount `#/news` (the panel moved); cap test replaced by "12 of 12 on News, none on Welcome/Dashboard"; where-count block now "once on News only"; news.settings seeds an explicit choice and asserts no `/api/where` from Settings; ui.shell nav 7 to 8 and a no-news case; ui.guide-shell order Guide, News, Privacy; ui.welcome and ui.dashboard and ui.two-config-mount look for the card.
- **Copy glossary (uk):** «Новини» (nav, page), «Головна» (dashboard), «стартова сторінка» (welcome), «тека».
- **PBT findings:** none. Test-harness fixes only: the fixture config lacks `uk`, so tests set `navigator.language` and add `uk: {}`; a demo session needs a wait for the Dashboard before setting the hash.
- **Surprises:** the Vite dev server has no `/api/news`, so the News screen shows the error state locally.
- **Privacy audit:** no violations. Visual check partial (see docs/visual-check/news-page/news-page.md).
