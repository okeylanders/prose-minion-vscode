# To-do Paging: Four Edges the Release Review Left Open (PR #418 P3-1–P3-4)

**Date Identified**: 2026-12-08
**Reviewed**: 2026-12-08
**Status**: Archived 2026-12-09. P3-1–P3-3 resolved in 2.19 lane A slice 4 (`sprint/recall-paging-04-todo-paging-p3s`); P3-4 goes with the [legacy-overflow backfill](../../tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) (slice 3, ADR 2026-10-05 amendment 2026-12-09 B5)
**Priority**: Low (P3-2 first: it's the one a writer could notice)
**Estimated Effort**: Small (each is a few lines plus a test)

The release reviewer approved [PR #418](https://github.com/okeylanders/prose-minion-vscode/pull/418) (#55's `transcript.todos` paging) at `eea84b3`, carried to `7d02842`, with no P1 or P2. Its four P3s each needed a fix or a tech-debt note before merge. This note settles them, so the approved head doesn't move. [Review comment](https://github.com/okeylanders/prose-minion-vscode/pull/418#issuecomment-7515524752).

## Problem

### P3-2: A file that grows mid-read can end the walk with no continuation

`recall/WorkshopRecallTodoPage.ts` (~47–52): if a concurrent save grows a page's *first* session between storage's size check and its read, `loadWorkshopTodoDocument` returns `budget`. With nothing covered yet, the page sets `hasMore = covered > 0`, which is false. It says "Stopped at the reading budget" and writes no next call. Re-sending the previous call recovers it. The reviewer found this by reading the code and didn't reproduce it.

### P3-1: The cursor's checksum is unkeyed

`recall/WorkshopRecallTodoCursor.ts` (~27–35) checks a plain SHA-256 over the body and the filters. It catches edits and copy mistakes, but anyone who recomputes it can start a walk anywhere. The impact is nil: a forged cursor reads nothing a fresh call couldn't, and every field is still range-checked. It matters only if the ADR's "detects" is meant as tamper-proofing.

### P3-3: A session that becomes the open room between pages drops out without a notice

If the writer opens a not-yet-covered session as the room mid-walk, the next page leaves it out as the open room. That's the rule, but nothing says so. The practical weight is low, since the persona's conversation moves with the room. Unconfirmed.

### P3-4: A legacy-discovery stop has no continuation

When identifying session files without a search index uses most of the budget, the walk stops for good (`stop: 'discovery'`). The kickoff allows this as long as the walk says so, and it does, with a test. It is the same family as [the legacy-overflow note](2026-12-04-workshop-todo-legacy-overflow-identities.md), deferred to 2.19.

## Recommendation

- **P3-2:** when a page's first session reads as `budget`, treat it as a progress failure, not the end. Either write the same call again as the continuation (the file is re-sized on the next read), or count that session as not readable and continue after it. Follow the kickoff's rule that every continuation makes progress, and add a test that grows the first file between `stat` and `readFile`.
- **P3-1:** either key the checksum with a per-window secret (the Lightbox's file keys use a session-keyed HMAC) or change the ADR amendment's wording from "detects tampering" to "detects edits and copy mistakes". Lean: the wording, since a forged cursor gains nothing.
- **P3-3:** count sessions excluded as the open room since the walk began, and say so beside `savedSince` ("1 session is open as this room and is not listed").
- **P3-4:** fold into the 2.19 legacy-overflow work. The index backfill there removes the discovery cost.

## Related Files

- `packages/core/src/application/services/workshop/recall/WorkshopRecallTodoPage.ts`
- `packages/core/src/application/services/workshop/recall/WorkshopRecallTodoCursor.ts`
- `packages/core/src/infrastructure/storage/WorkshopSessionStoreTodoCorpus.ts`
- `docs/adr/2026-10-05-workshop-session-transcript-recall.md` (amendment 2026-12-07)
- `.todo/features/feature-workshop-session-search-pages/kickoff-todos-paging.md`

## Completion Criteria

- [x] A first session that grows mid-read still yields a continuation that makes progress (test). No code change was needed: a fresh page's first read has the whole allowance less discovery, so growth reads as unreadable and the page continues after it.
- [x] The ADR says what the cursor's checksum does and doesn't detect (wording, as leaned).
- [x] A session excluded as the open room mid-walk is counted and said (tests: to-dos, search, catalog).
- [x] P3-4 is closed with the legacy-overflow note: the session index backfill (slice 3) removes the discovery cost, and the discovery stop now says indexing is under way.
