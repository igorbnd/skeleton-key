---
inclusion: fileMatch
fileMatchPattern: "**/{news,worker}/**"
---
# News rules

Sources and verified facts: #[[file:planning/research/news-sources.md]]. Design: #[[file:planning/architecture.md]] §6a (D-11, D-12).
- The Worker is the only server code. `/api/news?country=XX` depends only on the country code. `/api/where` returns `request.cf.country`, `no-store`, never logged or stored, and the client calls it only before the user has chosen a country.
- Summaries are plain text: strip HTML on the server. The UI renders text only, never `dangerouslySetInnerHTML`.
- Output URLs must match the source's host allowlist (`www.gov.uk`). Links use `rel="noopener noreferrer"`.
- Fetch politely: at most 1 request per second, a generic User-Agent naming the repo. Atom hourly, Content API watched pages daily.
- On fetch failure keep the last good data in KV.
- Tests use recorded fixtures committed to the repo, never the network.
- Show the OGL attribution. Verify the wording before launch and record its source.
- Confirm each watched page path via `https://www.gov.uk/api/content/<path>` before adding it.
