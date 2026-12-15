# A persona's word search gives the stats, and chooses which sections come back (Category Search too)

**2.20** · Merged into `release/v2.20.0` in [#480](https://github.com/okeylanders/prose-minion-vscode/pull/480) at [`ea7712512`](https://github.com/okeylanders/prose-minion-vscode/commit/ea7712512f01a4d77a3069fb46ef2b96dc70ddf6). [Epic progress](../../epics/epic-workshop-reads-search-2026-12-15/README.md)

**Status:** **Decided** (Okey, 2026-12-10: "on 84, I only meant the research.search / your leans on everything else."). W1–W9 stand, and Q1–Q2 are settled as leaned:
- **Q1:** `measure.search` defaults to `summary` and `files`, with `context` and `clusters` on request.
- **Q2:** Category Search keeps today's default (`summary` and `context`), with `files` on request.

**In 2.20** (Okey, 2026-12-11: "put 82, 83 and 84 in 2.20").

**Priority:** Medium
**Size:** Small to medium. It needs an addendum to [ADR 2026-11-30](../../../docs/adr/2026-11-30-workshop-persona-measures.md) (Persona Measures) and to the Category Search addendum of [ADR 2026-11-20](../../../docs/adr/2026-11-20-passage-search.md). The work is one codec field shared by two operations, row ordering, two prompt files and their sync tests.
**Index row:** 83

## The idea

Okey, 2026-12-10:

> Let's let the model call the word search as well for stats purposes ( put it under the measurement tool suite ). The word search for a project gets capped at 20 and doesn't provide stats. So this would provide more aggregate information. Also the results should have a flag that indicates which sections to return. […] The table and summary might be all that's needed and context could be left out. Same thing for category search.

Okey pasted a sidebar Word Search report for two targets across a project of manuscript chapters: 174 hits in 64 files. It isn't copied here because it quotes the manuscript. Its sections, in order:
1. **Criteria:** the targets, case sensitivity, the context and cluster windows.
2. **Results:** the total occurrences, the file count, and the average gap between hits.
3. **Summary:** a table with one row per file and target, giving hits and cluster count.
4. **Per file:** hits and average gap, a table of each hit's line and context, and a cluster line.

For a question like "how often do I use *toward*, and where is it densest?", sections 2 and 3 are the answer. Section 4 is most of the report's length.

## What exists today

- **The stats half ships with 2.18.0.** `measure.search` (Persona Measures, ADR 2026-11-30; [the 2.18 note](../feature-workshop-persona-measures/README.md)) runs the sidebar's own Word Search engine (`WordSearchService.searchFrozenWords`), locally with no model call.
  - It takes up to 8 targets over up to 100 sources: the excerpt, Selected Text, groups (with `match`) and files.
  - It returns each target's total and average gap, each file's hits, clusters and average gap, every hit with its line and context, and every cluster (`workshopSearchRows`).
  - It pages: 200 rows a page, fitted to half the room left, continued by a cursor within the turn.
  - 2.18.0 is merged into `main` but not published. So the installed build Okey used has no `measure.*`, and its persona reached for `resource.search`.
- **`resource.search` is a locator, not a counter.** It stops at 20 matches (`PROMPT_BUDGETS.workshopResource.searchMatches`) with one line of context each, scans at most 100 files, and gives no totals. It answers "where can I read about X", not "how often". #84 is its paging.
- **`measure.search` interleaves its rows.** It writes each file's row, then that file's hits, then its clusters. So the per-file table is spread across the hit rows and can spill onto later pages behind them. There's no way to ask for the counts alone.
- **A Category Search delivery** (`WorkshopCategorySearchDirective`) gives the persona each matched term with its total, plus up to 3 example lines per term. It has no per-file counts, and the persona can't ask for less or more.

## Leans

**W1. Shipping 2.18 delivers the stats.** Word search is already in the measurement suite as `measure.search`. This idea adds the sections flag, the ordering and a clearer instruction. It doesn't add a second word-search operation.

**W2. One closed list of result sections, shared by both operations.**

| Section | `measure.search` | Category Search |
|---|---|---|
| `summary` | The criteria (targets, case, context and cluster windows), then each target's total, file count and average gap | The category, coverage, and each matched term with its total (today's lines without examples) |
| `files` | The per-file table: file, target, hits, clusters, average gap | Each term's counts by file |
| `context` | Each hit with its line and context | Up to 3 example lines per term (today's) |
| `clusters` | Each cluster's lines, hit count, span and snippet | Not offered |

The list is a shared constant (`WORKSHOP_RESULT_SECTIONS`), and each operation accepts its own subset. A section an operation doesn't offer is refused, never ignored.

**W3. `measure.search` takes repeatable `<section>` elements.** When it has none, the default is `summary` and `files`, as Okey describes. The result's last line names what was left out and how to ask for it, for example: "Add `<section>context</section>` for each hit's line and context." Q1 asks about the default.

**W4. Rows are written in section order.** All summary rows come first, then the file table, then hits, then clusters. A counts-only result is compact and usually fits on one page, and pages of hits come after the table rather than through it. A cursor keeps the sections it was started with, because the snapshot holds them.

**W5. The file table reads like the sidebar's Summary.** There's one row per file and target, in the sidebar's order: by target, then by file. Its wording comes from one shared function, so the table can't drift from the sidebar's.

**W6. A Category Search request takes `<section>` too.** The persona names the sections it wants delivered. When it names none, the default is today's (`summary` and `context`); Q2 asks.
- The card shows the sections chosen.
- The writer's full report from the card is unchanged; the flag shapes only what the persona is given.
- The delivery's fit to half the room left still applies.
- The choice is stored on the request, as an optional, exact field.

**W7. The instruction sends counting questions to `measure.search`.** `measure-capability.md` says "how often", "where is it densest" and "which chapters use it most" are `measure.search`, with `summary` and `files`. `resource.search` is for finding a passage to read. When `resource.search` stops at its cap, its result says so and names `measure.search` for totals.

**W8. Sync tests.** The measure and Category Search prompt sync tests hold the section names to the codec, and every taught form decodes as written. Native tool calls get a `sections` list in `WORKSHOP_NATIVE_CALL_FIELDS`.

**W9. Logs** carry the operation, the section names and counts, never a target, a term or a snippet.

## Questions for Okey (all settled 2026-12-10, as leaned)

- **Q1. `measure.search`'s default** when the persona names no section. Lean: `summary` and `files`, with context on request. Or keep everything (today's 2.18 behavior), with sections only narrowing it?
- **Q2. Category Search's default.** Lean: keep today's, the terms with their totals and up to 3 examples each, with `files` added on request. Or match W3, with counts and the file table and no examples unless asked?

## Related

- #84, [`resource.search` paging](../feature-workshop-resource-search-paging/README.md): the same complaint from the locator's side.
- [Persona measures](../feature-workshop-persona-measures/README.md) (2.18) and [persona Category Search](../feature-workshop-persona-category-search/README.md).
