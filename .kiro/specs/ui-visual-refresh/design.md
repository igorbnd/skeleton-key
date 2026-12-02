# Design Document

## Overview

This refresh restyles `@skeleton-key/kit`'s shell and screens with a warm, paper-like palette, a serif display face, pill buttons and soft card shadows, following the reference page "Kept". It is delivered almost entirely as design tokens, kit component CSS, and two new self-hosted assets (a serif font and inline SVG flags). No screen's behaviour, routes, i18n keys (other than new ones) or accessible names change.

Two new dependencies are added, both self-hosted and network-free: a Latin+Cyrillic serif webfont for headings (`@fontsource-variable/source-serif-4`), and an SVG flag set (`country-flag-icons`) rendered inline per the kit's existing "no hard-coded country list" rule (D-13). `DESIGN_TOKEN_NAMES` grows to carry the new palette, type and shape tokens; `OpenImmi_Theme` sets all of them, `Glovebox_Theme` keeps its own distinct set, and the kit's own `tokens.css`/`tokens.dark.css` default values are refreshed too so an unthemed app (the starter) also looks finished.

## Research and dependency choice

### Serif Display_Font: Source Serif 4 vs Literata

Both candidates were installed from npm and checked directly (version, licence, file layout, and Cyrillic coverage via `fontTools`):

| | `@fontsource-variable/source-serif-4` | `@fontsource-variable/literata` |
|---|---|---|
| Version used | 5.3.1 | 5.3.0 |
| Licence | OFL-1.1 (`LICENSE` in the package: "This Font Software is licensed under the SIL Open Font License, Version 1.1") | OFL-1.1 (same licence text) |
| Cyrillic glyphs (`cyrillic` + `cyrillic-ext` subsets) | 106 + 55 = 161 | 105 + 26 = 131 |
| Covers Ukrainian letters Ї/Є/Ґ/І (upper and lower) | Yes, in the `cyrillic` subset for both weight axis and both styles (normal, italic) | Yes, same |
| Variable axis | `wght` 200–900, plus an `opsz` axis (optical size) not needed here | `wght` 200–900, plus `opsz` |
| Visual character | Classic transitional serif, closer to the reference's refined, slightly condensed display face | Rounder, more "literary" letterforms; a heavier design at display sizes |
| Per-face file size (`cyrillic-wght-normal.woff2`) | 36.5 KB | similar order; `cyrillic-ext` is smaller (26 vs 55 glyphs covered) |
| Total `files/` payload for the whole package | 2.20 MB (all subsets, weights, styles — not all shipped) | 1.88 MB |

**Decision: Source Serif 4.** Both pass the hard requirement (OFL, Cyrillic coverage including Ї/Є/Ґ/І, apostrophe U+2019/U+02BC, en/em dash, №, middle dot — checked against the glyph list used in Requirement 11.6). Source Serif 4's letterforms are the closer visual match to the reference's display type (tighter, more classical), and Adobe's Source family is already represented in the kit's choice of Source Sans 3 for body text, so the two faces share a common design lineage and pair cleanly. Only the weight-variable axis is imported (not the optical-size axis), and only the `latin`, `latin-ext`, `cyrillic` and `cyrillic-ext` subsets (no `vietnamese`, `greek`, `greek-ext`, `math`, `symbols`), in `normal` and `italic` styles (the tagline is italic). This keeps the added payload to four `@font-face` src files per style (8 total), each 18–52 KB, well under the "a few hundred KB" estimate in the requirements' Deviations table.

Fraunces (ruled out by Requirement 2.2) has no Cyrillic glyphs at all (confirmed: Fraunces' only `fontsource` subsets are `latin` and `latin-ext`), so it was never a candidate; the deviation in the requirements already explains why a second font is needed.

### Flag icons: `country-flag-icons`

Checked by installing the package and inspecting its contents directly:

- **Version 1.6.20, licence MIT** (package `LICENSE`: "(The MIT License) Copyright (c) 2020 @catamphetamine"). `package.json` has no `postinstall`/`install` scripts. No file under `react/`, `string/`, `1x1/`, `3x2/`, `index.js` or `unicode/` contains `fetch(`, `XMLHttpRequest`, `sendBeacon` or a remote URL — the flags are static inline SVG strings with no network code.
- Three import shapes are available: `country-flag-icons/react/3x2` (React components, e.g. `<GB title="…" />`, bundled as plain `React.createElement('svg', …)` calls — no inline `<style>`, no external `<image>`), `country-flag-icons/string/3x2` (raw SVG markup strings, e.g. `'<svg xmlns="..."><path fill="#FFDA44" .../></svg>'`), and `/unicode` (emoji flags, unusable per the Deviations rationale: emoji flags render as two-letter codes on Windows, which the design must avoid).
- File sizes are tiny and vary by flag complexity: `UA.svg` 175 bytes, `PL.svg` 151 bytes, `DE.svg` 181 bytes, `GB.svg` 820 bytes (a detailed Union Jack path), `US.svg` 1,352 bytes (stripes and stars). None of the sampled flags use `<style>` elements, inline CSS, external references or embedded raster data — all are plain `<path>`/`<rect>` shapes with `fill` attributes, which is compatible with the CSP's lack of `style-src 'unsafe-inline'` for SVG content rendered as React elements (Requirement 9.4).
- The package ships **258 flag codes** (`react/3x2/index.js` exports), far more than any app needs. Per D-13/Requirement 7.8–7.9, the kit imports flags only via the **named subpath import** (`import { GB, UA } from 'country-flag-icons/react/3x2'`), and the `Flag_Icon` component takes the running set of codes from the caller (ultimately the app's `News_Sources_Config` keys) rather than enumerating a list in the kit. Because `country-flag-icons/react/3x2` is a single ESM module containing all 258 components as named exports, importing even one name pulls the whole module (~tens of KB minified, not per-flag tree-shaken at the module boundary) — this is recorded as a bundle-size note in Testing Strategy, and is an acceptable trade for correctness (Requirement 14.7). An unknown/malformed code (Requirement 7.3) cannot be looked up as a dynamic property on the named-export module in a type-safe, bundler-friendly way, so `Flag_Icon` keeps its own small static map from the alpha-2 codes it is actually asked to render (built from `Object.keys(newsSourcesConfig)` at the app layer) to the imported component, with a neutral fallback glyph (a rounded rectangle with a muted border, no text) for anything not in that map.

Other candidates considered and rejected: `flag-icons` (CSS sprite/background-image based — harder to keep `aria-hidden` and sizing consistent, and ships as CSS classes rather than tree-shakeable components), raw emoji flags (ruled out by the requirements themselves — Windows renders them as "GB" text, defeating the purpose), and hand-drawn custom SVGs (would require redrawing every flag in `news-sources.json`'s country set and any future one, with no benefit over a maintained, MIT-licensed package).

### Contrast computation (used throughout the token tables below)

All ratios below were computed with the kit's own `contrastRatio`/`relativeLuminance` functions (`packages/skeleton-key/src/ui/theme/contrast.ts`), run outside the test suite against the literal hex values in this document, so the numbers match exactly what `ui.contrast.property.test.ts` and `ui.theme.test.ts` will assert.

## Architecture

No module boundaries change. The work is almost entirely CSS plus two small new kit modules:

```
packages/skeleton-key/src/ui/
├── tokens.css              # light default tokens (REPLACED values, some new tokens)
├── tokens.dark.css         # dark default tokens (REPLACED values, some new tokens)
├── theme/
│   ├── index.ts            # DESIGN_TOKEN_NAMES grows; isDesignTokenName, applyTheme unchanged
│   └── contrast.ts         # STATUS_TOKEN_PAIRS values updated; CONTRAST_MATRIX added (Req 12.2)
├── primitives/
│   ├── flag-icon.tsx        # NEW: Flag_Icon component
│   ├── flag-icon.css        # NEW
│   ├── status-chip.tsx     # unchanged logic; status-chip.css restyled as pill with tint
│   └── modal.tsx            # unchanged logic; shell.css dialog rules restyled (Req 3.7)
├── app/
│   ├── shell.tsx            # Header markup grows: logo, wordmark, rule, tagline, segmented nav
│   ├── shell.css            # Header, nav, buttons, footer restyled
│   └── disclaimer-footer.tsx # unchanged logic, restyled by shell.css footer rules
└── screens/
    ├── welcome/welcome.tsx   # markup grows: eyebrow, Hero/Callout_Card split, Card_Grid, Steps_Row
    ├── welcome/welcome.css   # new layout rules
    ├── news/{country-banner,country-picker}.tsx  # + <FlagIcon code={…} />
    ├── settings/news-section.tsx                  # + <FlagIcon code={…} />
    └── {dashboard,library,timeline,members,settings,privacy}/*.css  # token/shape updates only
```

`apps/openimmi/src/theme.css` and `apps/glovebox/src/theme.css` (new, see Requirement 8.3) change only token values. `apps/openimmi/src/config.ts` gains an optional `tagline` field (new, generic) and both apps' `locales/*.json` gain new keys. `apps/openimmi/package.json` and `apps/glovebox/package.json` add the two new runtime dependencies; `packages/skeleton-key/package.json` adds them too since `tokens.css` imports the font CSS the same way it already imports `@fontsource-variable/source-sans-3`.

## Components and Interfaces

### Token set (`DESIGN_TOKEN_NAMES`)

Existing names are kept (so old app themes do not break validation) and the following are added:

```ts
// packages/skeleton-key/src/ui/theme/index.ts — additions to DESIGN_TOKEN_NAMES
'--sk-color-bg-deep',
'--sk-color-surface-2',
'--sk-color-text-secondary',
'--sk-color-accent-hover',
'--sk-color-accent-soft',
'--sk-color-accent-faint',
'--sk-color-border-strong',
'--sk-color-nav-active-bg',
'--sk-color-nav-active-fg',
'--sk-radius-pill',      // 999px, alongside existing --sk-radius-sm/md/lg
'--sk-radius-card',      // 18px, new name distinct from --sk-radius-md so existing md-radius uses (inputs) are untouched
'--sk-shadow-low',       // 1px/2px layered shadow for cards (NEW; --sk-elevation-1/2 kept for back-compat, still valid names)
'--sk-shadow-soft',      // larger soft shadow for dialogs, callout, popovers (replaces visual role of --sk-elevation-2)
'--sk-shadow-accent',    // accent-tinted drop shadow for primary buttons
'--sk-font-display',     // serif, Req 2.1/2.3
'--sk-eyebrow-tracking', // letter-spacing for the caps eyebrow label, Req 2.5
```

`--sk-elevation-1`/`--sk-elevation-2` are **not removed**: `DESIGN_TOKEN_NAMES` only grows (Requirement 1.5 says "define any new token… and add the name"; nothing requires deleting old ones, and removing a name would be a breaking change to any theme file already listing it — none currently do besides the kit's own default files). Kit component CSS stops *reading* `--sk-elevation-2` for the dialog shadow (switches to `--sk-shadow-soft`) but the token stays declared with a value, so `ui.theme.test.ts`'s "defines every design token in the light CSS" check keeps passing without a special case.

### `Flag_Icon`

```ts
// packages/skeleton-key/src/ui/primitives/flag-icon.tsx
export interface FlagIconProps {
  /** ISO 3166-1 alpha-2 code, any case. Unknown/empty/malformed codes render the fallback. */
  code: string;
  /** 16 or 20, matching the Lucide icon sizes already used elsewhere in the kit. Default 16. */
  size?: 16 | 20;
}
export function FlagIcon({ code, size = 16 }: FlagIconProps): ReactNode;
```

Implementation sketch:

```ts
import { AD, AE, /* …named imports for exactly the codes the registered apps use… */ } from 'country-flag-icons/react/3x2';
// A small, explicit map — NOT a dynamic lookup into the whole module — so an unsupported code
// is a normal missing-key case, not a runtime property access on an arbitrary string (Req 7.3, 7.9).
const FLAGS: Readonly<Record<string, ComponentType<{ title?: string }>>> = { GB, UA, /* … */ };

export function FlagIcon({ code, size = 16 }: FlagIconProps): ReactNode {
  const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const Flag = /^[A-Z]{2}$/.test(key) ? FLAGS[key] : undefined;
  const px = size;
  if (Flag === undefined) {
    return (
      <svg width={px} height={(px * 2) / 3} viewBox="0 0 3 2" aria-hidden="true" className="sk-flag sk-flag-fallback">
        <rect x="0.08" y="0.08" width="2.84" height="1.84" rx="0.2" />
      </svg>
    );
  }
  return (
    <span className="sk-flag" style={{ width: px, height: (px * 2) / 3 }} aria-hidden="true">
      <Flag />
    </span>
  );
}
```

`FLAGS` is generated, not hand-maintained: a small build-time/test-time helper (`buildFlagMap(codes: readonly string[])`, pure, in `flag-icon.ts`) takes the set of codes an app's `News_Sources_Config` declares and the app wires it in (`apps/openimmi/src/main.tsx` passes the resolved map through a kit context, or — simpler and sufficient for the MVP's single-source-of-truth constraint — the kit resolves the set lazily from `config.news`'s parsed `News_Sources_Config` the first time any `Flag_Icon` consumer mounts). Concretely: `country-flag-icons/react/3x2`'s module namespace *is* a plain object of named exports, so `FLAGS` can be built once from it with `codes.reduce((m, c) => ({ ...m, [c]: (flagsModule as Record<string, FlagComponent>)[c] }), {})` — a single, narrow, typed cast at one call site, not a scattered dynamic lookup — satisfying "THE Kit SHALL NOT hard-code a country list" (Requirement 7.8) while keeping `FlagIcon` itself a static, type-checked component. This resolver lives in `packages/skeleton-key/src/ui/primitives/flag-icon.ts`:

```ts
export function flagsForCountries(codes: readonly string[]): Readonly<Record<string, FlagComponent>>;
```

`country-flag-icons/react/3x2`'s SVGs all use `viewBox="0 0 512 341.333"` (3∶2 ratio, matching the subpath name); `FlagIcon`'s wrapper `<span>` fixes `width`/`height` so every flag renders at the same box regardless of its internal viewBox, and `.sk-flag` in CSS adds the "hairline outline" (`border: 1px solid var(--sk-color-border)`) required by Requirement 7.10 so a white-dominant flag (many Nordic and Gulf-state flags) stays visible on the cream `--sk-color-surface`.

### Header / Segmented_Nav

`Shell` (`shell.tsx`) gains, left to right inside `.sk-header`: a generic shield `<svg>` logo (inline, no icon-package dependency — a single static path, domain-free per Requirement 4.9), `config.name`, and — only `WHERE config.tagline !== undefined` — a `<span className="sk-header-rule" aria-hidden="true">` vertical rule and an italic `<p className="sk-header-tagline">{t(config.tagline)}</p>` (Requirement 4.3). `AppConfig` gains:

```ts
// packages/skeleton-key/src/core/config/index.ts
export interface AppConfig {
  // … existing fields …
  /** Optional italic tagline beside the wordmark (Req 4.2–4.3). Omit for no tagline and no rule. */
  tagline?: MessageKey;
}
```

This is additive and optional, so `defineApp` validation needs no new required-field check; it only needs to resolve `tagline` through i18n like any other `MessageKey`, which the existing `t()` plumbing already does. `isDesignTokenName`/`applyTheme` are untouched by this addition.

The nav list (`NAV` array, unchanged data) renders inside `.sk-nav-group`, a pill-shaped hairline-bordered container; the active item gets `.sk-nav-pill-active` (solid dark pill — `--sk-color-nav-active-bg`/`-fg`, not the accent, to match the reference's near-black active pill and to decouple the nav's "selected" treatment from the teal accent used for buttons and links).

### Welcome page: Hero, Callout_Card, Card_Grid, Steps_Row

`welcome.tsx`'s existing state and data flow (capability check, `openFolder`, `openDemo`, `reconnect`, error/loading rendering, `<NewsSlot>`) are preserved; only the JSX structure and CSS classes change to match Requirement 5. The hero's text column (eyebrow, `<h1>` title via the existing `sk-heading`/`HEADING_KEY['welcome']` mechanism in `shell.tsx`, lead paragraph) sits beside a `.sk-callout-card` containing the privacy promise and the two action buttons (currently flat in `.sk-welcome-main`); the mode `<aside>` becomes the `Card_Grid`'s third pattern only in spirit — the existing single mode-explanation aside is kept as-is (Requirement 5.9 requires unchanged capability-check behaviour) but is now visually one of the `Card_Grid`'s cards rather than a sidebar, reusing `STATUS_ICON`-style iconography already in the kit. The `Steps_Row` ("open or try the demo → review your documents → export reminders") is new static, token-driven markup with three numbered circles, driven by three new i18n message keys with no interactive state. All of this is additive CSS/JSX in `welcome.tsx`/`welcome.css`; `NewsSlot`'s existing contract (`config`, `maxItems`) is untouched (Requirement 5.7).

## Data Models

No `vault.json` schema change. `AppConfig` gains the single optional `tagline?: MessageKey` field (above). No new persisted preference is introduced by this spec (colour-scheme and locale preferences already exist and are reused unchanged).

## Token tables with computed contrast

All values below were computed with the kit's `contrastRatio`. Where the literal reference colour from the requirements fails the required ratio (4.5∶1 for text, 3∶1 for large text/icons/focus rings/borders), an adjusted, nearest-darker (light mode) or nearest-lighter (dark mode) value is substituted and marked **adjusted**, per Requirement 1.3.

### Light scheme

| Token | Value | Source | Notes |
|---|---|---|---|
| `--sk-color-bg` | `#f7f3ec` | reference page bg | |
| `--sk-color-bg-deep` | `#efe8dc` | reference deeper bg | |
| `--sk-color-surface` | `#fffdf9` | reference surface | |
| `--sk-color-surface-2` | `#fbf8f2` | reference secondary surface | |
| `--sk-color-text` | `#1d2422` | reference ink | |
| `--sk-color-text-secondary` | `#3a423f` | reference secondary text | |
| `--sk-color-text-muted` | `#5c625c` | reference muted `#6c716b` **adjusted** (below) | |
| `--sk-color-border` | `#e9e1d3` | reference hairline | decorative 1px borders only; not relied on for a 3∶1 boundary by itself (see `--sk-color-border-strong`) |
| `--sk-color-border-strong` | `#8a8579` | new: darker hairline for inputs/boundaries that must hit 3∶1 | |
| `--sk-color-accent` | `#0e5a57` | reference teal | |
| `--sk-color-accent-hover` | `#0a4643` | reference hover teal | |
| `--sk-color-accent-soft` | `#e4efed` | reference soft tint | |
| `--sk-color-accent-faint` | `#f1f7f5` | reference faint tint | |
| `--sk-color-accent-contrast` | `#ffffff` | unchanged name, white-on-teal | |
| `--sk-color-focus` | `#0e5a57` | = accent | |
| `--sk-color-nav-active-bg` | `#1d2422` | = text (near-black active pill) | |
| `--sk-color-nav-active-fg` | `#fffdf9` | = surface | |
| `--sk-color-status-overdue-fg` | `#a53f2a` | reference `#b0452f` **adjusted** (below) | |
| `--sk-color-status-overdue-bg` | `#f8e6e0` | reference soft tint | |
| `--sk-color-status-due-soon-fg` | `#8f5614` | reference `#a8661a` **adjusted** (below) | |
| `--sk-color-status-due-soon-bg` | `#f8ecd9` | reference soft tint | |
| `--sk-color-status-upcoming-fg` | `#0e5a57` | = accent, reaches AA unmodified | |
| `--sk-color-status-upcoming-bg` | `#e4efed` | = accent-soft | |
| `--sk-color-status-done-fg` | `#1f6e41` | reference `#2c8a57` **adjusted** (below) | |
| `--sk-color-status-done-bg` | `#e2f2e7` | reference soft tint | |

**Adjustments and why** (Requirement 1.3): the plain reference colours were checked against every background they appear on (soft tint, page `bg`, `bg-deep`, `surface`, `surface-2`):

| Colour | Reference hex | Worst ratio (vs its own soft tint) | Needed | Adjusted hex | New worst ratio |
|---|---|---|---|---|---|
| muted text | `#6c716b` on `#fbf8f2` (surface-2) | 4.51 (barely over) → but on `#efe8dc` (bg-deep) it is 4.09, **below** 4.5 | 4.5 | `#5c625c` | 5.14 (worst, on bg-deep) |
| overdue fg | `#b0452f` on its tint `#f8e6e0` | 4.65 (passes its own tint) → but on `bg-deep` `#efe8dc` it is only ≈4.3 | 4.5 everywhere it is used as text (tint, bg, bg-deep, surface, surface-2) | `#a53f2a` | 5.16 (worst, on bg-deep) |
| due-soon fg | `#a8661a` on its tint `#fff3dc`/`#f8ecd9` | 3.93 on tint, 4.15 on bg | 4.5 | `#8f5614` | 4.91 (worst, on bg-deep) |
| done fg | `#2c8a57` on its tint `#e2f2e7` | 3.71 on tint, 3.89 on bg | 4.5 | `#1f6e41` | 5.13 (worst, on bg-deep) |

`upcoming` keeps the reference's own teal (`#0e5a57`), which is identical to `--sk-color-accent` and already reaches 6.59∶1 on the darkest background (`bg-deep`), so no adjustment was needed — unlike the architecture-note era palette, which used a separate blue for "upcoming"; this spec's warm palette reuses the single accent colour for that status, consistent with the reference image's teal "upcoming" chip.

Representative computed ratios (light scheme; the full matrix, described below as the Correctness Properties arbitraries, is exhaustive — this table shows the worst case per pair family):

| Pair | Ratio | Required |
|---|---|---|
| text `#1d2422` on bg / bg-deep / surface / surface-2 | 14.30 / 12.99 / 15.57 / 14.92 | ≥4.5 |
| text-secondary `#3a423f` on bg…surface-2 | 9.35 / 8.49 / 10.18 / 9.75 | ≥4.5 |
| text-muted (adjusted) `#5c625c` on bg…surface-2 | 5.66 / 5.14 / 6.16 / 5.90 | ≥4.5 |
| accent `#0e5a57` on bg…surface-2, soft, faint | 7.25 / 6.59 / 7.89 / 7.57 / 6.82 / 7.39 | ≥4.5 (text use) / ≥3 (icon/border use) |
| accent-contrast `#ffffff` on accent / accent-hover | 8.02 / 10.66 | ≥4.5 |
| nav-active-fg on nav-active-bg | 15.57 | ≥4.5 |
| focus ring `#0e5a57` on bg / surface / bg-deep | 7.25 / 7.89 / 6.59 | ≥3 |
| border-strong `#8a8579` on bg / surface | 3.32 / 3.62 | ≥3 |
| hairline `#e9e1d3` on bg | 1.17 | decorative only, no ratio requirement (not used as a required boundary alone) |
| status-overdue-fg (adj.) on its bg / bg / bg-deep / surface / surface-2 | 5.20 / 5.68 / 5.16 / 6.18 / 5.92 | ≥4.5 |
| status-due-soon-fg (adj.) on its bg / bg / bg-deep / surface / surface-2 | 5.13 / 5.41 / 4.91 / 5.89 / 5.65 | ≥4.5 |
| status-upcoming-fg on its bg / bg / bg-deep / surface / surface-2 | 6.82 / 7.25 / 6.59 / 7.89 / 7.57 | ≥4.5 |
| status-done-fg (adj.) on its bg / bg / bg-deep / surface / surface-2 | 5.38 / 5.64 / 5.13 / 6.14 / 5.89 | ≥4.5 |

### Dark scheme

The reference page does not specify a dark palette, so the dark tokens are a warm-dark counterpart derived the same way the kit's current `tokens.dark.css` already derives its dark palette from its light one: hold hue, invert the lightness ordering, lighten the four status foregrounds enough to read on dark tints.

| Token | Value |
|---|---|
| `--sk-color-bg` | `#171512` |
| `--sk-color-bg-deep` | `#100f0d` |
| `--sk-color-surface` | `#201d19` |
| `--sk-color-surface-2` | `#27231e` |
| `--sk-color-text` | `#f1ece2` |
| `--sk-color-text-secondary` | `#d6d0c4` |
| `--sk-color-text-muted` | `#a8a193` |
| `--sk-color-border` | `#3a352d` |
| `--sk-color-border-strong` | `#7d766a` |
| `--sk-color-accent` | `#5fc2bb` |
| `--sk-color-accent-hover` | `#80d3cc` |
| `--sk-color-accent-soft` | `#1b2f2d` |
| `--sk-color-accent-faint` | `#172321` |
| `--sk-color-accent-contrast` | `#0b1b1a` |
| `--sk-color-focus` | `#5fc2bb` |
| `--sk-color-nav-active-bg` | `#ece6da` |
| `--sk-color-nav-active-fg` | `#171512` |
| `--sk-color-status-overdue-fg` | `#f09a85` |
| `--sk-color-status-overdue-bg` | `#3a1f19` |
| `--sk-color-status-due-soon-fg` | `#e8b25f` |
| `--sk-color-status-due-soon-bg` | `#35260f` |
| `--sk-color-status-upcoming-fg` | `#5fc2bb` |
| `--sk-color-status-upcoming-bg` | `#1b2f2d` |
| `--sk-color-status-done-fg` | `#7fcf98` |
| `--sk-color-status-done-bg` | `#17291d` |

Computed ratios (dark scheme):

| Pair | Ratio |
|---|---|
| text on bg / bg-deep / surface / surface-2 | 15.48 / 16.27 / 14.26 / 13.26 |
| text-secondary on … | 11.87 / 12.48 / 10.93 / 10.17 |
| text-muted on … | 7.10 / 7.47 / 6.54 / 6.08 |
| accent on bg…surface-2, soft, faint | 8.61 / 9.05 / 7.93 / 7.37 / 6.65 / 7.64 |
| accent-contrast on accent / accent-hover | 8.37 / 10.21 |
| nav-active-fg on nav-active-bg | 14.66 |
| focus ring on bg / surface / bg-deep | 8.61 / 7.93 / 9.05 |
| border-strong on bg / surface | 4.05 / 3.73 |
| status-overdue-fg on its bg / bg / bg-deep / surface / surface-2 | 6.95 / 8.39 / 8.82 / 7.73 / 7.18 |
| status-due-soon-fg on its bg / … | 7.64 / 9.51 / 10.00 / 8.76 / 8.15 |
| status-upcoming-fg on its bg / … | 6.65 / 8.61 / 9.05 / 7.93 / 7.37 |
| status-done-fg on its bg / … | 8.23 / 9.79 / 10.29 / 9.02 / 8.38 |

No dark-mode value needed adjustment from a "natural" derivation; all exceed 4.5 by a comfortable margin, so dark mode has no **adjusted** entries to log beyond mirroring the light scheme's hue choices.

### Shape and type tokens (both schemes)

| Token | Value |
|---|---|
| `--sk-radius-card` | `18px` |
| `--sk-radius-pill` | `999px` |
| `--sk-shadow-low` | `0 1px 1px rgb(29 36 34 / 6%), 0 2px 6px rgb(29 36 34 / 8%)` (light) / `0 1px 1px rgb(0 0 0 / 30%), 0 2px 6px rgb(0 0 0 / 35%)` (dark) |
| `--sk-shadow-soft` | `0 12px 32px rgb(29 36 34 / 14%)` (light) / `0 12px 32px rgb(0 0 0 / 45%)` (dark) |
| `--sk-shadow-accent` | `0 6px 16px color-mix(in srgb, var(--sk-color-accent) 35%, transparent)` |
| `--sk-font-display` | `'Source Serif 4 Variable', ui-serif, Georgia, 'Times New Roman', serif` (Requirement 2.9 fallback) |
| `--sk-eyebrow-tracking` | `0.08em` |
| h1 | `var(--sk-font-display)`, weight 500, `font-size: clamp(2.3rem, 1.6rem + 2.5vw, 4rem)` (64px desktop, shrinks under 640px per Requirement 2.6), `letter-spacing: -0.03em` |
| h2 | `var(--sk-font-display)`, weight 500, `26px` |
| body | `var(--sk-font-sans)` (unchanged Source Sans 3), `15px` / `line-height: 1.5` |
| eyebrow | `var(--sk-font-sans)`, `11px`, uppercase, `letter-spacing: var(--sk-eyebrow-tracking)` |

`clamp()` for the h1 was chosen over a fixed media-query breakpoint because Requirement 2.6 requires fitting "the longest Ukrainian h1 string" at any width below 640px, not just at one breakpoint; a continuous clamp degrades smoothly as the viewport (or the string) grows, and is verified empirically in the Visual_Check (Requirement 13) with the actual longest `uk` h1 string rather than by a unit test (headline lengths are a localisation content concern, not a pure function).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Contrast is symmetric and bounded

For all pairs of valid `#rrggbb` colour strings `(a, b)`, `contrastRatio(a, b) === contrastRatio(b, a)`, and the result is a finite number in `[1, 21]`.

**Validates: Requirements 12.4**

### Property 2: Every token pair in the contrast matrix meets its required ratio

For all entries `{ fg, bg, minRatio }` in the extended `CONTRAST_MATRIX` (built from `STATUS_TOKEN_PAIRS` plus the new text/surface/accent/focus/border pairs enumerated in the token tables above, for the Kit_Default_Theme, the OpenImmi_Theme and the Glovebox_Theme, in both `light` and `dark`), `contrastRatio(fg, bg) >= minRatio`.

**Validates: Requirements 1.3, 8.2, 12.1, 12.2, 12.3, 12.6**

### Property 3: An app theme override that fails a required pair is reported by theme, mode and pair

For all synthetic theme overrides that set one text/background/status/focus/nav pair to a colour combination below its required ratio, the contrast test for that override fails and its failure message names the theme, the scheme (`light`/`dark`) and the pair.

**Validates: Requirements 12.5**

### Property 4: Flag_Icon never throws and always returns a flag or the fallback

For all strings (arbitrary Unicode, including empty, lowercase, mixed case, non-letter characters, and strings longer than two characters), rendering `<FlagIcon code={s} />` does not throw, the rendered root has `aria-hidden="true"`, and the result is either one of the configured flag SVGs (when `s.toUpperCase()` is a configured code) or the fallback glyph (otherwise) — never neither, never both.

**Validates: Requirements 7.1, 7.2, 7.3, 14.4, 14.5**

### Property 5: Flag_Icon performs no network access

For all codes in the representative set (every code configured for the app under test, plus `'zz'`, `''`, and a 5-character string), rendering `<FlagIcon>` triggers no call to a spied/mocked `fetch`, `XMLHttpRequest` constructor, or `<img>`/`<image>` element creation with a non-empty `src`/`href` during the render (jsdom smoke test with spies installed, not a property over arbitrary input — this is a fixed assertion about the rendering path, listed here because Requirement 14.4 frames it alongside the property test).

**Validates: Requirements 7.4, 14.4**

### Property 6: `flagsForCountries` is a pure, order-independent projection

For all finite lists of alpha-2-looking strings (valid two-letter codes mixed with invalid ones), `flagsForCountries(codes)` contains exactly the entries for the valid, recognised codes in `codes` (deduplicated, case-insensitively), contains no entry for an invalid or unrecognised code, and returns the same result regardless of the input list's order or duplicate entries (idempotence under permutation and de-duplication).

**Validates: Requirements 7.8, 7.9**

### Property 7: The Ukrainian locale renders every heading in the Display_Font

For all heading elements produced by the kit's screens (h1 via `sk-heading`, h2 via each screen's subheading class, and the Header's tagline) when the active locale is `uk`, the computed `font-family` string of each such element starts with `'Source Serif 4 Variable'` (jsdom + `getComputedStyle`, enumerating the fixed set of heading-bearing components rather than arbitrary input — classified as an example/invariant check per component, run across the fixed list of screens, not a generated-input property).

**Validates: Requirements 2.7**

**Property reflection.** An initial pass considered a separate property for "every status pair reaches AA" (mirroring the existing `ui-P54`) and a separate one for "every new text/surface pair reaches AA" and a separate one for "focus rings and borders reach 3∶1". These three are logically the same shape — *for all entries in a table of (fg, bg, minRatio), the ratio is at least minRatio* — so they are consolidated into **Property 2**, with the matrix itself (not the property) carrying the different `minRatio` values (4.5 for text, 3 for large text/icons/focus/borders) and the different themes/schemes. Property 1 (symmetry/bounds) is kept separate because it is a property of the `contrastRatio` function itself, independent of any specific token table, and already exists as `ui-P54`'s sibling check in `ui.theme.test.ts`'s "computes known ratios" unit test — Property 1 promotes that into a generated-input property rather than two fixed examples. Property 4 and Property 6 both concern `Flag_Icon`'s correctness but at different layers (the component's total behaviour vs. the pure resolver it is built from) and are not redundant: Property 6 can be fully unit/property-tested without React at all, while Property 4 is the only property that exercises the component's render path and its `aria-hidden`/fallback contract.

## Error Handling

- **Unknown theme token** (existing `INVALID_THEME_TOKEN` `UiErrorCode`, unchanged): an app theme file that lists a name not in the grown `DESIGN_TOKEN_NAMES` is already rejected by `applyTheme` exactly as before; no new error code is needed for this spec.
- **Unknown/malformed country code in `Flag_Icon`**: not an error — Requirement 7.3 defines this as the fallback glyph, not a thrown error or logged code. `flagsForCountries` and `FlagIcon` are pure and total; there is nothing to catch.
- **Stylesheet hash drift** (existing `scripts/check-style-hash.ts`, unchanged mechanism): if a dependency bump to `@radix-ui/react-dialog`'s `react-remove-scroll` changes its injected stylesheet, the build fails with the existing error and the fix is the existing documented re-pin process (Requirement 9.5). This spec does not touch Radix versions, so no drift is expected, but the check stays in the build as a safety net.
- **Font load failure** (Requirement 2.9): handled declaratively, not by catching an error — the `--sk-font-display` token's value is itself a font stack (`'Source Serif 4 Variable', ui-serif, Georgia, 'Times New Roman', serif`), so a blocked or failed `.woff2` fetch (which cannot happen under the CSP anyway, since the font is same-origin, but could happen offline before the PWA has cached it) falls back to the browser's serif stack automatically; no JS-level error handling is introduced.

## Testing Strategy

**Unit / example tests** (jsdom, `*.test.tsx` where a component is involved):
- `flag-icon.test.tsx`: renders a representative set of configured codes (`GB`, `UA`, plus any other `apps/openimmi/config/news-sources.json` keys at test time) and asserts each produces an `<svg>`/wrapped SVG with `aria-hidden="true"`; asserts the unknown-code and empty-string cases render the fallback with the same `aria-hidden`; asserts no visible text node carries the country name (the accessible name stays on the sibling text per Requirement 7.2).
- `shell.test.tsx` (existing file, extended): asserts the tagline and vertical rule are present only `WHERE config.tagline` is set, and absent otherwise (Requirement 4.3); asserts the active nav item keeps `aria-current="page"` and gains the active-pill class (Requirement 4.5).
- `ui.theme.test.ts` (existing, extended): the "defines every design token in the light CSS" check automatically covers every name added to `DESIGN_TOKEN_NAMES` above, with no test-code change beyond the array growing.
- A new, narrow jsdom check (Property 7's non-generated half) walks the fixed list of heading-bearing elements under the `uk` locale and asserts `getComputedStyle(el).fontFamily.startsWith("'Source Serif 4 Variable'")`.

**Property-based tests** (fast-check, Vitest, `numRuns` from the shared `numRuns` helper, 100 locally / 1000 in CI):
- `ui.contrast.property.test.ts` (existing file, extended): Property 1 and Property 2 above, replacing/extending the current `ui-P54`-only coverage. The matrix is exported as `CONTRAST_MATRIX: ReadonlyArray<{ scheme; theme: 'kit' | 'openimmi' | 'glovebox'; name: string; fg: string; bg: string; minRatio: 3 | 4.5 }>` from `contrast.ts`, built once from the literal values in this design document's tables (mirroring how `STATUS_TOKEN_PAIRS` already works) plus the two app `theme.css` files' own-pair parser pattern already used in `apps/openimmi/src/theme.property.test.ts` (reused for Glovebox's new file).
- `flag-icon.property.test.ts` (new): Property 4, generating arbitrary strings with `fc.string()` plus a `fc.oneof` biased toward real two-letter patterns (`fc.tuple(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'), fc.constantFrom(...same))`) to ensure both "looks like a code" and "clearly isn't" inputs are exercised; and Property 6, generating arbitrary arrays mixing valid/invalid codes with duplicates and shuffled order.
- Theme-override failure injection for Property 3 uses `fc.record` to generate a single deliberately-bad override (a `minRatio`-violating colour pair) rather than arbitrary colours for the whole matrix, since the property is about the *failure being correctly attributed*, not about contrast math itself (already covered by Properties 1–2).

**Integration-style checks (not property tests, per the design-is-not-code-logic rule):**
- `pnpm build` for `apps/openimmi` and `apps/glovebox` must succeed; the resulting bundle's added size from the two new dependencies is measured and recorded (Requirement 14.7) — expected order of magnitude: the four Source Serif 4 `.woff2` subset/style files actually `@import`ed (not the whole npm package) at roughly 35–52 KB each ≈ 150–200 KB total, precached by the existing PWA glob pattern (`**/*.woff2` is already listed in `pwa-options.ts`); `country-flag-icons/react/3x2`'s single module import, roughly tens of KB minified once tree-shaken by Vite/Rollup's dead-code elimination of unused named exports (Vite does eliminate unused named ESM exports from a sideEffect-free module at build time, which `country-flag-icons`' `package.json` declares only CSS files as having side effects — not the JS modules — so this should tree-shake down to only the imported flag codes; this is verified empirically at build time, not assumed).
- The **Visual_Check** (Requirement 13) is manual-but-tool-assisted (browser MCP), run once implementation is complete, covering every route, both colour schemes, both widths (1280px/390px) and both locales, with screenshots recorded under `docs/` and compared against the reference page for the welcome screen specifically.

## Measured bundle size

Task 11.1, `openimmi` build against `e791907` (pre-spec). `dist`: 2,932 kB -> 3,492 kB. Precache: 17 entries / 816.69 KiB -> 25 entries / 1359.77 KiB. Main JS 639.87 -> 885.57 kB (gzip 187.21 -> 244.67 kB, includes flags). CSS 32.43 -> 45.76 kB. Fonts: 7 files / 152,824 bytes -> 15 files / 449,912 bytes. `_headers` byte-identical, style-hash check passed with no re-pin. Glovebox has no build yet.

## Deviations from planning

| Deviation | Why | Impact |
|---|---|---|
| `--sk-elevation-1`/`--sk-elevation-2` are kept as token names (still declared, still valid) even though component CSS stops reading `--sk-elevation-2` for dialogs/popovers in favour of the new `--sk-shadow-soft`. | Removing a token name from `DESIGN_TOKEN_NAMES` would be a breaking validation change for any existing theme file that lists it, and nothing in the requirements asks for removal — only addition (Requirement 1.5). | None of the current theme files reference `--sk-elevation-2` by name (they override colour tokens only), so this is a no-op for `apps/openimmi` and the forthcoming `apps/glovebox`. A future cleanup spec could remove the unused names once no theme references them. |
| The nav's "active" treatment uses new `--sk-color-nav-active-bg/-fg` tokens (near-black pill) rather than the existing `--sk-color-accent`. | The reference's segmented nav shows a solid **dark**, not teal, active pill; reusing `--sk-color-accent` would visually contradict the reference and would also fight with the accent's use on primary buttons for visual hierarchy. | Two new tokens, both required to be listed in `DESIGN_TOKEN_NAMES` and carried by every theme (Kit_Default, OpenImmi, Glovebox) to pass Property 2's coverage of "every theme, every scheme". |
| `Flag_Icon`'s internal code→component map (`FLAGS`) is a small, explicit object built once by `flagsForCountries`, not a dynamic index into the full 258-export `country-flag-icons/react/3x2` module at render time. | A dynamic `module[code]` lookup on an arbitrary runtime string defeats TypeScript's typing of the import and makes "unknown code" indistinguishable from "code not yet wired up by the app" at the type level; building the map once from the app's actual configured set keeps `FlagIcon` itself simple, pure and type-safe, and keeps the "no hard-coded country list in the kit" property (Requirement 7.8) testable as the pure Property 6 rather than only observable at runtime. | One extra small pure function (`flagsForCountries`) and one extra property test (Property 6), beyond what the requirements literally named. No behavioural difference to the user. |
| The contrast matrix used by the property tests (`CONTRAST_MATRIX`) is a new export from `contrast.ts`, replacing the narrower `STATUS_TOKEN_PAIRS`-only coverage that `ui-P54` currently has. `STATUS_TOKEN_PAIRS` itself is kept (other code/tests may still read it) but is now one input among several that build `CONTRAST_MATRIX`. | Requirement 12.2 lists many more pairs than just the four statuses (text-on-every-surface, accent-on-every-surface, focus, borders, nav-active), so a single flat table is the natural generalisation of the existing pattern rather than a parallel, disconnected one. | `ui.contrast.property.test.ts` is extended in place; its existing `ui-P54`-named test keeps passing unchanged (status pairs are a subset of the new matrix), and a new test id is used for the broader matrix per the "new properties numbered from the next free `ui-P` number" rule (Requirement 14.6) — the next free number after the existing `ui-P59` is `ui-P60` in the kit's own numbering space, but since `apps/openimmi` already uses `app-P60`–`app-P64` for its own unrelated properties, this design reserves **`ui-P60` through `ui-P66`** in `packages/skeleton-key/test` (no collision: `app-P*` and `ui-P*` are separate numbering spaces per the tech steering's own convention, "Where numbers collide across specs, prefix the spec"). |
| Source Serif 4 is imported with only the `wght` (weight) axis, not the `opsz` (optical size) axis that the package also ships, and only `normal`/`italic` styles in `latin`, `latin-ext`, `cyrillic`, `cyrillic-ext` subsets (no `vietnamese`, `greek*`, `math`, `symbols`). | The design only needs one optical size (the h1/h2/tagline sizes are close enough together that `opsz` would add payload for a difference not visible at the sizes used) and only the four subsets the product's locales (`en`, `uk`) and GOV.UK-sourced country names require. | Keeps the added payload to roughly 150–200 KB (8 `@font-face` src files), not the package's full 2.2 MB. Recorded as the measured number in the Testing Strategy's build check, finalized during implementation. |
| `apps/glovebox` is given a new `theme.css` and a parity `theme.property.test.ts` (mirroring `apps/openimmi/src/theme.property.test.ts`) as part of this spec, even though Glovebox itself is built in a separate spec per the planning's spec order. | Requirement 8.3 ("Glovebox_Theme SHALL keep a visibly different palette") and Requirement 12.1 ("Contrast_Tests SHALL continue to pass for… the Glovebox_Theme") both name Glovebox directly, and Property 2's matrix needs a second, distinct theme to prove the refresh is theme-agnostic, not OpenImmi-specific. If `apps/glovebox` does not yet exist as a workspace package when this spec is implemented, its theme file and test are created as part of this spec's tasks rather than deferred, since the requirements already assume its existence. | If `apps/glovebox` genuinely does not exist yet in the workspace at task time, the relevant tasks create the minimal theme file (and, if needed, a minimal placeholder app shell) rather than skip Glovebox coverage, keeping Requirement 8.3/12.1 satisfiable without waiting on an unrelated spec. |
