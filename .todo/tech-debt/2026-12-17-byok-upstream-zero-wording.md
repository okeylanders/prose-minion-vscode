# BYOK costs: settle what an upstream cost of exactly 0 reads

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#510 release review](https://github.com/okeylanders/prose-minion-vscode/pull/510#issuecomment-7792218659) (P3-4; a note was asked for before merge)

## Problem

A BYOK call reporting `upstream_inference_cost: 0` reads "$0.00, billed to your … key" (`inferenceCharges.ts`, line 70).

The Room Controls ADR addendum (D6) says both "Zero stays a figure" and "never shown as $0.00 for the provider's part". These conflict only if a provider reports an upstream 0 for a call that wasn't free, which lane B's live check never saw.

## Recommendation

Pick one reading, say so in ADR 2026-11-29's addendum, and pin it with a test. One option: a reported 0 stays "$0.00", since it's the provider's own figure.

## Related Files

`docs/adr/2026-11-29-workshop-room-controls.md`, `packages/core/src/shared/utils/inferenceCharges.ts`

## Completion Criteria

The ADR states one rule for an upstream cost of 0, the code follows it, and a test pins it.
