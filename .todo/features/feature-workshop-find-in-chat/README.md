# Feature #59: Find in Chat (Ctrl/Cmd+F in a Workshop Tab)

**Date Identified:** 2026-12-03
**Status:** **Done in `release/v2.18.0`**, ships with 2.18.0: Everyday Conveniences round three, slice 11 ([#372](https://github.com/okeylanders/prose-minion-vscode/pull/372), merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). Decisions below stand as recorded.
**Priority:** Medium
**Origin:** Okey, 2026-12-03: "I'd like the ctrl|(mac equivalent)+f to work in a workshop tab. And scroll to the appropriate messages. < > buttons (x results found)."

## What exists (checked on `release/v2.18.0`)

- **No find today.** The Workshop panel is created without VS Code's built-in webview find (`enableFindWidget` isn't set in `WorkshopPanelProvider.ts`), and the Workshop has no find of its own.
- **A long room isn't all on screen.** The thread shows a window of the newest 200 turns (`WORKSHOP_SNAPSHOT_TURN_WINDOW`). Earlier turns load a page at a time ("Show earlier turns"; ADR 2026-11-17 D1–D7), so a search of only what's drawn would miss them.
- **Jumping to a turn already exists.** A bookmark jump scrolls to a turn in the window, or walks earlier pages to it (`loadThrough`, up to 3 pages and 300 turns back), with one announcement (`jumpToTurn`, `cancelEarlierJump` in `WorkshopApp.tsx`).

## Idea

- **Ctrl+F (⌘F on a Mac) opens a find bar** at the top of the thread, with:
  - a text box;
  - the count ("3 of 12 results");
  - **<** and **>** buttons, with Enter and Shift+Enter doing the same;
  - Escape to close.
- **The search covers the whole room, not only what's drawn.** The host searches the room's ledger, like the earlier-turns read: a read route, never behind the mutation gate. It returns turn ids and match counts.
- **Moving to a result** goes through the existing jump. A turn in the window scrolls at once. An earlier turn loads its pages, and a turn past the jump's limit opens the reader, as a bookmark does.
- **Matches are highlighted** in the drawn bubbles. The current one is marked differently.
- **The text is folded the shared way** (`shared/utils/foldedTextSearch.ts`: case and accents). It's plain substring search, never a pattern built from what was typed.
- **Nothing is persisted, and nothing of the query is logged.**

## Decisions (Okey, 2026-12-03: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| F1 | VS Code's built-in webview find, or the Workshop's own find bar? | **Its own.** The built-in find sees only what's drawn, so it misses earlier turns, and it can't jump to them. One switch would add it, but two finds would confuse. |
| F2 | What's searched? | The message text of the writer and the personas as shown, split replies included. Not card bodies, attachments or host-only frames, the same line the transcript projection draws. |
| F3 | Match case or whole words? | Neither at first: folded substring, like the dictionary history's search. A Match case toggle can come later. |
| F4 | A result past the jump's 300-turn limit? | Open the reader, as a bookmark jump does. |

## Completion criteria

- [ ] Ctrl/Cmd+F opens the find bar in a Workshop tab, and Escape closes it, returning focus (tests).
- [ ] The count and **<** / **>** cover the whole room, earlier turns included, and each move lands on its turn (tests).
- [ ] Matches are highlighted, the current one apart (tests and a screenshot).
- [ ] The query is never persisted or logged (test).
- [ ] The help section on the Workshop mentions it.

## Related files

- `apps/vscode-extension/src/application/providers/WorkshopPanelProvider.ts`
- `packages/core/src/presentation/webview/WorkshopApp.tsx` (`jumpToTurn`), `hooks/domain/workshop/useWorkshopEarlierTurns.ts`
- `packages/core/src/application/handlers/domain/workshop/WorkshopEarlierTurnsHandler.ts` (the read-route pattern)
- `packages/core/src/shared/utils/foldedTextSearch.ts`
- [#60 Personas search the open room](../feature-workshop-persona-room-search/README.md): shares the host search and the jump.
