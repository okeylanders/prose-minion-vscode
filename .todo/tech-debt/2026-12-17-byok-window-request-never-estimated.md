# BYOK costs: "Last request in this window" never estimates a BYOK call

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#510 release review](https://github.com/okeylanders/prose-minion-vscode/pull/510#issuecomment-7792218659) (P3-1; a note was asked for before merge)

## Problem

`AgentRunEngine.ts` (lines 77–81): `windowCallEvidence` passes neither `calledServiceTier` nor `reportedServiceTier`. So the estimate (`atCatalogRates`) never finds Standard evidence for the window's last request.

Take a BYOK call on an explicit Standard request where OpenRouter leaves out `upstream_inference_cost`. The Workshop footer reads "≈ $x, estimated, billed to your Anthropic key". For the same call, the sidebar pill, the header tooltip and the composer read "Cost unavailable, billed to your Anthropic key".

It fails safe, and it's rare: every call in lane B's live check reported its upstream cost.

## Recommendation

Pass the tier facts the engine already holds into `windowCallEvidence`. Test that the footer and the window's last request agree on that scenario.

## Related Files

`packages/core/src/infrastructure/api/orchestration/AgentRunEngine.ts`, `packages/core/src/shared/utils/inferenceCost.ts`

## Completion Criteria

Every surface showing one call's cost gives the same words for it, estimate included. A test covers the scenario.
