# A reply's cost table breaks "OpenRouter" mid-word

**Date:** 2026-12-24
**Status:** Identified. Proposed for 2.22; Okey's call.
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
