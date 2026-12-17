# Saved reports: a search's bounds start only at its first readable report

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#508 release review](https://github.com/okeylanders/prose-minion-vscode/pull/508#issuecomment-7790678404) (P3-1; a note was asked for before merge)

## Problem

In `SavedReportWalk.ts` (around lines 328–329), a search's "always moves" guard is `reports > 0`, and `reports` counts only searched bodies. Until one is searched, the search reads unreadable, changed or deleted records with an `Infinity` byte cap and no report check. A long run of corrupt records at the head of the listing is then read in one search.

The cost is time only: each read is still capped at `MAX_REPORT_BYTES` and dropped, so memory stays bounded.

## Recommendation

Key the guard on "this search has read a record", the way the page walk keys its guard on `moved`. Add a test with a run of unreadable records ahead of the first readable report, and assert the search stops at its bounds.

## Related Files

`packages/core/src/application/services/savedReports/SavedReportWalk.ts`

## Completion Criteria

A search's byte and report bounds apply from its first read, readable or not. A test covers a run of unreadable records at the head of the listing.
