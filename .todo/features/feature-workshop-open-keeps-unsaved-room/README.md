# Feature #74: Opening a Saved Session Never Loses an Unsaved Room

**Date Identified:** 2026-12-07
**Status:** Bug, **decided for 2.18** (Okey, 2026-12-08: "yes on 74", U1–U4 as written). [Kickoff written](kickoff.md); **in `release/v2.18.0`:** [PR #420](https://github.com/okeylanders/prose-minion-vscode/pull/420), built in an Opus 5.5 cloud session, approved by the release reviewer at `c095522` and merged 2026-12-08 (`06d6c5f`). ADR 2026-11-25 D6 (addendum) records it. Three review P3s are in [a tech-debt note](../../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md), all resolved: P3-1 in #421, P3-2, P3-3 and D6a's clause in 2.19 (lane B). Small to medium; an addendum to ADR 2026-11-25, no new ADR.
**Priority:** High (it loses the writer's work, and 2.18 adds two more doors to it: the To-dos and Reactions tabs)
**Origin:** Okey, 2026-12-07: "If I'm in an unsaved session and I click on Todos in the dropdown and then click open message it drops the current session and loads the new session in its tab. The unsaved session just goes away without a recovery option - it's not even listed in the unsaved sessions."

## What happens (checked on `release/v2.18.0`)

1. **Open at message goes through the in-tab Open.** The Bookmarks, To-dos and Reactions mounts (`components/workshop/{bookmarks,todos,reactions}/*Mount.tsx`) close the screen and call `openAtMessage`. That is `useWorkshopBookmarkOpenAt`, which calls `openStoredSession`, the session browser's own Open. The To-dos and Reactions tabs first ask whether another tab has the session open (`revealAt`). Only if none does do they open it here.
2. **The Open replaces this tab's room.** `openStoredSession` (`controllers/useWorkshopSessionSurfaces.ts` ~236) asks first only when `hasReplaceableSessionState` holds: a conversation, to-dos, or a live guest (`WorkshopApp.tsx` ~802). The confirmation reads "Open “…”? Your current Workshop room will be replaced." (`workshopSessionConfirmCopy.ts`). A room holding only an excerpt and context files gets no confirmation at all. New counts the working set (`hasWorkingSet`), but Open doesn't.
3. **Nothing keeps the displaced room.** On the host, `openNamed` calls `promoteNamedSession` (`WorkshopSessionPersistenceCoordinator.ts` ~1071–1120). That keeps displaced local work only when it reopens the *same* named session with unsaved changes (`identity.sessionId === persisted.session.sessionId && localWorkPending`). An unsaved room has a different identity, so the opened session is loaded over it, and the tab's rolling slot is rewritten with the opened session. The room isn't closed, so the registry never lists it under **Unsaved Sessions**.

**Other doors already open in another tab:**
- **The sidebar's Recent Saved Sessions** reveals the tab that holds the session or opens a new one (`WorkshopPanelProvider.openRecentSession`). It never replaces a room.
- **A persona's saved-session link** (#70, in 2.18) is `WORKSHOP_OPEN_SAVED_SESSION`, handled by `WorkshopSavedSessionOpenHandler`. It uses this room only if this room *is* that session, otherwise the tab that holds it, otherwise a new tab, and it lands on the message there (`WORKSHOP_LAND_ON_TURN`).

## Decisions (Okey, 2026-12-08: Ada's leans, taken)

| # | Question | Lean |
|---|---|---|
| U1 | How should Open at message on a saved-item screen open a session? | **Like a persona's saved-session link.** Bookmarks, To-dos and Reactions send #70's `WORKSHOP_OPEN_SAVED_SESSION` (ids only): this room if it is that session, the tab that holds it, or a new tab, landing on the message. It never replaces the room on screen, so it needs no confirmation. This also replaces the To-dos and Reactions tabs' own `revealAt` step, since #70's route already finds the tab that holds it. |
| U2 | What does the session browser's Open do in a room with unsaved work? | **Opens a new tab,** as the sidebar's Recent list does. It replaces the room in place only when there is nothing to lose: an empty room, or a named session with nothing unsaved. The confirmation goes away. |
| U3 | A safety net for any replacement that still displaces unsaved work? | **Yes.** Before `promoteNamedSession` loads over a room with a different identity and work in it, the room is kept as a closed room with recoverable work, so it lists under **Unsaved Sessions**, as a closed tab's does. That covers any door missed here. |
| U4 | What counts as "work" for U2 and U3? | **What New already counts:** a conversation, to-dos, a live guest, an excerpt, a shelved excerpt, or context files (`hasReplaceableSessionState || hasWorkingSet`). |

**Not in scope:** New and the full reset. Each is an explicit "start fresh" with its own confirmation. Whether they should also keep the old room under Unsaved Sessions is a later question.

## Completion criteria

- [x] Open at message from Bookmarks, To-dos and Reactions, in an unsaved room with a conversation, opens the session in another tab and lands on the message. The unsaved room stays as it was (tests).
- [x] The session browser's Open in a room with work opens a new tab; in an empty or fully saved room it opens in place (tests).
- [x] A room holding only an excerpt and context files counts as work (test).
- [x] Any replacement that displaces an unsaved room leaves it under **Unsaved Sessions**, and **Open** there brings it back whole (test).
- [x] The help section on the sessions menu and the saved-item screens says where an Open lands.
- [x] Logs carry ids, counts and outcomes only.

**As built:** a "Session started" divider alone isn't work (New's own confirmation still counts it, unchanged). Opening this room's own named session again stays in place, and the coordinator keeps any differing local work as before. A named room's unsaved edits are kept under their own id, apart from its saved file. A room its autosave already wrote has nothing to keep.

## Related files

- `packages/core/src/presentation/webview/hooks/domain/workshop/controllers/useWorkshopBookmarkOpenAt.ts`, `useWorkshopSessionSurfaces.ts`
- `packages/core/src/presentation/webview/components/workshop/{bookmarks,todos,reactions}/*Mount.tsx`, `workshopSessionConfirmCopy.ts`
- `packages/core/src/presentation/webview/hooks/domain/workshop/useWorkshopSavedSessionOpen.ts`, `useWorkshopSavedScreenReveal.ts`
- `packages/core/src/application/handlers/domain/workshop/WorkshopSavedSessionOpenHandler.ts` (#70's route)
- `packages/core/src/application/services/workshop/WorkshopSessionPersistenceCoordinator.ts` (`openNamed`, `promoteNamedSession`, `preserveDisplacedLocalSession`)
- `apps/vscode-extension/src/application/providers/WorkshopPanelProvider.ts` (`openRecentSession`), `apps/vscode-extension/src/application/WorkshopRoomRegistry.ts`
- ADR 2026-11-25 (Workshop tabs), ADR 2026-12-04 D13 (#70's saved-session link)
