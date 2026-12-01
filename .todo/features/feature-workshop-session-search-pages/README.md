# Feature #55: Session Search Continues Past Its Limits

**Date Identified:** 2026-12-01
**Status:** Idea, decided (Okey, 2026-12-01). Small to medium.
**Priority:** Medium
**Origin:** Okey, 2026-12-01: "I increased the session search limits, but we should also do a pass that allows for session search results to support pagination."

## What exists

- **"Session search"** is the personas' `transcript.search`: it searches saved Workshop sessions (ADR 2026-10-05).
- **Okey raised its limits in [#348](https://github.com/okeylanders/prose-minion-vscode/pull/348),** merged into `release/v2.18.0` on 2026-12-01:
  - `searchSessions` went from 50 to 200;
  - `searchSourceBytes` went to 256 MiB;
  - a new `readSourceBytes` (64 MiB) bounds the other recall reads.
- **A search reads the newest 200 sessions** and returns at most `searchHits` (20), `searchHitsPerSession` (5) from any one session. It says how many sessions it didn't search.
- **There's no continuation.** A persona can't search older sessions or see hits past the 20th.

## Idea

- **A `<page>` continuation through the shared rule** (`workshopCapabilityPage`, as `memory.catalog` and `resource.catalog` page). Each page is the next window of `searchSessions` older sessions, with up to `searchHits` hits.
- **The result says what it covered,** for example "Searched sessions 1–200 of 640, newest first". The next page's whole call is written exactly when a later window exists.
- **Every continuation decodes as written;** the recall prompt sync test follows them.
- **The cold-parse bound** applies per page, not per search.

## Decisions (Okey, 2026-12-01: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| SP1 | Page by sessions (older windows), by hits (beyond 20), or both? | By sessions. It's what the limits cut off. Hits stay ranked within a window. |
| SP2 | Does the writer's own session browser search need paging too? | Separate. It lists through the store's `listPage` already; check its search on its own. |

## Completion criteria

- [ ] A search over more sessions than one window continues with `<page>`, with no session searched twice or skipped (tests).
- [ ] Every continuation decodes as written, held by the sync test.
- [ ] The help section on recall mentions paging.
- [ ] Logs carry counts only.

## Related files

- `packages/core/src/application/services/workshop/recall/WorkshopTranscriptRecallService.ts`, `WorkshopTranscriptRecallResults.ts`
- `packages/core/src/shared/constants/promptBudgets.ts` (`workshopRecall`)
- `docs/adr/2026-10-05-workshop-session-transcript-recall.md`
