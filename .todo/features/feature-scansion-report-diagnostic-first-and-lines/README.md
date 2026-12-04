# Feature #64: The Scansion Report Opens on Its Diagnostic and Cites Lines

**Date Identified:** 2026-12-03
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 14 ([#375](https://github.com/okeylanders/prose-minion-vscode/pull/375), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). Lines are left out when a pasted excerpt's line breaks don't match the file (release review S16-F1). Decisions below stand as recorded.
**Priority:** Medium
**Origin:** Okey, 2026-12-03:

> On the Cadence Tool Report: move the measured details to the bottom so that the report starts with Quick Diagnostic, and ends on the long deterministic footnote 🙂

> On the Cadence Report, References should include line numbers. It's hard to find the sentences referenced in the open file without the line number. (Is that difficult?)

## What exists (checked on `release/v2.18.0`)

- **The report's order** is set by `ScansionReports` (`infrastructure/api/services/analysis/scansion/ScansionReports.ts`):
  1. `prepare` measures the passage before any model call and returns the **Measured** section (`scansionMeasuredSection`), which opens the report;
  2. the model's report streams after it, starting with "1. 🔍 Quick Diagnostic";
  3. `finish` appends **Measured revisions**, then the light check's note when the prose states a count.
- **The prompt tells the model the table is at the top:** "The writer sees the same figures in a Measured table at the top of your report" (`writing-tools-assistant/focus/scansion.md`). The help says the report "opens with Measured" (`help/sidebar-tools.md`, Scansion).
- **References are sentence ids** (S1, S2 …). The prompt asks the model to "point at the row", and the writer finds the figure in the Measured table.
- **No row carries a line.** But every sentence carries its offset in the passage (`CadenceSentence.start`), so its line is the passage's first line plus the line breaks before it.
- **Where the passage's first line is known:**
  - the Cadence tab's Scansion Report button: its frozen source ("tea-party.md · lines 2–3");
  - an editor selection in the Assistant tab: `SelectionDataPayload.startLine`. But the writing-tools request doesn't carry it today (`AnalyzeWritingToolsPayload` has `sourceFileUri` only);
  - a persona's call on a configured file (`<path>`), which starts at line 1. The excerpt starts at its own first line.
  - **Not known:** text pasted with no source. [#65](../feature-assistant-excerpt-finds-its-file/README.md) would find one.

## Is it difficult?

**No. It's small.**
- The reorder is moving one section from `prepare`'s return into `finish`'s tail.
- The line is one subtraction per sentence.
- The only real work is carrying the passage's first line through the three ways in: the Assistant's request, the Cadence button and a persona's call.

## Idea

1. **The report opens with the model's Quick Diagnostic.** The host's tail, after the model's last section, is:
   - the light check's note, when there is one, right after the prose it's about;
   - **Measured revisions**;
   - **Measured**, last: the long footnote.
2. **A stopped or cut-off report still ends with Measured.** It was measured before any call, so it's always there to append.
3. **Each row gets `line`:** the file line the sentence starts on, when the passage's place in a file is known.
   - The Measured table gains a Line column.
   - The model sees `line` in each row and cites "S3 (line 42)".
   - With no known place, there's no column and no line, and citations stay "S3": a line in a pasted passage would point at the wrong place in the file.
4. **Revisions' tables have no lines.** They aren't in the file.
5. **The light check never flags "line 42"** as a stated measure.
6. **The prompt, help and worked example** move together, held by the existing Scansion sync tests.

## Decisions (Okey, 2026-12-03: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| L1 | Where does the light check's note go? | Right after the model's prose, before both tables. It comments on the prose, and the report still ends on Measured. |
| L2 | Measured revisions before or after Measured? | Before, so the report ends on the longest footnote, as asked. Revisions still say "Compare with Measured". |
| L3 | How does a citation show its line? | "S3 (line 42)", written by the model from the row's `line`, and a Line column in the table. Copying a number from a row is reliable, and the host's table is the check. The host doesn't rewrite the streamed text afterwards. |
| L4 | Lines for a passage with no known file? | None. Say in the help that lines appear when the passage came from a file, through the editor, the Cadence tab, a persona's path, or #65's found source. |

## Completion criteria

- [ ] The report starts with the Quick Diagnostic and ends with Measured, a stopped one included (tests).
- [ ] Rows carry the file line when the source's first line is known, from each of the three ways in, and none otherwise (tests).
- [ ] The model's citations include lines, and the light check doesn't flag them (prompt sync test, check test).
- [ ] The help section on Scansion describes the new order and the lines.

## Related files

- `packages/core/src/infrastructure/api/services/analysis/scansion/ScansionReports.ts`, `scansionRows.ts`, `scansionReportCheck.ts`
- `packages/core/src/infrastructure/api/services/analysis/AssistantToolService.ts` (where `prepare` and `finish` are called)
- `packages/core/resources/system-prompts/writing-tools-assistant/focus/scansion.md`
- `packages/core/src/shared/types/messages/analysis.ts` (`AnalyzeWritingToolsPayload`, `CadenceScansionReportPayload`)
- `packages/core/resources/help/sidebar-tools.md` (Scansion)
