# Start here: runbook for Kiro

> **To the human:**
> - **Permission mode: "Approve for me"** (the mode once called Autopilot is now "Accept file changes"). Before starting, add deny rules in Kiro's permission settings for `git push --force`, `git push -f`, `git reset --hard`, `git filter-repo`, and `rm -rf` outside the workspace.
> - **Setup and wrap-up (§3, §7):** start a chat with the **Default** agent and send: *"Read #File planning/00-START-HERE.md and execute it."*
> - **Each spec (§5):** Kiro can't switch itself into the Spec agent. When it reaches a spec, it stops and gives you a prompt to paste. Start a **new chat with the Spec agent** (Feature, Requirements-First) and paste the prompt. Reply **"go"** at each phase review. When the tasks are ready, click **Run all tasks**. Don't use Quick Spec: it skips the reviews, and those reviews are evidence for the judges.
> - Kiro only stops for the items in §2 and for these handoffs.
>
> **To Kiro:** this file is your operating manual for the whole project. Follow it from top to bottom. **If this is a new session, read `docs/progress.md` first and continue from where it says.**

---

## 1. Mission
Build **Skeleton Key**, a local-first, privacy-first template where the user's own folder is the database, plus two apps built on it, **OpenImmi** and **Glovebox**. This is the Kiroween 2026 hackathon entry in the **Skeleton Crew** category.

**Hard deadline:** Fri 4 Dec 2026, 2:00 pm PT (10:00 pm GMT). Aim to be submission-ready by **Fri 4 Dec, 9:00 am PT**.

**Inputs (the foundation, drafted with Claude):** `planning/brief.md`, `planning/architecture.md`, `planning/research/*.md` and `planning/concept.md`. Treat them as a foundation, not as the spec. You own the steering, specs, tasks and code. Do your own planning on top of these documents, and improve on them where you can.

**How we are judged** (five criteria, 20% each): potential impact, **technical implementation (depth and variety of Kiro use)**, design, innovation, and presentation. So use Kiro's features for real and leave evidence: specs, steering, hooks, MCP, property-based testing, a custom agent and the CLI.

---

## 2. Operating rules

### Autonomy
- **Decide, don't ask.** For anything not listed under "Stop and ask", make the call, record it (see Logging) and continue.
- **Planning-pass findings:** resolve them yourself. Prefer the smallest change that removes the risk.
- **Spec phase gates:** when Kiro's spec workflow needs approval, first run the self-review checklist for that spec. Fix the issues you find. Then give the human a summary of at most 5 lines and ask for "go".

### Stop and ask the human only when
1. A change would break a **fixed constraint** (§3).
2. You need **credentials or an interactive login**, for example `wrangler login`, a git push authentication failure, or creating a Cloudflare KV namespace for the first time.
3. You need to **install system software**, for example `brew install libheif`. Ask once and give the exact command.
4. You are about to do something **destructive**: force-push, rewrite history, or delete files you didn't create.
5. A dependency's **licence is unclear** or incompatible with MIT distribution.
6. You are **more than half a day behind** the schedule in §6. Apply the cut order first, then report.

### Fixed constraints (change these only with human approval)
- Vault data (files, file names, paths, metadata, dates) **never leaves the browser**. The only server code is the public news service, which receives only a country code. The CSP keeps `connect-src 'self'`.
- `packages/skeleton-key` is **domain-free**, and dependencies are **one-way**: apps depend on the kit, never the kit on apps or one app on another.
- **One repo, two app folders:** `apps/openimmi` and `apps/glovebox`, both built on the kit.
- `/.kiro/` is committed and **never** git-ignored. MIT licence.
- The product **organises records**. It never gives legal advice and never computes eligibility or deadlines from rules.
- Never modify, delete or overwrite a user's files. Adding is create-only.
- **Never edit `planning/`.** It is a frozen record of the input.

### Handoffs between agents
- Phase 0 (§3) and the final phase (§7) run in the **Default** agent. Each spec in §5 runs in its own chat with the **Spec** agent.
- **At the end of Phase 0 and of every spec:**
  1. Update `docs/progress.md`.
  2. Run the planning pass for the next spec, and record it in the usage log.
  3. Stop and give the human this exact prompt for a new Spec-agent chat: *"Read #File planning/00-START-HERE.md and #File docs/progress.md. Create the spec `<name>` following §4 and §5, applying the planning-pass decisions in the usage log."*
- In a Spec-agent chat, after the human approves the task list and clicks **Run all tasks**, carry out §4 step 5. If independent tasks run in parallel waves, commit at the end of each wave instead of after each task.
- After the last spec, give the human a prompt for a Default-agent chat that runs §7.

### Logging (this is the evidence for the Kiro write-up)
- **`docs/progress.md`:** keep it short and current. Record the current phase, spec and task, what's done, what's next, any blockers, and the live URLs. Update it after every task.
- **`docs/kiro-usage-log.md`:** append a dated entry after every phase and every spec. Each entry covers:
  - which Kiro feature you used (steering, spec, hook, MCP, PBT, custom agent, CLI);
  - what it produced;
  - **decisions and deviations from planning, with the reason**;
  - **PBT findings**: shrunk counterexamples and their fixes;
  - anything surprising.
- **Each spec:** end `requirements.md` or `design.md` with a **"Deviations from planning"** section (what, why, impact).

### Git
- Commit after every completed task, with the message `<spec>: <task number> <summary>`.
- Push at the end of each spec and after each deploy.
- Don't add AI co-author trailers to commits.
- Never force-push.

### Saving credits
- Keep chat output brief. Run targeted tests while iterating, and the full suite at the end of each spec.
- Don't re-read large files you've already read in the session, unless they changed.
- Use plain shell commands for things that don't need reasoning: installs, builds, git, deploys.

---

## 3. Phase 0: set up Kiro (steering, hooks, MCP, agent)

### 3.1 Steering files (`.kiro/steering/`)
Write each file concisely and in the imperative. Link the planning docs with `#[[file:planning/…]]` rather than copying them. When you cite a decision ID (D-n), also state the decision in a few words.

| File | Inclusion | Content |
|---|---|---|
| `planning-input.md` | always | The autonomy rules, fixed constraints, logging and "never edit planning/" from §2 of this file. |
| `product.md` | always | What we submit: the template plus two apps and a starter. The product promise. The users of each app. The demo success criteria (brief §6). |
| `tech.md` | always | The stack (architecture §7: TS strict with `noUncheckedIndexedAccess`, pnpm workspaces, Vite, React, Tailwind v4, Radix/shadcn, Zod, Vitest, fast-check, Cloudflare Workers through wrangler). Commands: install, dev, test, single test, build, deploy. PBT conventions: tests named by property ID (`P5 reconcile: no metadata loss`), shared arbitraries in `packages/skeleton-key/test/arbitraries.ts`, numRuns 1000 in CI. |
| `structure.md` | always | The repo layout (architecture §8) and the foundation contract (§5a, D-13 to D-17). |
| `privacy.md` | always | Only same-origin requests (static assets, `/api/news`, `/api/where`). No third-party scripts, fonts, CDNs, analytics or error reporting. Never log file names, paths or metadata. Errors carry codes only. Every new dependency is justified. Document numbers are masked. |
| `boundaries.md` | always | No eligibility or "you must" language. Official rules appear as short quotes with a GOV.UK link and "check the official guidance". The disclaimer footer. Facts come from `#[[file:planning/research/pet-travel-gb.md]]`. The Ukraine page is flagged as last updated March 2023. |
| `foundation.md` | always | D-13 (no domain words in the kit; a denylist test), D-14 (one-way imports, enforced by ESLint), D-15 (an app is a config). The question to ask before adding anything to an app: "Is this generic?" |
| `dates.md` | fileMatch `packages/skeleton-key/src/core/**` | ISO `YYYY-MM-DD` strings. Integer day arithmetic (days-from-civil). `today` is always a parameter, and core never calls `Date.now()`. Month-end clamping. Recurrence is anchor-based (31 Jan → 28/29 Feb → 31 Mar). |
| `storage.md` | fileMatch `packages/skeleton-key/src/{storage,platform}/**` | D-18 to D-22: errors as values, capabilities rather than adapter kind, `dataDir` from config, the permission state machine, user-gesture-only permission prompts, create-only `addFile`, nothing but handles and preferences in IndexedDB, no colons in file names. |
| `ui.md` | fileMatch `packages/skeleton-key/src/ui/**` | Domain-free labels from config. Every string goes through typed i18n, with Intl plurals (Ukrainian: one/few/many/other). Branch on capabilities. Radix primitives, keyboard access, visible focus, WCAG AA, and status shown as text plus an icon. No logging of file data. Revoke blob URLs. Pure logic lives in `.ts` files with tests. |
| `design.md` | fileMatch `{packages/skeleton-key/src/ui/**,apps/*/src/theme.css}` | **Write it yourself.** A calm, trustworthy, document-like direction for people under stress who may be reading in their second language. Cover the type scale (one self-hosted variable font with Cyrillic), spacing, colour tokens as CSS variables (one accent; overdue, due-soon, upcoming and done colours that pass AA in light and dark), radius, elevation, one self-hosted icon set, empty states and reduced motion. Themes override tokens only. Avoid a generic look, because design is 20% of the score. |
| `news.md` | fileMatch `**/{news,worker}/**` | Facts come from `#[[file:planning/research/news-sources.md]]`. Plain-text summaries. A host allowlist. Fetch politely (1 request per second, generic User-Agent). Keep the last good data. Tests use recorded fixtures, never the network. |

After writing them, **self-check:** list the 12 rules you'll follow when writing core code, with their sources, in the usage log. Fix the steering if anything is missing.

### 3.2 Hooks (`.kiro/hooks/`, in Kiro's agent-hook format)
1. **core-tests:** when files in `packages/skeleton-key/src/core/**` are edited, run that module's tests, including property tests. On failure, show the shrunk counterexample and propose a fix. Never weaken a property without saying why.
2. **storage-tests:** when files in `packages/skeleton-key/src/storage/**` are edited, run the adapter conformance suite and the storage properties.
3. **foundation-guard:** when files in `packages/skeleton-key/**` are edited, check them against `foundation.denylist.json` and the import rules, and report violations.
4. **ui-guard:** when files in `packages/skeleton-key/src/ui/**` are edited, check for hard-coded strings, domain words, hard-coded colours and logging of file data.
5. **i18n-sync:** when any `locales/en.json` is edited, add the missing keys to `uk.json` with a natural Ukrainian translation, marked for review, and report removed keys.
6. **privacy-audit:** when `package.json`, `pnpm-lock.yaml` or `public/_headers` change, check for new dependencies that can make network calls and for a loosened CSP. Use the privacy-auditor agent (§3.4) if your Kiro version supports calling one.
7. **usage-log** (manual trigger): summarise the session in 3–5 bullets and append them to `docs/kiro-usage-log.md`.
8. **visual-check** (manual trigger): open the dev server through the browser MCP, visit every route with the demo vault in light and dark mode, take screenshots, and list issues against `design.md`.

### 3.3 MCP (`.kiro/settings/mcp.json`)
Configure these servers, checking the current install command for each:
- a browser-automation server (**Chrome DevTools MCP**, or Playwright MCP), for UI checks, screenshots and network inspection;
- the **Cloudflare docs** MCP server (`https://docs.mcp.cloudflare.com/mcp`), for Workers Static Assets, `_headers`, Cron Triggers and KV.

If a server needs the human to enable or approve it, ask once (rule 2).

### 3.4 Custom agent
Create a **privacy-auditor** agent in the format your Kiro version supports (for example `.kiro/agents/`). It reviews a diff against `privacy.md`, `storage.md` and the threat model (architecture §9), and returns violations with fixes. Use it in the privacy-audit hook and at the end of every spec.

### 3.5 Scaffold
pnpm workspace, `packages/skeleton-key` (package name `@skeleton-key/kit`), `tsconfig.base.json`, Vitest, fast-check, ESLint with `no-restricted-imports`, an initial `foundation.denylist.json` and the foundation guard test, `docs/progress.md`, and a `.gitignore` for node and build output. **Never add `.kiro/` or `planning/` to `.gitignore`.** `pnpm test` must pass. Commit and push.

---

## 4. The spec loop (repeat for each spec in §5)
1. **Planning pass (normal chat):** read the planning sections listed for the spec, together with the specs already built. List 5–15 gaps, risks and contradictions, most important first, including anything the planning got wrong. Resolve each one yourself under §2. Log the list with your decisions as "Kiro planning pass: `<spec>`".
2. **Spec mode, requirements:**
   - EARS format, using the groups suggested for the spec.
   - Each listed property ID appears in at least one acceptance criterion, with its ID in brackets, for example `[P29]`.
   - Every error path names its result or error code.
   - End with "Deviations from planning".
   - Run the spec's self-review checklist, fix what you find, then send a summary and ask for "go".
3. **Design:**
   - Signatures, algorithms and data formats.
   - A **"Correctness Properties"** section: each property with its fast-check arbitraries or model, and its test file.
   - Every dependency justified.
   - Self-review, then "go".
4. **Tasks:**
   - Small, reviewable tasks, each listing its requirement and property IDs.
   - **Property tests are never optional tasks.**
   - Order the tasks so that something is testable at each step.
5. **Execute every task in order:**
   - Implement the task and its tests, and run the targeted tests.
   - If a property fails: record the shrunk counterexample, decide whether the bug is in the code or in the property, fix it, and log it under "PBT findings".
   - Commit, then update `progress.md`.
6. **Wrap up:**
   - Full suite (numRuns 1000), lint, and the foundation guard.
   - Run privacy-auditor on the spec's diff.
   - Update `tech.md` and `structure.md` if conventions changed.
   - Add a usage-log entry, then push.

---

## 5. Specs, in order

### Spec 1: `skeleton-key-core` (pure TypeScript, no UI)
- **Planning sections:** architecture §4, §5, §5a, and D-2, D-6 to D-9, D-13, D-14, D-23.
- **Scope:**
  - schema and serialisation, migrations, paths and category inference;
  - multi-file documents with reconcile (per file), merge, split and status;
  - dates and status, anchor-based recurrence, ICS export, search;
  - `classifyFile`, `sanitizeFileName`, `uniqueName`;
  - the AppConfig types (including `dataDir`, `uploadFolder`, date-kind `officialNote` and `officialLink`, and `news`), `defineApp` validation, and the foundation guards.
- **Requirement groups:** workspace · schema · migrations · paths · reconcile · documents · dates · recurrence · ICS · search · files · AppConfig · foundation guards.
- **Properties:** P1–P23, P35–P38.
- **Self-review:**
  - Missing files are never deleted (P9).
  - When a file could be a rename of two documents, it isn't re-linked: the original is marked missing and the new file unreviewed.
  - The edge days of `statusOf` are defined (date equals today; date equals today plus lead days).
  - The ICS format is fixed: all-day `VALUE=DATE`, `DTEND` the next day, `TRIGGER:-P<n>D`, stable UIDs, discreet mode leaks no names.
  - No domain words.

### Spec 2: `vault-storage`
- **Planning sections:** architecture §3 (all of it), D-5, D-6, D-13, D-18 to D-22, and brief §4.1, §4.2, §4.4b, §4.9.
- **Scope:**
  - the adapter contract; FsAccess, FileInput and Memory adapters with the demo manifest; scanning rules;
  - the save algorithm (hash-confirmed conflicts, backup before write, no write if the backup fails, conflict copy);
  - create-only `addFile` and `session.addDocuments`;
  - capability detection, the handle store, the permission reducer, VaultSession;
  - `FakeDirectoryHandle` and the conformance suite;
  - a dev-only storage playground page;
  - `docs/testing/storage-manual.md`.
- **Properties:** P28–P34, P39, P40. Use stateful model-based tests (`fc.asyncModelRun`).
- **Self-review:**
  - A touch-only change is never a conflict.
  - A failed backup means `vault.json` is untouched.
  - The `expected === null` and missing-file cases are defined.
  - Saves are serialised.
  - Nothing says "openimmi" in the kit.
  - Permission prompts happen only from user gestures.

### Spec 3a: `skeleton-key-ui` (the kit UI, domain-free)
- **Planning sections:** brief §3, §4.1 to §4.10, §4.12, §6; architecture §5a, §6, §7, D-19, D-22, D-24.
- **Scope:**
  - `<SkeletonKeyApp config>` with hash routing;
  - Welcome (capability check, privacy promise, Open folder, Try demo, a news-panel slot);
  - Dashboard; Library (tree, list, search and filters, detail panel, merge and split);
  - Timeline; Members; Settings (language, lead times, discreet titles, ICS export, vault JSON export and import, forget folder, a news-country slot);
  - the privacy panel with a live network monitor;
  - every session state: demo, read-only, needs-permission, conflict, wrong-app, too-large, blocked;
  - the preview pipeline, including HEIC (native first, otherwise a self-hosted libheif WebAssembly build in a worker, an LRU of 20 previews, revoked URLs; verify the package and licence and record it in `THIRD_PARTY_LICENSES.md`);
  - adding documents (a drop zone and a button, shown only with `addFiles`);
  - the i18n engine with a missing-key test; theming tokens; the disclaimer footer; date-kind official notes.
- **Properties:** propose P41 onwards for the pure UI logic: dashboard selectors, timeline grouping, network-monitor grouping, the preview LRU.
- **Visual loop:** after each UI task, screenshot the screen through the browser MCP in light and dark mode, and fix issues against `design.md`.
- **Self-review:**
  - No domain words. Glovebox could use this UI with config only.
  - Every screen has empty, loading and error states.
  - All strings go through i18n.
  - The add flow says it copies, not moves.

### Spec 3b: `openimmi-app` (everything in `apps/openimmi`)
- **Planning sections:** brief §4.1 to §4.3, §4.12, §6; architecture §2, D-3, D-4, §6, D-17; `planning/research/pet-travel-gb.md`.
- **Scope:**
  - `config.ts`: person and pet member types, categories, date kinds with GOV.UK quotes copied word for word, the folder template, `dataDir: "_openimmi"`, and news configured but not yet active;
  - `en.json` and a natural, non-literal `uk.json`, with a terminology glossary in the spec;
  - `theme.css`; `main.tsx` under 20 lines;
  - the **demo vault**:
    - a fictional family of three and a dog;
    - every file watermarked "SPECIMEN, NOT A REAL DOCUMENT";
    - no national emblems and no replicas of real document designs;
    - a two-page HEIC passport (front and back), a scanned-style PDF, images and one `.eml`;
    - dates generated relative to today, so the dashboard always shows overdue, due-soon and upcoming items;
    - built by a generator script (HEIC via `heif-enc`; ask before `brew install libheif`);
  - the PWA (precache the shell, runtime-cache the decoder, never cache `/api/*`);
  - `_headers` with the CSP from architecture §2;
  - `wrangler.jsonc` (assets only for now, observability off);
  - the README section for OpenImmi.
- **Checks:**
  - Run the production build locally through wrangler dev. Through the browser MCP, check that PDF and HEIC previews work under the CSP, and that the privacy panel shows 0 third-party requests.
  - **Deploy** (ask for `wrangler login` if needed), then smoke-test the live URL.
  - Write the live URL into `progress.md`.

### Spec 4: `news-feed`
- **Planning sections:** brief §4.11; architecture §6a (D-11, D-12); `planning/research/news-sources.md`.
- **Scope:**
  - in the kit `news/` module: the pure `normalise`, `filter` and `merge` functions, and `createNewsWorker(sources)` (hourly cron, KV, `GET /api/news?country=`, `GET /api/where`);
  - in OpenImmi: `worker/index.ts`, `config/news-sources.json`, and the KV binding and cron in `wrangler.jsonc` (ask the human to create the KV namespace if a login is needed);
  - **confirm the watched-page paths** through the GOV.UK Content API with curl, and add only the ones that exist;
  - **record Atom fixtures once with curl** and commit them, so tests never touch the network;
  - the welcome-page and dashboard news panels, the country picker with the "Showing news for … · Change" banner, the "Don't suggest my country" setting, and the privacy-panel text;
  - verify the OGL attribution wording and record its source.
- **Properties:** P24–P27.
- **Self-review:**
  - The response depends only on the country.
  - `/api/where` is called only before the user has chosen.
  - Summaries are plain text, and output hosts are allowlisted.
  - The CSP is unchanged.
  - Deploy, then check the live news.

### Spec 5: `glovebox-app-and-starter`
- **Planning sections:** architecture §5a (D-16), §6 (Glovebox), §8.
- **Scope:**
  - `apps/glovebox`: config (vehicle and property member types; MOT, insurance, road tax, servicing, warranty, boiler and gas safety, tenancy and mortgage categories; annual recurring date kinds; `dataDir: "_glovebox"`; `news: null`), its own theme, a fictional demo vault (a car and a flat, watermarked SPECIMEN), `_headers`, `wrangler.jsonc`, deploy;
  - `templates/starter` and `pnpm create-app <name>`, with a test that the generated app builds;
  - `pnpm foundation:stats`;
  - `docs/foundation.md` (the public API, an AppConfig reference, extension points);
  - **rewrite the root `README.md` to lead with the foundation:**
    - what Skeleton Key is, with the shared-versus-app table and the real stats;
    - "Build your own app in 10 minutes";
    - then OpenImmi and Glovebox, with their live URLs;
    - the privacy model, supported browsers, run locally, deploy, the licence;
    - **"How this was built"**: Claude drafted the planning input (`planning/`), and Kiro produced the steering, specs, hooks and code (link to `.kiro/` and the usage log).
- **Self-review:** Glovebox adds no kit code. The foundation guard passes. `create-app` works from a clean clone.

### Spec 6 (stretch, only if ahead of schedule): pick in this order
Playwright end-to-end smoke tests on the demo vault, then PDF thumbnails (self-hosted pdf.js), then Ukrainian origin-country news (only once the feeds are verified).

---

## 6. Schedule and cut order
| By (PT) | Done |
|---|---|
| Mon 30 Nov, end of day | Phase 0 and spec 1 requirements and design |
| Tue 1 Dec | Specs 1 and 2 complete |
| Wed 2 Dec | Specs 3a and 3b, **first live deploy** |
| Thu 3 Dec, midday | Specs 4 and 5 |
| Thu 3 Dec, end of day | Final phase (§7) |
| Fri 4 Dec, 9:00 am | Submission-ready. The rest of the day is buffer |

**Cut order when behind** (cut from the top): spec 6 → origin-country news → GOV.UK watched pages (keep the Atom feeds) → the `/api/where` suggestion (keep the manual picker) → recurrence UI polish → the `templates/starter` generator (keep `docs/foundation.md` and the stats) → Ukrainian locale polish (keep the structure and the main screens translated).

**Never cut:** the foundation guard test, the demo vault, the privacy panel, the live deploy of both apps, the two app folders, and the README foundation section.

---

## 7. Final phase: the submission kit (drafts for the human)
1. Run a full check on both live URLs through the browser MCP: the demo in 30 seconds, HEIC preview, adding a document, ICS export, and 0 third-party requests. Record the results in `progress.md`.
2. Write `docs/submission/kiro-writeup.md`, answering each question in the rules with concrete evidence and links to files in `.kiro/` and the usage log:
   - IDE, CLI, Web or Crew: run at least one task or hook through the **Kiro CLI** and compare it with the IDE;
   - custom agents (privacy-auditor);
   - agent hooks (which ones, and what they caught);
   - spec-driven development compared with vibe coding (planning passes, deviations);
   - steering (the before and after, and which strategy helped most);
   - MCP (browser checks, Cloudflare docs);
   - **PBT** (the best counterexamples);
   - powers (check the Powers panel and use any relevant one, for example Cloudflare or testing, during the project).
3. Write `docs/submission/devpost-description.md`: the problem, who it's for, how it works, the foundation, privacy, the roadmap, and the disclosure that the planning input was drafted with Claude.
4. Write `docs/submission/video-script.md`: under 3 minutes, showing the problem, the demo vault, real-folder HEIC adding, ICS export, the privacy panel, switching to Glovebox, `create-app`, and how Kiro built it.
5. Update `progress.md` with "Ready for human: record the video, publish the blog and social posts, submit."
