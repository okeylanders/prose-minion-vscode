# A persona's measure search prints unrounded average gaps

**Date Identified:** 2026-12-09
**Status:** Identified
**Priority:** Low
**Origin:** 2.18.0 release prep. Fable noticed it while making the tour artwork; the release-prep session passed it on.

## Problem

A persona's word-search measure reports each target's average gap between occurrences as the raw number: "52.666666666666664 words". The card and the persona's evidence both show it, and a writer reads it as noise. The sidebar's word search rounds its own figures.

`WorkshopMeasureResultRows.ts` writes `overallAverageGap` and each file's `averageGap` straight into the row text.

## Recommendation

Round both gaps where the rows are written, to one decimal place or to whole words, whichever the sidebar's word search uses (check its formatter). `WorkshopMeasureParity.test.ts` and `WorkshopMeasureResultRows.test.ts` build their expected rows from the raw value, so they follow the rule through a shared formatter, not a copy of it. A gap that rounds to a whole number reads without ".0".

## Related Files

- `packages/core/src/infrastructure/api/services/measurement/WorkshopMeasureResultRows.ts` (lines 55 and 58)
- `packages/core/src/__tests__/infrastructure/api/services/measurement/WorkshopMeasureResultRows.test.ts`
- `packages/core/src/__tests__/infrastructure/api/services/measurement/WorkshopMeasureParity.test.ts`

## Done When

A gap with a long fraction reads rounded on the persona's measure card and in its evidence, and the tests pin one example.
