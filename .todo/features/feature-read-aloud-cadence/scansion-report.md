# Cadence: the Scansion Report (design addendum)

**Date:** 2026-12-03
**Status:** Shipped to `release/v2.18.0` in [#360](https://github.com/okeylanders/prose-minion-vscode/pull/360) (merged 2026-12-03; all three sprints in one PR). Not yet run in an Extension Development Host. Follow-up: [same-named file labels](../../tech-debt/2026-12-03-cadence-same-named-file-labels.md). Target settled with Okey, 2026-12-03 (SR1–SR3 are his answers; SR4–SR9 are the orchestrator's, recorded for review).
**Feature:** [README](README.md) (#31). **Branch:** `epic/cadence-scansion-report`, cut from `release/v2.18.0`.

## Why this exists

Sprint C built Listen as a claims reading: JSON claims, each checked by the
host against measured sentences, drawn as linked cards. Okey pictured
something else as well:

> I was imagining an output like our Stock & Signature or Fresh report for
> the listen tab ("Scansion Report") … the full tool will need to be given
> context etc like the others and need to be on the tools menu. But when run
> from there it should call the measure in the background so it has the data
> plus whatever else it needs.

Nothing planned that. This addendum does.

## What it is

A **writing tool** named **Scansion**: a full markdown report on how a
passage sounds read aloud, in the shape of Stock & Signature and Fresh. The
host measures the passage first, free, and hands the model the figures. The
model interprets them against the scene, with the writer's context and
craft guides, and offers revisions.

## Decisions

| # | Decision | Notes |
|---|---|---|
| SR1 | **One engine, two doors.** A `scansion` focus of the writing-tools assistant. It is on the sidebar's tools menu and the Workshop's tools list, and the Cadence tab gets a **Scansion Report** button that runs the same tool on the tab's chosen source. | Okey, 2026-12-03. |
| SR2 | **The report includes sample revisions and creative variations,** as the other writing tools do. | Okey, 2026-12-03. |
| SR3 | **Listen stays** as the short, linked reading. #359 lands through its own review-and-merge session; Listen is not expanded further. | Okey, 2026-12-03. |
| SR4 | **Measure first, in the service.** `AssistantToolService.analyzeWritingTools` measures the passage with the window's `CadenceService` before a `scansion` run, for the sidebar and a Workshop tool run alike. No measurement, no model call: an unavailable measure or a passage over the bound is refused in host words. | The webview sends nothing new. |
| SR5 | **The host writes the figures.** The report opens with a host-written **Measured** section (one row per sentence: id, opening words, syllables, stress map, breaths, ending, twin, sags, pileups) and the stated limits. It is streamed before the model's first token and is part of the saved result. | Every number in the report is the host's. |
| SR6 | **The model cites sentence ids and states no measure.** The request carries the same rows Listen's does (`cadenceListenSentence`). The prompt tells the model to point at rows by id and describe the sound in words. | Same rule as Listen, by instruction. |
| SR7 | **A light check, not a fence.** The report is free markdown, so there is no codec, no dropped claims and no phrasing fence. Host code reads the finished report with Listen's count-word and measure-noun rule and digit-before-measure-noun rule; when the prose appears to state a measure, it appends one host line saying figures outside the Measured section were written by the model and may be miscounted. Nothing is removed. | Deliberately lighter than Listen: a report that is checked into silence would not be a writing-tool report. |
| SR8 | **Revisions are measured by the host.** Each fenced revision in the report is scanned after the reply ends, and the host appends a **Measured revisions** section with each one's rows, so the writer sees whether a rewrite broke the twin or filled the sag. | Sprint 3. |
| SR9 | **Bounds are `PROMPT_BUDGETS.cadence.scansion`** (`passageWords`, `opensWords`, `revisions`, `revisionWords`). The prompt names no bound; a sync test holds its field list to the rows the request carries, and the persona grammar's and help's stated bound to the budget. | The measure's own 64 KiB bound still applies. |

## What it reads

- **The passage:** the selection or pasted text, as every writing tool takes it.
- **The host's rows** for that passage, one per sentence.
- **The writer's context** (the context brief) and the source file's name, as
  the other tools.
- **Craft guides** on request, through the run's guide capability; a Workshop
  tool run keeps its composite catalog (source, neighbours, guides).
- **The project's pronunciation list,** through the measure.

## The report's sections

1. **Measured** (host).
2. **Quick diagnostic:** does the rhythm work for this moment.
3. **Sentence-by-sentence inventory:** what each stretch does aloud, by id.
4. **Echoes and twins;** **sags and breath;** **endings;** **mouth traps:**
   each only where the rows show one, and whether it serves the moment.
5. **Peak-moment audit:** whether the lines that matter land.
6. **Voice:** whose rhythm this is, and whether it fits them here.
7. **Revision priorities.**
8. **Sample revisions,** each in a fenced block, with what changes aloud.
9. **Creative variations.**
10. **Craft notes.**
11. **Measured revisions** (host, SR8).

"Describe, then suggest" holds: every section says what is heard and what it
does before it offers a change, and a rhythm that serves the scene is said
as plainly as one that works against it.

## The house rules, and how far they apply

| Rule (epic README, Listen prompt README) | Here |
|---|---|
| Numbers come from `PROMPT_BUDGETS`, held by a sync test | Kept (SR9). |
| The model never states a number | Kept by instruction; checked lightly (SR7). |
| Describe, then suggest | Kept, in the prompt. |
| The worked example decodes through the production path | Not applicable: there is no reply codec. The Measured section's renderer is tested against the feature note's own example instead. |
| A phrasing fence | Not kept. Writing-tool reports name priorities and write revisions. |
| Logs carry counts only | Kept: sentences, words, flagged lines, revisions measured. |

## Sprints

1. **S1, the tool.** Focus, prompt, measure-first, the Measured section, the
   light check, tools menu, Workshop tools list, help section, tests.
2. **S2, the Cadence tab's button,** after #359 has merged (both touch
   `CadencePanel`).
3. **S3, measured revisions** (SR8).

The epic's PR goes into `release/v2.18.0` through the release review queue.

## Limits, stated

- A Workshop persona's own tool run gets the same measured rows; nothing
  about `measure.cadence` changes.
- Dictionary stress is how a word is said alone. The Measured section says
  so, and names how many words had no known stress.
- The light check reads English count words and digits beside measure
  nouns. It can miss a restated figure and can flag a scene's own count.
