# Welcome page vs reference (task 12.1)

Reference: https://kept-jhjl.onrender.com/ . Local: http://localhost:5173/ (OpenImmi dev server). 1280 px wide, light mode, full-page screenshots through the Chrome DevTools MCP. The MCP could not write into the repo (outside its configured roots), so screenshots were inspected inline and are not saved as files.

## Differences and fixes

| # | Difference | Fix |
|---|---|---|
| 1 | Page h1 was bold (700) at 2.07rem, 30ch max. Reference uses a large, light display serif. The `.sk-heading` rule overrode the base h1 rule from task 2.2. | `.sk-heading` in `app/shell.css` now uses `--sk-font-display`, weight 500, `clamp(2.3rem, 1.6rem + 2.5vw, 4rem)`, `-0.03em`, max-width 28ch. |
| 2 | Content column was 70rem with 24 px side padding, leaving the page narrower than the reference (32 px margins, full width). | `.sk-main` max-width 80rem, 32 px side padding. |
| 3 | Card grid stretched all three cards to the tallest, leaving empty space in cards 2 and 3. | `.sk-welcome-cards` uses `align-items: start`. |
| 4 | Step numbers were solid filled discs. Reference uses outlined circles above the step title. | Outlined circle (accent border, transparent fill), step stacked vertically. |

## Not fixed (needs markup, outside tokens/CSS only)
- Reference puts the eyebrow above the h1. Here the h1 comes from the shell (`.sk-heading`) and the eyebrow is inside the welcome screen, so it sits below. Moving it needs a shell/screen markup change. Logged for follow-up.
- Reference header has a pill nav group on the right. The welcome page here has no nav before a vault is open, by design.
- News panel shows an error notice because no news Worker runs under the Vite dev server. Expected.
