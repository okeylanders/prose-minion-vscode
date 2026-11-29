# Explain the speed used when endpoint discovery fails

**Date Identified**: 2026-11-29
**Reviewed**: 2026-11-29
**Status**: Identified
**Priority**: Low
**Estimated Effort**: Small copy and state change with admission tests.

## Problem

When endpoint discovery yields no capabilities, a saved Economy or Fast choice resolves to Standard. Workshop admission only includes the requested tier when capabilities exist. The writer can receive a Standard call without seeing why their saved choice was skipped. [PR #333](https://github.com/okeylanders/prose-minion-vscode/pull/333)

## Recommendation

Keep the conservative dispatch choice and expose the lookup outcome alongside the saved preference. Explain that the speed could not be verified. Reserve provider-refusal language for an observed refusal.

## Related Files

- [WorkshopEffectiveModel.ts](../../packages/core/src/application/services/workshop/WorkshopEffectiveModel.ts)
- [ModelRunPreferences.ts](../../packages/core/src/infrastructure/api/orchestration/ModelRunPreferences.ts)
- [AIResourceManager.ts](../../packages/core/src/infrastructure/api/orchestration/AIResourceManager.ts)

## Completion Criteria

Exercise a failed endpoint lookup, a successful lookup that omits the saved tier, and an actual provider refusal. Verify the writer can distinguish the outcomes, the saved choice survives, and the receipt identifies the tier actually called.
