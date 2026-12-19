# Writing tools: one registry: evidence

Lane E of 2.21, `fix/writing-tool-registry`. [ADR 2026-07-03, addendum of 2026-12-19](../../../adr/2026-07-03-assistant-editor-tab.md#addendum-2026-12-19-one-writing-tool-registry-w1w8).

`harness.js` renders the built webview bundle in Chromium under VS Code's dark, light and High Contrast themes, opens each writing-tool picker and shoots its list a page at a time (`-1`, `-2`, …):

- **Workshop** (760 and 1240 px): Tools in the composer, then the Writing tools sheet.
- **Sidebar** (300 and 440 px): Assistant, then All tools, then the Writing Tools modal.

```
node harness.js <apps/vscode-extension/dist/webview.js> <outDir>
```

`before/` is the bundle built from `release/v2.21.0` at `f04a1f8`; `after/` is this branch. Each folder's `facts.json` records every card's name and description in order, and whether the page scrolls sideways.

## What the facts show

- **Sidebar:** every card is identical before and after, in every theme and width. Its rows now come from the registry, with the same names, order, groups, icons and descriptions.
- **Workshop:** the same 16 cards in the same order. Six descriptions changed, and nothing else did:

| Tool | Before | After |
|---|---|---|
| Gestures | Body language — variety, repetition, and intent. | Static states turned into live events that change the scene. |
| Decision Points | Moments where a character chooses — and the stakes. | Safe middle-gradient words and hedges, where the prose could commit. |
| Placeholders | Find TODOs, [brackets], and unfinished seams. | Vague words to sharpen at the peaks; over-precise ones to soften in the background. |
| Style | Weak verbs, adverbs, filler, and passive voice. | Tense drift, POV breaks, and register shifts within the passage. |
| Continuity | Contradictions against characters and prior chapters. | Logic inside the scene: positions, props, timeline, and what a character could know. |
| Fresh | Fresh-eyes reactions, as a first-time reader. | Will a reader keep going? Agency, stakes, and pacing for the scene’s place in the story. |

- No page scrolls sideways at any width.

Nothing is sent to a provider. The excerpt is made-up Alice text.
