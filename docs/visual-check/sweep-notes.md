# Route sweep notes (task 12.2)

Dev server http://localhost:5173 (OpenImmi), demo vault loaded through "Try the demo". Chrome DevTools MCP cannot save screenshots inside the repo, so screens were inspected inline and measured with an in-page script (no code or files changed in the app).

Method per run: set `data-theme` to `light` or `dark`, set the viewport with `emulate`, visit `#/welcome`, `#/dashboard`, `#/library`, `#/timeline`, `#/members`, `#/settings`, `#/privacy`, wait 500 ms, then record: horizontal page scroll (`scrollWidth > clientWidth`), elements whose right edge is past the viewport (outside the nav), elements with `overflow-x: hidden` or ellipsis that truncate (excluding `.sk-visually-hidden`), the body background (confirms the theme switched), `lang`, and the heading font.

| Viewport | Scheme | Locale | Routes | Horizontal scroll | Clipped text | Notes |
|---|---|---|---|---|---|---|
| 1280 | light | en | 7 | none | none | |
| 1280 | dark | en | 7 | none | none | Privacy inspected inline in dark |
| 1280 | light, dark | uk | 7 each | none | none | Switched in Settings > Language |
| 390 (mobile, DPR 2) | light, dark | en | 7 each | none | none | Nav group scrolls inside itself (751 px content in about 340 px) |
| 390 | light, dark | uk | 7 each | none | none | h1, h2 and tagline use `Source Serif 4 Variable` |
| 640 (200% zoom at 1280) | light, dark | en | 7 each | none | none | |

Focus ring: for the first 40 focusable elements on dashboard, library and settings, in light and dark at 1280, `focus({focusVisible:true})` gave a 2 px outline or a box-shadow on every element. No element without a ring.

Touch targets at 390: inputs report 13 px (checkbox/radio inputs in library filters, 18 px in settings) and one inline link ("Check the official guidance", 22 px). The inputs are native controls inside larger labels, so the label is the target, but the label height was not measured.

## Not reachable with the demo vault
The session-state screens needs-permission, conflict, wrong-app, too-large and blocked need a real folder or injected adapter failures, so they were not visited. They are covered by the jsdom smoke tests only. The welcome page news area shows its error notice (no Worker under Vite), as in 12.1.

## Side effects of the MCP
`emulate` with a new viewport reloads the page, which drops the in-memory demo vault and the chosen language. The sweep reopened the demo each time.
