# Bound the session catalog's summary lines when the room's window is unknown

**Date Identified**: 2026-12-04
**Reviewed**: 2026-12-04
**Status**: Identified
**Priority**: Low
**Estimated Effort**: Small
**Source**: [Release review of PR #406, P3-6](https://github.com/okeylanders/prose-minion-vscode/pull/406#issuecomment-7423872095)

## Problem

`transcript.catalog` fits its rows to half the room left when the model's context window is known. With no window (an unknown context length) it renders every admitted row, bounded only by the session window (200). Each row now may carry a `Summary:` line of up to about 620 characters, so a catalog with no window can grow three to four times what it was before summaries.

## Recommendation

With no window, give the catalog a character bound in `PROMPT_BUDGETS.workshopTranscriptRecall` (as reads share `readBytesMulti` without one), fit whole rows to it newest first, and count the omitted ones with the existing notice. Keep the prompt sync test's numbers in step.

## Related Files

- `packages/core/src/application/services/workshop/recall/WorkshopRecallCatalogOperation.ts` (the `!window` branch)
- `packages/core/src/application/services/workshop/recall/WorkshopTranscriptRecallRenderer.ts` (`catalogEntry`)
- `packages/core/src/shared/constants/promptBudgets.ts`

## Completion Criteria

- A catalog with no window and 200 sessions with 600-character summaries stays within the new bound and reports how many sessions it left out.
- A catalog with a window is unchanged.
