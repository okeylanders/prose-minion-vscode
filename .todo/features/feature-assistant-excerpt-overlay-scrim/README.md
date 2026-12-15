# The Assistant's chosen-file overlay hides the excerpt behind it

**Status:** **In 2.20** (Okey, 2026-12-15: "We should probably fix this design in 2.20. The background (text box) behind the buttons should be blurred out (or some solid overlay)"). Filed with leans S1–S4. A small standalone fix from `release/v2.20.0`, **built by a Claude session** (`session_01Urwcev1ZqbFE4eEStxAC6B`, branch `fix/assistant-excerpt-overlay-scrim`; Okey, 2026-12-15: Astra was using up his Codex usage).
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
