# The Scansion Report: a writing tool that measures before it sends

**Date:** 2026-12-03
**Status:** Accepted (Okey, 2026-12-03: placement, revisions and variations, Listen kept)
**Design:** [.todo/features/feature-read-aloud-cadence/scansion-report.md](../../.todo/features/feature-read-aloud-cadence/scansion-report.md) (SR1–SR9)
**Related:** [Cadence in the Metrics sidebar](2026-12-02-cadence-sidebar.md), [Workshop persona measures](2026-11-30-workshop-persona-measures.md)

## Context

Cadence's Listen is a claims reading: JSON, checked claim by claim against the measured sentences. Okey also wanted a report in the shape of Stock & Signature and Fresh: free markdown, on the tools menu, given the writer's context and craft guides, and fed the host's measurements. Writing-tool reports have no reply codec, so Listen's guarantees cannot be carried over unchanged.

## Decision

1. **`scansion` is a focus of the writing-tools assistant.** It is one more `WritingToolsFocus`, so the sidebar's tools menu, the Workshop's tools list and a persona's analysis call all reach it with no new route.
2. **The service measures first.** `AssistantToolService.analyzeWritingTools` asks `ScansionReports.prepare` before a `scansion` run. A refusal (over `PROMPT_BUDGETS.cadence.scansion.passageWords`, no sentences, no pronunciation table, or no host side bound) is returned as the result in host words, and no model call is made. A report is never written unmeasured. The result carries `hostRefusal`, so a caller that expects a retained conversation or a report can tell: the Workshop's Tools picker shows the refusal in the host's words instead of a retention failure, and a persona's `analysis.run` card records it as failed (PR #360 release review).
3. **One host side per window.** `ScansionReports` is built in `extension.ts` over the window's `CadenceService` and bound with `setScansionReports`; `forWorkshopRoom()` hands the same instance to each room's facade.
4. **The neutral assembly gains one seam.** `PassageAssistantInput.supplements` places host-built sections after the passage, each under its own heading. `PromptedPassageAssistant` still names no tool.
5. **The host writes every figure the writer is asked to trust.** The model's Quick Diagnostic opens the report. After the model finishes, the host appends any light-check note, **Measured revisions**, then **Measured**. That order also applies to stopped or cut-off reports. Delivered context provenance belongs before the host’s tail. The request carries the same rows (`cadenceListenSentence`, with single-source ids `S1…`).
6. **The model is told to state no measure, and is checked lightly.** `scansionStatedMeasureLines` counts lines of the model's prose (fenced blocks aside) that pair a digit or count word with a measure noun, or write a stress map (marks set apart by space, as the table writes them; a lone year or distance is not one). A count above zero appends one host note. Nothing is removed. This is deliberately not Listen's fence.
7. **Revisions are measured.** After the reply, each fenced block (up to `revisions`, each within `revisionWords`) is scanned and its table appended under **Measured revisions**. A revision is numbered by its place in the report, measured or not: a block that is over the bound or has no sentences keeps its number and says why (PR #360 review). Fences are read by the shared CommonMark helpers (`utils/markdownFences`). When the reply ends inside a fence (stopped, or cut off at its ceiling), the host's suffix first closes that fence with its own delimiter, in the stream and in the stored result, so nothing the host writes is drawn as code; the cut block keeps its number and is never measured as whole.
8. **Logs carry counts only:** sentences, words, syllables, unknown words, fenced blocks, revisions measured, stated-measure lines, and a refusal's reason.
9. **File lines identify original sentences.** The Assistant supplies the structured excerpt's first line and the Cadence button supplies the frozen measurement snapshot's first line. A persona's Scansion `analysis.run` can name a configured file with `<path group="…">…</path>`. The host reads that file through its bounded project-resource reader, and the passage begins at line 1. This request carries an optional `path?: ConfiguredResourceRef` in the shared contract. A path replaces explicit `excerptMode` and `excerptText` in both XML and native inputs. Context modes keep their existing behavior. A pinned whole file also starts at 1, and a selection uses its recorded first line. Manual or replaced text with no known location has no line. For each original sentence, add the line breaks before its start offset to the known first line. The prompt teaches “S3 (line 42)” for located rows and “S3” for unlocated rows. Line citations are outside the light check's measure vocabulary. Revision rows have no original file line.

## Consequences

- A Workshop tool run's retained conversation holds the model's reply; the turn's content also holds the host's sections. The rows ride the run's opening message.
- The light check can miss a restated figure and can count a line about the scene's own numbers. The note says "appears".
- The Listen reading, its codec and its sentence links are unchanged.
- **The Cadence tab's button names a measurement, never text.** `CADENCE_SCANSION_REPORT { snapshotId, contextText? }` is registered by `AnalysisHandler`, which reads the frozen passage from the window's `CadenceSnapshots` and runs the same streaming path as any writing tool. `useScansionReport` posts it, marks the Assistant tab loading and brings it forward; the report is the Assistant tab's result. An unknown measurement is refused in host words.
- **The frozen passage is named before the press and recorded after it** (PR #360 review). The panel shows the measurement's own source under the button and in its description, since the live source line follows the editor. As the run starts the host posts `CADENCE_SCANSION_STARTED` with the passage exactly as measured and its source label; the hook takes it only for the run it waits on, and the Assistant tab's Copy and Save use it and never fall back to the live selection for such a report.

## Found excerpts and sentence lines (PR #379)

The source chooser can locate an excerpt across different whitespace. Its file and inclusive range still identify the passage. Scansion may cite individual file lines only when each printed token in the paste falls on the same relative editor line as in the chosen occurrence. A manual edit keeps the file association and withdraws sentence-line citations until the excerpt is verified again. Previously persisted search results without a layout check retain their file and range.
