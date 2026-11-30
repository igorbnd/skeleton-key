---
inclusion: always
---
# Foundation rules

Before adding anything to an app, ask: **"Is this generic?"** If yes, it belongs in the kit.

- **D-13 (no domain words in the kit):** `packages/skeleton-key` never contains domain vocabulary. `foundation.test.ts` checks `foundation.denylist.json`. Domain words appear only in `apps/*/src/config.ts` and locale files.
- **D-14 (one-way imports, ESLint-enforced):** apps import only from `@skeleton-key/kit` public entry points. The kit never imports from apps. Apps never import each other.
- **D-15 (an app is a config):** an app is `main.tsx` (under 20 lines), an `AppConfig`, a theme, locales and a demo vault. If an app needs new code, that code is a kit feature driven by config.
- Labels, member types, categories, date kinds, folder names and data directory come from `AppConfig`. The kit never hard-codes an app's name or `_openimmi`.
- Glovebox adds no kit code. If it needs something, extend the kit generically.
