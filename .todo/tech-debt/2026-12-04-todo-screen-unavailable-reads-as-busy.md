# The To-dos screen calls two refusals "busy" that are not

- **Status:** Open
- **Priority:** Low
- **Found by:** release review of PR #405 (F4, P3), 2026-12-04
- **Epic:** `epic/workshop-saved-screens` (#68)

## Problem

Since PR #405's review fixes, a named-session lock left past its lease reads as
`recovery-required` when the screen reads the session. Two cases still read as
**busy** ("This session is being saved in another window…"), which invites a
retry that cannot work:

1. **No workspace, or several roots.** `WorkshopSavedSessionTodoStore.read`
   answers `store-unavailable` for any unavailable recall scope other than
   `workspace-changed`. `WorkshopTodoScreenChanges` maps `store-unavailable` to
   `busy`, because the same fault also covers a live lock and a session another
   tab owns. The screen can only reach this when the workspace goes away while
   saved rows are shown.
2. **A lock that goes stale between read and write.** `writeRefusalOf` maps
   `WorkshopNamedSessionRecoveryRequiredError` to `session-busy`.
   `session-busy` is one of `WORKSHOP_TODO_STATUS_WRITE_REFUSALS`, a reason the
   session file stores on a persona's receipt rows. Splitting it is a change to
   the session codec, forward-only and optional (ADR 2026-07-30).

## Fix sketch

- Give `WorkshopSavedTodoReadFault` a fault for an unavailable store with no
  lock involved (for example `sessions-unavailable`), and map it to the
  screen's `unavailable`. The persona's settlement maps it to
  `sessions-unavailable`, as it does today.
- Add `session-needs-recovery` to the write refusals, with its words in
  `workshopTodoStatusWords` and `workshopTrailerOutcomeWords`. Pin an authentic
  pre-field session fixture.

## Related files

- `packages/core/src/application/services/workshop/todos/WorkshopSavedSessionTodoStore.ts`
- `packages/core/src/application/services/workshop/todos/WorkshopSavedSessionTodos.ts`
- `packages/core/src/application/services/workshop/savedScreens/WorkshopTodoScreenChanges.ts`
- `packages/core/src/shared/types/messages/workshop/todoStatus.ts`

## Done when

- Neither case above reads as busy on the To-dos screen.
- Tests cover both, through the store and the screen's changes.
