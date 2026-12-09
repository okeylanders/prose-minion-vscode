# Feature #73: A Persona's To-do Read Reaches Every Saved Session

**Date Identified:** 2026-12-07
**Status:** Idea; leans T1–T5 for Okey. **The fix for now is paging ([#55](../feature-workshop-session-search-pages/README.md), SP5), per Okey (2026-12-07).** This index is the later speed-up: fewer pages and no whole-file reads. Pairs with the 2.19 legacy-identities backfill ([tech debt](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md)).
**Priority:** Low (after #55's paging, a persona reaches every to-do; this makes it faster)
**Origin:** Okey, 2026-12-07. He has about 40 open to-dos, and a persona's read found 14. The persona said: "The scan reached the 57 newest of your 147 saved sessions before it hit its reading budget. The 90 older ones weren't checked, so there could be stragglers back there."

## What exists (checked on `release/v2.18.0`)

- **A persona's `transcript.todos` opens each saved session whole,** newest first, inside one byte budget: `PROMPT_BUDGETS.workshopTranscriptRecall.readSourceBytes`, 64 MiB (`WorkshopTranscriptRecallService.todos`, `openWorkshopTodoCorpus` in `infrastructure/storage/WorkshopSessionStoreTodoCorpus.ts`).
- **A session file holds the whole conversation,** retained provider history included, so it is large. Okey's average is about 1.1 MB (64 MiB over 57 sessions). The to-dos inside it are a few hundred bytes.
- **The session search index doesn't carry the to-do items.** `WorkshopSessionSearchIndexV1` stores the summary, topics and change counts (to-dos added, completed, dismissed), not the list. A to-do read can find a session from its index but must open the file to see its to-dos.
- **The persona says so honestly.** The result reports incomplete coverage, and the persona passed it on.
- **The writer's To-dos screen (#68, in 2.18) is not affected.** It pages through every saved session (`WorkshopTodoBrowserHandler`, the saved-screen pager), so Okey's full list is there.
- **Not the legacy-identities issue.** That one applies past 500 session files; Okey has 147. It shares the root cause: to learn anything about an old session, the store opens the whole file.

## Idea

Carry each session's to-dos in its search index, so a persona's to-do read lists them from the indexes without opening a session file. For 147 sessions that's kilobytes, not 64 MB.

## Decisions

| # | Question | Lean |
|---|---|---|
| T1 | Where do the to-dos come from? | **The session's search index.** It carries the to-do items a read shows (id, text, status, priority, source, dates; bounded per session), written with the session as the index is today. A to-do read lists from the indexes and opens a session file only when its index is missing or stale. |
| T2 | Sessions whose index predates this, or that have none? | **Read whole within the budget and page on (#55), as today, and say so.** Okey's point (2026-12-07): without the backfill, upgrading old sessions would mean reopening every one, so paging comes first. Each one is upgraded the next time it is saved. The 2.19 backfill writer (the legacy-identities work) fills the rest in the background, so the two ship together. |
| T3 | Can the index be stale? | **It's a listing, never a write source.** It's trusted only when its `updatedAt` matches the session's, as the corpus already checks. A persona's status change still reads the real file and writes by compare-and-swap under the named-session lock (ADR 2026-11-19 D5, D6a–D6e). |
| T4 | Raise the 64 MiB budget instead? | **No.** Parsing more megabytes of JSON on the extension host makes every to-do read slower, and it still stops somewhere. |
| T5 | When coverage is incomplete? | **The persona points to the To-dos screen** for the full list, beside the count it already gives. This is a wording change in the result and the prompt, held by the sync test. |

**Timing lean:** after #55's paging, with the legacy-identities backfill. Both need the same index writer.

## Completion criteria

- [ ] A to-do read over indexed sessions opens no session file (a test counts reads).
- [ ] 147 indexed sessions fit, and the result reports complete coverage (test).
- [ ] An old or missing index falls back to a whole-file read within the budget, and the result says how many weren't checked (test).
- [ ] A stale index is never shown as current (test).
- [ ] A persona's status change still goes through `WorkshopSavedSessionTodos`, unchanged.
- [ ] The incomplete-coverage line names the To-dos screen; the prompt sync test holds it.
- [ ] Logs carry counts only, never a to-do's text.
- [ ] Okey's live pass: a persona's to-do read on his 147-session project.

## Related files

- `packages/core/src/infrastructure/storage/WorkshopSessionStoreTodoCorpus.ts`
- `packages/core/src/infrastructure/storage/WorkshopSessionSearchIndexV1.ts`
- `packages/core/src/application/services/workshop/recall/WorkshopTranscriptRecallService.ts` (`todos`)
- `packages/core/src/shared/constants/promptBudgets.ts` (`workshopTranscriptRecall`)
- [Legacy identities, 2.19](../../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md); [#55 session search pages](../feature-workshop-session-search-pages/README.md)
