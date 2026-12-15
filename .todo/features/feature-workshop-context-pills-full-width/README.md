# The Workshop's context files list as full-width rows, so their × buttons line up

**Status:** **Merged into `release/v2.20.0`** as [#497](https://github.com/okeylanders/prose-minion-vscode/pull/497) (`6ab5223`, 2026-12-15), approved with no findings. In 2.20 by Okey's word (2026-12-15: "put #87 in 2.20 🙂"). Leans W1–W5 stand as written.
**Priority:** Low to medium (an everyday friction)
**Size:** Small; presentation only (CSS plus one focus rule), no ADR.
**Index row:** 87

**Release review** · [#497](https://github.com/okeylanders/prose-minion-vscode/pull/497) from `fix/workshop-context-rows` to `release/v2.20.0`. See the [manual pass](../../releases/v2.20.0-bundle-handoff.md#workshop-context-rows) and [13 screenshots and browser checks](https://github.com/okeylanders/prose-minion-vscode/blob/4afcff6581b340bdd83e56c6618f7af65d810b1b/docs/pr-reviews/evidence/workshop-context-rows/README.md).

## The idea

Okey, 2026-12-15, with a screenshot of the Context panel holding two files, `AGENTS.md` (4,974 words) and `readme.md` (1,722 words):

> can we make all the context files the same full width so that x'g a few in sequence doesn't require moving the mouse 🙂

## What exists

`ContextPanel.tsx` draws each attached file as a pill (`.pm-ws-ctx-pill`, in `styles/workshop/shell.css`). A pill is `inline-flex` and only as wide as its content: the name, the word count, the pin mark or Pin, and ×. Pills sit in a wrapping row (`.pm-ws-ctx-pills`: `flex-wrap: wrap`). So each × lands wherever its name ends, and removing several files means chasing the button.

Keyboard users are worse off. The × button (`.pm-ws-ctx-pill-remove`, "Remove <name>") unmounts on removal and nothing places the focus afterwards, so the next × is several Tabs away.

## Leans

**W1. One file per row, every row the full width of the list.** The list becomes a column, and each pill stretches to the panel's width. Inside a row:
- the name takes the free space and truncates with an ellipsis; the full name is in a `title` and still in the accessible name;
- the word count, the pin mark or Pin, and × sit at the right edge in that order.

So every × is in the same column, one row apart.

**W2. The row keeps the pill's look:** the border, surface and radius, the wizard and pinned variants, and the open-on-click label. Only the layout changes.

**W3. Focus follows removal.** After × removes a file, the focus moves to the next row's × (or the previous row's, when the last row went, or to "Add from project…" when the list is empty). Then pressing Enter or Space repeatedly removes files in sequence, just as the mouse can now click in place.

**W4. Scope: the Context panel's file list only,** including the wizard's pending row, which uses the same ×. The composer's staged message attachments stay a horizontal tray: they sit above the composer, where vertical space is dearer.

**W5. Checks:**
- Screenshots in dark, light and High Contrast, at the rail's widths, with a long file name and a pinned file.
- A test that the × buttons share one horizontal position across rows, and one that focus lands on the next × after removal.
- `webviewCssFloor.test.ts` passes (plain flex, nothing above Chromium 114).

## Question for Okey

- **Q1. Which release?** **Settled: 2.20** (Okey, 2026-12-15).

## Related

- `packages/core/src/presentation/webview/components/workshop/ContextPanel.tsx`
- `packages/core/src/presentation/webview/styles/workshop/shell.css` (`.pm-ws-ctx-pills`, `.pm-ws-ctx-pill`), `context.css`, `pinnedContext.css`
