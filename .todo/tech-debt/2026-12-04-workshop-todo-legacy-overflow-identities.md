# Bound legacy session reads during Workshop to-do discovery

**P3, deferred.** Reviewed December 4, 2026. [Release review R9-1](https://github.com/okeylanders/prose-minion-vscode/pull/379#issuecomment-7398421773)

The store lists up to 500 named session files for a to-do search. It checks older files for duplicate session IDs because the writer can copy a save under another filename. When an older file has no usable summary index, `openWorkshopTodoCorpus` may decode it just to establish its identity. This work counts against the same `readSourceBytes` allowance as the listed sessions and can leave fewer bytes for the writer’s to-dos.

Stopping at file 500 would let a duplicate ID appear unique. Rejecting every listed ID whenever an older file lacks an index would make an unrelated legacy file hide the whole to-do list. The current result and byte accounting stay in place while this constraint is resolved.

Establish a bounded way to obtain identities for legacy saves, such as a resumable summary-index backfill outside the read-only recall call. Specify how a changed, unindexed, or malformed save affects the result while the backfill runs. Keep the call read-only and report incomplete coverage. Exercise a cache-warmed ID duplicated by an unindexed file beyond the window, an unrelated old save, and a mixed indexed and legacy directory. Verify that no out-of-window snapshot is decoded by to-do recall, the duplicated ID stays unreadable, and unrelated listed to-dos remain available.

The storage implementation and its existing duplicate regression are in `packages/core/src/infrastructure/storage/WorkshopSessionStoreTodoCorpus.ts` and `packages/core/src/__tests__/infrastructure/storage/WorkshopSessionStoreTodoCorpus.test.ts`.
