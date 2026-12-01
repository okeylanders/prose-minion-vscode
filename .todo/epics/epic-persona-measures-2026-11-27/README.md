# Epic: Persona Measures, then Scansion

**Status:** Step 1 (A0–A3 and B3a) is prepared on [the measures branch](https://github.com/okeylanders/prose-minion-vscode/tree/epic/persona-measures) for the 2.18 release review. [The scansion branch](https://github.com/okeylanders/prose-minion-vscode/tree/epic/persona-measures-scansion) includes B1’s cadence engine, B2’s Workshop operation and the B3a fixes. C and D await design and Fable’s prompts. [ADR](../../../docs/adr/2026-11-30-workshop-persona-measures.md) · [Implementation runway](runway.md) · [Questions for Okey](questions-for-okey.md)
**Priority:** Medium
**Goal:** Personas quote exact numbers instead of estimating them. First the measures Prose Minion already has (step 1), then a measured scansion of the prose: syllables, stress and cadence (step 2).
**Notes:** [#35 Personas run the deterministic measures](../../features/feature-workshop-persona-measures/README.md) · [#31 Read Aloud: measured cadence](../../features/feature-read-aloud-cadence/README.md)

## Two release PRs for 2.18

| Step | Slices | Ships |
|---|---|---|
| 1. Measures (#35) | A0–A3, B3a | Independently reviewable and releasable from `epic/persona-measures`. |
| 2. Scansion (#31) | B1–B2, B3b | Review separately on `epic/persona-measures-scansion`. C and D follow later. |

**Branches.** The highlights epic landed in #322. The measures epic starts at main commit `265aa5208`. Merge one checked sprint PR at a time into its epic. After A3, cut the scansion epic from that merge. Keep both epics. For 2.18 the author opens each epic’s PR into `release/v2.18.0` and merges after the release reviewer approves its current head.

## Step 1: Measures (#35)

| Sprint | Deliverable |
|---|---|
| **A0 · Design** | One ADR for the `measure.*` family. It also records step 2's decisions now, so B needs no second ADR: the pronunciation data dependency (CMUdict and its licenses), the syllable-counter rule (R4 below) and where `measure.cadence` joins. Also a runway, and the sprint documents for A1–A3 and B1–B2. |
| **[A1 · Scope lift](sprint-a1.md)** | Move `PassageSearchScope` and its resolver (`application/services/passageSearch/PassageSearchRequest.ts`, `PassageSearchScopeFiles.ts`) to a neutral home (for example `application/services/projectScopes/`). Move Passage Search and Workshop Category Search onto it. Preserve their behavioral assertions and update the closed ownership guards. |
| **[A2 · The family](sprint-a2.md)** | Adds the plumbing every family needs: <ul><li>the operations in `WORKSHOP_CAPABILITY_OPERATIONS`, every family switch and `WORKSHOP_NATIVE_CALL_FIELDS`;</li><li>a codec;</li><li>a grammar prompt held by a sync test;</li><li>a tool-use prompt path in `WORKSHOP_TOOL_USE_PROMPT_PATHS`;</li><li>the result frame tallied in the context breakdown;</li><li>a help section;</li><li>results published to the room on commit (M1);</li><li>a narrow port into the measurement services, built in `extension.ts` and placed in `CoreServices`.</li></ul> |
| **[A3 · Measures and scansion's groundwork](sprint-a3.md)** | Adds `measure.stats` (against the Settings standard, M2), `measure.flags`, `measure.frequency` and `measure.search`, each matching what the Metrics and Search tabs report. Also builds the groundwork step 2 stands on (M3): <ul><li>**results by sentence, with host-assigned sentence ids;**</li><li>**a pause splitter** (the stretches between commas, dashes, semicolons and stops), counted in words for now;</li><li>**window fitting and continuations sized for long per-sentence tables.**</li></ul> `measure.stats` offers a per-sentence view as their first user. |
| **B3a · Counting release fixes** | Admits manuscript-sized sources, fits chapter tables to the window, and reports the extent of clipped excerpts. [Resolution ledger](../../../docs/pr-reviews/persona-measures-step-1-release-review.md) |

## Step 2: Scansion (#31)

| Sprint | Deliverable |
|---|---|
| **Branch after A3** | Cut the scansion epic directly from A3. Recheck package licenses at install in B1. |
| **[B1 · The engine](sprint-b1.md)** | Builds the pronunciation side: <ul><li>a compact table built at build time from `cmu-pronouncing-dictionary`, loaded lazily on the extension host and never in the webview, with the bundle size recorded in the PR;</li><li>`syllable` as the fallback counter, with unknown stress never guessed;</li><li>function words demoted through the tagger, and heteronyms stressed by part of speech;</li><li>the per-project pronunciation list (R3);</li><li>the measures: twin cadences, sags, terminal stress, breath length in syllables (on A3's pause splitter) and consonant pileups.</li></ul> |
| **[B2 · `measure.cadence`](sprint-b2.md)** | A fifth operation in the family, on A3's sentence ids and tables. Scansion runs locally. The delivered rows add to the conversation’s input. |
| **B3b · Cadence for a chapter** | Caps one scan at 64 KiB total. Summary reports flagged sentences, the default sentence table shows every stress map, and the words view expands named IDs. [ADR amendment](../../../docs/adr/2026-11-30-workshop-persona-measures.md) |
| **C · The sidebar tool** | Shows the measured view at once. **Listen** adds the model's reading, with its price shown first. |
| **D · The chapter pass (later)** | The model picks the places and how many (R1); host code checks every pick. R7 leans toward a Lightbox lane, to be confirmed after C. |

## The model-facing prompts: Fable

C's **Listen** reading and D's chapter pass are model calls with prompts of their own, in a folder beside the other tools' (`packages/core/resources/system-prompts/<tool>/`). Fable writes them. The house rules those prompts must keep:

- **Numbers come from `PROMPT_BUDGETS`,** held by a sync test, never typed into the prompt alone.
- **A worked example decodes through the production codec,** and its request is byte-identical to the builder's.
- **Counts are asks, not gates.** "A handful is usual, none is fine" is the ask. A safety ceiling, never stated in the prompt, drops and counts anything past it, as the Lightbox reads its replies.
- **The model never states a number.** Every count is the host's. A claim names its sentence id and the measure behind it.
- **The register is describe, then suggest,** held by a phrasing fence like Craft Flags' `craftFlagPhrasing`, with "serves" and "works against" as the stance.
- **Write them against B's measure table,** so the prompt and the codec agree from the start.

The persona grammar for `measure.cadence` is code-coupled (its sync test reads the codec), so B2's implementer writes it, as A2's grammar is written.

## Decisions

| # | Decision | By |
|---|---|---|
| M1 | Measure results are **published to the room on commit**, as file reads are, so a guest sees the same numbers. | Okey, 2026-11-27 (Ada's lean) |
| M2 | `measure.stats` compares against **the publishing standard set in Settings**. | Okey, 2026-11-27 (Ada's lean) |
| M3 | **Step 1 builds the groundwork step 2 needs** (sentence ids, per-sentence tables, the pause splitter, the scope lift). The pronunciation engine stays in step 2. | Okey, 2026-11-27 |
| R2 | **The order is the engine and `measure.cadence` first, then the sidebar tool, then the chapter pass.** | Okey, 2026-11-27 (the note's lean) |
| R3 | **A per-project pronunciation list for names,** small, like Proofread's word list. | Okey, 2026-11-27 (Ada's lean) |
| R4 | **Readability keeps its heuristic syllable counter** (`estimateSyllables`). Scansion's dictionary counts are its own. Switching readability over would be a separate, deliberate change, with before-and-after figures pinned. | Okey, 2026-11-27 (Ada's lean) |

## Decisions and follow-up

Okey accepted the sidebar name Cadence, deferred playback and chose a provisional Lightbox lane for the chapter pass after C. [R5–R7](questions-for-okey.md)

Cross-turn resume using a sentence start and a source fingerprint remains a follow-up. The 4,200-word test chapter produced 280 sentences and a source legend. In a 200k-token window the host delivered all 281 rows in two calls (200 and 81), from one file read. An opaque cursor continues only its original turn’s immutable snapshot. Revisit durable resume if a representative chapter still exhausts the shared turn budget. B3b’s 6,000-word, 550-sentence fixture took three calls for the summary, three for the complete sentence view, and one for word detail on three selected IDs. All seven calls fit in one 15-call turn on the same 200k-token window.

## Completion criteria

- **Step 1:**
  - personas run the four measures over the excerpt, a message's Selected Text, groups or files, several at once;
  - every number matches the Metrics and Search tabs;
  - Passage Search runs on the lifted scope module unchanged;
  - sentence ids, per-sentence tables and the pause splitter are in place, with tests.
- **Step 2:**
  - syllables and stress come from the pronunciation data, and an unknown word's stress is never guessed;
  - every cadence measure is host-computed;
  - `measure.cadence` returns them;
  - the data loads lazily on the host, with its bundle size recorded;
  - readability's figures are unchanged (R4).
- **Each slice** has its help section, sync tests and logs that carry counts only.

## Kickoff

The prompt for the design sprint is in [kickoff-prompt.md](kickoff-prompt.md). To run A0 through B2 without stopping for review between sprints, paste [unattended-addendum.md](unattended-addendum.md) after it (Okey, 2026-11-30).
