# Create files: a Branch copy can Remove the source room's file

**Date:** 2026-12-15
**Status:** Identified
**Priority:** Low
**Found in:** [#498 release review](https://github.com/okeylanders/prose-minion-vscode/pull/498#issuecomment-7751524941) (P3; a note was asked for before merge)

## Problem

Branch copies a `created` card together with its receipt. The ownership proof is keyed by receipt id in `workspaceState`, so either room's card can Remove the unchanged file, after which the other refuses with `ownership`. Nothing is lost: Remove takes only unchanged bytes, and only to the Trash. But two cards claim one file, and the source room can find its Remove refused for something it never did.

## Recommendation

Either a branch copy carries the card as a read-only record (no Remove; its words say the file was created in the source room), or ownership is keyed to the room that created the file. The first is smaller and matches how Branch treats other one-room actions. Add a test that a branch copy can't Remove, and that the source still can.

## Related Files

Branch's copy of file-edit and create records, `ProjectFileCreateService` ownership, `WorkshopProjectFileAction.ts`

## Completion Criteria

Only the room that created a file can Remove it, with a test across a Branch.
