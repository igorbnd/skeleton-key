# Official news sources for the OpenImmi news feed

Checked on **30 Nov 2026**. These are the feeds the news Worker polls (see `architecture.md` §7). Each country's sources live in `apps/openimmi/config/news-sources.json`.

## United Kingdom (`GB`)
| Source | URL | Status on 30 Nov | Use |
|---|---|---|---|
| UKVI news and communications | `https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=uk-visas-and-immigration` | Valid Atom. The newest entry was 29 Oct, so it updates slowly | Use all items |
| UKVI activity on GOV.UK | `https://www.gov.uk/government/organisations/uk-visas-and-immigration.atom` | Valid Atom, updated daily | **Filter it.** It is noisy (sponsor registers, TB clinics). Keep only items matching keyword rules. Entry IDs carry a `#timestamp` suffix, so de-duplicate on URL plus title |
| Home Office news and communications | `https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=home-office` | Valid Atom, updated daily | **Filter it.** It mixes in crime and policing news. Keep only migration-related items |
| **Watched pages** via the Content API | `https://www.gov.uk/api/content/<path>` | Public. **10 requests per second** limit per client | Poll each listed path daily. Emit "Page updated" when `public_updated_at` changes. This is the reliable way to track the Ukraine schemes and pet travel pages |

Watched page candidates. **Kiro must confirm each path with the Content API before adding it**:
- `/guidance/bringing-your-pet-to-the-uk-from-ukraine` (confirmed to exist)
- `/bring-pet-to-great-britain` (confirmed to exist)
- The Ukraine Permission Extension scheme guidance (path not yet confirmed)
- Homes for Ukraine and Ukraine Family Scheme guidance (paths not yet confirmed)
- `/evisa` or the UKVI account guidance (path not yet confirmed)

**Don't use** the search Atom feed (`/search/all.atom?keywords=ukraine+visa`). It returns unrelated pages such as travel advice and embassy contacts.

**Not found:** a feed for statements of changes to the Immigration Rules. `/guidance/immigration-rules/immigration-rules-index.atom` returns 404. Track it as a watched page instead.

## Ukraine (`UA`, origin-country news)
Not researched yet. The candidates are the Ministry of Foreign Affairs and consular service news. Before adding them, confirm that a machine-readable feed exists and that its terms allow reuse. Until then this is a stretch goal.

## Licence and reuse
- GOV.UK: "To reuse content published on GOV.UK you must meet the conditions of the Open Government Licence" (from https://www.gov.uk/help/reuse-govuk-content). Content is under OGL v3.0 "except where otherwise stated".
- Scraping is allowed if it respects robots.txt and keeps the request rate low. The Content API is public and needs no agreement.
- The OGL text page returned 403, so it wasn't read. The standard attribution statement is "Contains public sector information licensed under the Open Government Licence v3.0", but this is **unconfirmed**. Verify it before launch.
- Show only the **headline, date, a short summary and a link to the original**. Don't republish full articles. Every item shows its source.
