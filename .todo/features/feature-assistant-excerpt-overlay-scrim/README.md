# The Assistant's chosen-file overlay hides the excerpt behind it

**Status:** **Merged into `release/v2.20.0`** as [#499](https://github.com/okeylanders/prose-minion-vscode/pull/499) (`62d911f`, 2026-12-15), approved with no findings: the scrim is the inset colour at 86% with a 3px blur, solid in High Contrast and forced colours; the textarea became `display:block`, lifting the word count about 5px. It was built by a Claude session (`session_01Urwcev1ZqbFE4eEStxAC6B`) because Astra was using up Okey's Codex usage. In 2.20 by Okey's word (2026-12-15).
**Priority:** Medium (it's what a writer sees every time a file is chosen)
**Size:** Small; presentation only, no ADR.

## The problem

Okey's screenshot (not stored here because it shows the manuscript) is of the Assistant tab with a whole chapter chosen as the excerpt. Over the excerpt box sit the file pill with its × (#453's design patch, item 1) and, since #494, the **Saved reports (0)** button. The chapter's first lines stay fully legible behind both, so the pill and the button read as text laid over text.

The cause is in the styles. The covered state (`.assistant-excerpt-box.is-whole-file textarea`, `index.css`) only mutes the textarea's text color and tints its background. The overlay (`.assistant-excerpt-file-overlay`) has no background of its own.

## Leans

**S1. A scrim over the whole box,** under the pill and the button, so the text behind reads as covered:
- a solid layer of the box's own inset color at high opacity;
- plus a light blur (`backdrop-filter`, about 3px) where it's supported.

The pill and the button keep their look on top.

**S2. High Contrast and forced colors get a solid layer,** no blur, using the system canvas color so the pill's border still shows. Light, dark and High Contrast all keep the pill legible.

**S3. Behavior is unchanged.**
- The overlay still lets pointer events through, so typing in the box still edits the excerpt and ends the whole-file state, as before.
- × clears the file, and Saved reports opens the list.
- The word count under the box is unchanged.

**S4. Checks:**
- Screenshots in dark, light and High Contrast at the sidebar's widths (300px and 440px), with a long file name and with Saved reports showing.
- `webviewCssFloor.test.ts` passes. `backdrop-filter` and `color-mix` are within Chromium 114, the floor.
- The overlay's existing tests still pass.

## Related

- `packages/core/src/presentation/webview/components/tabs/AssistantExcerptFileOverlay.tsx`, `AnalysisTab.tsx`
- `packages/core/src/presentation/webview/index.css` (`.assistant-excerpt-box.is-whole-file`, `.assistant-excerpt-file-overlay`), `styles/savedReports.css`
- [The 2.19 design patches kickoff](../../releases/v2.19.0-design-patches-kickoff.md), item 1
