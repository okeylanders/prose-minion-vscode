# 2.18 release review for counting measures

The reviewer approved head `f0ebdb9aa5a432333057a7245796ca4725eb4873`. The author merged it into `release/v2.18.0` with merge commit `db73b67eed52d47a3f2538c60da25f1750fc4079`. [Release PR #342](https://github.com/okeylanders/prose-minion-vscode/pull/342)

## Reviewer comment 1

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/342#issuecomment-7321227084)

Release review: APPROVED
Reviewed head: 5f24db3f70ddf6be56aad1fd5b168868ee89d12e

No P1 or P2 is open. All eight items in the independent review's ledger are fixed in the code, each with a test. I found two new P3s, listed below. Each needs a `.todo/tech-debt/` note, or a fix, before merge.

## Ledger

| ID | Sev | Title | Where | Status |
|---|---|---|---|---|
| P2-1 | P2 | A truncated excerpt is measured as if whole | `WorkshopPersonaCapability.ts:287`, `WorkshopMeasureCapability.ts:93` | Verified fixed |
| P2-2 | P2 | The fixed 24-row cap, not the window, bounds a page | `promptBudgets.ts:900`, `WorkshopMeasureCapability.ts:122` | Verified fixed |
| P2-3 | P2 | The 32-file / 64 KiB limits; the refusal drops the count | `promptBudgets.ts:898`, `ProjectWorkshopMeasures.ts:20` | Verified fixed |
| P3-1 | P3 | The pause splitter's handling of `…`, `--` and decimals | `measureSentences.ts:41-47` | Verified fixed (see N-1) |
| P3-2 | P3 | Overlapping text sources counted twice | grammar and `help/workshop.md:183` | Verified fixed (wording) |
| P3-3 | P3 | The shared resolver's scope cap rose to 14 | `ProjectScopeFiles.ts:127`, `extension.ts:534` | Verified fixed |
| P3-4 | P3 | Metrics merges same-named files across roots | — | N/A, tracked as tech debt |
| P3-5 | P3 | "Incurs no extra model charge" | grammar and help | Verified fixed |
| N-1 | P3 | The sentence table and the summary's `Sentences:` disagree on decimals | `measureSentences.ts:41` | **Open** |
| N-2 | P3 | No bound on the total bytes one counting call reads | `promptBudgets.ts:898` | **Open** |

## Verification

On a clean checkout of `5f24db3` after `npm ci`:
- **Jest:** 1,079 suites, 15,329 tests and 60 snapshots passed (358 s). These counts match the PR.
- **Lint:** 0 errors, 1,713 warnings, the same as the earlier review's baseline.
- **Typecheck (core, webview, ext):** all three passed.
- **Build:** compiled with the usual three webpack size warnings.

## What I checked

**P2-2, the window bounds a page.** `workshopMeasure.rows` is 200. `fitWorkshopReadToWindow` still fits to half of `freeInputTokens`, or to `unknownWindowTokens` (1,200) when the window is unknown. `WorkshopMeasureRoom.integration.test.ts` runs the 280-sentence chapter through a real 200k-token preflight and follows each printed continuation. It finishes in two calls. The prompt's and the help's "up to 200 complete rows" are both held by `measureCapabilityPromptSync.test.ts`.

**Continuations decode as written.** The cursor hint is unchanged. The room test, the window test and both selection-extent tests decode every printed hint through `inspectRequest` and follow it to the end, with the ids in order.

**P2-1, a truncated excerpt says so.** `excerptTruncation` reaches `WorkshopMeasureContext`. When the call names `<excerpt/>`, the result:
- says "the first N of M words";
- points to `<path>` for the whole file;
- is `partial`;
- carries `clippedExcerpt` in its metadata through publication and a restore.

A call without `<excerpt/>` carries none of this, and a test checks that.

**P2-3, the limits and the refusal.**
- The counting measures read at most 100 files of 1 MiB each.
- The port's passage-search limits (200 files, 2 MiB) are higher, so `Math.min` doesn't silently lower them.
- A refusal gives the count or byte size and the limit, and suggests `match`. Text sources and resolver faults both reach `scopeRefusal`.
- The grammar and the help state the limits, held by the sync test.
- Passage Search and Category Search now pass their own `PROMPT_BUDGETS.passageSearch`, so their scope cap stays at 12.

**P3-1, the pause splitter.** It splits at `…` and at runs of two or more hyphens, and keeps a decimal whole. The tests use literal offsets, including astral characters.

**Logs.** The new refusal strings hold counts, byte sizes and limits only. The extent test checks that no text or path reaches a log.

## Findings

### N-1 (P3). The sentence table and the summary's `Sentences:` disagree when the text holds a decimal

**What's wrong.** To keep a decimal whole, `measureSentences` now runs `proseSentenceSpans` over a copy with each dot between digits replaced (`measureSentences.ts:41`). That changes the sentence boundaries as well as the pauses. The summary still counts with the shared rule (`countProseSentences`), which splits at every `.`. So one call to `measure.stats` gives two sentence counts for the same text.

The ADR's amendment (line 73) records this split on purpose. The grammar doesn't mention it, and neither does the help, which says only that "a decimal number" stays together. The earlier review's notes had called changing boundaries a sentence-rule decision, and the kickoff asked only for the pause splitter to change.

**Failure scenario.** The writer asks how many sentences the excerpt has and which one is longest. The persona calls the summary and then the sentences view. The summary says `Sentences: 5`, while the table's last id is `F1:S3`. The persona either quotes two different counts or picks one, and the room then shares both.

**Evidence.** A local probe (not committed) ran the production `ProjectWorkshopMeasures` on `Tea: 3.5 cups. Set it down. The clock read 4.15 now.`:
- the summary rows gave `Sentences: 5` and `Average words per sentence: 2.2`;
- the sentences view gave 3 rows (`F1:S1` to `F1:S3`).

**Suggested fix.** Either of these is fine:
- **Keep the split, and say so.** Add one sentence to the grammar and the help, held by the sync test. For example: "The sentence table keeps a decimal number within one sentence, so its count can be lower than the summary's, which follows Metrics." This is the cheaper option, and B1 keeps the spans it wants.
- **Protect decimals only for pauses.** Find sentences with the shared rule, then protect decimals only when splitting pauses. The summary and the table then always agree.

### N-2 (P3). No bound on the total bytes one counting call reads

**What's wrong.** The bounds are per file: 100 files and 1 MiB each, so a single call can read up to 100 MiB. The PR's benchmark puts the synchronous frequency analysis at about 0.9–1.7 s per MiB on the extension host. Okey chose these per-file limits, and a 40-chapter novel (about 600 KB) is far below them. But nothing stops a broad group, such as research notes or a folder of exports, from holding the extension host for tens of seconds or longer in one call.

**Failure scenario.** This is my arithmetic from the benchmark; I didn't run it. A `notes` group of 60 files averaging 800 KB is about 47 MiB. Run through `measure.frequency`, that is roughly 45–80 s of synchronous tagging. Every editor feature served by the extension host stalls for that time.

**Suggested fix.** Add a total-bytes bound for the counting measures in `PROMPT_BUDGETS.workshopMeasure` and refuse past it in host words, as B3b plans for cadence. If Okey prefers to keep today's behavior, record it as tech debt.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Reviewer comment 2

[Original verdict and ledger](https://github.com/okeylanders/prose-minion-vscode/pull/342#issuecomment-7322127557)

Release review: APPROVED
Reviewed head: f0ebdb9aa5a432333057a7245796ca4725eb4873

This re-review covers what changed since `5f24db3`, which I approved earlier. No P1, P2 or P3 is open.

## Ledger

| ID | Sev | Title | Where | Status |
|---|---|---|---|---|
| P2-1 – P3-5 | — | Independent review's ledger | — | Verified fixed at `5f24db3`; nothing has changed it since |
| N-1 | P3 | The sentence table and the summary's `Sentences:` disagree on decimals | `measure-capability.md:15`, `help/workshop.md:189`, `measureCapabilityPromptSync.test.ts:48` | **Fixed** |
| N-2 | P3 | No bound on the total bytes one counting call reads | `.todo/tech-debt/2026-12-01-workshop-counting-measures-total-input-size.md` | **Recorded in tech debt** |

## What I checked

**The delta** (`5f24db3..f0ebdb9`, five files, +34 / −2) contains only documentation and one test. No source file changed.

**N-1.** The persona grammar and the help now give the same two sentences:
- the sentence table keeps decimal numbers together;
- the summary follows Metrics and counts a decimal point as a sentence boundary, so its count can be higher.

The sync test checks both sentences in both files. It also runs both production counters on my example, and the counts match my probe: `countProseSentences` gives 5 and `measureSentences` gives 3. The persona can now explain the gap instead of quoting two contradictory figures.

**N-2.** The tech-debt note:
- states the 100 MiB theoretical maximum;
- keeps the measured single-file latency apart from the group latency, which hasn't been measured yet;
- says where an aggregate byte budget would apply: to all resolved text, before analysis, including files that grew after listing;
- names the boundary tests (exactly at the limit and one byte over, with no analysis call and only counts in the logs).

That meets the tracking option for a P3.

**CI.** The merge commit's tree (`bce9b8e`) is identical to that of `97d516d`, the head of #344. Actions run [46720027147](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46720027147) on `97d516d` completed with `success`, so the same tree passed. Two `verify` runs on `f0ebdb9` itself were still in progress when I checked.

I didn't rerun the suite locally for this delta, since no source changed. My earlier full run on `5f24db3` passed 15,329 tests, and this delta adds one test.

**Merge with a merge commit,** as the release loop requires, so the scansion branch's stacked commits keep their history.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Resolutions

- **N-1 · Decimal sentence counts.** The persona grammar and Workshop help now explain that the sentence table keeps decimal numbers together, while the summary follows Metrics. The sync test checks both explanations and exercises the reviewer's example. The summary counts five sentences and the table has three. [Correction PR #344](https://github.com/okeylanders/prose-minion-vscode/pull/344)
- **N-2 · Counting latency across files.** The four counting operations retain the agreed 100-source and 1 MiB-per-source limits. One call can admit 100 MiB in total. The 1 MiB frequency benchmark occupied the host synchronously for 0.921–1.655 s. The note calls for measuring multi-file latency and memory before selecting an aggregate ceiling, and specifies how to test the boundary. [2026-12-01-workshop-counting-measures-total-input-size.md](https://github.com/okeylanders/prose-minion-vscode/blob/epic/persona-measures/.todo/tech-debt/2026-12-01-workshop-counting-measures-total-input-size.md)
