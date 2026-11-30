# Planning input

This folder holds the **input** this project started from. It was drafted with **Claude (Anthropic)** during the Kiroween 2026 submission period, on 30 Nov 2026, before any code existed.

| File | What it is |
|---|---|
| `00-START-HERE.md` | **The runbook Kiro follows end to end:** setup, the spec loop, the specs in order, the schedule and the submission kit. |
| `concept.md` | The original long-term product concept for OpenImmi. |
| `brief.md` | That concept cut down to a hackathon scope. |
| `architecture.md` | The proposed architecture, with decision IDs (D-n) and property-based test properties (P-n). |
| `research/pet-travel-gb.md` | Pet travel rules checked against GOV.UK on 30 Nov 2026. |
| `research/news-sources.md` | Official immigration news feeds checked on 30 Nov 2026. |

## How Kiro used it
- Kiro treated these files as a **foundation, not a spec**. The rules are in `/.kiro/steering/planning-input.md`.
- Before each spec, Kiro did its own planning pass: it looked for gaps, contradictions and risks, and proposed changes.
- Accepted changes are recorded in each spec's **"Deviations from planning"** section under `/.kiro/specs/`, and in `docs/kiro-usage-log.md`.
- Everything in `/.kiro/` (steering, specs, hooks) and all of the code was produced with Kiro.

These files are **frozen** after the first commit, so they remain a faithful record of the input. Any later amendment is made in a separate, clearly labelled commit.

## Amendments
| # | Date | What changed | Why |
|---|---|---|---|
| 1 | 30 Nov 2026 (before Kiro started) | Supported file types (brief 4.4a). Documents with several files. Adding documents from the app (4.4b). A local HEIC converter. No OCR. Architecture: data model, storage `addFile`, preview pipeline, CSP, new properties P35–P40. | A review of the planning docs found that supported file types and multi-page scans were never specified. |
| 2 | 30 Nov 2026 (before Kiro started) | Added `00-START-HERE.md`, a single runbook so Kiro can run the whole workflow on its own (deciding, logging decisions, stopping only for credentials, destructive actions or fixed constraints). Spec 3 is split into `skeleton-key-ui` and `openimmi-app`. | To keep human supervision to a minimum while making Kiro's decisions visible. |
| 3 | 30 Nov 2026 (before Kiro started) | Runbook: the current permission mode name ("Approve for me"; Autopilot is now "Accept file changes"), the deny rules to add, and the handoffs between agents (Default for setup and wrap-up, a new Spec-agent chat for each spec). | According to Kiro's docs, the permission modes were renamed and the agent can't switch itself into the Spec agent. |
