---
inclusion: fileMatch
fileMatchPattern: "{packages/skeleton-key/src/ui/**,apps/*/src/theme.css}"
---
# Design direction

**Feel:** a well-kept paper file on a clean desk. Calm, trustworthy, document-like. Readers may be stressed and reading in a second language, so: short lines, generous spacing, plain words, no decoration that competes with content. Avoid the generic dashboard look (no gradient hero, no glassmorphism, no emoji icons).

## Type
- One self-hosted variable font with Latin and Cyrillic: **Source Sans 3 Variable** (`@fontsource-variable/source-sans-3`, OFL). No remote fonts.
- Scale (rem, 1.2 ratio): 0.833 caption · 1 body (16px, line-height 1.55) · 1.2 label/lead · 1.44 h3 · 1.73 h2 · 2.07 h1. Weights 400, 600, 700. Tabular numerals for dates. Max line length 70ch.

## Spacing, radius, elevation
- 4px base: `--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: `--radius-sm` 4px (inputs, chips), `--radius-md` 8px (cards, panels), `--radius-lg` 14px (dialogs). Status chips are 999px.
- Elevation: borders first (1px `--border`). One soft shadow `--shadow-pop` only for popovers and dialogs. Cards have no shadow.

## Colour tokens (CSS variables; themes override tokens only)
| Token | Light | Dark |
|---|---|---|
| `--bg` | #FBFAF7 (paper) | #12171D |
| `--surface` | #FFFFFF | #1A2129 |
| `--text` | #1B2430 | #E8ECF0 |
| `--text-muted` | #4B5563 | #A8B3BF |
| `--border` | #D9D6CE | #2E3844 |
| `--accent` (one accent) | #0F5C6E | #6CC4D6 |
| `--accent-contrast` | #FFFFFF | #0B1115 |
| `--status-overdue` | #B42318 | #FF8A80 |
| `--status-due-soon` | #8A5300 | #F2B24C |
| `--status-upcoming` | #1D5FA8 | #7DB4F0 |
| `--status-done` | #2F6B3C | #8FCB9B |
Each status token must reach 4.5:1 against `--bg` and `--surface` in its mode. A unit test checks contrast for every theme. Status chips use a tinted background (`color-mix` of the token at 12%) plus the token as text and border, an icon and a word.
- Themes (app `theme.css`) change token values only, never component CSS. Respect `prefers-color-scheme`, with a manual override in Settings.

## Icons
One self-hosted set: **Lucide** via `lucide-react` (ISC), imported per icon. Stroke 1.75, size 16/20. Status icons: overdue `AlertCircle`, due soon `Clock`, upcoming `CalendarDays`, done `CheckCircle2`.

## Components
- Focus ring: 2px `--accent` outline with 2px offset, always visible.
- Targets at least 40px high. Dialogs are Radix, with focus trap and Escape.
- Document numbers are masked with a reveal button.
- Empty states: a small line icon, one sentence on what this screen shows, one primary action ("Add documents", "Open a folder"). No cartoon art.
- Loading: skeleton rows, never layout jumps. Errors: plain sentence from an error code, a retry action, and what is safe ("Your files were not changed").

## Motion
Under 150ms, opacity and transform only. Honour `prefers-reduced-motion: reduce` by disabling all transitions and smooth scrolling.
