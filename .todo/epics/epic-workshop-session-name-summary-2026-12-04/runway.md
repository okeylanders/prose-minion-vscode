# Runway: Workshop Session Name Draft and Summary

Slice 0, 2026-12-04. Checked against `release/v2.18.0` at `2945913`. Paths are under `packages/core/src/` unless they start with `apps/`, `docs/` or `.todo/`.

Decisions live in [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-session-summary.md) (#18: `description`, provenance, the index, the browser, recall, the draft routes) and the [helper ADR's amendment of 2026-12-04](../../../docs/adr/2026-11-05-helper-agent.md#amendment-2026-12-04-the-session-draft-task-and-one-workshop-wide-setting) (D7 `session-draft`, D8 the setting).

## Where the notes' "What exists" no longer matches the code

| Note says | Code says | What the slices do |
|---|---|---|
| #3: the default is `excerpt — persona — Nov 6` (`suggestedSessionTitle`). | Right (`presentation/webview/WorkshopApp.tsx:1217–1228`), and with no source file the first part is the literal `Untitled session` (design table, row 1). | Slice 1 drops it (design Q9). |
| #3: the date comes from `startedAt`, kept by `WorkshopSessionTimeService`. | The host holds it (`application/services/workshop/WorkshopSessionTimeService.ts`, `exportState()`), but **the webview never receives it** for the open room: `WorkshopSessionStatePayload` (`shared/types/messages/workshop/session.ts:1117`) has no start time; only browser rows (`WorkshopSessionSummary.startedAt`, `.timezone`) do. | Slice 1 adds an optional `roomStart: { startedAt, timezone }` to the session-state payload, from `WorkshopRoomHandler.postSessionState` (`application/handlers/domain/workshop/WorkshopRoomHandler.ts:1981`). |
| #3: the shared one-line rule is `PROJECT_MEMORY_NOT_ONE_LINE`. | Exists (`shared/types/projectMemory.ts`). | Slice 4's decoder reuses it. |
| #3, N3: the setting shipped as `proseMinion.workshop.memory.helperDrafts`. | Right: manifest `apps/vscode-extension/package.json:818`, `WORKSHOP_MEMORY_HELPER_DRAFTS_SETTING` (`shared/types/messages/workshop/settings.ts:118`), read by `WorkshopMemoryDraftHandler` and pushed by `MessageHandler`'s config watcher. **No Settings row exists today**, only the VS Code settings panel. | Slice 2 adds the row to the Workshop's Conversation settings, Memory tab, after "Suggest notes" (a default taken). |
| #18: rows carry `preview`, no description. | Right: `WorkshopPersistedSummaryV1.preview` (`application/services/workshop/WorkshopPersistedSession.ts:54`), built in the coordinator's `buildSummary` (`WorkshopSessionPersistenceCoordinator.ts:1757`). | Slice 3 adds the envelope's `description` beside `title`. |
| #18: the index is derived, so a new field means a rebuild. | Right: `infrastructure/storage/WorkshopSessionSearchIndexV1.ts` is rebuilt on every write (`writeSnapshotWithSearchIndex`, `writeSearchIndexAfterCommit` in `WorkshopSessionStore.ts`). | Optional keys, rebuilt on the next write (ADR D4). |
| #18: recall's catalog is in `WorkshopTranscriptRecallRenderer`. | Right (`catalogEntry`, `application/services/workshop/recall/WorkshopTranscriptRecallRenderer.ts:322`); the fit is `WorkshopRecallCatalogOperation.ts`. Search's session-label hits are `hit.kind === 'session'` (`hitLine`), built in `WorkshopTranscriptRecallSearch.ts`. | Slice 3. |
| #18: "the helper only words" the changes. | Superseded by design Q1: the host's own lines. | Slice 3 builds the derivation; slice 4 shows it in the sheet. |
| Design: the shared browser components may need changes. | `components/fulltab/SavedItemRow.tsx` already has `extra` (under the meta line) and `utilities` (between Rename and Delete) slots. | No change to `SavedItem*`: the Workshop's row puts its summary and editor in those slots, so the shared markup and parity tests stay as they are. |

## Slice 1: the default name, no model

- **New:** `shared/utils/workshopSessionName.ts`: `workshopSessionDate(startedAt, timezone)` (`Nov 4, 2026`, fixed `en-US` short month, in the room's zone) and `workshopSessionName({ excerptName?, middle, startedAt, timezone })`, ` - ` separators. Slice 4's host reuses it to build the drafted name.
- `shared/types/messages/workshop/session.ts`: `WorkshopSessionStatePayload.roomStart?`.
- `application/handlers/domain/workshop/WorkshopRoomHandler.ts` (`postSessionState`): fill it from `sessionTime.exportState()`.
- `presentation/webview/hooks/domain/workshop/useWorkshopRoom.ts`: hold it.
- `presentation/webview/WorkshopApp.tsx`: `suggestedSessionTitle` through the shared function; no `Untitled session`.
- **Tests:** `__tests__/shared/utils/workshopSessionName.test.ts` (separators, a room started at 23:50 in `America/Los_Angeles` keeps its day where UTC has moved on, no source file, an invalid zone falling back to UTC); a room-handler assertion that the payload carries the start.
- **Help:** `resources/help/workshop.md`, "Earlier turns and saved sessions" (the default name).

## Slice 2: one helper-drafts setting

- `apps/vscode-extension/package.json`: `proseMinion.workshop.helperDrafts` (new); the old key deprecated, pointing at it.
- `shared/types/messages/workshop/settings.ts`: `WORKSHOP_HELPER_DRAFTS_SETTING` replaces `WORKSHOP_MEMORY_HELPER_DRAFTS_SETTING`; `coerceWorkshopHelperDrafts`.
- **New:** `apps/vscode-extension/src/application/helperDraftsSettingMigration.ts` (a pure plan over each level's inspected values, and the VS Code adapter that runs it), called from `extension.ts` before the views are registered.
- `application/handlers/domain/workshop/WorkshopMemoryDraftHandler.ts`, `application/handlers/MessageHandler.ts` (watcher key), the memory-draft message names stay (they are about the memory sheet).
- **Settings row:** `components/workshop/settings/WorkshopMemorySettingsPanel.tsx` (Memory tab, saved at once through `UPDATE_SETTING`, allowed in `ConfigurationHandler`), threaded through `WorkshopConversationBehaviorModal.tsx` from `useWorkshopProjectMemory`.
- **Tests:** `apps/vscode-extension/src/__tests__/helperDraftsSettingMigration.test.ts`: user, workspace and folder levels each; `false` stays `false`; the new key already set wins; a failed write keeps the old key.
- **Help:** `resources/help/index.json` maps the new key; `generate-help-tables.js` regenerates `settings.md`.

## Slice 3: the `description` field

- **Codec:** `application/services/workshop/WorkshopPersistedSession.ts` (envelope optional key; new decoder in `application/services/workshop/session/WorkshopSessionDescription.ts`). **Fixture:** `__tests__/fixtures/workshop-session-v2-before-description.json`, copied from an existing pre-field v2 fixture.
- **Changes derivation:** `shared/utils/workshopSessionChanges.ts` (pure, over `WorkshopSessionStateV1`'s turns and to-dos) and its words.
- **Coordinator:** `WorkshopSessionPersistenceCoordinator.ts`: `LiveSessionIdentity.description`, rollback, Branch drops it, a `describeNamed` operation, the save path taking `topics`.
- **Store:** `infrastructure/storage/WorkshopSessionStore.ts` (`describeNamed` under the lock, `summaryMatches` reading topics, `matchedIn`), `WorkshopSessionSearchIndexV1.ts` (optional `description`, `changes`).
- **Messages:** `WorkshopSessionSummary.description`, `.changes`, `.matchedIn`; `WORKSHOP_SET_SESSION_DESCRIPTION`; `WorkshopSessionAction` gains `describe`; `WORKSHOP_SAVE_SESSION` payload gains `topics?`.
- **Handler:** `application/handlers/domain/workshop/WorkshopSessionMessageHandler.ts` registers the new mutation.
- **Webview:** `components/workshop/WorkshopSessionBrowserModal.tsx` (row summary, match tag, editor through `extra` and `utilities`), `hooks/domain/workshop/useWorkshopSessions.ts` (`setDescription`), the browser's styles.
- **Recall:** `WorkshopTranscriptRecallRenderer.ts` (catalog line), `WorkshopTranscriptRecallSearch.ts` (session-label hit), the catalog session type, the `match` filter.
- **Tests:** codec round trip and fixture; machine-never-overwrites-writer; the index's keys; the store's search and `describeNamed` under the lock (busy and changed); recall catalog and search; the browser row and editor.
- **Help:** `resources/help/workshop.md`, a new "Session summaries" section, recall's section of the persona help.
- **E1:** lane A1's `transcript.reactions` waits on this slice; tell the orchestrator when it merges.

## Slice 4: the helper draft

- **Helper:** `infrastructure/api/services/helper/tasks/SessionDraftTask.ts`, `HelperTaskPolicies.ts`, `HelperTaskPolicy.ts` (`holds-a-date` fault), `resources/system-prompts/helper/10-session-draft.md`, `shared/constants/promptBudgets.ts` (`helper['session-draft']`, `workshopSessionDescription`).
- **Turn sample:** `application/services/workshop/sessionDraft/WorkshopSessionDraftInput.ts` (Q12's choice, each turn through `projectWorkshopTranscriptTurn`, bounded).
- **Route:** `application/handlers/domain/workshop/WorkshopSessionDraftHandler.ts` (a new composed route owner; joins `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES` in `__tests__/architecture/boundaries.test.ts`), wired in `WorkshopSliceComposition.ts` with the helper from `CoreServices`.
- **Messages:** `shared/types/messages/workshop/sessionDraft.ts` (request, result, cancel) and the session-state payload's `description` view of the open room (topics and changes lines).
- **Webview:** `hooks/domain/workshop/useWorkshopSessionDraft.ts`, `WorkshopSaveSessionModal.tsx` (name line, Summary section), `WorkshopExportSessionModal.tsx` (name line), the browser row's Draft again.
- **Tests:** what is sent and what isn't; the decoder and its worked example (`sessionDraftPromptSync.test.ts`); the name built by code; touched vs untouched; only the own request's answer; setting off makes no call on opening; a press drafts with it off; failure is quiet.
- **Help:** Save session and Export in `resources/help/workshop.md`.
- **Evidence:** Playwright screenshots under `docs/pr-reviews/evidence/epic-workshop-session-name-summary/`, 760px and 1240px (full tabs are pinned warm-dark, design table row 8).
