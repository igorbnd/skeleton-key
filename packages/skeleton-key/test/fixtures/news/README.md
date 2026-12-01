# News fixtures

Recorded once on **2026-12-01** from www.gov.uk. Tests read these files only. **Never fetch these URLs in a test.**

| File | Source URL |
|---|---|
| `ukvi-news.atom.xml` | https://www.gov.uk/search/news-and-communications.atom\?organisations%5B%5D\=uk-visas-and-immigration |
| `ukvi-activity.atom.xml` | https://www.gov.uk/government/organisations/uk-visas-and-immigration.atom |
| `home-office-news.atom.xml` | https://www.gov.uk/search/news-and-communications.atom\?organisations%5B%5D\=home-office |
| `content-ukraine-pet.json` | https://www.gov.uk/api/content/guidance/bringing-your-pet-to-the-uk-from-ukraine |
| `content-bring-pet.json` | https://www.gov.uk/api/content/bring-pet-to-great-britain |
| `content-evisa.json` | https://www.gov.uk/api/content/evisa |
| `hostile.atom.xml` | Hand-made, not recorded. |

## Commands

```sh
UA="skeleton-key-news-fixtures (+https://github.com/skeleton-key)"
curl -sS -A "$UA" -o ukvi-news.atom.xml "<url>"   # one request per file, 1.2 s apart
```

Content API paths are the three confirmed in task 2.1 (see `docs/kiro-usage-log.md`).

## Trimming rule

Each Atom file keeps at most 10 entries, with the bytes of kept entries unchanged. Each feed returned 20 entries. Everything after the 10th `</entry>` up to the closing `</feed>` was removed with a small script, and the file was renamed from its download name. Content API JSON is unmodified.

## hostile.atom.xml

Ten entries: script tags (title, summary), an event-handler attribute, a `javascript:` link, a `data:` link, CDATA, nested entities (`&amp;lt;`), an off-host https link, and one entry each lacking title, link and date.

Gov.uk content is published under the Open Government Licence v3.0.
