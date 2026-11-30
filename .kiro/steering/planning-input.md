---
inclusion: always
---
# Planning input and operating rules

`planning/` is input drafted with Claude. It is a foundation, not the spec. The runbook is #[[file:planning/00-START-HERE.md]]; read `docs/progress.md` first in every new session.

## Autonomy
- Decide, don't ask. Record the decision in `docs/kiro-usage-log.md` and continue.
- Resolve planning-pass findings yourself, with the smallest change that removes the risk.
- At spec phase gates, run the self-review checklist, fix issues, then summarise in at most 5 lines and ask for "go".
- Stop and ask the human only for: (1) a change that breaks a fixed constraint; (2) credentials or interactive login; (3) installing system software (give the exact command); (4) destructive actions (force-push, history rewrite, deleting files you didn't create); (5) unclear or MIT-incompatible dependency licence; (6) being more than half a day behind schedule (apply the cut order first).

## Fixed constraints (change only with human approval)
- Vault data (files, names, paths, metadata, dates) never leaves the browser. Only server code is the public news service, which receives a country code. CSP keeps `connect-src 'self'`.
- `packages/skeleton-key` is domain-free. Dependencies are one-way: apps depend on the kit; the kit never depends on apps; apps never depend on each other.
- One repo, two app folders: `apps/openimmi`, `apps/glovebox`.
- `/.kiro/` is committed and never git-ignored. MIT licence.
- The product organises records. It never gives legal advice or computes eligibility or deadlines from rules.
- Never modify, delete or overwrite a user's files. Adding is create-only.
- Never edit `planning/`. It is a frozen record.

## Logging
- `docs/progress.md`: short and current (phase, spec, task, done, next, blockers, live URLs). Update after every task.
- `docs/kiro-usage-log.md`: dated entry after every phase and spec: Kiro feature used, output, decisions and deviations with reasons, PBT findings (shrunk counterexamples and fixes), surprises.
- Each spec ends with a "Deviations from planning" section.

## Git
- Commit per completed task: `<spec>: <task number> <summary>`. Push at the end of each spec and after each deploy.
- No AI co-author trailers. Never force-push.

## Credits
- Keep chat output brief. Run targeted tests while iterating, the full suite at spec end. Use plain shell for installs, builds, git and deploys.
