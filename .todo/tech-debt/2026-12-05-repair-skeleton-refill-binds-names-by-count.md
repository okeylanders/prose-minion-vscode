# The repair skeleton's refill matches dropped placeholders to new names by count, not by field

**Date:** 2026-12-05
**Status:** Open
**Priority:** Low
**Found in:** PR #417 (Astra's re-review at deb30f8, `docs/pr-reviews/2026-12-05-pr-417-astra-re-review-deb30f87.md`; confirmed by the release reviewer). The 2.18 bundle's lane B, #71 slice 3.

## Problem

`refillWorkshopRepairSkeleton` (`packages/core/src/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton.ts`, around lines 225–226 and 269–279) decides which unused placeholders may drop by counting the host-approved names the helper inserted anywhere (`left.length <= named`). It does not check field by field. So a host name inserted in one checked field (say `group`) can let a different field's placeholder (say an invalid `relevance`) drop out of the refilled suggestion.

Only trailers are affected: a call's repair sends no names. Nothing is disclosed, because the serializer's value checks still keep unverified text host-side. The final suggestion is still validated by the codec and is never run automatically. This is a fidelity gap in the suggestion shown to the persona, not a safety one.

## Why it was not fixed in #417

#417 was approved at deb30f8, the carried head being 94f0e0a, and this was the only open finding. A fix would have meant a new head and another re-review for the bundle's last release PR. It is carried as a note.

## Fix

Bind each substitution to the field it replaces. A dropped placeholder is allowed only when a host-approved name was inserted in that same field. Every unrelated placeholder and value is kept.

## Completion criteria

- A host name inserted in one field never lets another field's placeholder drop.
- A test refills a skeleton where `group` gets a host name and `relevance` holds an invalid value, and the `relevance` placeholder survives.

## Related files

- `packages/core/src/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton.ts`
- ADR 2026-12-04 (Workshop trailer repair), D8
