---
inclusion: always
---
# Product

**Submission:** Skeleton Key, a local-first, privacy-first template where the user's own folder is the database (Kiroween 2026, Skeleton Crew). It ships with two apps and a starter:
- **OpenImmi** (flagship): immigration documents and key dates for people and pets. First audience: Ukrainians in the UK, often switching between Ukrainian and English.
- **Glovebox**: renewals for a car and a home (MOT, insurance, road tax, boiler, warranties). Mostly configuration. Proves the template is versatile.
- **`templates/starter`**: minimal app copied by `pnpm create-app <name>`.

## Promise
- Your folder is the database. Files stay where they are. Metadata is a readable JSON file inside the folder (`<dataDir>/vault.json`).
- No account, no analytics, no telemetry. No file, file name or date leaves the device. A strict CSP enforces it and the privacy panel shows it live.
- Organises records. Not legal advice.

## Demo success criteria
Full text in #[[file:planning/brief.md]] §6. In short:
1. Any browser: "Try the demo vault" shows a dashboard with overdue, due-soon and upcoming items for a fictional family of three and a dog within 30 seconds.
2. Chrome: open a real folder, create the recommended structure, drag a two-page HEIC passport in as one document, set an expiry, see the dashboard update. A file added outside the app appears as Unreviewed.
3. Export `.ics`, import into a calendar, the reminder is there.
4. Welcome page shows today's official UK headlines ("Showing news for United Kingdom · Change"). Privacy panel shows 0 third-party requests.
5. README and video show the foundation split (about 90% kit, 5 to 10% per app), the no-domain-words test and `pnpm create-app`.
6. Glovebox shows the same skeleton configured differently.
