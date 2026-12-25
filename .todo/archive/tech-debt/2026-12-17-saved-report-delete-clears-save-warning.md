# Saved reports: a delete made elsewhere clears the Assistant's save-failed warning

**Date:** 2026-12-17
**Status:** Resolved in 2.21.1 by [#522](https://github.com/okeylanders/prose-minion-vscode/pull/522) (merged 2026-12-25 as `e963353`). Archived.
**Priority:** Low
**Found in:** [#508 release review](https://github.com/okeylanders/prose-minion-vscode/pull/508#issuecomment-7790678404) (P3-3; a note was asked for before merge)

## Problem

In `useSavedReports.ts` (line 63), `setSaveWarning(payload.reason === 'save-failed')` runs on every refresh. That includes the new `deleted` reason. So when the writer deletes a report in the Reports tab, a pending save-failure warning on that file disappears from the Assistant, though the save still failed.

## Recommendation

Change the warning only on `save-failed`, and leave it alone for every other refresh reason, or clear it only on a reason that means the save has since succeeded. Add a test: a save fails, then a report is deleted in the tab, and the warning stays.

## Related Files

`packages/core/src/presentation/webview/hooks/domain/useSavedReports.ts`

## Completion Criteria

A delete or any refresh other than a later successful save leaves a pending save-failed warning shown. A test covers it.

## Resolution

Only a later save that works on that file clears the warning, or moving to another file. A delete leaves it alone.
