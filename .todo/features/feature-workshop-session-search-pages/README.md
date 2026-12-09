# Feature #55: Session Recall Continues Past Its Limits (Search, To-dos, Catalog)

**Date Identified:** 2026-12-01
**Status:** **Done for 2.19** (search and catalog in `epic/recall-paging`); **partly done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 9 ([#370](https://github.com/okeylanders/prose-minion-vscode/pull/370), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04): to-dos and the catalog read the same 200-session window as search. **To-dos paging is in `release/v2.18.0` too:** [PR #418](https://github.com/okeylanders/prose-minion-vscode/pull/418), built by Astra from the [kickoff](kickoff-todos-paging.md), merged 2026-12-08 (`7c591ba`). It continues at the first uncovered session or matching item. Four review P3s are in [a tech-debt note](../../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md). **Search and catalog paging are in `epic/recall-paging` for 2.19** (lane A, slice 1; ADR 2026-10-05 amendment 2026-12-09): both walk the to-dos' keyset, page by sessions to the window or byte budget, and print the whole next call. Decisions below stand as recorded.
**Priority:** Medium
**Origin:** Okey, 2026-12-01: "I increased the session search limits, but we should also do a pass that allows for session search results to support pagination."

## Widened on 2026-12-03: open to-dos hit the same wall

> Okey, with a persona's reply that said "The lookup scanned 50 of 142 saved sessions, so older open to-dos may exist": "Looks like the open todos is being limited to 50 sessions. It should have the same limits as the session search and pagination if needed."

- **`transcript.todos`** reads the newest `todoSessions` (50) sessions, and lists at most `todoItems` (60) to-dos (`WorkshopRecallCorpusSelection.ts`, `WorkshopRecallTodoList.ts`).
- **`transcript.catalog`** lists the newest `catalogSessions` (50) sessions, with the same gap.
- **None of the three recall reads can continue** past its limit.

## Widened on 2026-12-07: the byte budget stops a read before the window does

> Okey, with a persona's reply that said "The scan reached the 57 newest of your 147 saved sessions before it hit its reading budget": "I guess we'd need paging. That'd be the real fix for now."

- **`transcript.todos` opens each session whole** within `readSourceBytes` (64 MiB). Okey's sessions average about 1.1 MB, so it stops at about 57 sessions, well inside the 200-session window.
- **So a page that starts at the next window would skip sessions.** With 147 sessions, page 2 starting at session 201 would be empty, and sessions 58–147 would never be read.
- **Paging needs no re-save and no index change.** It reaches every existing file as it is, which [#73](../feature-workshop-persona-todos-reach-every-session/README.md)'s index alone cannot until old sessions are saved again or backfilled.

## What exists

- **"Session search"** is the personas' `transcript.search`: it searches saved Workshop sessions (ADR 2026-10-05).
- **Okey raised its limits in [#348](https://github.com/okeylanders/prose-minion-vscode/pull/348),** merged into `release/v2.18.0` on 2026-12-01:
  - `searchSessions` went from 50 to 200;
  - `searchSourceBytes` went to 256 MiB;
  - a new `readSourceBytes` (64 MiB) bounds the other recall reads.
- **A search reads the newest 200 sessions** and returns at most `searchHits` (20), `searchHitsPerSession` (5) from any one session. It says how many sessions it didn't search.
- **There's no continuation.** A persona can't search older sessions or see hits past the 20th.

## Idea

**For all three reads:**
- **One session limit.** `transcript.todos` and `transcript.catalog` read the same newest window as search: 200 sessions, from one shared number in `PROMPT_BUDGETS.workshopRecall`, so the limits can't drift apart again.
- **Every read pages** by the shared rule, as below.
- **`transcript.todos` also pages its items** past `todoItems` within a window, so a window with more open to-dos than one page holds continues too.

**For search, as decided on 2026-12-01:**

- **A `<page>` continuation through the shared rule** (`workshopCapabilityPage`, as `memory.catalog` and `resource.catalog` page). Each page is the next window of `searchSessions` older sessions, with up to `searchHits` hits.
- **The result says what it covered,** for example "Searched sessions 1–200 of 640, newest first". The next page's whole call is written exactly when a later window exists.
- **Every continuation decodes as written;** the recall prompt sync test follows them.
- **The cold-parse bound** applies per page, not per search.

## Decisions (Okey, 2026-12-01: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| SP1 | Page by sessions (older windows), by hits (beyond 20), or both? | By sessions. It's what the limits cut off. Hits stay ranked within a window. |
| SP2 | Does the writer's own session browser search need paging too? | Separate. It lists through the store's `listPage` already; check its search on its own. |
| SP3 | Do to-dos get the same limit and paging as search? | **Yes** (Okey, 2026-12-03). |
| SP4 | Does the catalog get them too? | Yes (Ada's lean, the same rule): it has the same 50-session limit. |
| SP5 | Where does the next page start? | **Taken with the to-dos kickoff (Okey, 2026-12-07).** At the first session the read didn't open, whichever bound stopped it: the session window or the byte budget. A page is the next run of sessions up to either bound, and its result says which sessions it covered ("sessions 1–57 of 147, newest first; stopped at the reading budget"). The continuation names the cursor (the next session's position in a listing it checks again, never a stale offset), so no session is read twice or skipped when one is saved meanwhile. **Refined in the kickoff:** sessions are ordered by last save (`updatedAt`), so a save reorders them; the cursor is keyset, the last covered session's `updatedAt` and id, and a session saved since the walk began is disclosed, never silently skipped. |

## Completion criteria

- [x] A search over more sessions than one window continues, with no session searched twice or skipped (tests). It continues with `<cursor>`, not `<page>`, by SP5's keyset (`WorkshopTranscriptRecallSearchCatalogPages.test.ts`).
- [x] `transcript.todos` reads the same window as search, and continues past it and past `todoItems`, with no to-do repeated or skipped (tests).
- [x] A read stopped by the byte budget continues from the first session it didn't open, not from the next window: 147 sessions of 1.1 MB each are covered in three pages (test).
- [x] `transcript.catalog` reads the same window, and continues past it, including after a page stopped by space (test).
- [x] One shared session limit in `PROMPT_BUDGETS` serves all three reads (test).
- [x] Every continuation decodes as written, held by the sync test (to-dos, saved search and catalog).
- [x] The help section on recall mentions paging.
- [x] Logs carry counts only.

## Related files

- `packages/core/src/application/services/workshop/recall/WorkshopTranscriptRecallService.ts`, `WorkshopTranscriptRecallResults.ts`
- `packages/core/src/shared/constants/promptBudgets.ts` (`workshopRecall`)
- `docs/adr/2026-10-05-workshop-session-transcript-recall.md`
