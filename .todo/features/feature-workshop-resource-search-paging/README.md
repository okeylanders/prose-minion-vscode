# A persona's project search pages past its first 20 matches

**2.20** · Merged into `release/v2.20.0` in [#480](https://github.com/okeylanders/prose-minion-vscode/pull/480) at [`ea7712512`](https://github.com/okeylanders/prose-minion-vscode/commit/ea7712512f01a4d77a3069fb46ef2b96dc70ddf6). [Epic progress](../../epics/epic-workshop-reads-search-2026-12-15/README.md)

**Status:** **Decided** (Okey, 2026-12-10: "on 84, I only meant the research.search / your leans on everything else."). Q1 is settled: the persona's `resource.search` only, so the sidebar's Search tab is out of scope. R1–R6 stand. **In 2.20** (Okey, 2026-12-11: "put 82, 83 and 84 in 2.20").
**Priority:** Medium
**Size:** Small. It needs a short amendment for the resource family: one optional field, a total count, a hint that decodes, and the sync test.
**Index row:** 84

## The idea

Okey, 2026-12-10:

> The word search for a project should include paging.

This sits beside #83. A persona's project search stops at 20 matches with no way to see the 21st.

## What exists today

- **`resource.search`** scans configured files (at most 100 files, 256 KiB each and 2 MiB in all). It returns at most 20 matches (`PROMPT_BUDGETS.workshopResource.searchMatches`), each with one line of context. There is no total, no page and no continuation. Its instruction states the ceiling, but nothing tells the persona how many matches it didn't see.
- **`measure.search` (2.18) already pages.** It shows 200 rows a page, continued by a cursor within the turn over a frozen snapshot. A new turn starts a fresh measurement. #83 makes its counts-only result compact.
- **The shared page rule exists.** `workshopCapabilityPage` and `workshopCapabilityPageOf` give `<page>N</page>` with no ceiling. The next call is written whole exactly when a later page exists, and a page past the end is answered in words (`memory.catalog`, `lens.catalog`, `resource.catalog`).

## Leans

**R1. `resource.search` takes `<page>` on the shared rule,** at 20 matches a page. The next page's whole call is written exactly when a later page exists, and every continuation decodes as written.

**R2. Every result says the total:** "Matches 21–40 of 174 in 64 files". Counting is cheap, because the search already scans every file within its bounds. When a scan bound stopped it, the result says the total is at least that many, and why.

**R3. A stable order:** by file, in the catalog's order, then by line. Each page re-runs the search on the live files, since nothing is held between turns. A file that changed between pages can shift what a page holds, and the result says pages are read from the files as they are now. (`measure.search`'s frozen cursor is the right tool for exact counts.)

**R4. Bounds unchanged.** The file, byte and query limits stay as they are; only the match cap becomes a page size.

**R5. The instruction points counting questions at `measure.search`** (#83's W7). Paging `resource.search` is for reading through where something appears, not for tallying it.

**R6. Logs** carry the page, the counts and the outcome, never the query or a path.

## Question for Okey (settled 2026-12-10)

- **Q1. Which search did you mean?** Lean: the persona's project search (`resource.search`), which is where the 20-match cap is. Or did you also mean the sidebar's Search tab? Its report for a whole project is long, as in your paste, but it has no 20 cap. If the sidebar is in scope, the lean there is to collapse each file's detail section by default rather than page it.

## Related

- #83, [search result sections](../feature-workshop-search-result-sections/README.md).
- The shared page rule: [ADR 2026-11-17](../../../docs/adr/2026-11-17-everyday-conveniences-round-two.md) D10.
