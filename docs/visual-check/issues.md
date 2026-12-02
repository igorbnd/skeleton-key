# Visual issues (task 12.2)

Status: open unless marked resolved by task 12.3. Source: `sweep-notes.md`.

| # | Severity | Where | Issue (against design.md) | Status |
|---|---|---|---|---|
| 1 | High | Header at 390 px, all routes | The brand name "OpenImmi" wraps to "OpenI / mmi" because the tagline and rule take the width. The name must not break; the tagline should wrap or hide below 720 px. | resolved 12.3: tagline and rule hidden below 720 px, name no-wrap |
| 2 | Medium | Demo banner at 390 px | The info icon sits on its own line above the text "Demo: nothing is saved." The icon and text should stay on one row. | resolved 12.3: banner text basis reduced, icon and text share a row |
| 3 | Medium | Library category list (OpenImmi) | Icons `stamp`, `scan-line`, `syringe`, `folder-open` (and other config icon names) render as a generic question-mark circle, so "Visas & permits", "Evidence", "Microchip record" and "Rabies vaccination record" share one placeholder. Add the icons to the kit icon map. | resolved 12.3: neutral Lucide names added to kit resolver |
| 4 | Low | Privacy page at 1280 px | Content column is about 700 px wide, leaving the right half of the page empty; paragraphs are narrower still (about 520 px) inside the cards. Consider a two-column layout or a wider card. | resolved 12.3: column widened to 64rem |
| 5 | Low | Heading focus after navigation | The h1 shows a full-width 2 px focus box after route change (programmatic focus). Intended for screen readers; consider `:focus:not(:focus-visible)` for the heading only. | resolved 12.3: no focus ring on the programmatic h1 focus |
| 6 | Low | Library filters, Settings, Timeline link at 390 px | Native checkbox and radio inputs measure 13 to 18 px, and the "Check the official guidance" link 22 px, below the 40 px minimum (design.md). Confirm the surrounding label gives 40 px, otherwise pad the label or link. | resolved 12.3: labels with checkbox or radio and .sk-link are 40 px high |
| 7 | Low | Mobile nav | The segmented nav scrolls horizontally with no visual cue; the last items ("Members", "Settings", "Where is my data?") are hidden until scrolled. Consider a fade edge or scroll-snap to the active item. | resolved 12.3: edge fade mask and scroll-snap under 720 px |
| 8 | Info | Language choice in demo | The chosen language is not kept after a reload in demo mode (no vault, preference not read before first paint). Not a visual defect. | noted |
| 9 | Info | Session-state screens | Not reachable with the demo vault; not swept visually. | noted |

No clipped text, horizontal scrolling or missing focus ring was found at 1280, 390 or 640 px (200% zoom), in light or dark, English or Ukrainian.

Task 12.4 (third-party requests) is separate. The Privacy panel already showed "No requests to other sites." for http://localhost:5173 during this sweep.

Re-check (12.3): demo vault, library at 390 px, dark, English: name on one row, banner on one row, all category icons resolve, no horizontal scroll, fade cue on the nav. Eyebrow-before-heading follow-up deferred: the h1 is rendered by the shell above each screen, so placing the welcome eyebrow before it needs a shell-level slot; not worth the test churn now.
