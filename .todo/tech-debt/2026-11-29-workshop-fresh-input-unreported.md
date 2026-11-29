# Explain missing Fresh input in turn usage

**Date Identified**: 2026-11-29
**Reviewed**: 2026-11-29
**Status**: Identified
**Priority**: Low
**Estimated Effort**: Small copy change and receipt fixture.

## Problem

Fresh input is prompt tokens minus cached prompt tokens. If the provider gives a prompt count but omits `cached_tokens`, the Fresh and Cached cells both show a dash. The writer cannot tell why the known prompt count does not establish Fresh. [PR #333](https://github.com/okeylanders/prose-minion-vscode/pull/333)

## Recommendation

Add a short accessible explanation of the missing cache breakdown where the writer inspects usage. Keep the known prompt count available when relevant.

## Related Files

- [workshopTurnUsageSummary.ts](../../packages/core/src/presentation/webview/components/workshop/workshopTurnUsageSummary.ts)
- [WorkshopTurnUsage.tsx](../../packages/core/src/presentation/webview/components/workshop/WorkshopTurnUsage.tsx)

## Completion Criteria

Verify a known prompt count with missing cache data leaves Fresh, Cached and their incomplete totals unknown. A reported cached zero must still display zero and allow Fresh to equal the prompt count.
