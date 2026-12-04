# Skeleton Key

Skeleton Key is a local-first template for record-keeping apps where the user's own folder is the database. It provides the vault data model, folder access, dates and reminders, the UI shell, a privacy panel and an optional news module. An app built on it is a config file, a theme, locale files and a demo vault. Two apps ship with it: **OpenImmi** (immigration documents for people and pets) and **Glovebox** (car and home renewals). Kiroween 2026 · Skeleton Crew.

**Video (under 3 minutes):** https://youtu.be/xvSsIWISTBA

[![Skeleton Key: private apps where your own folder is the database. Click to watch the video.](docs/images/1-title.png)](https://youtu.be/xvSsIWISTBA)

**Privacy promise.** Files stay where they are, and metadata is a readable JSON file inside your folder. There is no account, analytics or telemetry, and no file, file name or date leaves your device. A strict Content-Security-Policy (`connect-src 'self'`) enforces this, and the in-app privacy panel lists every request the page has made. Both products organise records. They are not legal advice and are not affiliated with any government.

## What is shared and what is per app

| Layer | Lives in | OpenImmi adds | Glovebox adds |
|---|---|---|---|
| Vault data model, migrations, reconcile, dates, recurrence, ICS, search | `packages/skeleton-key/src/core` | none | none |
| Storage adapters, permissions, backups, conflict detection | `packages/skeleton-key/src/storage`, `src/platform` | none | none |
| UI shell: onboarding, dashboard, library, timeline, members, settings, privacy panel | `packages/skeleton-key/src/ui` | none | none |
| i18n engine and generic strings (en, uk) | `packages/skeleton-key/src/i18n` | domain strings | domain strings |
| Optional news module | `packages/skeleton-key/src/news` | GOV.UK sources config | not enabled (`news: null`) |
| Domain | `apps/*/src/config.ts` | person and pet members, immigration categories, pet travel date kinds | vehicle and property members, MOT, insurance, tax and service kinds, annual recurrence |
| Look | `apps/*/src/theme.css` | calm, document-like theme (slate and rust-orange) | the same colour values, in its own file |
| Demo | `apps/*/public/demo-vault/` | a family of three and a dog | a car and a flat |

Measured with `pnpm foundation:stats` (non-blank lines, tests, fixtures, locales and generated files excluded):

```
Skeleton Key: 15600 lines · Glovebox: 357 · Openimmi: 440
```

The kit contains no domain words. `packages/skeleton-key/test/foundation.test.ts` fails if it does, and ESLint blocks imports from the kit into apps and between apps. See [docs/foundation.md](docs/foundation.md) for the public API, the `AppConfig` reference and the extension points.

## Build your own app in 10 minutes

```sh
pnpm install
pnpm create-app my-app                  # copies templates/starter to apps/my-app
pnpm --filter my-app dev                # open the printed local URL
pnpm --filter my-app run deploy         # wrangler deploy (needs `wrangler login`)
```

Replace `my-app` with a lowercase name (letters, digits and hyphens). The new app has one member type, two categories and one date kind. Edit `apps/my-app/src/config.ts` to describe your domain, `src/theme.css` for the look and `src/locales/` for the words. Use `run deploy`: plain `pnpm deploy` is a pnpm built-in command.

## The apps

### OpenImmi

**Live:** https://openimmi.bond777.workers.dev

OpenImmi keeps immigration documents and key dates in one place for people and pets. You open a folder of your own files, and it gives you a library, a timeline of dates, calendar reminders (`.ics`), official UK immigration headlines and a privacy panel. The first audience is Ukrainians in the UK, so the interface is in English and Ukrainian. Where it shows an official rule, it quotes it with a link and asks you to check the official guidance. Its data folder is `_openimmi/`.

![OpenImmi turns your own folder into a simple, private dashboard of your documents and deadlines.](docs/images/2-openimmi-intro.png)

The screenshots below use the fictional demo vault.

**Dashboard.** Dates by status (overdue, due soon, upcoming, done), the next dates, and what needs attention.

![OpenImmi dashboard with status counts, next dates and members.](docs/images/3-openimmi-dashboard.png)

**Library.** Documents by category, with search over metadata only, filters, and the details panel.

![OpenImmi library with categories, the document list and the details panel.](docs/images/4-openimmi-library.png)

**Where is my data?** Where each piece of data lives, and a live list of every request the page has made.

![OpenImmi privacy panel showing no requests to other sites.](docs/images/5-openimmi-privacy.png)

**Official news.** Public UK immigration headlines for the country you choose, linked to GOV.UK.

![OpenImmi news page with the country banner and official headlines.](docs/images/6-openimmi-news.png)

### Glovebox

**Live:** https://glovebox.bond777.workers.dev

Glovebox keeps renewals for a car and a home: MOT, insurance, road tax, servicing, warranties, boiler and gas safety, and tenancy or mortgage papers. Most dates repeat every year. It uses the same kit with a different config, its own theme file (same colour style as OpenImmi) and a demo vault of a car and a flat. It has no news feed and no server code. Its data folder is `_glovebox/`.

![Glovebox dashboard with MOT, insurance and road tax dates for a car.](docs/images/7-glovebox-dashboard.png)

### Fictional specimens
Each demo vault is fictional, and every file is watermarked "SPECIMEN, NOT A REAL DOCUMENT". There are no national emblems and no copies of real document designs. Dates are generated relative to today, so the dashboard always shows overdue, due-soon and upcoming items.

## Privacy model

- Your folder is the database. Files stay where they are. Metadata is `<data folder>/vault.json`, with rolling backups of the last 10 versions in `<data folder>/backups/`.
- The app never deletes or overwrites your files. Adding a document copies it into the folder, and a name clash gets a suffix.
- The browser remembers only the folder handle and preferences (in IndexedDB), never documents, metadata or paths.
- The only server code is the public news service in OpenImmi. It receives a country code and serves the same headlines to everyone. Glovebox has none.
- No third-party scripts, fonts, CDNs, analytics or error reporting. Fonts and icons are self-hosted.
- The host sees standard request metadata (IP address and user agent) for the static files, as any website host does. It never sees file contents.
- Calendar exports use discreet titles by default, because calendar providers see event titles.
- Anyone with access to your device or storage account can read your folder. Use disk encryption and two-factor sign-in on your storage account.

## Supported browsers and modes

| Mode | Browsers | What works |
|---|---|---|
| Read-write | Chromium desktop (Chrome, Edge, Brave, Opera) | Open a folder, edit metadata, add documents (copied in, never overwritten), automatic backups |
| Read-only | Firefox, Safari and other browsers | Open a folder to view it. Saving downloads `vault.json`, and you copy it into the folder |
| Demo | Every browser | "Try the demo vault" runs in memory. Nothing is saved |

Mobile browsers get the demo and read-only modes only.

## Run locally

```sh
pnpm install
pnpm --filter openimmi dev                          # OpenImmi dev server
pnpm --filter glovebox dev                          # Glovebox dev server
pnpm test                                           # Vitest with fast-check
pnpm lint
pnpm typecheck
pnpm build
pnpm foundation:stats
```

Run the OpenImmi news Worker locally with `pnpm --filter openimmi exec wrangler dev --test-scheduled`.

## Build and deploy

```sh
pnpm --filter openimmi build                        # production build into apps/openimmi/dist
pnpm --filter openimmi run deploy                   # wrangler deploy (needs `wrangler login`)
pnpm --filter openimmi exec tsx scripts/write-demo-vault.ts --regenerate-media   # re-render the specimen files
pnpm --filter glovebox build
pnpm --filter glovebox run deploy
```

Use `run deploy`: plain `pnpm deploy` is a pnpm built-in command. The deploy script first checks `wrangler whoami` and stops with `WRANGLER_NOT_LOGGED_IN` if you are not logged in. `--regenerate-media` is needed only after changing the OpenImmi demo template, and it needs `heif-enc` (`brew install libheif`). A normal build reuses the committed specimen files. Each app deploys as its own Cloudflare Worker with Static Assets, and observability is off.

## How this was built

Claude drafted the planning input in [`planning/`](planning/): the brief, the architecture and the research notes. Kiro produced the steering, specs, hooks and code. The steering, specs, hooks and agents are in [`.kiro/`](.kiro/), and [docs/kiro-usage-log.md](docs/kiro-usage-log.md) records each phase, the decisions and deviations from the plan, and the property-based testing findings. There was no code before the submission period.

![Built with Kiro: 9 specs, 12 steering files and 8 hooks.](docs/images/8-built-with-kiro.png)

## Licence

MIT, see [LICENSE](LICENSE). Third-party licences are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

Skeleton Key, OpenImmi and Glovebox organise your records. They are not legal advice and are not affiliated with any government.
