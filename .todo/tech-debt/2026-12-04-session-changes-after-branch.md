# A branch's Changes performed counts the source's records

**Date Identified**: 2026-12-04
**Reviewed**: 2026-12-04
**Status**: Identified
**Priority**: Low
**Estimated Effort**: Small to medium (a rule for what a branch inherits, and its test)
**Source**: [Release review of PR #406, P3-7](https://github.com/okeylanders/prose-minion-vscode/pull/406#issuecomment-7423872095)

## Problem

`workshopSessionChanges` counts the records in the session's own turns and to-dos. A branch copies the source's turns, so its applied file edits, completed and dismissed to-dos, saved notes and searches include the source's. Its to-dos "added" count only those created since the branch's own start, so the line can read "To-dos: 0 added, 3 completed" for work done before the branch.

## Recommendation

Decide what a branch's changes mean (likely: only records after the cut point), record the cut on the branch (its first own turn or its start), and count from there for every kind alike. A Rewind needs no change: it keeps the room's own identity and start.

## Related Files

- `packages/core/src/shared/utils/workshopSessionChanges.ts`
- `packages/core/src/application/services/workshop/WorkshopSessionPersistenceCoordinator.ts` (`branchFrom`)
- `packages/core/src/__tests__/shared/utils/workshopSessionChanges.test.ts`

## Completion Criteria

- A branch's Changes performed counts only what happened in the branch, for every kind.
- A test covers a branch from a room with edits, to-dos and notes before the cut.
