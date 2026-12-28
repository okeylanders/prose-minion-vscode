# Lists in rendered Markdown have no bullets or numbers

**Date:** 2026-12-28
**Status:** Resolved in 2.21.1 by [#524](https://github.com/okeylanders/prose-minion-vscode/pull/524). Checklists are [their own note](../../tech-debt/2026-12-28-markdown-checklists-lose-their-boxes.md). Not caused by [#523](https://github.com/okeylanders/prose-minion-vscode/pull/523), whose viewer matches the Assistant's own result.
**Priority:** Low–Medium. Cosmetic for bullets, but a numbered list loses its numbers, so "see step 3" points at nothing.
**Found in:** #523's evidence, comparing an opened saved report with the Assistant's result

## Problem

A bulleted list draws as indented lines with no bullets, and a numbered list draws the same way with no numbers. In the built sidebar the computed `list-style-type` is `none` for both.

`index.css` loads Tailwind's base, whose reset removes list markers. `.markdown-content ul` and `ol` set margins back and never the markers. No other stylesheet restores them. The Workshop's replies and report sheet use the same `.markdown-content` root, so they should show the same (from reading the CSS; only the sidebar was measured).

The same reset takes a link's color and underline, so a link in a report looks like plain text.

## Fix

In `packages/core/src/presentation/webview/index.css`, give `.markdown-content ul` `list-style: disc` and `ol` `list-style: decimal`, with enough inset for a two-digit number, and give `.markdown-content a` the theme's link color and an underline.

Check first:

- task lists, whose checkbox the sanitizer removes;
- the Workshop's `.pm-ws-*` rules on the same root, and the HTML export, which copies thread rules verbatim and pins them with a test;
- a list inside a table cell or a quotation.

## Completion criteria

- Bullets and numbers show in the Assistant's result, an opened saved report, a Dictionary entry, a Metrics report and a Workshop reply.
- A link is recognizable as one in each.
- Pictures at 300 and 440px, and in the Workshop, in dark, light and High Contrast.
