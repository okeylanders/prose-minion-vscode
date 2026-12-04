# The Metrics chapter table doesn't escape `|` in a chapter's label

**Date:** 2026-12-04
**Status:** Open
**Priority:** Low
**Found in:** PR #410 (release review P3-1, D1's tech-debt sweep, slice 5 / #400)

## Problem

`metricsChapterLabel` (`proseStatsFormatter.ts`) puts a chapter's file name and, since #400, its workspace folder's name into the Markdown chapter tables without escaping. A folder or file named `drafts | old` splits the row, and the Words column shows the wrong cell.

The file name had this gap before #400. Adding the root name to the label widens it.

## Why it was not fixed in #410

#410 was approved with this as its only open finding, and fixing it would have needed a new head and a fresh review for a cosmetic edge case. It was carried as a note instead.

## Fix

Run the label through `escapePipes` (already imported from `./helpers` in that file) at both table cells that use `metricsChapterLabel` (around lines 102 and 117). Add a case to the formatter's test with a `|` in the root name and one in the file name.

## Completion criteria

- Both table cells escape the label.
- A test shows a row with `|` in its label keeps its column count.

## Related files

- `packages/core/src/presentation/webview/utils/formatters/proseStatsFormatter.ts`
- `packages/core/src/presentation/webview/utils/formatters/helpers.ts`
