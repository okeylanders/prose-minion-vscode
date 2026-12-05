# Runway: Workshop Saved-Item Screens

**Checked against:** `release/v2.18.0` at `2945913` (2026-12-04).
**ADR:** [2026-12-04: Workshop Saved-Item Screens](../../../docs/adr/2026-12-04-workshop-saved-item-screens.md).

All paths below are under `packages/core/src/` unless they start with `apps/`, `docs/` or `.todo/`.

## Where the notes' "What exists" no longer matches the code

| Note says | The code on `release/v2.18.0` | What it changes |
|---|---|---|
| #68: the Bookmarks screen reads saved sessions "a page at a time" through recall | True, but recall's document (`recall/WorkshopRecallDocument.ts`) deliberately strips a to-do's finding text and the writer's original wording (ADR 2026-10-05 D5). The To-dos screen's Details shows both. | The To-dos screen's page cannot ride recall's documents. It reads the store's read-only `listPage` and `readPagedSession` itself, in its own folder (`application/services/workshop/todoBrowser/`), as the kickoff allows ("or the store's read-only listing"). Recall stays untouched. |
| #68: "the open room's to-dos" show in the rail | The snapshot already carries every to-do (`WorkshopSessionSnapshot.todos`, not windowed), with its source, finding, edit and `closedBy`. | The open room's rows come from the snapshot. No live-rows route, unlike bookmarks (whose snapshot list is windowed for messages). |
| #68: `WorkshopSavedSessionTodos` "writes status changes only if the file is unchanged" | True (`todos/WorkshopSavedSessionTodoStore.ts`). It refuses a session another tab owns (`isNamedSessionOwnedElsewhere` → `session-busy`). | T5's "through that tab's room" needs a way to reach the owning tab. Nothing in core does that today; `revealWorkshopRoom` only reveals. A window-level directory of open rooms is new (ADR D5). |
| #68: Open at message "through the Earlier Turns jump" | `useWorkshopBookmarkOpenAt` jumps with `jumpToTurn` once the opened room arrives. For a session open in another tab, Open reveals that tab and the pending jump is dropped: nothing lands on the message there. | Open at message for a session open in another tab needs the owning tab to jump (ADR D6). |
| #68: the rail says "tasks" | `components/workshop/WorkshopTodoList.tsx`: "Mark task complete", "Reopen task", "Edit task text", "Save task", "Edit task", "Move task up/down", "Dismiss task". | Renamed in slice 1 (Q1). |
| #68: the Decisions widget | `shared/constants/workshopWidgets.ts:220` (`decisions`) and `shared/types/messages/workshop/widgets.ts:48` (`WorkshopWidgetId`). | Removed in slice 1. |
| #69: `transcript.bookmarks` is the pattern | True (`recall/WorkshopRecallBookmarkQuery.ts`, `WorkshopLiveRoomBookmarks.ts`). Lane A2 (#18) changes recall's catalog and search in 2.18. | Slice 3 waits for A2's recall slice on `release/v2.18.0` (kickoff). |

## Slice 0: runway and ADR

- `.todo/epics/epic-workshop-saved-screens-2026-12-04/runway.md` (this file)
- `docs/adr/2026-12-04-workshop-saved-item-screens.md` (new)
- `.todo/epics/epic-workshop-saved-screens-2026-12-04/README.md` (slice table)

## Slice 1: the To-dos screen (#68)

**Contracts**
- `shared/types/messages/base.ts`: new `MessageType`s (ADR D3, D4, D6).
- `shared/types/messages/workshop/todoBrowser.ts` (new), exported from `shared/types/messages/workshop/index.ts`.
- `shared/constants/workshopTodoBrowserWords.ts` (new): the screen's host words, one table.
- `shared/types/messages/workshop/widgets.ts`: `decisions` leaves `WorkshopWidgetId`.
- `shared/constants/workshopWidgets.ts`: the Decisions card leaves the browser.

**Host**
- `application/services/workshop/todoBrowser/` (new, closed module list in `boundaries.test.ts`):
  - `WorkshopTodoBrowserPage.ts`: one page's rows from the store's page, pure but for `load`.
  - `WorkshopTodoBrowserPager.ts`: walks (by reusing `recall/WorkshopRecallBookmarkWalks.ts`), scope checks, reads.
  - `WorkshopOpenRoomTodos.ts`: the window's directory of open rooms (ADR D5), built in `extension.ts`.
  - `WorkshopTodoScreenChanges.ts`: the screen's change ledger (what Undo restores).
- `application/handlers/domain/workshop/WorkshopTodoBrowserHandler.ts` (new composed route owner), registered from `WorkshopSliceComposition.ts`; `WorkshopRouteContracts.ts`, `WorkshopRoomHandler.ts` threading.
- `application/handlers/MessageHandlerContracts.ts`: `CoreServices` gains the todo-browser pager and the open-room directory.
- `apps/vscode-extension/src/extension.ts`: builds both; each room registers in the directory.
- `__tests__/architecture/boundaries.test.ts`: `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES`, the route-ownership table, the new module list.

**Webview**
- `presentation/webview/hooks/domain/workshop/useWorkshopTodoBrowser.ts` (new; tripartite; persists the Show filter).
- `presentation/webview/hooks/domain/workshop/todoBrowser/workshopTodoBrowserView.ts` (new; pure: items, filter, search, groupings, coverage, counts, row words).
- `presentation/webview/components/workshop/todos/WorkshopTodoBrowserModal.tsx` and `WorkshopTodoBrowserMount.tsx` (new), on `components/fulltab/SavedItemBrowserModal` and `SavedItemRow` (`readOnly`).
- `presentation/webview/components/workshop/WorkshopSessionsMenu.tsx`: "To-dos…" under "Bookmarks…".
- `presentation/webview/components/workshop/WorkshopTodoList.tsx`: "task" → "to-do".
- `presentation/webview/WorkshopApp.tsx`, `hooks/useWorkshopAppMessageRouter.ts`: mount and routes.
- `presentation/webview/styles/workshop/`: `pm-ws-todo-browser-*` rules (design finding 4: not `pm-ws-todo-*`).

**Docs**
- `packages/core/resources/help/workshop.md` and `help/index.json`.
- `AGENTS.md`: a **Workshop To-dos Screen** section; the tree and domain-mirroring table.
- `.todo/epics/epic-conversation-widgets-2026-07-22/concepts/decisions-widget.md`: marked retired.
- `docs/pr-reviews/evidence/epic-workshop-saved-screens/`: screenshots.

## Slice 2: the Reactions tab (#69), after R2–R4

- The To-dos and Bookmarks modals fold into one screen with a tab row (design Q6), keeping the Bookmarks screen's markup and tests.
- A reactions page route beside the to-dos page (rows: turn, part, reactions by id and author, snippet), and live rows from the open room's full reaction ledger (the snapshot's `reactions` cover only the window).
- `shared/constants/workshopReactions.ts` (the chips' glyphs come from the registry by id).

## Slice 3: `transcript.reactions` (#69)

- `recall/`: a reactions operation, `WorkshopLiveRoomReactions.ts` (types-only port), its reader in `application/services/workshop/` built in `extension.ts`.
- `shared/types/workshopCapabilities.ts` (`WORKSHOP_CAPABILITY_OPERATIONS`), the recall codec, renderer, `resources/system-prompts/workshop-personas/transcript-recall-capability.md`, the native call fields table, and the prompt sync test.
- Waits for lane A2's recall slice on `release/v2.18.0`.
