# Open Keeps an Unsaved Room: Three Edges the Release Review Left Open (PR #420 P3-1–P3-3)

**Date Identified**: 2026-12-08
**Reviewed**: 2026-12-08
**Status**: Resolved and archived 2026-12-09. P3-1 fixed in 2.18 ([PR #421](https://github.com/okeylanders/prose-minion-vscode/pull/421), merged 2026-12-08, `e066c2e`). D6a's clause was edited with ADR 2026-12-09 (2.19 lane B, slice 2, `sprint/workshop-tab-sync-02-adr`). P3-2 and P3-3 were fixed in 2.19 lane B, slice 5 (`sprint/workshop-tab-sync-05-open-p3s`).
**Priority**: Low. P3-1 is first: a writer can see it, and it should be fixed before 2.18 ships if a release-prep pass has room.
**Estimated Effort**: Small (each is a few lines plus a test)

The release reviewer approved [PR #420](https://github.com/okeylanders/prose-minion-vscode/pull/420) (#74: an Open from inside a tab never loses an unsaved room) at `c095522`, with no P1 or P2. Its three P3s each needed a fix or a tech-debt note before merge. This note settles them, so the approved head doesn't move. [Review comment](https://github.com/okeylanders/prose-minion-vscode/pull/420#issuecomment-7517950886).

## Problem

### P3-1: The refusal toast still uses #70's reply-only words (fixed, PR #421)

`presentation/webview/utils/workshop/workshopSavedSessionOpenView.ts` (~103–108) words the `room-changed` refusal as "That reply belongs to a conversation that is no longer open." and the other refusal as "That link couldn't be opened from this reply." Since #74 the same view is also the toast after a saved-item screen's Open at message (To-dos, Bookmarks, Reactions) and after U2's in-tab Open that used another tab. Neither path has a reply. For example, a To-dos Open refused because a queued Open landed first reads as if a reply were involved. Confirmed by reading the code at `c095522`.

### P3-2: No test on the screens' reveal route covers a room change during the read

`__tests__/.../WorkshopTodoBrowserRoutes.test.ts` (~241) covers only a room revision already stale when the request arrives. The re-check after recall's read lives in the shared `handlers/domain/workshop/WorkshopSavedSessionDestination.ts` (~84), so the behavior is right on both routes, but only #70's handler test exercises it (`WorkshopSavedSessionOpenHandler.test.ts` ~181). If the screens' route ever stops going through the shared module, nothing would catch it.

### P3-3: `workshopOpenReplacesRoom` trusts the save status without its `sessionId`, and reads a missing status as `saved`

`presentation/webview/utils/workshop/workshopRoomWork.ts` (~55–60) lets an in-tab Open load over a room with work when `room.named && (room.saveStatus ?? 'saved') === 'saved'`. It doesn't check that the status belongs to this room's session, and it treats an absent status as saved. The reviewer found no realistic sequence where an unnamed room with work is taken for a saved named session, so this is unconfirmed. If one exists, the Open would load in place, and U3's safety net in the coordinator would still keep the displaced room under Unsaved Sessions. A writer would lose nothing, but the room would leave the tab.

### Follow-up from PR #421's review: ADR 2026-11-25 D6a's toast clause

`docs/adr/2026-11-25-workshop-tabs.md` D6a (~line 64) says the webview states every other outcome "in a toast using D13's words". Since [PR #421](https://github.com/okeylanders/prose-minion-vscode/pull/421) fixed P3-1, a refusal's toast words are the toast's own, so the clause is slightly loose. [Review comment](https://github.com/okeylanders/prose-minion-vscode/pull/421#issuecomment-7525006216).

## Recommendation

- **P3-1:** split the refusal words by where the Open came from. #70's reply chip keeps its words. The screens and U2 get their own, for example "This tab's conversation changed before the session opened. Try again." for `room-changed`, and "That session couldn't be opened from here." for the rest. Add a case for each origin to the view's test.
- **P3-2:** add a held-promise case to `WorkshopTodoBrowserRoutes.test.ts`: the room revision moves while recall's `savedSession` read is pending, and the route opens nothing and answers `room-changed`.
- **D6a's clause:** change it to "…in a toast using D13's words, except a refusal's, which name no reply (PR #421)". It's a doc-only edit, best made with the next change that touches the ADR.
- **P3-3:** have `workshopOpenReplacesRoom` take the status's `sessionId` and require it to equal the room's named session id. Read an absent status as not saved, so the Open goes to another tab (the safe side). Add tests for a mismatched id and a missing status.

## Related Files

- `packages/core/src/presentation/webview/utils/workshop/workshopSavedSessionOpenView.ts`
- `packages/core/src/presentation/webview/utils/workshop/workshopRoomWork.ts`
- `packages/core/src/application/handlers/domain/workshop/WorkshopSavedSessionDestination.ts`
- `packages/core/src/__tests__/application/handlers/domain/workshop/WorkshopTodoBrowserRoutes.test.ts`
- `packages/core/src/__tests__/application/handlers/domain/workshop/WorkshopSavedSessionOpenHandler.test.ts`
- `docs/adr/2026-11-25-workshop-tabs.md` (addendum D6–D6c)
- `.todo/features/feature-workshop-open-keeps-unsaved-room/kickoff.md`

## Completion Criteria

- [x] The screens' and U2's refusal toasts name no reply; #70's chip keeps its words (tests per origin). PR #421.
- [x] The screens' reveal route has a held-promise test for a room change during the read: a replacement landed and a replacement queued (`WorkshopTodoBrowserRoutes.test.ts`). Lane B slice 5.
- [x] ADR 2026-11-25 D6a's toast clause names the refusal exception. Lane B slice 2.
- [x] `workshopOpenReplacesRoom` checks the status's session id and reads a missing status as not saved (`workshopRoomWork.test.ts`). Lane B slice 5.
