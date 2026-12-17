# The 2.20.0 lists of what needs 2.20.0 don't name a request cut off at the response limit

**Date:** 2026-12-17
**Status:** Resolved. The 2.20.0 release session added the case to both lists, and also to the README's "Sharing Workshop sessions?" line and the detailed changelog's Session compatibility list, on `release/v2.20.0` at `8fab3ac` (2026-12-17). Archived 2026-12-17.
**Priority:** Low
**Found in:** [#512 release review](https://github.com/okeylanders/prose-minion-vscode/pull/512#issuecomment-7814811267) (P3-1; a note or a fix was asked for before merge)

## Problem

#512 adds the `cut-off` trailer outcome for every trailer kind. 2.19's strict reader refuses a session holding it. Two lists in 2.20.0 say which saved sessions need 2.20.0 or later, and neither names this case:

- `apps/vscode-extension/CHANGELOG.md`, Upgrade notes (line 44)
- `packages/core/resources/help/workshop.md`, "Saved sessions across versions and windows" (line 179)

Both lists read as complete, so a writer sharing sessions with a 2.19 install can't tell that this kind is unreadable there.

## Fix

In both lists, after "an edit dropped for its size", add "or a request cut off at the response limit", and adjust the "or" before it.

## Completion Criteria

Both lists name the case, and `helpReferenceSync.test.ts` still passes.
