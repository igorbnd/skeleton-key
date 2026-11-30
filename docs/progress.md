# Progress

**Phase:** Spec 1 `skeleton-key-core` complete (157 tests, all green at 1000 runs). Next: Spec 2 `vault-storage` (new Spec-agent chat).
**Last updated:** 2026-11-30

## Done
- Steering (11 files), hooks (8), MCP config (chrome-devtools, cloudflare-docs), `privacy-auditor` agent in `.kiro/`.
- Scaffold: pnpm workspace, `@skeleton-key/kit`, strict TS, Vitest + fast-check, ESLint with `no-restricted-imports`, `foundation.denylist.json` and guard test. `pnpm test`, `pnpm lint`, `pnpm typecheck` pass.
- Planning pass for spec 1 recorded in `docs/kiro-usage-log.md`.

## Spec 2 `vault-storage`
- Task 1.1 done: `src/storage/{index,errors,types,hash,pool}.ts`, stub `src/platform/index.ts`, `./storage` and `./platform` exports, `fake-indexeddb` dev dependency, unit tests in `test/storage.errors.test.ts`.
- Next: 1.2 shared test support.
## Next
- New Spec-agent chat for `vault-storage`. The planning pass is in `docs/kiro-usage-log.md`.

## Blockers
- None. MCP servers may need enabling in Kiro's MCP panel on first use.

## Live URLs
- None yet.
