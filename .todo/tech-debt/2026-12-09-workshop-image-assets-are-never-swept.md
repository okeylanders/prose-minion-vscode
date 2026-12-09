# Workshop image assets are never swept

**Date Identified:** 2026-12-09
**Status:** Open (deliberate; a follow-up to #78)
**Priority:** Low
**Origin:** [ADR 2026-12-09, Workshop image attachments](../../docs/adr/2026-12-09-workshop-image-attachments.md) D5 (P10).

## Problem

An image sent with a Workshop message is stored in `prose-minion/sessions/assets/`, named by its content's hash. Prose Minion never deletes one after it was sent: a Rewind past the message, a deleted session and a discarded room all leave the file.

That is on purpose. The same reference may be held by another saved session, another window, or a copy of the project on another machine, and a sweep that guesses wrong deletes a writer's picture. The cost is that the folder only grows, and a writer who syncs it carries pictures no session shows any more.

## What a fix would need

- **A way to know every reference:** the saved sessions (the index could carry each session's asset names as an optional key, rebuilt by the next write), every open room in every window, and the rolling slots.
- **The writer's go-ahead,** not a background sweep: a "Remove unused images" action that lists what it found (count and size, never a name) and moves files to the trash.
- **An answer for sync:** a file another machine's unsynced session still needs can't be seen from here. Trash, not delete, and say so.

## Related files

- `packages/core/src/infrastructure/storage/WorkshopImageAssetStore.ts` (slice 1 of the image-attachments epic adds it)
- `packages/core/src/infrastructure/storage/WorkshopSessionSearchIndexV1.ts`

## Completion criteria

- [ ] The writer can remove images no session, open room or rolling slot references, after seeing the count and size.
- [ ] Nothing is removed while any reference can't be read (a busy or recovery-required session counts as holding everything).
- [ ] Help says what the action does and that it moves files to the trash.
