# folder-guide visual check

Run 2026-12-03 through the Chrome DevTools MCP against the human's dev server (`http://localhost:5173/`, OpenImmi).
Screenshots could not be saved to disk: the MCP's workspace roots do not include this repository (`Access denied ... not within any of the configured workspace roots`). They were inspected inline only.

## Checked
| Check | Viewport / theme / locale | Result |
|---|---|---|
| Guide top: title, back link, intro, TOC, first section, skipped-names list | 1280 px, dark (system), en | Renders as designed. Display font on h1 and h2, tokens only. |
| Guide top and TOC | 390 px, light, en | Renders. TOC is a normal block above the content. |
| Horizontal page scroll | 390 px, light | None (`scrollWidth` 390 = `clientWidth` 390), no element extends past the viewport. |
| Welcome: "Where do I start?" block present, one link to `#/guide` | 390 px | Present, no horizontal scroll. |
| Privacy panel: one link to `#/guide` | 390 px | Present, no horizontal scroll. |
| Ten sections, example `<pre>` present | 390 px | Yes. |

## Issue found and fixed
- On wide screens the sticky TOC (ten entries with summaries) is taller than a 900 px viewport, so its lower entries would sit below the fold. Fixed in `guide.css`: `max-height: calc(100vh - header - space)` and `overflow-y: auto`.

## Not checked (needs a human or a longer session)
- Ukrainian (`uk`) rendering of the guide at both widths, and dark mode at 390 px.
- Light mode at 1280 px; the example block, notes and tables as screenshots; cloud and source sections with and without the repository link.
- Header nav with a session open at 390 px, and the keyboard walk (skip link, TOC, headings, example block). The keyboard path is covered by `ui.guide.test.tsx` (focus moves to the heading, hash stays `#/guide`).
- The privacy panel's "0 other sites" with the live monitor.
