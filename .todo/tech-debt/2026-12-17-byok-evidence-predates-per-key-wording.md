# BYOK costs: the checked-in evidence predates the per-key wording

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#510 release review](https://github.com/okeylanders/prose-minion-vscode/pull/510#issuecomment-7792218659) (P3-5; a note was asked for before merge)

## Problem

`docs/pr-reviews/evidence/byok-cost-display/facts.json` records "billed to your Anthropic and OpenAI keys" at lines 6, 21, 48, 63, 90 and 105. The code now gives each key its own part: "…billed to your Anthropic key; …billed to your OpenAI key". The screenshots probably predate the change too.

The release review accepted test-only coverage of four surfaces on condition that the evidence captured matches what ships.

## Recommendation

Regenerate `facts.json` and the screenshots from the shipped code. Failing that, mark them as from before the per-key amendment. Also catch one of the four test-only surfaces (the batch receipt, the Draft Edit card, a report row or a board row) on the Mac live pass already due for #498, items 9–10.

## Related Files

`docs/pr-reviews/evidence/byok-cost-display/`

## Completion Criteria

The checked-in evidence shows the per-key wording that ships, or is clearly marked as earlier.
