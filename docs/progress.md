# Progress

**Phase:** Spec 2 `vault-storage`, tasks 1-9 done (session checkpoint passed). Spec 1 `skeleton-key-core` complete. 384 tests green at 1000 runs; lint and typecheck clean.
**Last updated:** 2026-11-30

## Done
- Steering (11 files), hooks (8), MCP config (chrome-devtools, cloudflare-docs), `privacy-auditor` agent in `.kiro/`.
- Scaffold: pnpm workspace, `@skeleton-key/kit`, strict TS, Vitest + fast-check, ESLint with `no-restricted-imports`, `foundation.denylist.json` and guard test. `pnpm test`, `pnpm lint`, `pnpm typecheck` pass.
- Planning pass for spec 1 recorded in `docs/kiro-usage-log.md`.

## Spec 2 `vault-storage`
- Tasks 1 to 6 done: scaffolding and guards, scan and backup-name helpers, MemoryStore, DirectAdapter, MemoryAdapter, FakeDirectoryHandle, FsAccessAdapter, FileInputAdapter, conformance harness, properties P28, P32, P39.
- Task 7 (checkpoint: adapters) done: full suite, lint, typecheck pass.
- 8.1 done: `openSession`, `reload`, `createEmptyVault` in `src/storage/session/`. Core `parseVault` already runs `migrate`, so no extra call. Added `dataDir` to `VaultAdapter` so the config check works.
- 8.2 done: `save`, `resolveConflict`, `preserveLastSaved`, `close` in `session.ts` (FIFO queue, `pendingVault` on `CONFLICT`, `SESSION_CLOSED`). Tests in `test/storage.session-save.test.ts`.
- Tasks 8.3 to 8.11 done: `addDocuments`, session unit tests, properties P29, P30, P31, P34, P40.
- Task 9 (checkpoint: session) done: 384 tests at `FC_NUM_RUNS=1000`, lint and typecheck pass.
- Task 10 done (platform module, P33). 11.1 done.
- 11.2 done: dev-only playground in `packages/skeleton-key/playground/` (`pnpm --filter @skeleton-key/kit playground`). `vite` added as kit devDependency (already in the tree through vitest). `files: ["src"]` added, no `build` script. Guard tests in `test/foundation.test.ts`. 451 tests, lint, typecheck pass.
- Task 12 (checkpoint: spec complete) done: 451 tests in 51 files pass at `FC_NUM_RUNS=1000`; lint and typecheck clean; storage-P28 to P34, P39, P40 all present and passing.
- Next: 13 (wrap-up: full verification log, privacy-auditor, steering, push).

## Next
- New Spec-agent chat for `vault-storage`. The planning pass is in `docs/kiro-usage-log.md`.

## Blockers
- None. MCP servers may need enabling in Kiro's MCP panel on first use.

## Live URLs
- None yet.
