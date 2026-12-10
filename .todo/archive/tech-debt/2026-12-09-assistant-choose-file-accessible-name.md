# The Assistant's "Choose file" button's accessible name doesn't start with its label

**Date Identified:** 2026-12-09
**Status:** Resolved (2.19 design patches, item 1: the button's accessible name is now "Choose file for the excerpt")
**Priority:** Low
**Origin:** 2.18.0 installed smoke (`.memory-bank/20261209-1320-release-v2.18.0-installed-smoke.md`, "Observations for Okey")

## Problem

#66 added **Choose file** to the Assistant tab's excerpt header. The button's visible text is "Choose file", but its `aria-label` is "Choose a file for the excerpt". A speech-input user who says "click Choose file" may not reach it, because the accessible name doesn't contain the visible label (WCAG 2.5.3, Label in Name). The repo's own rule for the Lightbox's controls is that an accessible name starts with its visible label (AGENTS.md, Lightbox Run Controls, PR #166 N-01).

## Recommendation

Make the accessible name start with the label: drop the `aria-label` and keep the `title`, or use "Choose file for the excerpt". Update `AnalysisTabExcerptSource.test.tsx`, which finds the button by its current name. The system picker's own title, "Choose a file for the excerpt" in `AssistantExcerptFiles.ts`, is a dialog title and can stay.

## Related Files

- `packages/core/src/presentation/webview/components/tabs/AnalysisTab.tsx` (line 317)
- `packages/core/src/__tests__/presentation/webview/components/tabs/AnalysisTabExcerptSource.test.tsx`

## Done When

The button's accessible name begins with "Choose file", and the test finds it by that name.
