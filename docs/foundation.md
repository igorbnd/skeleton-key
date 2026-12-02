# Skeleton Key foundation

Skeleton Key (`@skeleton-key/kit`, in `packages/skeleton-key`) is a local-first kit where the user's own folder is the database. An app is a config, a theme, locales and a demo vault. The kit holds everything else. The kit organises records. It gives no legal advice and decides nothing about anyone's eligibility.

To start a new app, follow [Build your own app in 10 minutes](../README.md#build-your-own-app-in-10-minutes) in the README. It uses `pnpm create-app <name>`.

## Where code belongs

Ask: **"Is this generic?"** If yes, it belongs in the kit. If it names a domain (a document type, a vehicle, a visa), it belongs in the app's `config.ts` or locale files.

| Rule | In a few words | Guard |
|---|---|---|
| D-13 | The kit has no domain words. | `packages/skeleton-key/test/foundation.test.ts` reads `foundation.denylist.json` and fails on a hit. |
| D-14 | Imports go one way. Apps use only kit public entry points. The kit never imports an app. Apps never import each other. | ESLint `no-restricted-imports` (`pnpm lint`). |
| D-15 | An app is a config. `main.tsx` stays under 20 lines. | `apps/openimmi/src/main.test.ts` and `templates/starter/src/starter.test.ts` check the line count. |
| D-17 | An app can be extracted. Everything it needs is in `apps/<name>/`, and the kit is `workspace:*`. | The one-way import rule (D-14) keeps it self-contained. The `create-app` test builds a generated app. |

An extracted app still needs the **Shared_Scripts** in the root `scripts/` folder: the demo-vault generator (`scripts/demo-vault/`), `write-headers.ts`, `pwa-options.ts`, `check-deploy.ts` and `check-style-hash.ts`. Copy them with the app, or publish them.

## Public entry points

Import only from these paths. `@skeleton-key/kit` (the package root) re-exports the `core` API.

### `@skeleton-key/kit/core`
Pure TypeScript. No DOM, no I/O. `today` is always a parameter.

- Results: `ok`, `err`.
- Vault file: `parseVault`, `serializeVault`, `migrate`, `LATEST_SCHEMA_VERSION`.
- Paths: `toRelPath`, `inferCategory`.
- Dates: `isValidIsoDate`, `addDays`, `diffDays`, `addMonths`, `compareIso`, `deriveDates`, `statusOf`, `resolveLeadDays`, `sortDates`, `upcoming`, `nextOccurrence`.
- Documents: `reconcile`, `mergeDocuments`, `splitFile`, `documentStatus`, `filterDocuments`.
- Files: `classifyFile`, `sanitizeFileName`, `uniqueName`.
- Calendar export: `toIcs`.
- Config: `validateAppConfig`, `defineApp`, `categoriesFor`, `validateAgainstConfig`.

### `@skeleton-key/kit/storage`
Adapters and the vault session. Errors are values (`Result`), never thrown.

- Adapters: `FsAccessAdapter` (read-write, Chromium), `FileInputAdapter` (read-only, download to save), `MemoryAdapter` (demo and tests).
- Session: `openSession`, `createEmptyVault`, `SESSION_ERROR_CODES`.
- Errors: `STORAGE_ERROR_CODES`, `errorCode`, `mapDomError`, `storageErrorKey`.
- Helpers: `DEFAULT_MAX_FILES`, `MAX_BACKUPS` (10, newest backups kept), `mapLimit`, `subtleSha256`, `toHex`.

### `@skeleton-key/kit/platform`
Browser capabilities. `storage` never imports it. The UI wires the two.

- `detectCapabilities`, `chooseMode`, `persistOnce`.
- Handles and permissions: `createHandleStore`, `DB_NAME`, `createPermissionController`, `permissionReducer`.
- Network proof for the privacy panel: `observeNetwork`, `groupByOrigin`.

### `@skeleton-key/kit/ui`
React shell and theme helpers.

- `SkeletonKeyApp`: the whole app.
- Session and i18n hooks: `SessionProvider`, `useSession`, `I18nProvider`, `useI18n`, `useAnnounce`.
- `Modal`, `FlagIcon`, `FlagProvider`.
- Theme: `DESIGN_TOKEN_NAMES`, `applyTheme`, `isDesignTokenName`, `CONTRAST_MATRIX`, `STATUS_TOKEN_PAIRS`, `contrastRatio`, `matrixFromTokens`, `relativeLuminance`.
- `findBoundaryViolation`, `UI_ERROR_CODES`.

### `@skeleton-key/kit/i18n`
No React. `buildCatalogue`, `interpolate`, `pluralCategory`, `resolveLocale`. Ukrainian plurals use `one`, `few`, `many` and `other`.

### `@skeleton-key/kit/news`
Optional news module. Pure functions, plus one Worker handler.

- `normalise`, `filter`, `merge`, `canonicalUrl`.
- `parseNewsSources`, `parseSnapshot`, `serializeSnapshot`, `resolveNewsCountry`, `toCountryCode`.
- `fetchWatchedPage`, `buildPageUpdatedItem`, `runScheduledRefresh`.
- `createNewsWorker`.

## The three app-level calls

| Call | From | Use |
|---|---|---|
| `defineApp(config)` | `core` | Validates an `AppConfig` and returns it unchanged. Throws one message listing every code and JSON pointer. `validateAppConfig` returns the same errors as a `Result`. |
| `<SkeletonKeyApp config={…} />` | `ui` | Renders the whole UI for the config. |
| `createNewsWorker(sources)` | `news` | Worker handler: hourly refresh into KV, `GET /api/news`, `GET /api/where`. Only for apps with `news` set. |

A typical `main.tsx` calls `defineApp` once and renders `SkeletonKeyApp`.

## AppConfig reference

Codes are returned by `defineApp` (and `validateAppConfig`). "none" means `defineApp` does not check the value.

| Field | Type | Required | Invalid value gives |
|---|---|---|---|
| `id` | `string` | required | none. It must match `vault.app` in the vault file, or opening fails with `WRONG_APP`. |
| `name` | `string` | required | none |
| `locales` | `Record<locale, Record<key, string>>` | required | none, except `tagline` keys missing from a locale: `INVALID_CONFIG` |
| `memberTypes` | `MemberTypeConfig[]` (`id`, `label`, `plural`, `icon`, `fields`) | required | `DUPLICATE_ID` |
| `categories` | `CategoryDef[]` (`id`, `label`, `folderAliases`, `uploadFolder?`, `icon`, `memberTypes?`) | required | `DUPLICATE_ID`, `UNKNOWN_MEMBER_TYPE` |
| `dateKinds` | `DateKindConfig[]` (`id`, `label`, `defaultLeadDays`, `recurringByDefault?`, `memberTypes?`, `officialNote?`, `officialLink?`, `officialStaleNote?`, `followUp?`) | required | `DUPLICATE_ID`, `UNKNOWN_MEMBER_TYPE`, `INVALID_CONFIG` (lead days not a non-negative integer, `officialLink` not `https://`, `followUp.afterMonths` below 1) |
| `documentFields` | `FieldDef[]` (`id`, `label`, `kind`, `options?`) | required (may be empty) | none |
| `dataDir` | `` `_${string}` `` | required | `INVALID_DATA_DIR` (must match `^_[a-z0-9-]+$`) |
| `news` | `{ defaultCountry, sources } \| null` | required | `INVALID_CONFIG` (`defaultCountry` is not two capital letters) |
| `folderTemplates` | `FolderTemplate[]` (`id`, `label`, `folders`, `disclaimer?`, `officialLink?`) | required | `DUPLICATE_ID`, `UNKNOWN_CATEGORY` (a folder infers no defined category), `INVALID_CONFIG` (`officialLink` not `https://`) |
| `theme` | `Record<string, string>` | required | none. Keep it `{}` and put colours in `theme.css`. |
| `demoVault` | `string` (path under `public/`) | required | none |
| `tagline` | `MessageKey` | optional | `INVALID_CONFIG` (empty, or missing from a locale) |
| `repositoryUrl` | `string` (https URL) | optional | `INVALID_CONFIG` at `/repositoryUrl` (not https, no host, credentials, whitespace) |

The kit ships a Guide screen at `#/guide` ("How your folder works"). It reads `dataDir`, `categories`, `folderTemplates` and `repositoryUrl` from the config, and an app can override its sample text (`ui.guide.example.*`) through its locale file, because app strings merge over the kit's.

`validateAgainstConfig(vault, config)` checks a loaded vault against the config. It returns warnings (`UNKNOWN_CATEGORY`, `UNKNOWN_DATE_KIND`, `UNKNOWN_MEMBER_TYPE`, `CATEGORY_NOT_ALLOWED_FOR_MEMBER`) and never rejects the vault.

## Extension points

| Point | Where | Notes |
|---|---|---|
| Member types | `config.memberTypes` | Each has its own `fields`. |
| Categories | `config.categories` | `folderAliases` drive folder inference. `memberTypes` limits where a category is offered. `uploadFolder` is where added files go. |
| Date kinds | `config.dateKinds` | Lead days, recurrence by default, optional official note and link. Notes are short quotes with a link. They never compute a deadline. |
| Document fields | `config.documentFields` | Extra fields on a document. |
| Folder templates | `config.folderTemplates` | The recommended folder skeleton. Every folder must infer a category. |
| Theme tokens | `apps/<name>/src/theme.css` | Override design tokens only, in light, `prefers-color-scheme: dark` and `[data-theme]` blocks. Check pairs with `matrixFromTokens` and `contrastRatio`. |
| Locales | `apps/<name>/src/locales/{en,uk}.json` | App strings merged over the kit's. Same keys in every locale. |
| Demo vault | `apps/<name>/public/demo-vault/` | Generated from a template by the Shared_Scripts, or hand-written. Mark every file as a specimen. |
| News sources | `config.news` and `config/news-sources.json` | `null` turns news off. |
| Worker | `apps/<name>/worker/index.ts` | `export default createNewsWorker(sources)`. Apps without news have no Worker and no `main` in `wrangler.jsonc`. |

## Rules that stay fixed

- No file, file name, path or date leaves the browser. The CSP keeps `connect-src 'self'`.
- The kit has no delete, rename or overwrite for user files. Adding a file is create-only.
- Official text appears only as a short quote with a link and "check the official guidance".
