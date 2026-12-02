# Requirements Document

## Introduction

The OpenImmi interface looks plain. This spec restyles the kit shell and screens (welcome, dashboard, library, timeline, members, settings, privacy, news) after the reference page "Kept" (https://kept-jhjl.onrender.com/), and adds country flag icons next to country names.

The reference look, measured in the browser: warm cream page background (#f7f3ec, deeper #efe8dc), near-white surfaces (#fffdf9, #fbf8f2), warm ink text (#1d2422, #3a423f, muted #6c716b), warm hairlines (#e9e1d3), a teal accent (#0e5a57, hover #0a4643, soft #e4efed, tint #f1f7f5), and green, amber and red status colours with soft tints. Headings use a serif display face (weight 500, h1 64px with -0.03em tracking, h2 26px), body text is a 15px / 1.5 sans, with a caps eyebrow label and an italic serif tagline. Cards have an 18px radius and layered soft shadows. Buttons are pills with a solid accent, inset highlight and accent-tinted drop shadow. The layout has a sticky header (logo, wordmark, vertical rule, italic tagline on the left; a pill-shaped segmented nav on the right with a solid dark active pill), a hero (eyebrow, large serif title, lead paragraph, elevated callout card), a three-column card grid with a tinted panel and a rounded status chip, numbered circular steps under a hairline, and a two-line muted footer.

The refresh is delivered mostly as design tokens and kit component CSS. The OpenImmi theme expresses the Kept look through tokens only. Glovebox keeps its own distinct theme. The kit defaults improve too, so the starter template looks good without a theme.

This spec changes the look, not the product behaviour. Constraints from workspace steering apply: domain-free kit (D-13), apps theme through tokens only, no remote fonts or CDNs, unchanged CSP, WCAG AA, all strings through i18n.

## Glossary

- **Kit**: the package `@skeleton-key/kit` in `packages/skeleton-key`.
- **Kit_UI**: the shell and screens under `packages/skeleton-key/src/ui`.
- **Token**: a CSS custom property named in `DESIGN_TOKEN_NAMES` (`packages/skeleton-key/src/ui/theme/index.ts`), for example `--sk-color-bg`.
- **Kit_Default_Theme**: the token values in `tokens.css` and `tokens.dark.css`, applied when an app supplies no overrides.
- **OpenImmi_Theme**: `apps/openimmi/src/theme.css`, which overrides Token values only.
- **Glovebox_Theme**: `apps/glovebox/src/theme.css`.
- **Display_Font**: the self-hosted serif face used for headings, the wordmark tagline and the hero title. It has Latin and Cyrillic coverage.
- **Body_Font**: the self-hosted sans face used for body text.
- **Header**: the sticky top bar of the shell.
- **Segmented_Nav**: the pill-shaped navigation group in the Header.
- **Hero**: the welcome-page introduction block (eyebrow, title, lead, callout card).
- **Callout_Card**: the elevated card beside or below the Hero text.
- **Card_Grid**: a responsive grid of cards with a tinted panel on top and a Status_Chip.
- **Status_Chip**: the rounded chip showing a status as text plus an icon.
- **Steps_Row**: a row of numbered circular steps under a hairline.
- **Flag_Icon**: the Kit_UI component that renders a decorative SVG flag for a country code.
- **Country_Banner**: the "Showing news for … · Change" banner in the news module.
- **Country_Picker**: the control that lets the user choose a news country.
- **Settings_News_Section**: the news-country section of the Settings screen.
- **News_Sources_Config**: the app's news sources file (for OpenImmi, `apps/openimmi/config/news-sources.json`), whose top-level keys are the offered country codes.
- **Contrast_Tests**: the existing tests `ui.contrast.property.test.ts` and `ui.theme.test.ts` (ui-P64 and the theme contrast checks).
- **CSP**: the Content-Security-Policy in each app's `public/_headers`.
- **Visual_Check**: the verification pass through the browser MCP described in Requirement 13.

## Requirements

### Requirement 1: Warm palette tokens

**User Story:** As a user, I want a warm, paper-like colour scheme, so that the app feels calm and trustworthy.

#### Acceptance Criteria

1. THE Kit_Default_Theme SHALL define light-mode Token values for page background, deeper background, surface, secondary surface, text, secondary text, muted text, hairline border, accent, accent hover, accent soft tint and accent faint tint, derived from the reference palette (#f7f3ec, #efe8dc, #fffdf9, #fbf8f2, #1d2422, #3a423f, #6c716b, #e9e1d3, #0e5a57, #0a4643, #e4efed, #f1f7f5).
2. THE Kit_Default_Theme SHALL define foreground and soft-background Token values for the overdue, due-soon, upcoming and done statuses, derived from the reference red (#b0452f), amber (#a8661a), teal (#0e5a57) and green (#2c8a57) with soft tints (#f8e6e0, #f8ecd9, #e4efed, #e2f2e7).
3. WHEN a status foreground in the reference palette does not reach the contrast required by Requirement 12, THE Kit_Default_Theme SHALL use the nearest darker value that reaches it, and THE design document SHALL record each adjusted value.
4. THE Kit_Default_Theme SHALL define a matching warm dark palette in `tokens.dark.css` for the system dark preference and for the explicit `data-theme='dark'` choice.
5. THE Kit_Default_Theme SHALL define any new token (for example the deeper background, accent hover, accent soft tint, card shadow, pill radius) under a `--sk-` name and SHALL add the name to `DESIGN_TOKEN_NAMES`.
6. THE Kit_UI SHALL reference colours only through Tokens, with no hard-coded colour literals in component CSS.

### Requirement 2: Typography with Latin and Cyrillic

**User Story:** As a Ukrainian-speaking user, I want headings in an elegant serif that renders my language correctly, so that the interface looks as designed in both Ukrainian and English.

#### Acceptance Criteria

1. THE Kit SHALL self-host a Display_Font serif that includes Latin and Cyrillic glyphs, with candidates Source Serif 4 and Literata, and THE design document SHALL record the chosen face, its licence and its version.
2. THE Kit SHALL NOT use Fraunces for any heading, because Fraunces has no Cyrillic glyphs.
3. THE Kit_UI SHALL apply the Display_Font to the h1 and h2 headings, the Hero title and the italic tagline in the Header.
4. THE Kit_UI SHALL apply the Body_Font to body text, form controls, navigation and chips, and THE Body_Font SHALL include Latin and Cyrillic glyphs.
5. THE Kit_UI SHALL render the h1 with weight 500 and tracking of -0.03em, the h2 at 26px, the body at 15px with line-height 1.5, and the eyebrow label in capitals with wide letter-spacing, as Token-driven values.
6. WHILE the viewport is narrower than 640px, THE Kit_UI SHALL reduce the h1 size so that the longest Ukrainian h1 string in the locale files fits without horizontal scrolling.
7. WHEN the Ukrainian locale is active, THE Kit_UI SHALL render every heading in the Display_Font, and a test SHALL assert that the computed `font-family` of each heading level starts with the Display_Font family.
8. THE Kit SHALL declare the Display_Font and Body_Font through fonts bundled from npm packages, with `font-src 'self'` unchanged in the CSP.
9. IF a Display_Font file fails to load, THEN THE Kit_UI SHALL fall back to a system serif stack declared in the font Token, and layout SHALL remain usable.

### Requirement 3: Shape, depth and buttons

**User Story:** As a user, I want rounded cards, pill buttons and soft shadows, so that the interface feels friendly and clear.

#### Acceptance Criteria

1. THE Kit_Default_Theme SHALL define a card radius Token of 18px, a pill radius Token of 999px, and two layered shadow Tokens (a 1px/2px low shadow and a larger soft shadow) matching the reference.
2. THE Kit_UI SHALL render cards and panels with the card radius, a 1px warm hairline border and the low shadow.
3. THE Kit_UI SHALL render primary buttons as pills with a solid accent background, an inset highlight and an accent-tinted drop shadow.
4. WHEN the pointer hovers over a primary button, THE Kit_UI SHALL switch its background to the accent hover Token.
5. THE Kit_UI SHALL render secondary buttons as pills with a surface background and a hairline border.
6. THE Kit_UI SHALL keep every interactive target at least 40px high.
7. THE Kit_UI SHALL draw dialogs, popovers and menus with the large soft shadow Token.

### Requirement 4: Sticky header and segmented navigation

**User Story:** As a user, I want a clear sticky header with pill navigation, so that I always know where I am.

#### Acceptance Criteria

1. THE Header SHALL stay at the top of the viewport while the page scrolls.
2. THE Header SHALL show, from the left, a shield logo, the app name from config, a vertical rule and an italic serif tagline.
3. WHERE the app config provides a tagline message key, THE Header SHALL show the tagline, and WHERE it provides none, THE Header SHALL omit the tagline and the vertical rule.
4. THE Header SHALL show the Segmented_Nav on the right, as a pill-shaped group with a hairline border.
5. WHILE a route is active, THE Segmented_Nav SHALL render that route's item as a solid dark pill with text and an icon, and set `aria-current="page"`.
6. THE Segmented_Nav SHALL stay operable by keyboard with a visible focus ring on each item.
7. WHILE the viewport is narrower than 720px, THE Header SHALL keep every nav item reachable, by wrapping the Segmented_Nav onto a second row or by horizontal scrolling inside the group, without clipping labels.
8. THE Header SHALL take every visible string, including the tagline and logo label, from i18n.
9. THE shield logo SHALL be generic and SHALL contain no domain vocabulary.

### Requirement 5: Welcome page layout

**User Story:** As a first-time visitor, I want a welcoming hero and clear next steps, so that I understand the product and can start within seconds.

#### Acceptance Criteria

1. THE Hero SHALL show an eyebrow label, a large serif title, a lead paragraph and a Callout_Card, with the Callout_Card beside the text at widths of 960px and above and below the text at narrower widths.
2. THE Callout_Card SHALL be elevated with the large soft shadow Token and SHALL contain the privacy promise and the primary actions "Open folder" and "Try demo".
3. THE welcome page SHALL show a Card_Grid of three columns at widths of 960px and above, two columns from 640px, and one column below 640px.
4. THE Card_Grid cards SHALL each show a tinted panel on top, a title, a short description and a Status_Chip.
5. THE welcome page SHALL show a Steps_Row of three numbered circular steps in three columns under a hairline, collapsing to one column below 640px.
6. THE welcome page SHALL end with a footer of two lines of small muted text, which carry the disclaimer required by the product boundaries and the existing privacy line.
7. WHERE the app config enables news, THE welcome page SHALL show the news panel within the new layout, and WHERE news is null, THE welcome page SHALL omit it.
8. THE welcome page SHALL take every string from i18n, and Ukrainian strings up to 40% longer than the English ones SHALL wrap without clipping any button, chip or step.
9. THE welcome page SHALL keep its current behaviour for the capability check, the privacy promise, "Open folder" and "Try demo".

### Requirement 6: Refreshed screens

**User Story:** As a user, I want the dashboard, library, timeline, members, settings and privacy screens to match the new look, so that the product feels consistent.

#### Acceptance Criteria

1. THE Kit_UI SHALL restyle the dashboard, library, detail panel, timeline, members, settings, privacy panel, session-state screens and dialogs with the card, pill, shadow and type Tokens from Requirements 1 to 3.
2. THE Status_Chip SHALL render as a rounded pill with a tinted soft background, the status foreground as text, an icon and a word.
3. THE Kit_UI SHALL keep the empty, loading and error states of every screen, restyled with the new Tokens.
4. THE Kit_UI SHALL keep all existing behaviour, routes, i18n keys and accessible names, except for keys added by this spec.
5. WHILE the viewport is narrower than 640px, THE Kit_UI SHALL lay out the library list and detail panel in a single column without horizontal scrolling.

### Requirement 7: Country flag icons

**User Story:** As a user, I want to see a flag beside each country name, so that I can recognise my country at a glance.

#### Acceptance Criteria

1. THE Kit_UI SHALL provide a Flag_Icon component that takes an ISO 3166-1 alpha-2 country code and renders an inline SVG flag.
2. THE Flag_Icon SHALL set `aria-hidden="true"` and an empty alternative text, so that the visible country name stays the accessible name.
3. IF the country code is unknown, empty or malformed, THEN THE Flag_Icon SHALL render a neutral fallback glyph, with the same size and `aria-hidden`.
4. THE Flag_Icon SHALL perform no network request, and THE flag artwork SHALL be bundled with the app as inline SVG.
5. THE Country_Banner SHALL show a Flag_Icon next to the country name.
6. THE Country_Picker SHALL show a Flag_Icon next to each country option and next to the selected country.
7. THE Settings_News_Section SHALL show a Flag_Icon next to the country name.
8. THE Kit SHALL NOT hard-code a country list, and THE set of flags available to an app SHALL come from the country codes in its News_Sources_Config.
9. WHERE a country code appears in the News_Sources_Config, THE Flag_Icon SHALL render its flag, and WHERE an app has no news config, THE Kit SHALL bundle no flags for that app.
10. THE Flag_Icon SHALL render at a fixed size with a hairline outline, so that white-dominant flags stay visible on the cream surface in light and dark modes.
11. THE country name SHALL remain visible text beside every Flag_Icon.

### Requirement 8: OpenImmi theme and Glovebox theme

**User Story:** As the template author, I want the OpenImmi theme to carry the Kept look and Glovebox to stay distinct, so that the template proves it is configurable.

#### Acceptance Criteria

1. THE OpenImmi_Theme SHALL express the Kept look by overriding Token values only, and `config.theme` SHALL stay `{}`.
2. THE OpenImmi_Theme SHALL define the light and dark palettes, matching the Kit_Default_Theme structure, for the system preference and for the explicit `data-theme` choices.
3. THE Glovebox_Theme SHALL keep a visibly different palette and accent from the OpenImmi_Theme.
4. THE Kit_Default_Theme SHALL look finished without any app override, and the starter template SHALL render with the Kit_Default_Theme only.
5. WHEN an app theme overrides a Token, THE Kit_UI SHALL honour it in every refreshed component, with no component CSS in `apps/*/src/theme.css`.
6. THE Kit SHALL contain no domain vocabulary in new CSS class names, message keys, comments or assets, and the foundation guard SHALL pass.
7. THE app theme files SHALL list only names present in `DESIGN_TOKEN_NAMES`.

### Requirement 9: Self-hosted assets and privacy

**User Story:** As a privacy-conscious user, I want the new look to add no third-party requests, so that the privacy promise stays true.

#### Acceptance Criteria

1. THE Kit and apps SHALL load all fonts, icons and flags from the app's own origin, with no CDN, remote font or remote image.
2. THE design document SHALL justify each new font and icon package, record its licence (MIT, ISC or OFL), version and a check that it makes no network calls, and THE `THIRD_PARTY_LICENSES.md` file SHALL list it.
3. THE CSP in each app's `public/_headers` SHALL stay unchanged: `style-src 'self'`, the one pinned `style-src-elem` hash, `font-src 'self'`, `img-src 'self' blob: data:` and `connect-src 'self'`.
4. THE Kit_UI SHALL introduce no inline `style` attributes, no inline `<style>` elements and no `unsafe-inline` allowance.
5. IF a build produces a stylesheet whose pinned hash differs from the value checked by `scripts/check-style-hash.ts`, THEN THE build SHALL fail with the existing error, and the hash SHALL be re-pinned only through the documented process.
6. THE Visual_Check SHALL confirm through the Privacy panel and DevTools that the page makes 0 requests to other origins.
7. THE Kit SHALL add no logging of vault data in new code.

### Requirement 10: Accessibility

**User Story:** As a user with low vision or a vestibular disorder, I want readable contrast and calm motion, so that I can use the app comfortably.

#### Acceptance Criteria

1. THE Kit_UI SHALL show a visible focus ring of 2px with a 2px offset on every interactive element, including pill buttons, the Segmented_Nav items and the Country_Picker options, in light and dark.
2. THE Status_Chip SHALL show status as a word plus an icon, never colour alone.
3. WHILE `prefers-reduced-motion: reduce` is set, THE Kit_UI SHALL disable all transitions, animations and smooth scrolling, including hover and header effects.
4. THE Kit_UI SHALL keep motion under 150ms and limited to opacity and transform.
5. THE Kit_UI SHALL keep keyboard operability and Radix focus trapping of all dialogs.
6. THE sticky Header SHALL NOT hide focused elements, and THE Kit_UI SHALL apply a scroll offset to anchored targets equal to the Header height.
7. THE Kit_UI SHALL honour a browser zoom of 200% without loss of content or horizontal scrolling at a 1280px window width.

### Requirement 11: Internationalisation and layout resilience

**User Story:** As a Ukrainian speaker, I want every new label in Ukrainian, so that I never see English fragments or clipped text.

#### Acceptance Criteria

1. THE Kit_UI SHALL route every new user-facing string, including the eyebrow, Hero lead, card titles, step titles, tagline and footer lines, through typed i18n, with entries in both `en` and `uk`.
2. THE missing-key test SHALL pass for en and uk after the refresh.
3. WHERE a new string has a count, THE Kit_UI SHALL use `Intl.PluralRules`, with the Ukrainian one, few, many and other forms.
4. THE Kit_UI SHALL size buttons, chips and nav items by content, with a minimum width and no fixed width, so that longer Ukrainian words never clip.
5. THE Kit_UI SHALL wrap long words in cards and chips without overflowing the container.
6. THE Display_Font SHALL render Ukrainian diacritics and letters (for example "Ї", "Є", "Ґ", "'" ) without fallback glyphs, and a test SHALL check that the font package provides the Cyrillic subset.

### Requirement 12: Contrast guarantees

**User Story:** As a user, I want every text and status colour to be readable, so that the new warm palette does not reduce legibility.

#### Acceptance Criteria

1. THE Contrast_Tests SHALL continue to pass for the Kit_Default_Theme, the OpenImmi_Theme and the Glovebox_Theme in light and dark.
2. THE Contrast_Tests SHALL cover each new Token pair: text on page background, text on deeper background, text on surface and secondary surface, muted text on all of these, accent text on surface, accent-contrast on accent, accent-contrast on accent hover, each status foreground on its soft background, and each status foreground on the page background and surface.
3. THE Kit_UI SHALL meet a contrast ratio of at least 4.5:1 for normal text and at least 3:1 for large text, icons, focus rings and UI component boundaries.
4. FOR ALL token pairs listed in the contrast matrix, THE contrast function SHALL return the same ratio when the foreground and background are swapped, and a value between 1 and 21 (invariant property).
5. IF an app theme override fails a required pair, THEN THE Contrast_Tests SHALL fail and name the theme, mode and pair.
6. WHILE the active Segmented_Nav pill is solid dark, THE Kit_UI SHALL meet 4.5:1 between its text and its background in light and dark.

### Requirement 13: Visual verification

**User Story:** As the maintainer, I want evidence that the result matches the reference, so that the refresh is checked, not assumed.

#### Acceptance Criteria

1. WHEN the refresh is implemented, THE maintainer's Visual_Check SHALL visit every route (welcome, dashboard, library, timeline, members, settings, privacy, and each session-state screen) through the browser MCP, with the demo vault loaded.
2. THE Visual_Check SHALL cover light and dark modes, at a desktop width of 1280px and a mobile width of 390px, in English and Ukrainian.
3. THE Visual_Check SHALL compare the welcome page with a screenshot of the reference page and SHALL record the differences and fixes in the usage log.
4. THE Visual_Check SHALL record screenshots or notes for each route and mode under `docs/` and SHALL list any issue against `design.md`.
5. IF a Visual_Check finds clipped text, horizontal scrolling, or a contrast failure, THEN the issue SHALL be fixed before the spec is closed.

### Requirement 14: Regression safety

**User Story:** As the maintainer, I want the restyle to leave behaviour and tests intact, so that the hackathon demo stays reliable.

#### Acceptance Criteria

1. WHEN the refresh is complete, THE `pnpm test`, `pnpm lint` and `pnpm typecheck` commands SHALL pass.
2. THE foundation guard (`foundation.test.ts` and the ESLint import rules) SHALL pass.
3. THE jsdom smoke tests (`*.test.tsx`) SHALL pass without changes to their assertions, except for assertions on text or structure that the spec deliberately changes.
4. THE Flag_Icon tests SHALL assert for a representative set of codes, an unknown code, an empty string and a lowercase code: that the output is an SVG, that `aria-hidden` is "true", that the fallback renders for unknown codes, and that no `fetch`, `XMLHttpRequest` or `<img src>` request occurs during render.
5. FOR ALL strings given as country codes, THE Flag_Icon SHALL render without throwing and SHALL return either a flag or the fallback (error-condition property).
6. THE tests SHALL follow the naming conventions `ui-P<n> <module>: <property>`, with new properties numbered from the next free `ui-P` number.
7. THE build of `apps/openimmi` and `apps/glovebox` SHALL succeed, and THE bundle-size increase from fonts and flags SHALL be recorded in the design document.

## Deviations from planning

| Deviation | Why | Impact |
|---|---|---|
| A second font, a serif Display_Font, is added to `design.md`'s "one self-hosted variable font" rule. | The reference look depends on a serif display face. Fraunces has no Cyrillic, so a Latin and Cyrillic serif (Source Serif 4 or Literata) is needed for the Ukrainian audience. | `design.md` Type section is updated by this spec. Adds one font package and a few hundred KB of precached assets. |
| `design.md` says "Cards have no shadow", "radius-md 8px for cards" and "one soft shadow only for popovers and dialogs". The reference uses 18px card radius and low layered shadows on cards. | The Kept look needs depth on cards. | `design.md` Spacing, radius and elevation section is updated. Token names stay under `--sk-`. |
| `design.md` palette (`#FBFAF7` paper, `#0F5C6E` accent) is replaced by the warm cream and teal palette. | Matches the reference. | Colour table in `design.md` is updated. Contrast tests are extended. |
| `design.md` says "Avoid the generic dashboard look" and "no decoration"; the hero, tinted card panels and numbered steps add decoration. | The reference page uses them for hierarchy. They stay content-led and token-driven. | Review against `design.md` in the Visual_Check. |
| New dependency: self-hosted serif font package (`@fontsource-variable/source-serif-4` or `@fontsource-variable/literata`, OFL). | Requirement 2. | Needs licence entry, network-call check, and justification in the design (Requirement 9.2). |
| New dependency: `country-flag-icons` (MIT) for SVG flags, imported per country from the News_Sources_Config set. | Emoji flags do not render on Windows. | Needs licence entry and network-call check. The set is derived from config, so the kit stays free of a hard-coded country list. |
| The Header gains an optional tagline message key in `AppConfig`. | The reference shows an italic tagline beside the wordmark. | Small, generic, optional `AppConfig` addition. Apps without it show no tagline. |
| Some kit keys and `boundary-phrases` may need new strings for the hero, cards and steps. | Requirement 5. | New `en` and `uk` keys. The boundary-phrase test must still pass (no eligibility wording). |
