# BYOK costs: files already over 500 lines grew

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#510 release review](https://github.com/okeylanders/prose-minion-vscode/pull/510#issuecomment-7792218659) (P3-6; a note was asked for before merge)

## Problem

#88 added lines to files that were already over AGENTS.md's 500-line guide:

| File | Lines now |
|---|---|
| `infrastructure/api/orchestration/AIResourceManager.ts` | 585 (+16) |
| `infrastructure/api/providers/OpenRouterClient.ts` | 854 |
| `infrastructure/api/orchestration/AgentRunEngine.ts` | 1,601 |
| `infrastructure/api/providers/OpenRouterModels.ts` | 1,697 |
| `shared/types/messages/workshop/session.ts` | 1,423 |

The new files #88 added are small. None of these five has its own size item in the tech-debt index. The Workshop god-files item covers the Workshop's handlers, not these.

## Recommendation

Next time any of these is touched for a feature, split out one cohesive part: the usage reader from `OpenRouterClient`, the window evidence from `AgentRunEngine`, or a domain section of `session.ts`'s types. Don't split them for its own sake.

## Related Files

The five files above, under `packages/core/src/`.

## Completion Criteria

Each file is back under 500 lines, or has its own tech-debt item with a plan.
