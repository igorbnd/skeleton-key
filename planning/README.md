# Planning input

This folder holds the **input** this project started from. It was drafted with **Claude (Anthropic)** during the Kiroween 2026 submission period, on 30 Nov 2026, before any code existed.

| File | What it is |
|---|---|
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
