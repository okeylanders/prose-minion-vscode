# A reply's cost table breaks "OpenRouter" mid-word

**Date:** 2026-12-24
**Status:** Resolved in 2.21.1 by [#521](https://github.com/okeylanders/prose-minion-vscode/pull/521) (merged 2026-12-25 as `af7ab42`). Archived.
**Priority:** Low. Cosmetic, but anyone who mixes their own keys with OpenRouter in one reply sees it.
**Found in:** 2.21.0 release artwork (`screenshots/readme/costs-own-key.png`)

## Problem

In the usage popover's **Total** row, "your keys + OpenRouter" renders as "OpenRoute / r".

It isn't only a narrow-window case. The popover is capped at 450px (`.pm-ws-foot-tip.pm-ws-usage-tip`), so the Cost column is squeezed at every window width. The column inherits `overflow-wrap: anywhere` from `.pm-ws-foot-tip`, which lets it shrink below the width of a word. Reproduced in Chromium with the shipped stylesheet and approximate markup at 500, 900 and 1600px.

## Fix

Setting `overflow-wrap: normal` on `.pm-ws-usage-cost small` keeps the word whole, but then the table is wider than the popover and scrolls sideways. So it also needs room. For example:

- raise the popover's cap a little; or
- let the "Requested Standard" line under **Served tier** wrap; or
- leave the payer out of the Total row, since the sentence under the table already names who billed each part.

## Completion criteria

- No word breaks in the table, and no sideways scroll, for a reply that mixes own keys with OpenRouter, at 500px and wider.
- The README plate and any tour shot that shows the table are captured again.

Related: `packages/core/src/presentation/webview/styles/workshop/shell.css`, `packages/core/src/presentation/webview/components/workshop/WorkshopTurnUsage.tsx`

## Resolution

Words in the table no longer break, and each cell's second line wraps at its spaces, so the table fits. The popover keeps its 450px cap, and the Total row keeps its payer.

**Known limit, accepted for 2.21.1:** the table still scrolls sideways in a window under 500px, or with its text at 14px. Zooming VS Code in acts like a narrower window: at 150%, a 600px tab behaves like 400px, and the Cost column starts off screen. It scrolls less than before, and the sentence under the table still gives the whole cost ([release review](https://github.com/okeylanders/prose-minion-vscode/pull/521#issuecomment-8074970142)).

The pictures to capture again are listed in the [2.21.1 queue](../../releases/v2.21.1-review-queue.md).
