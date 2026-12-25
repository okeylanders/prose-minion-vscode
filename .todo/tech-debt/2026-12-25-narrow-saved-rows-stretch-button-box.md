# In a narrow tab, a saved item's buttons sit in a wide empty box

**Date:** 2026-12-25
**Status:** Identified. Not caused by [#521](https://github.com/okeylanders/prose-minion-vscode/pull/521), whose "before" pictures show it too.
**Priority:** Low. Cosmetic: every button works.
**Found in:** #521's evidence (`docs/pr-reviews/evidence/2.21.1-cost-lines/reports-by-file-*-480-*.png` and `-760-*.png`)

## Problem

At 760px and below, each row in **Sessions → Saved reports…** shows its Delete button at the left of a bordered, shadowed box as wide as the row, with nothing else in it.

The box is the row's hover toolbar (`.pm-ws-session-utility-actions`). `styles/fulltab/savedBrowser.css`'s `max-width: 760px` rule makes it `position: static` in the second grid column, so it always shows, but leaves it stretched with its floating border, background and shadow.

The rule is the shared row's, so the sessions, bookmarks, to-dos, reactions, memories and Lightbox boards screens should show the same (from reading the CSS; only Reports was seen).

## Fix

In that rule, size the box to its buttons (`justify-self: start`) and drop the floating look (border, background, shadow). Better still, put it on the same line as **Open**, so a narrow row is shorter.

## Completion criteria

- At 480 and 760px, no saved-item screen shows an empty box.
- Above 760px nothing changes.
- Pictures of each screen in dark, light and High Contrast.
