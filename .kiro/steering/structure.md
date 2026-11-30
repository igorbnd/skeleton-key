---
inclusion: always
---
# Structure

Layout (architecture §8, #[[file:planning/architecture.md]]):
```
.kiro/                 steering, specs, hooks, agents, settings (committed)
planning/              frozen input. Never edit
docs/                  progress.md, kiro-usage-log.md, foundation.md, testing/, submission/
packages/skeleton-key/ THE KIT (@skeleton-key/kit): src/{core,storage,platform,ui,i18n,news}, test/, foundation.denylist.json
apps/openimmi/         src/{main.tsx,config.ts,theme.css,locales/}, public/{_headers,demo-vault/}, worker/, config/, wrangler.jsonc
apps/glovebox/         same shape, no worker
templates/starter/     minimal app for `pnpm create-app`
scripts/               create-app.ts, foundation-stats.ts
```

## Foundation contract (D-13 to D-17)
- **D-13 domain-free kit:** no domain words in `packages/skeleton-key`. A denylist test fails on `passport`, `visa`, `immigration`, `pet`, `rabies`, `vehicle`, `MOT`, `boiler`, etc.
- **D-14 one-way imports:** apps import only `@skeleton-key/kit` public entry points (`core`, `storage`, `ui`, `news`). Enforced by ESLint `no-restricted-imports`.
- **D-15 an app is a config:** `defineApp(config)`, `<SkeletonKeyApp config/>`, `createNewsWorker(sources)`. `main.tsx` under 20 lines.
- **D-16 prove it:** `templates/starter`, `pnpm create-app`, `pnpm foundation:stats`, `docs/foundation.md`.
- **D-17 extractable apps:** everything an app needs lives in `apps/<name>/`. Kit dependency is `workspace:*`.
- Kit entry points live in `src/<module>/index.ts`. Import across modules only through those index files.
- Core modules (`src/core/`): `result`, `schema`, `migrations`, `paths`, `dates`, `recurrence`, `reconcile`, `documents`, `search`, `files`, `ics`, `config`. Public entry: `@skeleton-key/kit/core`. Property tests are named `core-P<n> <module>: <property>`; the design's numbers differ from the requirement tags.
