# Bound legacy session reads during Workshop to-do discovery

**Archived 2026-12-09: resolved in 2.19 lane A.** Designed in [ADR 2026-10-05, amendment 2026-12-09 (the session index backfill)](../../../docs/adr/2026-10-05-workshop-session-transcript-recall.md) (slice 2, PR #431, revised after Astra's review) and built in slice 3 (`sprint/recall-paging-03-backfill`). The note's three tests are in `WorkshopSessionStoreTodoCorpus.test.ts` (the copy past the listing, before and after the backfill; an unrelated old save) and `WorkshopSessionIndexBackfill.test.ts` (the mixed folder). It also closes #418's P3-4. Originally: **P3, deferred.** Reviewed December 4, 2026. [Release review R9-1](https://github.com/okeylanders/prose-minion-vscode/pull/379#issuecomment-7398421773)

The store lists up to 500 named session files for a to-do search. It checks older files for duplicate session IDs because the writer can copy a save under another filename. When an older file has no usable summary index, `openWorkshopTodoCorpus` may decode it just to establish its identity. This work counts against the same `readSourceBytes` allowance as the listed sessions and can leave fewer bytes for the writer’s to-dos.

Stopping at file 500 would let a duplicate ID appear unique. Rejecting every listed ID whenever an older file lacks an index would make an unrelated legacy file hide the whole to-do list. The current result and byte accounting stay in place while this constraint is resolved.

Establish a bounded way to obtain identities for legacy saves, such as a resumable summary-index backfill outside the read-only recall call. Specify how a changed, unindexed, or malformed save affects the result while the backfill runs. Keep the call read-only and report incomplete coverage. Exercise a cache-warmed ID duplicated by an unindexed file beyond the window, an unrelated old save, and a mixed indexed and legacy directory. Verify that no out-of-window snapshot is decoded by to-do recall, the duplicated ID stays unreadable, and unrelated listed to-dos remain available.

The storage implementation and its existing duplicate regression are in `packages/core/src/infrastructure/storage/WorkshopSessionStoreTodoCorpus.ts` and `packages/core/src/__tests__/infrastructure/storage/WorkshopSessionStoreTodoCorpus.test.ts`.

## Scope, as assessed for 2.18 (deferred to 2.19)

Lane D2 of the 2.18 bundle read this fresh on December 5, 2026, and recommended 2.19. The orchestrator agreed. Today's behavior is safe: a copied id stays refused, and the only cost is bytes taken from the to-do allowance.

1. **A new background writer.** Saves' identities must be learned outside the read-only recall call. That means a new writer of search-index files, with a trigger, a per-run budget, resume, cancellation and a drain at shutdown. None of this exists today.
2. **Freshness under the lock.** Index files carry no freshness check against the session's bytes, so a backfill racing another window's save could leave a stale index. The backfill would take `WorkshopNamedSessionLock` and re-read under it. That is new concurrency work in the area ADR 2026-11-19 D6b–D6e settled over three re-reviews.
3. **A product rule for "while the backfill runs."** Recall can't decode an unindexed save beyond the 500-file window. So either a copied id briefly reads as unique, or listed to-dos are marked unconfirmed. Either changes the recall result, its rendered wording and the prompt-sync tests.
4. **Size.** It needs an ADR amendment, help and AGENTS updates, the three tests above, and backfill and lock tests. Realistically that is an ADR slice plus one or two build slices.
