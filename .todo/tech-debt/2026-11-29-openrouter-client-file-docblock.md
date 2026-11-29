# Restore the OpenRouter client file header

**Date Identified**: 2026-11-29
**Reviewed**: 2026-11-29
**Status**: Identified
**Priority**: Low
**Estimated Effort**: One import move.

## Problem

The `openRouterEventData` import precedes the file description. The description now interrupts the import section and is easy to misread as documentation for the LogSink import below it. [PR #333](https://github.com/okeylanders/prose-minion-vscode/pull/333)

## Recommendation

Move the event-stream import alongside the other provider imports below the file description.

## Related Files

- [OpenRouterClient.ts](../../packages/core/src/infrastructure/api/providers/OpenRouterClient.ts)
- [OpenRouterEventStream.ts](../../packages/core/src/infrastructure/api/providers/OpenRouterEventStream.ts)

## Completion Criteria

The file description precedes every import, and `openRouterEventData` still resolves from OpenRouterEventStream. The diff changes only import placement.
