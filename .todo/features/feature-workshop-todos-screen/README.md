# Feature #68: A To-dos Screen in the Sessions Menu (and the Decisions Widget Retired)

**Date Identified:** 2026-12-03
**Status:** Done: in `release/v2.18.0` (#405, merge 611706a), lane A1 of the 2.18 bundle. Designed on screen and approved by Okey on 2026-12-03, with the design's recommendations (its Q1–Q6) and T2–T6 as the design has them. Medium. T1 decided by Okey; T2–T6 decided with the design, which agrees with each. Builds after round three's slice 9 (the recall window) merges, since both read saved sessions' to-dos. Sibling of [#69 Reactions screen](../feature-workshop-reactions-screen/README.md).
**Epic:** [epic-workshop-saved-screens-2026-12-04](../../epics/epic-workshop-saved-screens-2026-12-04/README.md) (2.18 bundle, 2026-12-04).
**Priority:** Medium
**Origin:** Okey, 2026-12-03:

> Let's turn "Decisions" into ToDos and give an interface for seeing all the todos across all sessions and searching them. It should allow for clearing them and jumping to that session (or the message in the session the todo was generated from [do we store that?]).

> Have the Fable thread design out the todos modal as well. Actually, todos shouldn't be a widget... that decisions panel should just go away. Todos should be in the sessions menu underneath bookmarks.

## What exists (checked on `release/v2.18.0`)

- **To-dos live in each session** (`WorkshopTodoItem`, `shared/types/messages/workshop/session.ts`): text, status (`open`, `completed`, `dismissed`), optional priority, `createdAt`, the writer's edit, `closedBy` when a persona closed it, and `stale`.
- **Yes, the source message is stored.** Every to-do carries `source`: the reply's `turnId`, the participant's label, the finding it was promoted from (`findingKey`, `findingText`) and the excerpt version. Kinds: a tool report, the host's reply or a guest's reply.
- **The source message always exists.** Rewind drops a to-do together with its source turn (`WorkshopSessionRewind`: `todos.filter(… keptTurnIds.has(todo.source.turnId))`).
- **The open room's to-dos** show in the rail's to-do list (`WorkshopTodoList`). The writer adds, edits, completes, reopens, dismisses and reorders them (`WORKSHOP_TODO_ACTION`).
- **Saved sessions' to-dos can already be written safely:** `WorkshopSavedSessionTodos` reads a saved session and writes status changes only if the file is unchanged, under the named-session lock (ADR 2026-11-19 D5, D6a–D6e). A persona's status trailer and Undo use it.
- **Personas already read to-dos across sessions** (`transcript.todos`). Round three's slice 9 moves it onto search's 200-session window.
- **The model to copy is the Bookmarks screen** (`WorkshopBookmarkBrowserModal`, ADR 2026-11-05 D8): opened from the sessions menu ("Bookmarks…"), the open room's rows plus saved sessions a page at a time, search over labels and message text with a coverage note, a preview, and **Open session** and **Open at bookmark**.
- **The Decisions widget** is a "coming soon" concept card in the widget browser's Resources group (`decisions` in `workshopWidgets.ts` and the `WorkshopWidgetId` union). The concept is [decisions-widget.md](../../epics/epic-conversation-widgets-2026-07-22/concepts/decisions-widget.md).

## Idea

1. **"To-dos…" in the sessions menu, under "Bookmarks…"** (T1). It opens a To-dos screen built like the Bookmarks screen.
2. **Rows:** the open room's to-dos first, then saved sessions', newest first, grouped by session. Each row shows the text, priority, status, the persona or tool it came from and when; expanded, the finding it was promoted from.
3. **Filter and search:** Open (the default), Completed, Dismissed, All. Search covers the to-do's text, its original finding, the persona's name and the session title, with the Bookmarks screen's coverage note while saved sessions are still loading.
4. **Clearing** (T2): **Complete** and **Dismiss** on each open row, **Reopen** on a closed one. These are the statuses that already exist.
5. **Jumping** (T4): **Open session**, and **Open at message**, which opens the session at the to-do's source turn, through the Earlier Turns jump when it's outside the window. A click on a row previews the source message, as a bookmark's does.
6. **The Decisions widget goes away** (T1): its card leaves the widget browser, its id leaves the union, and the concept note is marked retired.
7. **Logs** carry counts, ids and outcomes, never a to-do's text, a finding, a title or a path.

## Design

[On-screen design](design.md), a short note. Okey approved it on 2026-12-03 and took its recommendations: "go with your leans on the questions."

- **The Bookmarks screen's shape,** with a Show filter (Open, Completed, Dismissed, All), rows grouped by session, and a Details disclosure for the finding.
- **Complete, Dismiss and Reopen on the row,** each leaving the row in place with Undo. A changed, busy or recovery-required session says so on the row.
- **It agrees with T2–T6,** and decides "to-dos" over the rail's "tasks" (its Q1) and one screen with three tabs once #69 arrives (its Q6).

![The screen](assets/02-screen-open.png)

![Row states](assets/05-row-states.png)

## Decisions

The design also decides Q1–Q6: "to-dos" everywhere, the rail's accessible names included (Q1), and three menu items opening one screen with tabs once Reactions arrives (Q6).

| # | Question | Decision |
|---|---|---|
| T1 | Widget or menu? | **Decided (Okey, 2026-12-03):** the sessions menu, under Bookmarks. Not a widget; the Decisions widget goes away. |
| T2 | What does "clearing" do? | **Decided (Okey, 2026-12-03, with the [design](design.md)):** Complete or Dismiss, the existing statuses, with Reopen to take it back. No delete: a to-do keeps its provenance and any persona receipt that names it. Okey to confirm. |
| T3 | Which to-dos show by default? | **Decided (Okey, 2026-12-03, with the [design](design.md)):** Open only, across every session. Closed ones are a filter away. |
| T4 | Where does "jump" land? | **Decided (Okey, 2026-12-03, with the [design](design.md)):** both, as bookmarks do. Open session, and Open at message, which lands on the source turn. A session already open in a tab is revealed there (ADR 2026-11-25). |
| T5 | Changing a saved session's to-do | **Decided (Okey, 2026-12-03, with the [design](design.md)):** through `WorkshopSavedSessionTodos`, as Undo does. A session open in a tab is changed through that tab's room instead, so its next autosave doesn't conflict. A busy or changed file says so on the row and changes nothing. |
| T6 | Edit, add or reorder from the screen? | **Decided (Okey, 2026-12-03, with the [design](design.md)):** no. Those stay in the room's rail, where the to-do's context is. The screen reads, filters, closes, reopens and jumps. |

## Completion criteria

- [x] "To-dos…" opens the screen from the sessions menu, under Bookmarks.
- [x] The open room's and saved sessions' to-dos list, filter and search, with the coverage note while loading (tests).
- [x] Complete, Dismiss and Reopen change a saved session's file only if it's unchanged, and a session open in a tab through its room (tests).
- [x] Open session and Open at message land on the source turn, outside the window included (tests).
- [x] The Decisions widget is gone from the browser and the union.
- [x] Help and `AGENTS.md` describe the screen.

## Related files

- `packages/core/src/presentation/webview/components/workshop/WorkshopSessionsMenu.tsx`
- `packages/core/src/presentation/webview/components/workshop/bookmarks/WorkshopBookmarkBrowserModal.tsx` (the pattern)
- `packages/core/src/presentation/webview/components/workshop/WorkshopTodoList.tsx`
- `packages/core/src/application/services/workshop/todos/WorkshopSavedSessionTodos.ts`
- `packages/core/src/shared/types/messages/workshop/session.ts` (`WorkshopTodoItem`, `WorkshopTodoSource`, `WorkshopTodoAction`)
- `packages/core/src/shared/constants/workshopWidgets.ts` (`decisions`)
- [ADR 2026-11-05](../../../docs/adr/2026-11-05-workshop-bookmark-recall.md) D8; [ADR 2026-11-19](../../../docs/adr/2026-11-19-workshop-persona-tools.md) D1–D10
