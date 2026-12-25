# The Reports tab cuts a row's last line, so its cost can be out of sight

**Date:** 2026-12-24
**Status:** Resolved in 2.21.1 by [#521](https://github.com/okeylanders/prose-minion-vscode/pull/521) (merged 2026-12-25 as `af7ab42`). Archived.
**Priority:** Low to medium. The cost is the part that gets cut, and saying who billed it is a 2.21.0 headline.
**Found in:** 2.21.0 release artwork, reported by the release session; not reproduced separately

## Problem

In **Sessions → Saved reports…**, a row's last line holds the date, origin, scope, model and cost. In a narrow tab it's cut with no ellipsis. Below about 980px the cost, at the end of the line, can be out of sight, with nothing to show that something is missing.

## Fix

- Let the line wrap, or put the cost on its own line or first in the line, so it's always visible.
- If anything is still cut, end it with an ellipsis and give the full text in the row's title or accessible name.
- The row is the shared `SavedItemRow`. Keep the other screens' markup as it is, per AGENTS.md's shared saved-item rules.

## Completion criteria

- At 480px and wider, a report row shows its whole cost, own-key words included.
- Screenshots in dark, light and High Contrast at the usual widths.

## Resolution

A report row's last line wraps, so its whole cost shows. The release review measured it down to 320px. Only the Reports tab's rows changed.
