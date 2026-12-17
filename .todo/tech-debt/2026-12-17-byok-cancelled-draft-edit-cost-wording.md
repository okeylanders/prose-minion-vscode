# BYOK costs: a cancelled Proofread or Craft Flags run on the writer's key reads badly

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#510 release review](https://github.com/okeylanders/prose-minion-vscode/pull/510#issuecomment-7792218659) (P3-2; a note was asked for before merge)

## Problem

`costOf` in `draftEditSummary.ts` (line 47) and `craftFlagsSummary.ts` (line 52) now returns the helper's whole sentence. A cancelled run on a BYOK key can then read: "Proofread cancelled. No flags changed (spent Cost unavailable, billed to your Anthropic key)."

Only the wording for a cancelled run without BYOK is tested.

## Recommendation

Make the cancelled notice read naturally with every shape of the helper's sentence: reported, estimated, unavailable and BYOK. Either ask the helper for a form that fits after "spent", or build the clause around the sentence. Test each shape for both passes.

## Related Files

`packages/core/src/application/services/draftEdit/draftEditSummary.ts`, `packages/core/src/application/services/draftEdit/craftFlagsSummary.ts`, `packages/core/src/shared/constants/inferenceCostWords.ts`

## Completion Criteria

A cancelled Proofread or Craft Flags notice reads as a sentence for every cost shape, BYOK included, with tests.
