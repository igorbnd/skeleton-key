# Progress

**Phase:** Spec 1 `skeleton-key-core` in progress. Done: tasks 1 to 8 (paths, dates, recurrence, migrations, schema, with property tests; 96 tests pass at FC_NUM_RUNS=1000). Next: 9 (reconcile), 10 (documents), 11 (search), 12 (files), 13+ (ICS, config, guards).
**Last updated:** 2026-11-30

## Done
- Steering (11 files), hooks (8), MCP config (chrome-devtools, cloudflare-docs), `privacy-auditor` agent in `.kiro/`.
- Scaffold: pnpm workspace, `@skeleton-key/kit`, strict TS, Vitest + fast-check, ESLint with `no-restricted-imports`, `foundation.denylist.json` and guard test. `pnpm test`, `pnpm lint`, `pnpm typecheck` pass.
- Planning pass for spec 1 recorded in `docs/kiro-usage-log.md`.

## Next
- New Spec-agent chat for `skeleton-key-core` (prompt given in the Phase 0 hand-off).

## Blockers
- None. MCP servers may need enabling in Kiro's MCP panel on first use.

## Live URLs
- None yet.
