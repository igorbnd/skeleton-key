# news-page visual check (partial)

Dev server on http://localhost:5173 (OpenImmi), Chrome DevTools MCP, dark scheme, `en`, narrow window.
Screenshots could not be saved into the repo (MCP roots), so findings only.

Seen and measured:
- `#/news`: one `h1` ("Official news"), back link to `#/welcome` (40 px high), banner with flag and Change, error state with Try again (the Vite dev server has no `/api/news`). No horizontal scroll.
- `#/welcome`: `[data-slot="news-link"]` card present, no panel, link 40 px high, no horizontal scroll.
- `#/privacy`: News link `#/news` present, no horizontal scroll.
- New palette applied: computed `--sk-color-accent` `#ff9a5c`, `--sk-color-bg` `#11161c` (dark).

Not covered, for the human: light scheme, `uk` text at 390 px, items list with real data (needs the deployed Worker or `wrangler dev`), header nav with a session at 390 px, keyboard walk, Dashboard end card.
