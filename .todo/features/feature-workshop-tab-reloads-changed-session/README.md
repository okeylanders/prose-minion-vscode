# Feature #72: A Workshop Tab Reloads When Its Session File Changes on Disk

**Date Identified:** 2026-12-04
**Status:** Decided (Okey, 2026-12-07: "go with your leans"): W1–W9 as written below. Built for 2.19 (lane B, `epic/workshop-tab-sync`): [ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-session-file-sync.md) written in slice 2; slice 3 (PR #438) and slice 4 (PR #444) built it. Okey's live pass is the last criterion. W9 (the excerpt's chapter file) stays a later slice. Medium.
**Priority:** Medium (Okey hits it on every git sync today)
**Origin:** Okey, 2026-12-04: "if the file underlying a workshop tab changes (this happens when git syncs) the workshop tab should reload the file... Not sure if there will be an event. I don't want to use a poll, maybe a quick check if the user goes into the compose box. But that might slow down the click (could be in another thread). Not sure. But what I'm doing now is closing tabs before I git sync just so an issue doesn't arise."

## What exists (checked on `release/v2.18.0`)

- **Session files live in the project,** under `prose-minion/sessions/` (`WorkshopSessionStore`, line ~464), so a git sync can rewrite them under an open tab. That covers named sessions and the rolling slots (`current.json` and the per-tab UUID slots).
- **Nothing watches them.** The platform ports (`packages/core/src/platform/`) have no file watch. The only watches are `DocumentEditor.watch` (an open editor's edits), `EditorContext.onDidChangeSelection` and `SecretStore.onDidChange`. No adapter calls `createFileSystemWatcher`.
- **A tab holds its room in memory and finds out only when it saves.**
  - A named save is a compare-and-swap against the checkpoint the tab accepted (`store.updateNamed(..., requireAcceptedNamedCheckpoint)`). If the file changed, it refuses with `WorkshopNamedSessionChangedError`: "The saved Workshop session changed on disk. Reopen the session to load the saved version before saving again."
  - A rolling save checks the slot's expected bytes, and refuses with `WorkshopRollingCheckpointConflictError`.
  - Either refusal forks the tab's work into a new named session, "<title> (local recovery)" (`WorkshopNamedSessionRecoveryCopy`, `writeNamedWithRollingRecovery` in `WorkshopSessionPersistenceCoordinator.ts` ~2006–2050, and ~786–789 for rolling).
- **So after a sync, an open tab is quietly stale.** It shows the old room. The next message is answered against the old history, its save is refused, and the work lands in a recovery copy. That is why closing tabs first is the safe habit.
- **The pieces a reload needs exist.** Open replaces a room through the coordinator's room-replacement transaction (New, Open and Rewind share it), and reopening a named session already opens a fresh room instance (held results dropped, Earlier Turns reset; AGENTS.md, Passage Search Requests and Earlier Turns).

## Idea

1. **An event, not a poll.** VS Code's `workspace.createFileSystemWatcher` fires when a file changes on disk for any reason: a git pull or checkout, another window, another app. A new platform port carries it into core (W2), so core stays free of `vscode`.
2. **When the tab's file changes,** the host reads it and compares it with what the tab last read or wrote. Its own writes fire the watcher too; they match and are ignored.
3. **A tab with nothing unsaved reloads in place** (W3), with one quiet line: "Reloaded: this session changed on disk." The composer's draft stays.
4. **A tab with unsaved work asks** (W4), in a banner: **Reload** (your unsaved changes go to Sessions as "<title> (local recovery)") or **Save mine as a copy** (the tab continues as a new session and the synced file is left alone). Nothing overwrites the synced file.
5. **A running reply is never interrupted** (W5). The tab notes the change and decides when the run ends.
6. **A send checks too** (W2's backstop). Watchers can miss events (excluded folders, network drives, Linux watch limits). Before a send stages anything, the host compares the file's revision once. If it changed, the send is refused, the draft goes back to the composer (`postComposerDraftRestored`), and the tab reloads or asks as above. The send already waits on the host, so this adds no visible delay.

## Decisions

All nine leans were taken as written (Okey, 2026-12-07).

| # | Question | Lean |
|---|---|---|
| W1 | Which file? | **The tab's session file:** its named session, or its rolling slot when unnamed. Closing tabs before a sync only matters for that file. The excerpt's chapter file is a separate, smaller idea (W9). |
| W2 | Event, check, or both? | **The watcher first, plus a check at send time.** A new port (a `watch(glob, listener)` on `FileSystem`, or its own `FileChangeWatcher`), implemented in `apps/vscode-extension` with `createFileSystemWatcher` on `prose-minion/sessions/*.json`, and debounced (git can delete and recreate a file). The send check catches anything the watcher missed. **Your compose-box idea** can't slow the click: the webview would post and never wait. But with the watcher and the send check it's redundant, so I'd skip it unless the live pass shows missed events. |
| W3 | A tab with nothing unsaved? | **Reload on its own,** with the one-line notice. It's the common case: autosave leaves a tab dirty only for moments. Reload goes through the room-replacement transaction like Open, keeps the draft, and returns to the same message when it still exists. |
| W4 | A tab with unsaved work? | **Ask:** Reload (unsaved work kept as a recovery copy) or Save mine as a copy. Never overwrite the synced file, and never fork silently the way today's save refusal does. |
| W5 | A reply running when the file changes? | **Wait for it to end.** Its commit makes the tab dirty, so W4's banner follows. The run's autosave doesn't fork on its own while the banner is pending. |
| W6 | Named and unnamed rooms alike? | **Yes.** Rolling slots get the same treatment. `current.json` is shared by the workspace, so a change there from another window is the same case. |
| W7 | The file is deleted on disk (a sync removed it)? | **Ask:** "This session's file was removed on disk", with Save again or Close. Never recreate it or close the tab on your own. Decide "missing" under the named-session lock (`decideMissing`), after the debounce. |
| W8 | Another VS Code window on the same workspace? | **The same mechanism covers it.** Today that's also a fork on the next save. |
| W9 | The excerpt's chapter file changes? | **A later slice:** the excerpt panel says the file changed and points at the existing Re-read from file. Never re-read automatically, because the conversation was about the old passage. The new port makes it cheap. |

## Completion criteria

- [x] A changed session file reloads a clean tab, with the notice and the draft kept (tests with a fake watcher). Slice 3: `WorkshopSessionFileSyncEndToEnd.test.ts`, `WorkshopSessionFileSyncCoordinator.test.ts`, `WorkshopApp.test.tsx`.
- [x] A dirty tab shows the banner; each choice keeps every byte of both versions (tests). Slice 4: `WorkshopSessionFileBannerChoices.test.ts` (the work kept before the banner; Reload; Save mine as a copy, named and rolling), `useWorkshopSessionFileSync.test.ts`, `WorkshopApp.test.tsx`.
- [x] The tab's own writes never trigger a reload (tests). Slice 3, a write in flight included.
- [x] A send after a missed event is refused with the draft returned, then reloads (tests). Slice 4: `WorkshopSessionFileSendCheck.test.ts`; the load check, named and rolling, in `WorkshopSessionPersistenceIntegration.test.ts` and `WorkshopSessionFileBannerChoices.test.ts`.
- [x] A running reply is never interrupted (tests). Slice 3's deferral (`WorkshopSessionFileSyncHandler.test.ts`); slice 4's banner follows the run's refused save (`WorkshopSessionFileBannerChoices.test.ts`).
- [x] A deleted file asks and never recreates itself (tests). Slice 4: Save again at its own name, two windows at once leave one file; Close never writes it back (`WorkshopSessionFileBannerChoices.test.ts`).
- [x] `packages/core` still imports no `vscode`; the new port has a VS Code implementation and a test double. Slice 3: `FileWatcher`, `VsCodeFileWatcher`, `FakeFileWatcher`.
- [x] Logs carry the session id and the outcome, never a title or a path. Slice 3 (`WorkshopSessionFileSyncHandler.test.ts`); slice 4 keeps it for its outcomes.
- [x] Help says what happens on a sync, and AGENTS.md's Workshop tab ownership section names the watcher. `workshop.md` "When a session file changes on disk"; AGENTS.md **Workshop tab ownership**.
- [ ] Okey's live pass: git pull with a tab open, clean and dirty.

## Related files

- `packages/core/src/application/services/workshop/WorkshopSessionPersistenceCoordinator.ts` (the save refusal and recovery fork; room replacement)
- `packages/core/src/infrastructure/storage/WorkshopSessionStore.ts` (`updateNamed`, `writeCurrent`, the rolling revisions)
- `packages/core/src/application/services/workshop/WorkshopNamedSessionRecoveryCopy.ts`
- `packages/core/src/platform/FileSystem.ts` (where a watch would go)
- `apps/vscode-extension/src/platform/vscode/` (the adapter)
- `apps/vscode-extension/src/application/providers/WorkshopPanelProvider.ts`, `WorkshopPanelTab.ts` (per-tab binding)
- [ADR 2026-11-25: Workshop tabs](../../../docs/adr/2026-11-25-workshop-tabs.md); [ADR 2026-11-19 D6a–D6e](../../../docs/adr/2026-11-19-workshop-persona-tools.md) (the named-session lock)
