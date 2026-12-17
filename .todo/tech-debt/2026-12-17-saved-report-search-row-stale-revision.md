# Saved reports: a row a search issued but never sent can later go out at a stale revision

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#508 release review](https://github.com/okeylanders/prose-minion-vscode/pull/508#issuecomment-7790678404) (P3-2; a note was asked for before merge)

## Problem

In `SavedReportWalk.ts` (around lines 202–203), `record()` returns the row a search cached without reading the file again. Suppose a record is rewritten in place between the search and the moment its row is sent. The tab then shows a row at the old revision, and Open answers it as changed.

The writer isn't misled: Open still refuses the stale row and says the report changed. It's unlikely, too, since it needs a saved report rewritten in place in that window.

## Recommendation

Don't send a row a search issued but never sent until its revision has been checked against the file again: re-read its stat, or drop the cached row and read it through the walk. Add a test that rewrites a record between a search and the row's send.

## Related Files

`packages/core/src/application/services/savedReports/SavedReportWalk.ts`

## Completion Criteria

A row sent after an in-place rewrite carries the current revision, or isn't sent. A test covers it.
