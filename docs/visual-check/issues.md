# Visual issues (task 12.2)

Status: open unless marked resolved by task 12.3. Source: `sweep-notes.md`.

| # | Severity | Where | Issue (against design.md) | Status |
|---|---|---|---|---|
| 1 | High | Header at 390 px, all routes | The brand name "OpenImmi" wraps to "OpenI / mmi" because the tagline and rule take the width. The name must not break; the tagline should wrap or hide below 720 px. | open |
| 2 | Medium | Demo banner at 390 px | The info icon sits on its own line above the text "Demo: nothing is saved." The icon and text should stay on one row. | open |
| 3 | Medium | Library category list (OpenImmi) | Icons `stamp`, `scan-line`, `syringe`, `folder-open` (and other config icon names) render as a generic question-mark circle, so "Visas & permits", "Evidence", "Microchip record" and "Rabies vaccination record" share one placeholder. Add the icons to the kit icon map. | open |
| 4 | Low | Privacy page at 1280 px | Content column is about 700 px wide, leaving the right half of the page empty; paragraphs are narrower still (about 520 px) inside the cards. Consider a two-column layout or a wider card. | open |
| 5 | Low | Heading focus after navigation | The h1 shows a full-width 2 px focus box after route change (programmatic focus). Intended for screen readers; consider `:focus:not(:focus-visible)` for the heading only. | open |
| 6 | Low | Library filters, Settings, Timeline link at 390 px | Native checkbox and radio inputs measure 13 to 18 px, and the "Check the official guidance" link 22 px, below the 40 px minimum (design.md). Confirm the surrounding label gives 40 px, otherwise pad the label or link. | open |
| 7 | Low | Mobile nav | The segmented nav scrolls horizontally with no visual cue; the last items ("Members", "Settings", "Where is my data?") are hidden until scrolled. Consider a fade edge or scroll-snap to the active item. | open |
| 8 | Info | Language choice in demo | The chosen language is not kept after a reload in demo mode (no vault, preference not read before first paint). Not a visual defect. | noted |
| 9 | Info | Session-state screens | Not reachable with the demo vault; not swept visually. | noted |

No clipped text, horizontal scrolling or missing focus ring was found at 1280, 390 or 640 px (200% zoom), in light or dark, English or Ukrainian.

Task 12.4 (third-party requests) is separate. The Privacy panel already showed "No requests to other sites." for http://localhost:5173 during this sweep.
