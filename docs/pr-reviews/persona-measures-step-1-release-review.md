# Persona Measures step 1: independent release review

**Verdict: ship after the P1s.** There are no P1 findings, so step 1 can ship as it stands. I'd still fix P2-1 and P2-2 first, since both are cheap and both make the persona's numbers more honest. This is an independent code and test review of A1–A3. It is not a formal GitHub approval, a live-provider pass or authorization to release.

**Epic head:** `18eaa0e` (`origin/epic/persona-measures`, merge of #338)
**Base:** `origin/release/v2.18.0`
**Diff:** `git diff origin/release/v2.18.0...origin/epic/persona-measures`, 93 files, +3,069 / −262
**Out of scope:** `epic/persona-measures-scansion` (B1–B2)
**Reviewed:** 2026-12-01

## Resolution ledger

Status legend: **Open** = act before release, or decide to defer · **Deferred** = accepted follow-up with a reason · **Addressed** = fixed · **N/A** = not actionable.

| ID | Sev | Title | Where | Status |
|---|---|---|---|---|
| P2-1 | P2 | A head-slice excerpt is measured as if it were whole; no clipping note | `packages/core/src/application/services/workshop/WorkshopPersonaCapability.ts:288` | **Addressed** · Clipped excerpts keep pinned and original word counts on each page and in published receipts. The receipt points to the full file. |
| P2-2 | P2 | The fixed 24-row page cap, not the window, makes long sentence tables unreachable within one turn | `packages/core/src/application/services/workshop/measure/WorkshopMeasureCapability.ts:108` | **Addressed** · Raised the candidate page ceiling to 200 while keeping both token windows. The chapter regression follows each emitted continuation. |
| P2-3 | P2 | Typical manuscripts exceed the 32-file / 64 KiB limits, and the refusal drops the count | `packages/core/src/infrastructure/api/services/measurement/ProjectWorkshopMeasures.ts:92` | **Addressed** · Counting reads admit 100 sources and 1 MiB per source. Limit refusals report counts or bytes and explain how to narrow the call. |
| P3-1 | P3 | The pause splitter ignores `…` (U+2026) but splits `...`, and splits decimals | `packages/core/src/tools/measure/measureSentences.ts:42` | **Addressed** · Literal pause tests cover Unicode ellipsis, ASCII double hyphens and decimal points with original offsets. |
| P3-2 | P3 | An excerpt and its own file (or excerpt and Selected Text) are counted twice | `packages/core/src/infrastructure/api/services/measurement/ProjectWorkshopMeasures.ts:33` | **Addressed** · The grammar and help describe overlap among pinned text, attached selections and catalog files. |
| P3-3 | P3 | The shared resolver's scope cap rose from 12 to 14 for every caller | `apps/vscode-extension/src/extension.ts:539` | **Addressed** · The shared scope cap defaults to 12. Caller policy handles Selected Text expansion inside measurements. |
| P3-4 | P3 | Multi-root parity: the Metrics tab merges same-named files across roots; measures don't | `packages/core/src/infrastructure/text/TextSourceResolver.ts:96,127` | **Addressed** · Okey kept root-aware measurement identity. Ada recorded the independent [Metrics follow-up](https://github.com/okeylanders/prose-minion-vscode/blob/release/v2.18.0/.todo/archive/tech-debt/2026-12-01-metrics-tab-merges-same-named-files-across-roots.md). |
| P3-5 | P3 | The help says a measurement "incurs no extra model charge" | `packages/core/resources/help/workshop.md:183` | **Addressed** · The grammar and help distinguish local computation from input tokens on a later model call. |

## Verification

On a clean checkout of `18eaa0e` after `npm ci`:

- **Jest:** 1,079 suites, 15,317 tests and 60 snapshots passed in 324 s. This matches Astra's A3 count. No test failed in my run, so I saw no flakes. The `VsCodeFileSystem.rollingClaim.test.ts` timeout Astra saw on CI #2967 did not recur here. I can't confirm it is flaky from one run.
- **Lint:** 0 errors, 1,713 warnings. I did not diff the warning count against the base.
- **Typecheck (core, webview, ext):** all three passed.
- **Build:** the extension and webview bundles compiled, with only the usual three webpack asset-size warnings.

I also ran a local probe suite, not committed, against the production modules:

- the sentence splitter and the pause splitter on ellipses, decimals and abbreviations (P3-1);
- the sentence-row count for a 280-sentence chapter (P2-2): 280 rows plus a legend row, so 12 pages at 24 rows;
- codec refusals: a duplicate `<excerpt/>`, a duplicate `<view>`, a whitespace-only `<target>` and an empty `match`. All were refused with the expected closed reasons.

## What holds up

I checked each of these against the code, not the sprint notes.

- **A1, the scope lift, is faithful.** `ProjectScopeFiles` matches the deleted `PassageSearchScopeFiles` line for line, apart from the caller-owned limits and the refusal type. No Passage Search, Category Search or resource-catalog test lost an `it`, and no assertion was loosened. The diffs only rename types, add `limits` to fixtures, and convert `ProjectScopeFault` back to `passageSearchRefusal` at the two paid boundaries. Narrowing still goes through `ContextGroupNarrowing` for every caller. `projectScopeRefusal` now also runs inside `resolve`, which makes Category Search's card scopes stricter, not looser. The closed module and import lists in `passageSearchBoundaries.test.ts` were updated deliberately, with a single-construction check that all three callers share the one resolver.
- **A2, the family wiring, is complete.**
  - Every family switch has a `measure` case. `workshopCapabilityFamily` keeps its `never` default.
  - `WORKSHOP_NATIVE_CALL_FIELDS` covers every field. The ordered `scopes` array refuses `[]`, `"[]"`, mixing with top-level scope fields, and a `null` `match` (which would otherwise broaden a group).
  - Continuation hints are complete one-line calls that decode through the codec.
  - The grammar's numbers are held to `PROMPT_BUDGETS.workshopMeasure` by `measureCapabilityPromptSync.test.ts`.
  - Admitted frames are tallied under `requested.measure` only on `settle(undefined)`, with no manifest row, so nothing is counted twice.
  - Publication goes through `PUBLISHABLE_CAPABILITY_OPERATIONS` and the existing success/partial and withheld rules.
  - A guest join gets no Selected Text, as D2 says.
  - Tool sidecars never reach a persona capability. The host synthesis after a side pass gets the host's capability, with no selections.
  - The port is built once in `extension.ts`, and the family imports no handler.
- **Cursors are per turn and operation-bound.** A cursor is granted only through `stageDelivery`, so a page the engine declined advances nothing. The snapshot lives on the per-turn `WorkshopMeasureCapability` instance.
- **Privacy in logs.** I traced every service a measure call reaches on the shared channel:
  - `ProjectScopeFiles` logs nothing.
  - `ContextResourceResolver`'s authoritative listing and pattern walk log counts only.
  - `ProseStatsService.analyze`, `StyleFlagsService`, `WordFrequencyService` and `WordSearchService.searchFrozenWords` log nothing per call, apart from a fixed POS-tagger failure line.
  - `StandardsService` now logs a fixed line.
  - Rejections drop the field name for this family, and the request and result log summaries are counters only.
  - The one path-bearing line, `ProseStatsService.analyzeMultipleFiles`, is not reached by measures.
- **Parity holds on the paths tested.**
  - The aggregate text is joined `\n\n` and trimmed, as `MetricsHandler.resolveRichTextForMetrics` trims.
  - Chapter metrics come from the same frozen texts.
  - Search uses `searchFrozenWords` with Settings defaults, which the Search tab also sends.
  - Frequency and flags call the same services.
  - Sentence ids come straight from `proseSentenceSpans`, so the table agrees with the stats row's sentence count.
- **Session and transcript.** The four `measure_*` artifacts are additive in `WORKSHOP_TURN_ARTIFACTS`. Metadata is decoded as a JSON object, so `clippedSelections` round-trips. There is no `schemaVersion` bump, and the older fixtures still read. The transcript's generic capability event line covers the new cards, labeled "Prose Measures".
- **Help.** The new section exists. No commands or settings needed mapping, and `helpReferenceSync.test.ts` passes.

## Findings

### P2-1. A head-slice excerpt is measured as if it were whole

**What's wrong.** A pinned excerpt can be a head slice of its file. `WorkshopExcerpt.truncation` holds `{ pinnedWords, totalWords }`, set in `WorkshopExcerptScopeHandler.ts:177,406` and `WorkshopExcerptContinuation.ts:104`. The measure context receives only `turn.excerpt?.text` (`WorkshopPersonaCapability.ts:288`), so the truncation is dropped. `<excerpt/>` then measures the slice and reports it as `success`, labeled "Excerpt", with no note.

A2's review fixed exactly this for Selected Text (D2: "preserve its retained and original word counts in each page and the committed receipt"). The excerpt path never got the same treatment.

**Failure scenario.** The writer pins a 14,000-word chapter. Intake keeps the head slice, say 8,000 words. They ask, "How many words is this chapter, and how does it compare with the standard?" `measure.stats <excerpt/>` returns `Words: 8000`, a standards comparison against 8,000, and status `success`. The persona quotes it as the chapter's length.

Worse, the result is published to the room on commit (M1). Guests then repeat the wrong figure with the host's authority behind it. The epic's promise is "personas quote exact numbers instead of estimating them", and this number is exact for the wrong text.

**Evidence.** Code path above. No test covers a truncated excerpt: `WorkshopMeasureSelectionExtent.test.ts` covers Selected Text only.

**Suggested fix.** Pass the excerpt's truncation into `WorkshopMeasureContext`. Then emit the same line, metadata and `partial` status that a clipped Selected Text gets ("The excerpt is the first 8,000 of 14,000 words of its file. These totals include only the pinned slice."). Add a case to the selection-extent test. As a cheaper alternative, suggest `<path>` for the whole file in that line.

### P2-2. The fixed 24-row page cap, not the window, makes long sentence tables unreachable

**What's wrong.** This is the known limit. Here is my assessment of B3a.

`fitWorkshopReadToWindow(render, Math.min(remaining, bounds.rows), …)` (`WorkshopMeasureCapability.ts:108`) never returns more than 24 rows, however large the window is. A sentence row is roughly 40–60 tokens, so a page is about 1–1.5k tokens. With a 200k-token context, half the free window (the fit's own allowance) could hold several hundred rows. The cap, not the window, is what binds.

**Failure scenario.** My probe produced a 280-sentence chapter (about 4,200 words): 281 rows, so 12 pages. That is 12 of the turn's 15 shared calls (`callsPerTurn`), leaving three for anything else. One long chapter of about 360 or more sentences, or any two chapters, cannot be read in one turn. The 64 KiB source limit allows about 11k words, roughly 730 sentences and 31 pages, so a single admissible source can be unreachable.

The result does say "Rows 1–24 of N" and is marked `partial`, so the persona can be honest. It can't finish, though, and `measure.cadence` (B2) will make the same table wider.

**Is B3a required before release?** Not if the row cap is lifted. That one-constant change makes the window the bound, which is what D3 describes ("Fit whole rows … measuring the fully escaped evidence"). It makes the common cases finish in one to three calls. B3a can then follow as planned.

If the cap stays at 24, I'd treat B3a as release-blocking for the sentence view only, or hide the view until it lands. The summary, flags, frequency and search tables fit comfortably.

**What makes B3a harder:**

- Cursors are random UUIDs held only in the per-turn capability's memory. A cross-turn resume needs either a persisted snapshot or a recompute keyed by a content fingerprint.
- The grammar's cursor regex is UUID-v4-only, and the prompt says "For a new turn, start a fresh measurement". A new cursor form must decode under the same codec, and that prompt line must change with it.
- Sentence ids are per request (`F{n}` is the ordinal among the readable sources of that call). A resume must reproduce the same source set and order, including unreadable-file omissions, or every id shifts.
- A published card stores only the rendered page. Nothing durable holds the snapshot for a later turn to address.

**Suggested fix.** Raise `workshopMeasure.rows` substantially, to 200 for example, or compute the cap from the window. Keep `unknownWindowTokens` as the fallback bound. Update the sync test and the prompt's "up to 24 complete rows" sentence together.

### P2-3. Typical manuscripts exceed the 32-file / 64 KiB limits, and the refusal drops the count

**What's wrong.** These defaults come from the ADR. Their effect on the headline use case is worth a deliberate decision before release.

`ProjectScopeFiles.resolve` refuses the whole call when more than 32 files are named, or when any one exceeds 64 KiB (`ProjectScopeFiles.ts:136,141`). `ProjectWorkshopMeasures` turns that into `Measurement scope refused (too-many-files).` (`ProjectWorkshopMeasures.ts:92`), which drops the count the resolver carried. Neither the grammar nor the help mentions either limit.

**Failure scenario.**

- A novel split into 40 chapter files: "How often do I use *just* across the chapters?" `measure.search <group>chapters</group>` is refused outright.
- A manuscript kept as one 100k-word file (about 550 KB): every manuscript-group measure is refused as `file-too-large`.

In both cases the Search and Metrics tabs answer the same question, so the epic's completion criterion "every number matches the Metrics and Search tabs" isn't reachable for the scope a writer is most likely to ask about. The persona can't explain why, or suggest narrowing with `match`, because the result gives no count and no limit.

**Suggested fix.**

1. At minimum, put the count and the limit in the refusal ("41 files; a measurement reads at most 32. Narrow the group with match."). Add the limits to the grammar and the help, held by the sync test.
2. Consider whether 64 KiB per source is needed for `search`, `flags` and `frequency` at all. They are linear and synchronous, and the paid path already reads up to 2 MiB per file.

### P3-1. The pause splitter treats ellipses inconsistently and splits decimals

`/[,;–—.!?]+/` (`measureSentences.ts:42`) splits at `...` but not at `…` (U+2026), which many writers and editors use. "3.5" becomes two pauses ("3" and "5"), and an ASCII `--` em dash isn't a boundary. Probe: "She paused… then went on." gives one pause, while the same sentence written with `...` gives two.

This follows D5's literal list, but B1 builds breath lengths on these spans. Suggest adding `…` to the class, and not splitting `.` between digits, before B1 consumes the spans. Pin both with literal cases in `measureSentences.test.ts`.

### P3-2. Overlapping text sources are counted twice

Deduplication is by host file identity. A `text` scope gets a unique identity (`text\0{index}`, `ProjectScopeFiles.ts`). So `<excerpt/>` together with `<path>` of the excerpt's own file, or `<excerpt/>` plus a Selected Text taken from it, measures that prose twice in the aggregate.

The help promises that "Overlapping group and file choices count the same file once." That's true, but a reader can take it to cover the excerpt too. Suggest one help and grammar sentence saying the excerpt and Selected Text are separate sources and can overlap a file.

### P3-3. The shared resolver's scope cap rose from 12 to 14 for every caller

`extension.ts:539` sets the resolver's port-level `scopes` to `max(12, 8 − 1 + 7) = 14`, so a measure's `selectedText` can expand. Both paid callers still validate their own counts first (Passage Search's request check, the Category Search card's trailer codec), so nothing reachable changes today.

But the resolver's defensive cap is now looser for paid callers, and `ProjectScopeReadLimits` lets callers tighten files and bytes, not scopes. Suggest adding `scopes` to the per-call limits, so each caller states its own.

### P3-4. Multi-root parity: the Metrics tab merges same-named files across roots

`TextSourceResolver.resolveChapters` and `resolveManuscript` deduplicate by workspace-relative path without the root (`TextSourceResolver.ts:96,127`). Two roots that both hold `ch01.md` are counted once by the tab, and the second root's file is dropped. Measures deduplicate by absolute identity and count both.

In that layout, "every number matches the tab" fails, and arguably the tab is the one that's wrong. This was confirmed by reading the code, not by a test. Suggest recording it as a stated limit or tab tech debt, rather than changing measures.

### P3-5. "Incurs no extra model charge" overstates it

Each measurement runs locally. But its result is sent back to the model in the persona's next round, which is billed as input tokens, and a long sentence table is large. Suggest "runs locally, with no separate model call; its result adds to the conversation's input", or similar.

## Not findings, noted for the record

- A1 changed no Passage Search behavior that I could find. A fault-to-refusal conversion now sits at each paid boundary, and the fault reasons map 1:1.
- `ProjectWorkshopMeasures.run` catches every throw and returns a fixed refusal. `WorkshopPersonaCapability` also maps a thrown measure to a fixed message and drops `inferenceCalls`. Neither leaks an exception string.
- The pause splitter splits at abbreviations ("Mr."). So does the shared sentence rule, so ids and the stats tab's sentence count agree. Changing that is a sentence-rule decision, not a measures one.
