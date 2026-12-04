# Feature #54: The Composer's Newline Hint Shows Above the Buttons

**Date Identified:** 2026-12-01
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 1 ([#362](https://github.com/okeylanders/prose-minion-vscode/pull/362), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). Decisions below stand as recorded.
**Priority:** Low
**Origin:** Okey, 2026-12-01: "The alt(command)+enter for new line should probably come back and go above the widgets|tools|send button."

## What exists

- **The hint still exists,** in the line under the composer (`WorkshopComposerFooter.tsx`): "Enter to send · Shift+Enter for a new line". 2.17's layout moved it there (`98c9255a7`).
- **CSS hides it** (`styles/workshop/shell.css`), keeping it only as the textarea's description:
  - whenever the cache line has gone cold (`.has-cold-line`);
  - at narrow widths.

  That's why it seems to have gone.
- **The key is Shift+Enter.** Enter without Shift sends, so Alt/Option+Enter and Cmd+Enter send too (`WorkshopComposer.tsx`).

## Idea

- **Move the hint into the composer,** on the row above Widgets | Tools | Send, in small quiet text. **Always visible,** never hidden by the cache line or the width.
- It stays the textarea's description (`aria-describedby`).
- The footer line keeps the cache clock, tokens and balance.

## Decisions (Okey, 2026-12-01: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| N1 | Should Alt/Option+Enter also make a new line, as Okey remembers it? | Yes, as a second newline key beside Shift+Enter, so muscle memory from other apps works. The hint names both ("Shift+Enter or ⌥+Enter for a new line"). Cmd/Ctrl+Enter keeps sending. |

## Completion criteria

- [ ] The hint shows above the buttons at every width and in every cache state (tests and a screenshot).
- [ ] Shift+Enter and Alt/Option+Enter make a new line, Enter and Cmd/Ctrl+Enter send, and the hint names both newline keys (key tests).
- [ ] The textarea's description is unchanged (test).

## Related files

- `packages/core/src/presentation/webview/components/workshop/WorkshopComposer.tsx`, `WorkshopComposerFooter.tsx`
- `packages/core/src/presentation/webview/styles/workshop/shell.css`
