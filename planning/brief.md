# OpenImmi — Product Brief (hackathon edition)

> Planning input for Kiro, drafted with Claude (see `planning/README.md`). Kiro generates steering, specs and hooks from this brief and from `planning/architecture.md`.
> The original concept is in `planning/concept.md`. This brief narrows it to what ships by **4 Dec 2026**.

**Tagline:** Your immigration. Your files. Your control.

**One-liner:** You open a folder of immigration documents in OpenImmi. It runs entirely in your browser and gives you an organised library, a timeline of key dates, calendar reminders, and a feed of official immigration news for the country you live in. No file, filename or date ever leaves your device.

**Hackathon category:** Skeleton Crew. **The entry is the template, Skeleton Key**: a local-first "folder is the database" records kit with no domain knowledge of its own. It provides the data model, folder access, dates and reminders, the UI shell, the privacy panel and an optional news module. Each app is a config file, a theme and demo data. Two distinct apps are built on it:
1. **OpenImmi**: immigration documents and dates for everyone who moved, **people and pets** (the main product).
2. **Glovebox**: renewals for a car and a home, such as MOT, insurance, road tax, boiler service and warranties. It is a second app from a clearly different area. It is mostly configuration, and it proves the template is versatile.
3. **Starter** (`templates/starter`): a minimal app that `pnpm create-app` copies, so anyone can build a third app.

The foundation contract (which code is shared, which is per app, and how the boundary is enforced) is in `planning/architecture.md` §5a.

---

## 1. Problem

People who live outside their country of origin juggle passports, visas or eVisas, permits, application receipts, Home Office letters and evidence. These are often spread across a whole family, several devices and years of history. Deadlines such as expiry dates, extension windows and appointments are easy to miss, and the consequences are serious. The available tools are either generic cloud drives with no idea of dates, or services that ask you to upload your most sensitive documents to someone else's server.

The initial audience is **Ukrainians in the UK**: families with several people, each with their own documents and permission end dates, who often switch between Ukrainian and English. Many also brought **pets**, whose travel and residence papers (microchip, rabies vaccination, pet passport or health certificate, rabies blood test, tapeworm treatment) have expiry and validity dates of their own. The product must still work for any nationality and any country.

## 2. Product promise

- **Your folder is the database.** Documents stay where they are: a local folder, or a folder that Google Drive, OneDrive, iCloud or Dropbox syncs to disk. OpenImmi stores its own metadata as a readable JSON file *inside that folder*. If OpenImmi disappears tomorrow, the user still has their files and a readable index.
- **Zero-server for your data.** The app is static code that runs in your browser. There is no account, user database, analytics or telemetry. The only server-side code is a small news service. It serves the same public headlines to everyone in a country and never receives vault data. A strict Content-Security-Policy enforces this, and the app shows it to the user live (see 4.8).
- **Organisational tool, not legal advice.** OpenImmi never says whether someone is eligible for anything.

## 3. Users and core jobs

| # | As a… | I want to… | so that… |
|---|---|---|---|
| J1 | person with a folder of documents | open it in the browser without uploading anything | I can see everything organised in one place |
| J2 | parent managing a family | tag documents and dates per household member, people and pets | I know whose passport expires when |
| J2b | pet owner who relocated | keep the pet's microchip, vaccination and travel papers with the family's documents | I know when the rabies vaccination needs a booster before it lapses |
| J3 | busy person | see what is overdue, due soon and upcoming | I don't miss a renewal or extension window |
| J4 | person who uses Google or Apple Calendar | export dates as a calendar file with reminders | my phone reminds me, without OpenImmi running a server |
| J5 | privacy-conscious user | see exactly what the app can access and whether anything left my device | I can trust it with my most sensitive documents |
| J6 | person who starts from nothing | create a recommended folder structure | I have a sensible place for each document |
| J7 | judge or first-time visitor | try a realistic demo without real documents | I can evaluate the app in under a minute |
| J8 | Ukrainian speaker | use the interface in Ukrainian | I'm not fighting a second language on a stressful topic |

## 4. MVP scope (must ship)

### 4.1 Open a vault
- **Open folder (read-write)** uses the File System Access API in Chromium browsers (Chrome, Edge, Brave, Opera on desktop). The folder handle is remembered in IndexedDB, so on the next visit the app asks to **re-grant** access and never re-picks the folder silently.
- **Open folder (read-only)** is the fallback for Firefox and Safari. It uses `<input webkitdirectory>`. Metadata edits are saved by **downloading** `vault.json`, and the UI explains where to place it.
- **Try the demo vault** loads a bundled, fictional family's documents (marked SPECIMEN) in memory. It works in every browser, and nothing is saved.
- A browser capability check on the welcome screen tells the user which mode they will get, and why.

### 4.2 Folder convention (both adopt and create)
- OpenImmi works with **any existing folder layout**. It scans recursively and infers a category from the top-level folder name using the template's mapping. Anything it can't map is "Uncategorised".
- **Create recommended folders** writes the template's folder skeleton, for example `01 Identity`, `02 Visas & permits`, `03 Applications`, `04 Correspondence`, `05 Evidence`, `06 Pets`, `07 Other`.
- OpenImmi stores its own data in `_openimmi/` at the vault root, which the scanner ignores.

### 4.3 Household members (people and pets)
- A vault has **members**. Each member has a type, which comes from the AppConfig: OpenImmi has `person` and `pet`.
- Each member type has its own categories and extra fields. A person has a nationality (optional). A pet has a species and a microchip number.
- Pet categories cover **travel and residence papers only**. They were checked against GOV.UK on 30 Nov 2026; see `planning/research/pet-travel-gb.md`. The categories are: microchip record, rabies vaccination record, rabies blood test result, tapeworm treatment (dogs), pet travel document (EU pet passport, GB pet health certificate or animal health certificate), pet travel declaration, APHA licence or quarantine and isolation papers, and Certificate of Exemption (banned breeds). General vet care is out of scope, to keep the product focused on immigration.
- Pet date kinds: `rabies-booster-due` (recurring; the user enters the interval from the vet record), `health-certificate-issued`, `ahc-return-by`, `tapeworm-treatment`, `blood-test-sample`. Each shows a short quote of the GOV.UK rule with a link, for example "a pet must enter GB within 10 days of issue". The app never turns these rules into computed deadlines or eligibility. The Ukraine pet guidance page was last updated in March 2023, so the UI flags it as possibly out of date.

### 4.4 Document library
- A tree by category or folder, plus a list with search across file name, title, tags and notes, and filters by member, category and expiry status. **Search covers metadata only, never the contents of files.** The UI says so.
- **A document can have several files.** For example: a passport photo page and back, a BRP front and back, or a letter scanned as several images. Files keep their order and can be labelled (for example "front", "back", "page 2"). "Merge into one document" and "Split off this file" are explicit actions.
- **Preview** in a viewer that pages through all of a document's files (see 4.4a).
- A **detail panel** to edit title, category, member, document number (masked by default), issue date, expiry date, tags and notes.
- **Reconciliation** on every open. New files appear as "Unreviewed". Files that disappear are marked "Missing", never deleted silently. Renamed or moved files are re-linked when name, size and last-modified time match. All of this works per file, so a document with one missing page keeps its other pages.

### 4.4a Supported files
| Type | Examples | In the app |
|---|---|---|
| PDF | Digital PDFs, **scanned PDFs**, password-protected PDFs | Full preview in the browser's built-in viewer. The browser asks for the password itself. |
| Images | JPG, PNG, WebP, GIF | Full preview, plus a thumbnail in the library. Phone photos display the right way up. |
| **iPhone photos** | **HEIC / HEIF** | **Full preview in every browser.** Safari displays them natively. Elsewhere a converter runs locally in the browser and makes a temporary preview in memory. The original file is never changed, and nothing is uploaded. |
| Text | TXT, MD | Preview as plain text. |
| Everything else | Email (`.eml`, `.msg`), Word (`.docx`, `.odt`), spreadsheets and others | Listed and organised like any other document, with its details and an "Open / save a copy" link. No preview. |

No OCR: the app never reads the text inside scans or photos.

### 4.4b Add documents from the app
- In read-write mode (Chromium), the user can **drag files onto the app or click "Add documents"**. They choose the member, category and title, and the app **copies** the files into that category's folder in the vault. If the folder doesn't exist yet, the app creates it.
- Several files dropped together can become **one document** (pages) or **separate documents**. The user chooses.
- **The app never overwrites or deletes a file.** On a name clash it adds a suffix ("letter (2).pdf"). It cleans file names so they're valid on Windows, macOS and Linux, and by default keeps the original name.
- The original stays where it was, because the app copies rather than moves. The UI says so.
- In the **demo vault**, adding works in memory, so judges can try it in any browser. In **read-only mode** (Firefox, Safari) the button explains that adding files needs Chrome or Edge, or copying the file into the folder by hand.

### 4.5 Key dates
- Date kinds: `expiry`, `application`, `appointment`, `decision`, `renewal-window`, `custom`.
- An expiry date on a document automatically produces a derived date. Other dates are entered by hand and can link to documents and members.
- Status per date: **overdue**, **due soon** (within the kind's lead time, which the user can configure), **upcoming**, **done**.
- Optional **recurrence** ("every N months or years") for dates that repeat, such as a pet's rabies booster. Glovebox relies on it heavily (annual MOT, insurance and service).

### 4.6 Views
- **Dashboard**: next 5 deadlines, counts by status, "documents without an expiry date" and "missing files" warnings, a per-member summary (people and pets).
- **Timeline**: a vertical, chronological view of past milestones and future dates, filterable by member.
- A full calendar grid is out of scope. The ICS export (4.7) puts dates into the user's own calendar instead.

### 4.7 Calendar export (reminders without a server)
- Export selected or all dates as an `.ics` file with all-day events and `VALARM` reminders at the lead time.
- **Discreet titles** are on by default, for example "Document renewal — O." rather than "BRP expiry Olena Kovalenko", because calendar providers see event titles.

### 4.8 Privacy panel ("Where is my data?")
- A plain-language map: files stay in your folder, metadata is in `_openimmi/vault.json`, the browser remembers only the folder handle and preferences, and the server sees only requests for static code.
- **Live network proof**: a list of every network request this page has made since load (from the `PerformanceObserver` resource timing API), grouped by origin. The expected result is "0 requests to other sites".
- A button to forget this folder, which clears the stored handle and preferences.

### 4.9 Safety of user data
- Every save writes atomically through `createWritable()` and keeps a **rolling backup** of the last 10 versions in `_openimmi/backups/`.
- **Concurrent edit check**: if `vault.json` changed on disk since it was loaded (for example on another device through a synced drive), the save is refused and the user can reload. Nothing is overwritten silently.
- Export and import of the whole vault metadata as JSON.

### 4.10 Language
- English and Ukrainian UI. All strings live in locale files from day one. Dates are formatted for the user's locale and stored as ISO dates.

### 4.11 Official immigration news (public page and dashboard)
- The public welcome page, and a dashboard panel, show the **latest official immigration news** for the user's **country of residence**. Items are refreshed hourly on the server.
- **Country selection**, in priority order: (1) the user's explicit choice in Settings or on the welcome page; (2) on first visit, a suggestion from the visitor's approximate country. Cloudflare provides this from the IP address at the edge. It is used for that one response only, and is never stored or logged. The UI says "Showing news for United Kingdom · Change"; (3) the app's configured default (`GB` for OpenImmi).
- **Sources** come from a config file per country (`news-sources.json`). The MVP covers the UK: UKVI and Home Office news feeds filtered for migration topics, plus **watched GOV.UK pages** such as the Ukraine schemes and pet travel from Ukraine, which show "Page updated" when GOV.UK changes them. See `planning/research/news-sources.md`. A country with no sources shows "No sources yet. Add them in news-sources.json", which is an open invitation to contributors.
- Each item shows the headline, date, source and a short plain-text summary, and links to the original. Full articles are never republished, and the GOV.UK content attribution (Open Government Licence) is shown.
- Origin-country news, such as Ukrainian consular updates, is a stretch goal and needs its feeds verified first.
- Glovebox has no news feed. Its config sets `news: null`, which also shows the template is configurable.

### 4.12 Clear boundaries
- A persistent footer and an onboarding line say: "OpenImmi organises your records. It is not legal advice and is not affiliated with any government."
- Route templates (for example "UK — Ukraine schemes") only suggest *categories and date types*. They never compute legal deadlines. Template text is marked "check the official guidance", with a link to gov.uk.

## 5. Out of scope for the hackathon (roadmap)
- General pet health records (vet visits, medication, weight). OpenImmi covers only a pet's travel and residence papers.
- Direct Google Drive or OneDrive API integration. Synced folders are used instead, and the roadmap describes why that is the privacy-preserving default.
- Encryption at rest inside the app. This is delegated to OS disk encryption and the user's storage provider. Documented, with guidance.
- OCR, MRZ or passport parsing, and searching inside file contents. **No OCR at this stage.**
- PDF thumbnails in the library (stretch). PDFs show a type icon until then.
- Previews for email and Word files.
- Mobile folder access. Mobile browsers don't support directory handles, so mobile gets the demo and read-only modes only.
- Push notifications, accounts, sync servers and multi-user sharing.
- A packaged desktop or local server. An **installable PWA** covers "OpenImmi Local" for the MVP, because it works offline from the user's machine. A `npx` local runner is on the roadmap.

## 6. Success criteria for the demo
1. A judge opens the URL in any browser, clicks **Try the demo vault**, and within 30 seconds sees the dashboard with overdue, due-soon and upcoming items for a fictional family of three and their dog.
2. In Chrome, the presenter opens a real local folder and creates the recommended structure. They then **drag an iPhone photo of a passport's front and back (HEIC) onto the app**, add them as one document for a family member, and see the file copied into `01 Identity`. The HEIC photos preview in Chrome. The presenter sets an expiry date and watches the dashboard update. A file added to the folder outside the app also appears, as Unreviewed.
3. The presenter exports `.ics`, imports it into a calendar app, and the reminder is there.
4. The welcome page shows today's official UK immigration headlines, with "Showing news for United Kingdom · Change". The privacy panel shows 0 third-party requests, and its only same-origin call is `/api/news?country=GB`. DevTools confirms it.
5. The README and the video show the split: Skeleton Key at about 90% of the code, each app at about 5–10%, a test proving the kit contains no domain words, and `pnpm create-app` producing a working third app in a minute.
6. Switching to the **Glovebox** app shows the same skeleton, configured differently (a car and a flat instead of people, recurring annual renewals, its own theme).

## 7. Disclosure
Planning, research and this brief were drafted with Claude. Steering, specs, hooks and code are produced in Kiro during the submission period. There is no pre-existing code.
