# ADR 2026-12-04: Workshop Saved-Item Screens (To-dos and Reactions)

**Status:** Accepted (2026-12-04). D1–D12 are decided: #68's T1–T6 and design Q1–Q6; #69's R1–R4 (Okey: R1 on 2026-12-03, "yes on R2, R3 and R4" on 2026-12-04) and its design Q1–Q4, approved as drawn on 2026-12-04.
**Date:** 2026-12-04
**Epic:** [Workshop Saved-Item Screens](../../.todo/epics/epic-workshop-saved-screens-2026-12-04/README.md)
**Features:** [#68 To-dos screen](../../.todo/features/feature-workshop-todos-screen/README.md) ([design](../../.todo/features/feature-workshop-todos-screen/design.md)); [#69 Reactions screen](../../.todo/features/feature-workshop-reactions-screen/README.md)
**Runway:** [runway.md](../../.todo/epics/epic-workshop-saved-screens-2026-12-04/runway.md)
**Extends:**
- [ADR 2026-11-05](2026-11-05-workshop-bookmark-recall.md) D8: a second screen of the Bookmarks screen's shape, then three tabs of one screen.
- [ADR 2026-11-19](2026-11-19-workshop-persona-tools.md) D5, D6, D6a–D6e: the writer's own changes to a saved session's to-dos go through the same write port.
- [ADR 2026-11-25](2026-11-25-workshop-tabs.md) D4: a session open in a tab has one live writer, so a change to it goes through that tab's room.
**Amends:** [ADR 2026-11-07](2026-11-07-workshop-message-reactions.md) D7 (D11 below).

## Context

The writer keeps to-dos from replies and reports in every session, but sees them only in the open room's rail. The Bookmarks screen (ADR 2026-11-05 D8) already reads every saved session a page at a time and opens any of them at a message. #68 asks for the same for to-dos, with Complete, Dismiss and Reopen; #69 asks for reactions, for the writer and for personas.

Three facts from the runway shape the decisions:

1. **Recall strips what the screen shows.** Recall's document keeps a to-do's text, status and source label, never its finding or the writer's original wording (ADR 2026-10-05 D5). The screen's Details shows both. So the screen reads the store's own paged walk, not recall's documents.
2. **The open room's to-dos are already whole on the webview.** The snapshot's `todos` is the full list, not the message window.
3. **A tab owns its named session.** `WorkshopSavedSessionTodos` refuses a session another tab owns (`session-busy`), and nothing in core reaches another tab's room.

## Decision

### D1. One menu item, one screen (#68 T1, design Q6 for now)

- **"To-dos…" sits under "Bookmarks…" in the sessions menu,** above "Memory…".
- **The screen is a second user of the Bookmarks screen's parts:** `SavedItemBrowserModal` with `readOnly`, `SavedItemRow`, the shared date buckets, the coverage and search-coverage notes. The Bookmarks screen's markup and tests do not change in slice 1.
- **The Show filter** (Open, Completed, Dismissed, All, each with its count) is a radio group in the browser's `status` slot. The shared browser gains nothing.
- **Grouping:** Session (the default), then Date. The first grouping is the one shown on open.
- **Slice 2 folds the three screens into one with tabs** (D9).

### D2. The open room's rows: the snapshot

- **Rows of "This conversation" come from `WorkshopSessionSnapshot.todos`,** in the list's order. No live-rows route: the snapshot is already the writer's whole list, and it is current after every change.
- **Show in thread** jumps through the thread's wrapped jump (`jumpAfterClosing`), which loads earlier turns back to a turn outside the window (ADR 2026-11-17 D6, amended 2026-11-18).

### D3. Saved sessions' rows: a page at a time, from the store

- **Routes:** `WORKSHOP_REQUEST_TODO_PAGE` `{ requestId, roomRevision, after? }`, answered by `WORKSHOP_TODO_PAGE` `{ requestId, roomRevision, page? | error? }`; `WORKSHOP_CANCEL_TODO_PAGE` `{ requestId }`. Reads, registered directly, never behind the mutation gate. Never `WORKSHOP_LIST_SESSIONS`.
- **The read is the store's paged walk** (`listPage`, `readPagedSession`), bounded per page by `WORKSHOP_BOOKMARK_BROWSER_LIMITS` (files and bytes), every file accounted for: read, unreadable (named when its summary read), ambiguous, or remaining.
- **It lives in `application/services/workshop/savedScreens/`** (`WorkshopSavedScreenPager` with the To-dos tab's row port, `WORKSHOP_TODO_SCREEN_ROWS`; D9), a closed module list in `boundaries.test.ts` (`WORKSHOP_SAVED_SCREENS_MODULES`). It knows the store and coordinator as types only, and imports nothing of recall but the walk tracker (`WorkshopRecallBookmarkWalks`): an id two files claim is reported ambiguous, never resolved, exactly as the Bookmarks screen's walk does (PR #216 F-01, F-03). Recall itself is unchanged.
- **Scope:** the coordinator's `recallScope()` must hold when the page is listed and again once it is read; otherwise the page answers the unavailable reason. The open room's own session is left out, as the Bookmarks page leaves it.
- **A row** carries what the screen shows: id, text, status, priority, `createdAt`, the source (kind, label, `turnId`, the finding's text), the writer's original wording when edited, who closed it (`closedBy`'s label), and `stale` (promoted on an earlier excerpt version than the session ended on). A session carries its id, title, `savedAt`, its lock (`busy`, `recovery-required`) from the store's summary, and `openInTab` when another tab of this window owns it.
- **Only sessions holding to-dos** are sent; counts in the filter cover what has been read (design Q5).
- **Correlation:** a webview-minted `requestId`; one page in flight per webview; a newer request or a cancel aborts the one being read; an answer for another room is dropped.

### D4. Complete, Dismiss, Reopen and Undo (#68 T2, T5)

- **Change:** `WORKSHOP_TODO_SCREEN_CHANGE` `{ requestId, roomRevision, target, todoId, from, to }`, where `target` is `{ kind: 'current' }` or `{ kind: 'saved', sessionId }`, and `from`/`to` are statuses. **Undo:** `WORKSHOP_TODO_SCREEN_UNDO` `{ requestId, roomRevision, changeRequestId }`. Both answer `WORKSHOP_TODO_SCREEN_RESULT` `{ requestId, outcome, message, status? }`, the message from one host table (`workshopTodoBrowserWords`).
- **Ids only.** The webview never sends a to-do's text. The host checks the to-do is there and still `from` before it writes; a to-do that moved is `changed`, and nothing is written.
- **The open room** (`current`): a mutation route, behind the room's gate, checking `roomRevision`, then `setTodoStatus` (the writer's change clears `closedBy`, as the rail's does).
- **A saved session** (`saved`): read and written through `WorkshopSavedSessionTodos` (compare-and-swap under `WorkshopNamedSessionLock`, on the coordinator's session-operation queue).
- **One route for both targets, behind the gate** (amended after PR #405's release review, F5). The change and Undo routes carry their target in the payload, and the router registers a message type once, so both are mutation routes. A saved change therefore waits out this room's own save or replacement, which costs a moment and is harmless: the gate only orders it, and the named-session lock is what guards the file. A saved change the gate refuses answers `room-busy`, like an open-room change. Splitting the route by target would add a second message type for no behavior the writer can see.
- **A session open in another tab** goes through that tab's room (D5).
- **Undo reverses only the screen's own change.** The host keeps each landed change (target, to-do, `from`, `to`, the `closedBy` it cleared) in a bounded per-handler ledger, keyed by the change's `requestId`. Undo restores `from` and that `closedBy` only while the to-do still holds `to` with no `closedBy`; otherwise it is `changed`. An Undo of a change the ledger no longer holds is `expired`.
- **Refusals say so on the row, and change nothing:** `changed-elsewhere`, `busy`, `recovery-required`, `unknown-session`, `unknown-todo`, `room-changed`, `room-busy`, `expired`, `unavailable`, `invalid-request`, `failed` (`WorkshopTodoScreenOutcome`). A row from a session two files claim is drawn disabled and never sent, so there is no `ambiguous` refusal.
- **Try again** is offered for `changed-elsewhere` and `room-busy`. When the host read the to-do, `changed-elsewhere` carries the status it holds now (`status`): the row shows it, and Try again starts from it, or is not offered when the to-do already holds what the writer asked. Unread (a file that changed under its write, or another tab let the session go), Try again reads afresh from the same status (PR #405 review F3).
- **No delete, add, reword or reorder** (T6, design Q3). Those stay in the room's rail.

### D5. A session open in another tab: through its room

- **`WorkshopOpenRoomTodos`** is a window-level directory, built once in `extension.ts` and placed in `CoreServices`. Each room's `WorkshopTodoBrowserHandler` registers an actor under its room id and unregisters on dispose.
- **The owner** is the coordinator's `otherNamedSessionOwner(sessionId)` (the named-session owners registry, ADR 2026-11-25 D4). A `saved` change to an owned session is handed to the owner's actor, which runs it as a change to its own open room, behind its own gate, with the same `from` check, and posts its own session state. Its next autosave writes the file, so no write conflicts with it.
- **An owner with no actor** (closing, not yet ready) answers `busy`.
- **The ledger stays with the screen's handler,** so Undo goes the same way.

### D6. Open session and Open at message (#68 T4)

- **Open session** is the existing Open, its confirmation included. A session another tab owns reveals that tab (existing behavior).
- **Open at message** is the Bookmarks screen's Open-at (`useWorkshopBookmarkOpenAt`), landing on the to-do's source turn, which always exists (Rewind drops a to-do with its source turn).
- **In another tab:** the screen asks the host (`WORKSHOP_SAVED_SCREEN_REVEAL_AT` `{ requestId, sessionId, turnId, part? }`, the To-dos and Reactions tabs' one route, registered by `WorkshopTodoBrowserHandler`); the host hands it to the owner's actor, which reveals its tab and posts `WORKSHOP_REVEAL_TURN` `{ turnId, part? }` to its own webview, which jumps through its wrapped jump. The answer (`WORKSHOP_SAVED_SCREEN_REVEAL_RESULT` `{ requestId, revealed }`, correlated by `useWorkshopSavedScreenReveal`) says whether a tab showed it; when not, the screen opens the session here as above.
- **A click on a row previews the source message** through the existing saved-turn preview (`WORKSHOP_REQUEST_SAVED_TURN_PREVIEW`), or, in this conversation, the room's turn preview.

### D7. What the screen remembers, and how a changed row behaves

- **The Show filter is remembered per window** (`persistedState`), Open the first time.
- **A changed row stays in place** until the filter changes or the screen closes (design Q2), with its Undo. Its buttons wait while it saves. Focus moves to Undo after a change and back after Undo.
- **Stale to-dos show,** tagged "Earlier excerpt" (design Q4).

### D8. Words, the widget, and logs

- **"To-dos" everywhere** (design Q1), the rail's accessible names included.
- **The Decisions widget goes:** its card, its id in `WorkshopWidgetId`, and the concept note marked retired. It was never live, so no session holds it.
- **Logs** carry request ids, session ids, to-do ids, counts, statuses and closed outcomes. Never a to-do's text, a finding, a title or a path.

### D9. One screen, three tabs (#69 R1, slice 2)

- **"Bookmarks…", "To-dos…" and "Reactions…"** open one screen, each on its own tab. The tab row (`WorkshopSavedScreenTabs`, a tablist: arrow keys, Home and End) sits under the description, through the shared browser's `headerAction`.
- **Each tab keeps its own transport hook;** the controller `useWorkshopSavedScreen` closes the others when one opens, so one screen shows at a time and each tab reads afresh when it opens. A tab chosen in the row takes focus.
- **The tabs share the frame:** sections, paging, coverage, preview, Open session, Open at message. The Bookmarks tab keeps its markup and tests, apart from the tab row itself.
- **One pager, a row port per tab.** `WorkshopSavedScreenPager` (`savedScreens/`) walks the store's pages once for any tab; a tab passes its `WorkshopSavedScreenRows` (`WORKSHOP_TODO_SCREEN_ROWS`, `WORKSHOP_REACTION_SCREEN_ROWS`). `CoreServices.workshopSavedScreens` carries the room's pager and the window's open rooms.
- **The filter chips are shared** (`pm-ws-marks-filter`, `styles/workshop/savedScreens.css`), #69's design finding 6.

### D10. The Reactions tab (slice 2)

- **Rows** are reacted messages across the open room and saved sessions (`workshopReactedMessages`, pure, in `savedScreens/`). Saved sessions come through the shared pager (`WORKSHOP_REQUEST_REACTION_PAGE` / `WORKSHOP_CANCEL_REACTION_PAGE`); the open room's rows from its full ledger (`WORKSHOP_REQUEST_LIVE_REACTIONS`: the snapshot's `reactions` cover only the window), read again after each session state while the tab is open. All three are direct reads owned by `WorkshopReactionBrowserHandler`, each answered only for the room it names.
- **A row is one message, or one part of a split reply** (R3, design Q3). A split reply's part-less reaction (made before parts existed) is a "Whole reply" row. The message is the turn preview's own copy (`workshopTurnPreview`), never a host-private body.
- **Personas' reactions count** (R2), each named by who made it, by the room's own rule (`workshopReactionLabel`, extracted from the reaction ledger); the writer's own message shows when a persona reacted to it.
- **Filters:** by reaction, toggles that pick several (Q1), one per reaction that occurs, in the registry's order (Q2), after **All**; and **By** (Anyone, You, A persona), a radio group. Both act on one reaction. Counts are messages over what has been read. Both are remembered per window (`reactionBrowserPicked`, `reactionBrowserBy`). Search covers the message's text, who said it and the session's title. Group by Date (the newest reaction's) or Session.
- **Open at message opens here, behind Open's confirmation** (Q4), landing on the part reacted to (R3); a session open in another tab is shown there (D6). Show in thread does the same in this conversation. Preview opens the read-only sheet with who reacted and which part under its heading.
- **Read-only:** reacting and un-reacting stay in the thread, and the footer says so.
- **Logs** carry request ids and counts, never a message's text or a title.

### D11. Amends ADR 2026-11-07 D7: `transcript.reactions` is the one door (slice 3)

- **D7 stands:** the shared transcript projection still leaves reactions out, and recall's other operations never show one.
- **`transcript.reactions` is the one door** through which a persona reads reactions later. Shaped like `transcript.bookmarks`: `<scope>` `current`, `saved` or `all`; optional `<reaction>` ids and `<by>` (`writer`, `persona`); each row the turn's ref, its reactions by id and author, a short snippet. The persona reads the whole message with `transcript.read`.
- **Rows carry ids and counts, never a glyph a model wrote.** The renderer writes reaction ids from the registry.
- **The open room** is read through a types-only port in `recall/` (`WorkshopLiveRoomReactions`), implemented outside recall and built in `extension.ts`. It returns only turns the reader could see (`isWorkshopTurnVisibleToParticipant`). A result is stamped `WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD` when any matching message, shown or not, is an open-room turn the room could not see: its total and positions count every match (PR #411 review P2-1).
- **The screen ships before the persona operation** (R4).
- **As built (slice 3):**
  - **Rows** are `recall/WorkshopRecallReactions` (`workshopRecallReactedMessages`, pure): one per reacted message or part, reactors by kind and persona id (the host as the room's host persona), the turn as `projectWorkshopTranscriptTurn` shows it. Saved documents carry them (`WorkshopRecallDocument.reactions`); the open room's come from `WorkshopLiveRoomReactionReader`.
  - **The grammar** is `recall/WorkshopTranscriptReactionsXmlCodec`: `<scope>`; `<reaction>` repeats, registry id or name, never a glyph, distinct (`unknown-reaction`, `duplicate-reaction`, `too-many-reactions`); `<by>` (`invalid-reactor`); `<start>`, the position of the first message to show, read by the shared paging parser (`invalid-start`). The recall codec only routes to it.
  - **What a call shows** is `WorkshopRecallReactionQuery`: the open room first, then the newest saved sessions, each in thread order; both filters on one reaction; at most `reactionRows` from `<start>`. `WorkshopRecallReactionList` renders whole rows, ending with the next call exactly when a message follows the last one shown; that call starts at the first message left out, so a list the window cuts short skips and repeats nothing (PR #411 review P2-2; a fixed page would have stranded the cut rows). A list that would show no message, because its first does not fit, writes no next call and is refused as `recall-context-window` (PR #411 re-review). `WorkshopRecallReactionsOperation` fits it to half the room left.
  - **Publishable** like bookmark lists, unless withheld (`open-room-private-turn`, with the turn ids). The guest charter and the recall grammar say so.
  - **A new stored card kind,** `transcript_reactions`, forward-only, as `transcript_bookmarks` was. No other session-file change.
  - **Logs** carry scope, registry ids, positions and counts, never a message's text or a title.

### D12. Bounds

- The page bounds are `WORKSHOP_BOOKMARK_BROWSER_LIMITS`, shared, not prompt budgets.
- The change ledger holds the newest 64 changes per handler.
- `transcript.reactions`' bounds are `PROMPT_BUDGETS.workshopTranscriptRecall`: `reactionSessions` (50), `reactionRows` (25 a call), `reactionFilters` (5), `reactionCharacters` (16,000, clamped to half the room left) and `reactionSnippetCharacters` (280). `transcriptRecallPromptSync.test.ts` pins each to the grammar.

## Consequences

- **New routes, no persisted fields.** Slice 1 adds no session-file field and no `schemaVersion` bump: it writes only statuses and `closedBy`, which exist.
- **A new cross-tab seam.** `WorkshopOpenRoomTodos` is the first core seam that lets one tab's handler act in another tab's room. It is scoped to to-do status and revealing a turn, nothing else.
- **Recall is untouched in slices 1 and 2;** slice 3 adds one operation.
- **Stated limits:**
  - Undo cannot tell the screen's change from an identical change made elsewhere since (the to-do holds the same status with no `closedBy`).
  - Counts cover what has been read.
  - A part lands only when its turn is drawn. A turn outside the window loads the earlier turns back to it through the Earlier Turns jump, which lands on the turn, not the part.
  - The Reactions preview names the part reacted to under its heading; it does not label each part in the body as the design's frame 7 draws ([follow-up](../../.todo/features/feature-workshop-reactions-screen/README.md)).
  - Grouped by session, a row still names its session in its meta line.

## Slices

| # | Slice | Decisions |
|---|---|---|
| 0 | Runway and this ADR | — |
| 1 | The To-dos screen | D1–D8, D12 |
| 2 | Three tabs; the Reactions tab | D9, D10 |
| 3 | `transcript.reactions` | D11, D12 |
