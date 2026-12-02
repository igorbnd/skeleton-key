---
inclusion: fileMatch
fileMatchPattern: "{packages/skeleton-key/src/ui/**,apps/*/src/theme.css}"
---
# Design direction

**Feel:** a well-kept paper file on a warm desk. Calm, trustworthy, document-like. Readers may be stressed and reading in a second language, so: short lines, generous spacing, plain words. Decoration is allowed only when it is token-driven (colour, radius, shadow, type from `--sk-*` tokens) and never competes with content. Avoid the generic dashboard look (no gradient hero, no glassmorphism, no emoji icons).

Source of truth for values: `packages/skeleton-key/src/ui/tokens.css` and `tokens.dark.css`. Spec: `.kiro/specs/ui-visual-refresh/design.md`.

## Type
- Body and UI: **Source Sans 3 Variable** (`@fontsource-variable/source-sans-3`, OFL). Body 15px, line-height 1.5, tabular numerals for dates. Max line length 70ch.
- Display: **Source Serif 4 Variable** (`@fontsource-variable/source-serif-4`, OFL) through `--sk-font-display`. Used for `h1` (weight 500, `clamp(2.3rem, 1.6rem + 2.5vw, 4rem)`, `-0.03em`), `h2` (weight 500, 26px) and the italic header tagline. Weight axis only; `latin`, `latin-ext`, `cyrillic`, `cyrillic-ext` subsets. Ukrainian headings must render in it.
- Eyebrow: 11px, 600, caps, `--sk-eyebrow-tracking` (`.sk-eyebrow`).
- Fonts are self-hosted. No remote fonts. Cards, chips and buttons use `overflow-wrap: anywhere` so long Ukrainian words wrap.

## Spacing, radius, shadow
- 4px base: `--sk-space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: `--sk-radius-sm` 4px (inputs), `--sk-radius-md` 8px, `--sk-radius-lg` 14px (dialogs), `--sk-radius-card` **18px** (cards, panels), `--sk-radius-pill` 999px (buttons, chips, nav).
- Shadows are layered and soft: `--sk-shadow-low` on cards (with a 1px `--sk-color-border` hairline), `--sk-shadow-soft` on popovers, menus and dialogs, `--sk-shadow-accent` under primary buttons. `--sk-elevation-1/-2` remain declared for compatibility but components do not read `-2`.

## Colour tokens (CSS variables; themes override values only)
The kit's default tokens are a warm paper palette with one deep-teal accent (read `tokens.css`). Both apps override them with the **same** palette by human decision (news-page Requirement 13): a cool slate page (`--sk-color-bg` #eef1f4 light, #11161c dark) with a rust-orange accent (`--sk-color-accent` #b3430b light, #ff9a5c dark). `apps/openimmi/src/theme.css` and `apps/glovebox/src/theme.css` carry copied values, with no cross-app import. Do not copy values elsewhere; read the CSS.

Status uses paired tokens `--sk-color-status-{overdue,due-soon,upcoming,done}-fg` and `-bg` (soft tint). Chips are tinted pills with icon plus word, never colour alone.

Contrast: `CONTRAST_MATRIX` in `contrast.ts` lists every required pair for the kit, OpenImmi and Glovebox in light and dark (text 4.5:1; focus and `border-strong` 3:1). `ui-P61` fails the suite with theme, scheme and pair named. Never hard-code a colour literal in component CSS.

- App `theme.css` changes token values only, never component CSS, and lists only names in `DESIGN_TOKEN_NAMES`. `config.theme` stays `{}`. Each app's theme is tested for completeness and contrast on its own; the two apps share one palette (human decision, news-page Requirement 13, superseding the ui-visual-refresh rule that Glovebox keeps a different accent). Respect `prefers-color-scheme` with the `data-theme` override.

## Icons and flags
- **Lucide** via `lucide-react` (ISC), imported per icon, stroke 1.75, size 16/20. Status icons: overdue `AlertCircle`, due soon `Clock`, upcoming `CalendarDays`, done `CheckCircle2`.
- Country flags: `country-flag-icons/react/3x2` (MIT) through `FlagIcon`, `aria-hidden`, always beside the visible country name. The app supplies the codes (`flagsForCountries`); the kit holds no country list.

## Components
- Primary button: solid accent pill, `--sk-shadow-accent`, hover `--sk-color-accent-hover`. Secondary: surface pill with hairline.
- Header: sticky, shield logo, app name, optional italic serif tagline (`config.tagline`), pill nav group; active item is a solid `--sk-color-nav-active-bg` pill with icon, text and `aria-current="page"`.
- Focus ring: 2px `--sk-color-focus` outline, 2px offset, always visible. Targets at least 40px high. Dialogs are Radix with focus trap and Escape.
- Document numbers are masked with a reveal button.
- Empty states: a small line icon, one sentence, one primary action. Loading: skeleton rows. Errors: plain sentence from an error code, a retry action, and what is safe.

## Motion
Under 150ms, opacity and transform only. `prefers-reduced-motion: reduce` disables all transitions, animations and smooth scrolling. `test/ui.refresh-guard.test.ts` enforces this, plus no colour literals and no inline styles.

## Deviations from planning
- **Shadows on cards.** The original direction said "cards have no shadow". The refresh uses a layered `--sk-shadow-low` plus a hairline on cards, and 18px card radius, to match the Kept reference and lift cards off the warm background.
- **Decoration allowed when token-driven.** The original direction banned decoration that competes with content. Tinted panels, pill shapes and accent shadows are now allowed, provided every value comes from a `--sk-*` token and passes the contrast matrix. Gradient heroes and glassmorphism stay out.
- **Second font.** One variable font became two (Source Sans 3 plus Source Serif 4 for display), both self-hosted with Cyrillic.
- **New token names** (`-bg-deep`, `-surface-2`, `-nav-active-*`, `--sk-radius-card`, `--sk-radius-pill`, `--sk-shadow-*`, `--sk-font-display`, `--sk-eyebrow-tracking`) are required in every theme's coverage. Old names were kept.
