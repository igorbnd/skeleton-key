# Design Document

## Overview

This spec proves Skeleton Key is a template, not just OpenImmi's codebase. It builds Glovebox (a second, visibly different app) and a starter/generator so a third app is a ten-minute exercise, and it measures and documents the kit-versus-app split.

Six pieces, in dependency order:
1. **Shared app tooling** moved from `apps/openimmi/scripts` to root `scripts/demo-vault/`, `scripts/write-headers.ts`, `scripts/pwa-options.ts`, `scripts/check-deploy.ts`, generic over `AppConfig`.
2. **Kit flag-loading fix** (Requirement 7): `FlagProvider` with `codes: []` must load no flag code, so Glovebox's bundle carries no flag chunk.
3. **Glovebox app** (`apps/glovebox`): config, locales, theme (already present), demo vault, headers, wrangler, deploy.
4. **`templates/starter`** and **`pnpm create-app <name>`**.
5. **`pnpm foundation:stats`** and **`docs/foundation.md`**.
6. **Root `README.md`** rewrite.

## Architecture

```
scripts/                              (NEW — generic, outside the kit, outside D-13 scan)
├─ demo-vault/
│   ├─ types.ts          DemoTemplate, DemoFileSpec, DemoDocumentSpec, DemoDateSpec (member type widened to string)
│   ├─ generate.ts       generateDemoVault({config, template, deps}) — moved from generate-demo-vault.ts, config.dataDir instead of '_openimmi'
│   ├─ write-demo-vault.ts   runCli, parseArgs, checkLock, lockedEncoder, recordingEncoder, heifEncEncoder (unchanged logic, parameterised deps)
│   └─ png.ts            glyph/PNG renderer (moved, unchanged)
├─ write-headers.ts      buildHeaders(appDir) — generic version of apps/openimmi/scripts/write-headers.ts
├─ pwa-options.ts        makePwaOptions({name, shortName, themeColor, backgroundColor}) — generic version of apps/openimmi's
├─ check-deploy.ts       checkDeploy(deps) — generic version of check-wrangler-login.ts (KV check conditional on binding presence)
├─ foundation-stats.ts   NEW — pnpm foundation:stats
├─ create-app.ts         NEW — pnpm create-app <name>
└─ check-style-hash.ts   UNCHANGED (already generic, already at root)

apps/openimmi/scripts/   thin wrappers only after the move:
├─ demo-template.ts      (unchanged: OpenImmi's own DemoTemplate data)
├─ write-demo-vault.ts   (thin: calls ../../scripts/demo-vault with config=openImmiConfig, template=demoTemplate)
├─ write-headers.ts      (thin: calls ../../scripts/write-headers with this app's dir)
├─ pwa-options.ts        (thin: makePwaOptions({name:'OpenImmi', ...}))
└─ check-wrangler-login.ts (thin: calls ../../scripts/check-deploy)

apps/glovebox/            NEW package, same shape as openimmi minus worker/config/news-sources.json:
├─ package.json, tsconfig.json, vite.config.ts, index.html
├─ src/{main.tsx, config.ts, theme.css (exists), locales/{en,uk}.json, vite-env.d.ts}
├─ scripts/{demo-template.ts, write-demo-vault.ts, write-headers.ts, pwa-options.ts, check-wrangler-login.ts, generate-icons.ts}
├─ public/{icons/, _headers (generated)}
└─ wrangler.jsonc          assets-only, no main, no ASSETS binding, no KV, no cron

templates/starter/        NEW workspace package:
├─ package.json (name "starter"), tsconfig.json, vite.config.ts, index.html
├─ src/{main.tsx, config.ts, theme.css, locales/{en,uk}.json, demo-vault.ts (hand-written, static)}
└─ public/_headers (generated)

docs/foundation.md        NEW
```

### Why shared tooling lives in root `scripts/`, not the kit

The generator (`generateDemoVault`, PNG/PDF/HEIC rendering, lock-file logic) is about 650 lines of generic code. It cannot live in `packages/skeleton-key` because: (a) it needs Node fs/child_process (`heif-enc`), which core/storage/ui forbid; (b) D-13's denylist scan only exempts `test/fixtures/`, and a demo generator produces no domain words itself but importing `AppConfig`/`DemoTemplate` types from apps would invert D-14. Root `scripts/` is outside both the kit's package boundary and the D-13/D-14 guards (confirmed: `foundation.test.ts` walks only `pkgRoot = packages/skeleton-key`), so it is the one place generic-but-Node-dependent app tooling can sit without being "in the kit" or "in an app". This matches architecture §8, which already lists `scripts/create-app.ts` and `scripts/foundation-stats.ts` at the root.

## Components and Interfaces

### 1. `scripts/demo-vault/types.ts` (moved, widened)

```ts
export interface DemoTemplate {
  members: { id: string; type: string; displayName: string; color: string; fields: Record<string, string> }[]; // type: string (was 'person' | 'pet')
  documents: DemoDocumentSpec[];
  dates: DemoDateSpec[];
  unlinkedFiles: DemoFileSpec[];
}
```
`DemoFileSpec`, `DemoDocumentSpec`, `DemoDateSpec`, `MAX_DEMO_FILE_BYTES` move unchanged.

### 2. `scripts/demo-vault/generate.ts`

```ts
export async function generateDemoVault(
  today: IsoDate,
  template: DemoTemplate,
  config: AppConfig,       // already a parameter; only the hard-coded TEMPLATE_ID / vault.name literal and the write-demo-vault's '_openimmi' literal change
  deps: GeneratorDeps,
): Promise<Result<GenerateResult, GeneratorError>>
```
Behaviour identical to today's `generate-demo-vault.ts`. Two literal fixes:
- `vault.name` and `template` id come from `config` (`vault: { id: 'demo-vault', name: config.name, createdAt: FIXED_CREATED_AT, template: config.folderTemplates[0]?.id ?? 'default' }`) instead of the hard-coded `'Demo household'` / `'uk-ukraine-schemes'`.
- `validateTemplate(template, config)` already takes `config`, so member-type and category/date-kind validation already generalises; only the type signature of `DemoTemplate.members[].type` needs widening to `string` (Requirement 4.4).

### 3. `scripts/demo-vault/write-demo-vault.ts`

```ts
export interface WriteDemoVaultOptions {
  argv: readonly string[];
  today: IsoDate;
  outDir: string;           // public/demo-vault, absolute
  io: CliIo;
  encoder: GeneratorDeps;
  config: AppConfig;        // NEW parameter — was implicit openImmiConfig import
  template: DemoTemplate;
}
export async function runCli(o: WriteDemoVaultOptions): Promise<number>
```
Every other line is unchanged except:
- `join(o.outDir, '_openimmi', 'vault.json')` → `join(o.outDir, o.config.dataDir, 'vault.json')` (Requirement 4.3).
- `const vaultEntry = { path: \`${o.config.dataDir}/vault.json\` }` (already parametric in the design, just removing the literal default).
- `generateDemoVault(o.today, o.template, o.config, encoder)` instead of a module-level `openImmiConfig` import.

Each app's thin wrapper (`apps/openimmi/scripts/write-demo-vault.ts`, `apps/glovebox/scripts/write-demo-vault.ts`) is:
```ts
import { runCli, heifEncEncoder, localIsoDate } from '../../../scripts/demo-vault/write-demo-vault';
import { openImmiConfig } from '../src/config';   // or gloveboxConfig
import { demoTemplate } from './demo-template';
// isMain block identical in shape, outDir = this app's public/demo-vault
```
OpenImmi's wrapper keeps `heifEncEncoder`; Glovebox's wrapper never imports it (no HEIC, Requirement 5.7) — it only ever runs `--regenerate-media` with `lockedEncoder`/an encoder that returns PNG/PDF/EML bytes unchanged (no HEIC branch is reached because the Glovebox `DemoTemplate` declares no `'heic'` file kind).

### 4. `scripts/write-headers.ts` (generalised)

```ts
export function buildHeaders(styleHash: string = STYLE_HASH): string   // unchanged body
export async function writeHeadersFile(appDir: string): Promise<void> // NEW: writes appDir/public/_headers
```
`apps/<app>/scripts/write-headers.ts` keeps its own `isMain` block calling `writeHeadersFile(join(dirname(thisFile), '..'))`.

### 5. `scripts/pwa-options.ts` (generalised)

```ts
export interface PwaOptionsInput {
  name: string;
  shortName: string;
  themeColor: string;
  backgroundColor: string;
  demoVaultPath?: string;   // default '/demo-vault/'
}
export function makePwaOptions(input: PwaOptionsInput): Partial<VitePWAOptions>
```
Body is the current `pwaOptions` object with `name`/`short_name`/`theme_color`/`background_color` taken from `input`, matchers (`demoVaultMatcher`, `decoderMatcher`, `apiMatcher`) unchanged and still exported as named functions so an app's own `pwa-options.test.ts` can test matching behaviour directly. OpenImmi's `vite.config.ts` becomes `makePwaOptions({ name: 'OpenImmi', shortName: 'OpenImmi', themeColor: THEME_COLOR, backgroundColor: BACKGROUND_COLOR })`; Glovebox calls it with its own values and no decoder route is reachable (Glovebox never requests a `.mjs` decoder, so the matcher is simply unused, not removed — Requirement 4.1 keeps one generic implementation).

### 6. `scripts/check-deploy.ts` (generalised)

```ts
export const KV_PLACEHOLDER = 'REPLACE_WITH_KV_NAMESPACE_ID';
export type GuardCode = 'WRANGLER_NOT_LOGGED_IN' | 'KV_NAMESPACE_MISSING';
export function newsNamespaceId(configText: string): string | null   // unchanged
export function checkDeploy(deps: GuardDeps): GuardCode | null {
  const who = deps.runWrangler(['whoami']);
  if (!loggedIn(who)) return 'WRANGLER_NOT_LOGGED_IN';
  const id = newsNamespaceId(deps.readConfig());
  const declaresKv = /"kv_namespaces"\s*:/.test(deps.readConfig());   // Requirement 4.7/4.8
  if (declaresKv && (id === null || id === '' || id === KV_PLACEHOLDER)) return 'KV_NAMESPACE_MISSING';
  return null;
}
```
Only change from today's `check-wrangler-login.ts`: the `KV_NAMESPACE_MISSING` check is skipped entirely when `wrangler.jsonc` declares no `kv_namespaces` key (Glovebox and the starter), rather than always running and always failing. `newsNamespaceId` returning `null` already distinguishes "no NEWS binding" from "binding present but placeholder"; the new `declaresKv` guard makes "no binding" a pass rather than a `KV_NAMESPACE_MISSING`. Apps' `scripts/check-wrangler-login.ts` wrappers keep their own `isMain` block pointing `readConfig`/`cwd` at their own `wrangler.jsonc`.

### 7. Kit fix: lazy flag loading (Requirement 7)

Current `flag-icon.ts` does `import * as flagModule from 'country-flag-icons/react/3x2'` at module scope, so every app bundles the whole namespace (1,069 named exports) even when `codes` is always `[]`. The package's `exports` map (confirmed) exposes one entry per country under `./react/3x2/<CODE>`, so per-country dynamic import is possible, but 1,069 separate `import()` calls is worse than one lazy namespace chunk. Simplest correct fix that satisfies Requirement 7.1–7.3 without changing the public API shape:

```ts
// flag-icon.ts
export type FlagComponent = ComponentType<SVGAttributes<SVGElement>>;
const CODE_PATTERN = /^[A-Z]{2}$/;
let namespacePromise: Promise<Readonly<Record<string, FlagComponent | undefined>>> | null = null;
function loadNamespace(): Promise<Readonly<Record<string, FlagComponent | undefined>>> {
  namespacePromise ??= import('country-flag-icons/react/3x2').then(
    (m) => m as unknown as Readonly<Record<string, FlagComponent | undefined>>,
  );
  return namespacePromise;
}
/** Pure projection kept for ui-P65: given an already-loaded namespace, pick out the requested codes. */
export function projectFlags(
  all: Readonly<Record<string, FlagComponent | undefined>>,
  codes: readonly string[],
): Readonly<Record<string, FlagComponent>> { /* body unchanged from today's flagsForCountries */ }
/** Async: resolves to {} synchronously (no import) when codes is empty. */
export async function flagsForCountries(
  codes: readonly string[],
): Promise<Readonly<Record<string, FlagComponent>>> {
  if (codes.length === 0) return {};
  return projectFlags(await loadNamespace(), codes);
}
```

`FlagProvider` (flag-icon-view.tsx) becomes async-aware with a loading state that renders children immediately with an empty flag map (fallback glyph) and swaps in the real map once resolved:

```tsx
export function FlagProvider({ codes, children }: FlagProviderProps): ReactNode {
  const [flags, setFlags] = useState<Readonly<Record<string, FlagComponent>>>(EMPTY);
  useEffect(() => {
    if (codes.length === 0) { setFlags(EMPTY); return; }
    let live = true;
    void flagsForCountries(codes).then((f) => { if (live) setFlags(f); });
    return () => { live = false; };
  }, [codes.join(',')]);  // codes is a short, stable array from config
  return <FlagContext.Provider value={flags}>{children}</FlagContext.Provider>;
}
```
Vite's static analysis of `import('country-flag-icons/react/3x2')` (a literal string, no interpolation) still produces exactly one separate chunk, so `codes.length === 0` (Glovebox, `news: null`) never triggers the dynamic import at all and the chunk is never fetched — it is still built into `dist/assets/` (unused chunks are not pruned by Vite, but they are never requested at runtime, which is what Requirement 7.1 asks for: "loads no flag module", i.e. no network/eval cost, not "absent from disk"). This is verified at build time by inspecting `dist` for the chunk existing but the Glovebox entry HTML/JS never referencing it eagerly, and at runtime by the `ui-P63`/`ui-P64` tests asserting no fetch.

`flagsForCountries` changes from sync to async — a breaking change to its existing call sites and the two property tests (`ui.flag-resolver.property.test.ts`, 100% sync today). Rather than break those tests' semantics (they assert pure projection, order-independence, no network), the design keeps `projectFlags` as the exported pure/sync function the properties target, and treats `flagsForCountries` as the new async convenience wrapper. The property tests move from testing `flagsForCountries` to testing `projectFlags` directly (same assertions, no behaviour change, and they no longer need to be `async`).

## Data Models

### Glovebox `AppConfig` (`apps/glovebox/src/config.ts`)

```ts
export const gloveboxConfig: AppConfig = defineApp({
  id: 'glovebox',
  name: 'Glovebox',
  dataDir: '_glovebox',
  news: null,
  memberTypes: [
    { id: 'vehicle', label: 'c.vehicle', plural: 'c.vehicle.plural', icon: 'car',
      fields: [
        { id: 'registration', label: 'c.field.registration', kind: 'text' },
        { id: 'make', label: 'c.field.make', kind: 'text' },
        { id: 'model', label: 'c.field.model', kind: 'text' },
      ] },
    { id: 'property', label: 'c.property', plural: 'c.property.plural', icon: 'home',
      fields: [{ id: 'addressLabel', label: 'c.field.addressLabel', kind: 'text' }] },
  ],
  categories: [
    { id: 'mot', label: 'c.mot', icon: 'clipboard-check', folderAliases: ['01 MOT'], memberTypes: ['vehicle'] },
    { id: 'insurance', label: 'c.insurance', icon: 'shield', folderAliases: ['02 Insurance'] },                  // both member types
    { id: 'road-tax', label: 'c.roadTax', icon: 'receipt', folderAliases: ['03 Road tax'], memberTypes: ['vehicle'] },
    { id: 'servicing', label: 'c.servicing', icon: 'wrench', folderAliases: ['04 Servicing'], memberTypes: ['vehicle'] },
    { id: 'warranty', label: 'c.warranty', icon: 'file-text', folderAliases: ['05 Warranties'] },
    { id: 'boiler-gas', label: 'c.boilerGas', icon: 'flame', folderAliases: ['06 Boiler & gas safety'], memberTypes: ['property'] },
    { id: 'tenancy-mortgage', label: 'c.tenancyMortgage', icon: 'key', folderAliases: ['07 Tenancy & mortgage'], memberTypes: ['property'] },
  ],
  dateKinds: [
    { id: 'mot-due', label: 'c.dateKind.motDue', defaultLeadDays: 30, recurringByDefault: true, memberTypes: ['vehicle'] },
    { id: 'insurance-renewal', label: 'c.dateKind.insuranceRenewal', defaultLeadDays: 21, recurringByDefault: true },
    { id: 'road-tax-due', label: 'c.dateKind.roadTaxDue', defaultLeadDays: 21, recurringByDefault: true, memberTypes: ['vehicle'] },
    { id: 'service-due', label: 'c.dateKind.serviceDue', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['vehicle'] },
    { id: 'warranty-end', label: 'c.dateKind.warrantyEnd', defaultLeadDays: 30, recurringByDefault: true },
    { id: 'boiler-service-due', label: 'c.dateKind.boilerServiceDue', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['property'] },
  ],
  documentFields: [],
  folderTemplates: [
    { id: 'car-and-home', label: 'c.template.carAndHome',
      folders: ['01 MOT', '02 Insurance', '03 Road tax', '04 Servicing', '05 Warranties', '06 Boiler & gas safety', '07 Tenancy & mortgage'] },
  ],
  theme: {},
  demoVault: 'demo-vault/manifest.json',
  locales: { en, uk },
});
```
No `officialNote`, `officialLink`, `officialStaleNote` or `followUp` anywhere (Requirement 1.7, `boundaries.md`). No `tagline`. `main.tsx`, `locales/{en,uk}.json` follow the OpenImmi shape exactly (`defineApp` already validates placeholder/plural/id consistency).

### Starter `AppConfig` (`templates/starter/src/config.ts`)

One member type (`item`, field: none beyond the base), two categories (`general`, `other`), one date kind (`reminder`), one folder template, `news: null`, `theme: {}`.

### Shared app tooling data: `DemoTemplate` (unchanged shape, widened `type: string`)

No change to `DemoFileSpec | DemoDocumentSpec | DemoDateSpec`.

### `create-app` rewrite map

```ts
interface RewriteSpec { id: string; name: string; dataDir: `_${string}`; packageName: string; wranglerName: string }
function rewritesFor(name: string): RewriteSpec {
  return { id: name, name: titleCase(name), dataDir: `_${name.replace(/-/g, '_')}` as `_${string}`, packageName: name, wranglerName: name };
}
```
Files rewritten by string replacement of literal tokens (`__APP_ID__`, `__APP_NAME__`, `__DATA_DIR__`, `__PACKAGE_NAME__`, `__WRANGLER_NAME__`) that `templates/starter` contains verbatim in `package.json` (`name`), `wrangler.jsonc` (`name`), `src/config.ts` (`id`, `name`, `dataDir`), `index.html` (`<title>`), and `scripts/pwa-options.ts` call (`name`, `shortName`). Placeholder tokens avoid parsing JSON/TS to rewrite — a plain text substitution over a known, committed template is simpler and auditable, and keeps `create-app.ts` free of a TS/JSON AST dependency.

```ts
// scripts/create-app.ts
export type CreateAppCode = 'INVALID_APP_NAME' | 'APP_EXISTS' | 'TEMPLATE_MISSING' | 'COPY_FAILED';
const NAME_PATTERN = /^[a-z][a-z0-9-]{1,30}$/;
export function createApp(name: string, deps: { exists; copyDir; removeDir; readTemplateFiles; writeFile }): Result<void, CreateAppCode>
```
Algorithm:
1. Validate `name` against `NAME_PATTERN` → `INVALID_APP_NAME`.
2. `deps.exists('apps/' + name)` → `APP_EXISTS`.
3. `deps.exists('templates/starter')` → `TEMPLATE_MISSING`.
4. Copy the whole `templates/starter` tree to `apps/<name>` (excluding `node_modules`, `dist`), substituting the five placeholder tokens in every text file as it is copied.
5. On any copy error, remove only `apps/<name>` (never touch anything else) and return `COPY_FAILED`.
6. Print the two codes/next-commands lines (Requirement 9.10), no file contents.

## Error Handling

All new/changed error codes are UPPER_SNAKE_CASE strings returned as `Result` values, consistent with the kit convention (steering `tech.md`), never thrown except for genuine programmer bugs (template literal assertions already in `demo-template.ts`'s `rel()`).

| Code | Raised by | Meaning |
|---|---|---|
| `INVALID_TEMPLATE` (existing, pointer widened) | `generateDemoVault` | A `DemoTemplate` member/category/date-kind id is not in the supplied `AppConfig` — now reachable for any member type string, not just `person`/`pet`. |
| `MEDIA_LOCK_MISSING` / `MEDIA_LOCK_STALE` (existing) | `write-demo-vault` CLI | unchanged; Glovebox never needs `--regenerate-media` for HEIC, but still uses the lock for its PDF/PNG/EML media (Requirement 5.8). |
| `WRANGLER_NOT_LOGGED_IN` (existing) | `checkDeploy` | unchanged. |
| `KV_NAMESPACE_MISSING` (existing, now conditional) | `checkDeploy` | only raised when `wrangler.jsonc` declares `kv_namespaces`. |
| `INVALID_APP_NAME` | `createApp` | name fails `NAME_PATTERN`. |
| `APP_EXISTS` | `createApp` | `apps/<name>` already exists. |
| `TEMPLATE_MISSING` | `createApp` | `templates/starter` missing/unreadable. |
| `COPY_FAILED` | `createApp` | a copy step threw; only the created folder is removed, no path printed. |
| `KIT_NOT_FOUND` | `foundationStats` | `packages/skeleton-key/src` missing. |
| `READ_FAILED` | `foundationStats` | a counted file could not be read; no path printed. |
| `DOC_EXPORT_MISSING` / `DOC_FIELD_MISSING` | `docs/foundation.md` tests | a pinned public export / AppConfig field name is not mentioned in the doc. |
| `FLAG_LOAD_FAILED` | `FlagProvider` | the dynamic `import()` of the flag chunk rejected (offline cache miss, corrupted build); country name renders as plain text instead. |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Demo-vault generator correctness (app-P61, Glovebox instance)

For any `today` from 2024 to 2030 and any day-shift `n` in [-400, 400] applied to the Glovebox demo template's offsets, `generateDemoVault(today, gloveboxDemoTemplate, gloveboxConfig, deps)` succeeds, the produced `vaultText` round-trips through `parseVault` with zero `validateAgainstConfig` warnings, the generated vault's derived date statuses include overdue, due-soon, upcoming and done, and shifting `today` by a further `d` days shifts every generated ISO date field by exactly `d` days (shift-equivariance), identically to the existing OpenImmi app-P61.

**Validates: Requirements 5.3**
Test file: `apps/glovebox/scripts/generate-demo-vault.property.test.ts` (mirrors `apps/openimmi/scripts/generate-demo-vault.property.test.ts`, numRuns capped at `min(FC_NUM_RUNS, 200)` for the same reason — each run renders media twice).

### Property 2: Manifest/disk agreement (app-P61, manifest/file agreement — shared assertion, both apps)

For any generated demo vault (either app), every path in `manifest.json` exists in the written file set and every written file (including `<dataDir>/vault.json`) appears exactly once in `manifest.json`.

**Validates: Requirements 5.6**
Test file: same property test file as Property 1 (one `fc.assert` call covers both the round-trip and the manifest-agreement assertions, as in the existing OpenImmi test).

### Property 3: `create-app` rewrite is idempotent in effect and produces a valid config (app-P66)

For any valid app name (matching `^[a-z][a-z0-9-]{1,30}$`), running `createApp(name)` into two separate empty `apps/` trees produces byte-identical output trees, and the generated `dataDir` equals `_<name>` with hyphens kept, and the generated config passes `defineApp` without throwing.

**Validates: Requirements 9.8, 9.9**
Test file: `scripts/create-app.property.test.ts`. Arbitrary: `fc.stringMatching(/^[a-z][a-z0-9-]{1,30}$/)` (fast-check's regex-constrained string generator) restricted to names not already present under a temporary `apps/` fixture directory created per run; the test runs `createApp` into two sibling temp roots and diffs the trees byte-for-byte, then imports the generated `src/config.ts` via `tsx`'s programmatic API or re-implements the rewrite's `dataDir` computation and feeds it through the kit's `validateAppConfig` directly on the in-memory rewritten config object (no need to spawn a full build for the property — Requirement 9.12's heavier build/typecheck check is a separate, non-property integration test per the design's test-type guidance, since spawning `pnpm build` 100+ times is the classic "high-cost operation, use integration test" case).

### Property 4: Line counter is order- and line-ending-independent (app-P67)

For any list of (path, content) pairs, `countNonBlankLines` applied to the set of files returns a value equal to the sum of counting each file independently, regardless of the order the files are supplied in, and is unaffected by whether a file uses `\n` or `\r\n` line endings for otherwise-identical content.

**Validates: Requirements 10.4**
Test file: `scripts/foundation-stats.property.test.ts`. Arbitrary: `fc.array(fc.tuple(fc.string(), fc.array(fc.string())), { maxLength: 20 })` generating lines per file (a blank-vs-non-blank line is any generated string trimmed to empty or not); the property builds a temp fixture directory, counts it once in generated order and once in a shuffled order (`fc.shuffledSubarray` over the same files is unnecessary — a direct `[...files].reverse()` plus one random permutation via `fc.shuffle` on the file list order suffices) and asserts equal totals; a second assertion writes the same content with `\n` then with `\r\n` and asserts equal counts.

### Property 5: Flag projection is pure and order-independent (ui-P65, revised scope — projectFlags)

For any list of raw country-code-like strings and any already-loaded flag namespace, `projectFlags(namespace, codes)` returns exactly the recognised codes once each (case-insensitive, trimmed), regardless of input order or duplicates, and never throws.

**Validates: Requirements 7.3**
Test file: `packages/skeleton-key/test/ui.flag-resolver.property.test.ts` (existing file, retargeted from the now-async `flagsForCountries` to the newly-exported synchronous `projectFlags`; same arbitraries `RECOGNISED`/`UNRECOGNISED`/`mutateCase`, now called without `await`).

### Property 6: FlagIcon renders without throwing and causes no network access (ui-P64, revised — FlagIcon still makes no network call)

For any string passed as `code` (recognised, unrecognised, empty, malformed, including when the surrounding `FlagProvider`'s flag chunk has not yet resolved), `FlagIcon` renders without throwing and triggers no `fetch`, `XMLHttpRequest` or image-tag creation.

**Validates: Requirements 7.4**
Test file: `packages/skeleton-key/test/flag-icon.network.test.tsx` (existing file; the dynamic `import()` the loader issues is a module-graph resolution already satisfied by the bundler/test runner's module cache, not a `fetch`, so the existing network-spy assertions are unaffected and the test needs no change in intent — only the `FlagProvider` mount may need one `await act(...)` tick added to let the loading effect settle before assertions, since state changes are now asynchronous).

### Reflection on redundancy

- Properties 1 and 2 could be a single property (both about `generateDemoVault`'s output) but are kept distinct because the first is about date-shift correctness (parse round trip, status coverage, shift-equivariance) and the second is about a structural invariant (manifest/disk agreement) unrelated to dates; both already coexist as one `fc.assert` call in the OpenImmi precedent, so splitting them into separate *properties* in the document but one *test* avoids both false redundancy and an artificial second random search.
- Property 3's two halves (byte-identical trees across two generations; valid resulting config) are kept as one property per the requirement's own phrasing ("idempotent in effect... SHALL satisfy defineApp validation" is a single acceptance criterion, 9.8/9.9, not two).
- No property is proposed for Requirement 9.14 ("clone, install, create-app, build with no edits") or 9.12/9.13 (spawn `pnpm install`/`build`/`typecheck`): these are one-shot, high-cost, non-input-varying integration checks (classic "testing infrastructure wiring, not logic" — see the PBT decision guide), covered by a single example-based test with a long timeout instead.
- No property is proposed for the AppConfig *content* of Glovebox/Starter (Requirements 1, 2, 3, 8): these are configuration-validity checks (`defineApp` either throws or not, locale completeness, boundary-phrase absence) already covered by the existing kit-level property machinery (`core-P22`/`app-P60`/`app-P62`/`app-P63` equivalents) applied as **unit/example tests** per app, mirroring OpenImmi's own `config.test.ts`/`config.property.test.ts`/`i18n-completeness.test.ts`/`boundary-phrases.property.test.ts`, not restated as new properties here — Requirement 1.9/1.10 and 3.3 are exercised directly by reusing those existing property *definitions* (app-P60 style and app-P64 contrast, already implemented for Glovebox's theme per `apps/glovebox/src/theme.property.test.ts`, which predates this spec).

## Testing Strategy

**Dual approach.** Unit/example tests cover: Glovebox config validity and error-code branches (mirroring `apps/openimmi/src/config.test.ts`), locale completeness and boundary-phrase absence (mirroring `i18n-completeness.test.ts` / `boundary-phrases.property.test.ts` — the latter is already a property but is app-config-content testing, not new logic, so it is reused rather than redefined), theme contrast (existing `apps/glovebox/src/theme.property.test.ts`, already present), shared-script wrapper wiring (`write-headers.test.ts`, `pwa-options.test.ts`, `check-wrangler-login.test.ts` per app, moved/thin), `create-app` build/typecheck integration test (one example, 300 s+ timeout, Requirement 9.12/9.13), Deploy_Guard KV-conditional behaviour (unit tests over both `wrangler.jsonc` shapes), `docs/foundation.md` pinned-export/field coverage tests (`DOC_EXPORT_MISSING`/`DOC_FIELD_MISSING`), and `foundation:stats` fixture-folder test.

**Property tests** (minimum 100 iterations, `numRuns` from `FC_NUM_RUNS` per `test/arbitraries.ts` convention): Properties 1–6 above, using `fast-check` (already the workspace's PBT library; no new library is introduced). Each test file tags its property per the design.

**Why PBT does not extend further in this spec:** most of this spec's acceptance criteria are configuration validity (does this AppConfig validate, does this locale file have every key), build/deploy wiring (does the script run the right subprocess in the right order), and documentation completeness (does this doc mention this name) — these are the PBT-inappropriate categories (configuration validation, infrastructure wiring, one-shot checks) called out in the workflow's PBT guidance, and are tested as examples/integration tests instead.

## Dependencies

No new runtime or dev dependency is required for this spec.

- `tsx` (root devDependency, **new** addition at the root, already present as an `apps/openimmi` devDependency at `^4.19.0`, MIT licence, no network calls, used only to run `.ts` scripts directly) — needed because `scripts/create-app.ts` and the moved `scripts/demo-vault/*` run at the repo root, outside any package's own `tsx` devDependency. Pin the same version already vetted for OpenImmi (`^4.19.0`).
- `country-flag-icons` and `@fontsource-variable/source-serif-4` — already present (ui-visual-refresh spec), unchanged, no new version.
- No other package is added. `templates/starter` and `apps/glovebox` depend only on `@skeleton-key/kit` (`workspace:*`), `react`, `react-dom` and the same dev toolchain (`vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `workbox-window`, `wrangler`) already vetted for OpenImmi; Glovebox additionally needs `pdf-lib` and `pngjs` for its own demo-vault media generation (same versions as OpenImmi, already vetted, no HEIC-related dependency since Glovebox has no HEIC file kind).

## Self-review

- A touch-only change is never a conflict: not applicable to this spec (no storage-layer change).
- A failed backup leaves `vault.json` untouched: not applicable (no storage-layer change).
- Glovebox adds no kit code: confirmed — the only `packages/skeleton-key` diff is the flag-loading fix (Requirement 7), which is generic (no app name, no domain word) and required by every app without news, not Glovebox-specific.
- The foundation guard passes with `apps/glovebox`, `templates/starter` and `scripts/` present: confirmed — `foundation.test.ts` walks only `packages/skeleton-key`, so new app/template/script trees cannot trip the D-13 word scan; the denylist itself gains only unambiguous Glovebox words (`servicing`, `mileage`, `tyre`, `roadtax`) per Requirement 13.5, and none of `property`, `flat`, `gas` are added (confirmed: `fields`/`fieldDef`/generic programming usage of "property" already appears throughout kit source and must not trip the scan — this is why those three stay off the denylist).
- `create-app` works from a clean clone: Requirement 9.14 exercised by the one high-cost integration test (clone is simulated by running in a fresh temp copy of the repo state, per Requirement 9.12's own test design) rather than literally re-cloning from git inside the test suite.
- Nothing says "openimmi" or "glovebox" inside `packages/skeleton-key/src`: confirmed by the existing denylist (`openimmi`, `glovebox` are already listed words) plus the unchanged `foundation.test.ts` scan scope.
- ESLint's app-import boundary (`no-restricted-imports`) already has a glob for `apps/*/src/**`; this spec adds no app that needs a bespoke exception, and `templates/*/**/*.{ts,tsx}` is already configured identically. No ESLint config change is needed beyond what already exists.

## Deviations from planning

The six numbered items below are carried forward verbatim from the approved requirements document's "Deviations from planning" section and restated here with their design-level resolution, as none of them change in this phase:

1. **Shared tooling in root `scripts/`, not per app** — resolved in Architecture and Component sections 1–6 above (`scripts/demo-vault/`, `write-headers.ts`, `pwa-options.ts`, `check-deploy.ts`).
2. **Kit flag-loading fix in this spec** — resolved in Component 7 (lazy `import()`, `projectFlags`/`flagsForCountries` split, Properties 5–6 retargeted).
3. **Glovebox has no official notes or links** — resolved in the Glovebox `AppConfig` data model (no `officialNote`/`officialLink`/`officialStaleNote`/`followUp` fields anywhere).
4. **Glovebox demo uses no HEIC** — resolved: Glovebox's `DemoTemplate` declares only `pdf`/`png`/`eml` file kinds, so its wrapper never imports `heifEncEncoder`.
5. **`tsx` at the root** — resolved in Dependencies (pinned to the already-vetted `^4.19.0`, MIT, no network calls).
6. **Deploy guard is shared and KV-aware** — resolved in Component 6 (`declaresKv` guard).

One additional deviation found during design:

7. **`flagsForCountries`'s public signature changes from sync to async.** Planning (and the ui-visual-refresh spec) defined it as a synchronous pure function; making Glovebox genuinely load no flag code requires a dynamic `import()`, which is unavoidably async at the point a code list becomes non-empty. Impact: the function is kept exported (now `Promise`-returning) for real call sites (`FlagProvider`'s effect), and a new synchronous `projectFlags` is exported and becomes the target of ui-P65 so that property's "pure projection" assertion keeps testing synchronous logic rather than asserting about promise resolution order. `FlagProvider`'s render behaviour changes from "flags are available on first render" to "flags appear after one effect tick", which is unobservable to users (codes are known in both OpenImmi and Glovebox's config at mount time, and the fallback glyph already exists for the pre-resolution gap) but is a real behavioural change recorded here per the autonomy rule to resolve deviations and note them with a reason.

## Summary for approval

- Shared generator/headers/PWA/deploy tooling moves to root `scripts/`, parameterised by `AppConfig`/`DemoTemplate`; OpenImmi keeps thin wrappers, Glovebox and the starter reuse it directly.
- Kit flag loading becomes lazy (`import()`), so Glovebox (`news: null`) ships no flag chunk request; `flagsForCountries` becomes async, a new sync `projectFlags` keeps ui-P65 testable, both documented as Deviation 7.
- Glovebox config has no official notes/links (boundaries.md) and no HEIC in its demo vault; `create-app` does token-substitution copying from `templates/starter`, validated by property app-P66; `foundation:stats`' line counter is property-tested (app-P67) for order/line-ending independence.
- No new dependency beyond pinning root `tsx` (already vetted via OpenImmi).
- Four PBT properties plus two retargeted kit properties; everything else (config validity, locale completeness, build wiring, doc coverage) is unit/integration-tested per the PBT-appropriateness guidance.

Reply "go" to proceed to tasks, or flag anything to change first.
