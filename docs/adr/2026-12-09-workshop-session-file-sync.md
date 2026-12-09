# ADR 2026-12-09 — A Workshop tab follows its session file on disk

**Status** Accepted for the 2.19 Workshop tabs and session files epic (lane B, slice 2), revised after [Astra's design review](../pr-reviews/2026-12-09-pr-430-astra-58cc818e.md) (the clean test, removal as a transition, Save again under the lock). Okey decided W1–W9 on 2026-12-07 ("go with your leans"); this ADR says how they are built. W9 (the excerpt's chapter file) is a later slice. [#72 note](../../.todo/features/feature-workshop-tab-reloads-changed-session/README.md) · [Epic](../../.todo/epics/epic-workshop-tab-sync-2026-12-09/README.md)

**Scope** A tab's session file is its named session's file, or its rolling slot (`current.json`, `current-<roomId>.json`) when the room is unnamed (W1, W6). A git pull, another window or another app can rewrite it while the tab is open. Today the tab finds out only when it saves: the save's compare-and-swap refuses, and the work lands in "<title> (local recovery)" while the tab goes on showing the old room. This ADR adds a watcher, a check at send and at load, and a host-started reload through the room-replacement transaction. It amends [ADR 2026-11-25](2026-11-25-workshop-tabs.md) (D7 points here) and leans on [ADR 2026-11-19](2026-11-19-workshop-persona-tools.md) D6a–D6e for the named-session lock.

## What exists

- **Named saves are a compare-and-swap** against the checkpoint the tab accepted (`updateNamed(…, requireAcceptedNamedCheckpoint)`, content equality by `hasSameWorkshopCheckpoint`). Rolling saves check the slot's expected bytes (`rollingRevisions`, a SHA-256) under the slot's claim (ADR 2026-11-25 D3c).
- **A refused save forks** into the room's one recovery session for the episode (`WorkshopNamedSessionRecoveryCopy`, D6c), so the work is durable. Nothing tells the tab to reload.
- **A webview load already re-reads a named session** (`refreshNamedSession`, from `handleRequestSession`). It promotes a changed file through `promoteNamedSession` and detaches a missing one. Rolling slots get no such check.

## Decisions

### D1. Its own port, `FileWatcher` (W2)

`packages/core/src/platform/FileWatcher.ts`:

```ts
export interface FileChange { kind: 'created' | 'changed' | 'deleted'; path: string }
export interface FileWatcher {
  /** Changes to `directory`'s direct children whose names match `pattern` (a glob of one segment). */
  watch(directory: string, pattern: string, listener: (change: FileChange) => void): { dispose(): void };
}
```

- **Its own port, not a `watch` on `FileSystem`.** `FileSystem` mirrors `workspace.fs` (byte I/O on paths), and every test double implements it. A required method breaks each double for no gain, and an optional one makes "no watcher" a silent default. A watch is also a subscription with a lifetime the composition root owns, not an I/O call.
- **`Platform.fileWatcher`.** VS Code's `VsCodeFileWatcher` uses `workspace.createFileSystemWatcher(new RelativePattern(Uri.file(directory), pattern))`. The test double fires changes by hand. A host with no watcher passes `NO_FILE_WATCHER`, which never fires: the send check and the load check (D6) still hold.
- **Core still imports no `vscode`.**

### D2. One watch per window, a debounce, and the tab's own file only

- **`WorkshopSessionFileWatch`** (`application/services/workshop/sessionSync/`) is built once in `extension.ts`, joins `CoreServices`, and is disposed at shutdown. It watches `<root>/prose-minion/sessions` with `*.json` while the store is available, and fans each change out to the rooms that asked for that exact file name.
- **Debounced per file name**, 500 ms after the last change (`WORKSHOP_SESSION_FILE_SYNC_DEBOUNCE_MS`). Git can delete and recreate a file, and one sync touches many.
- **A room asks for its own file only.** That is its rolling file's name, and its named session's file name as the store last resolved it. Search indexes (`*.summary.json`), lock and staging directories (`.<name>.lock/`, `.<name>.retired-…`), temporaries (`*.tmp-…`) and lane E's image files in `prose-minion/sessions/assets/` ([ADR 2026-12-09, image attachments](2026-12-09-workshop-image-attachments.md) D5) never reach a room. Index files fail both name rules (`isNamedSessionFileName`, `roomIdFromWorkshopFile`). Everything in a subfolder (`assets/`, a lock's files) is refused by its folder before its name is read: the pattern matches direct children only, and the watch checks the parent folder again.
- **A change is a hint, never a verdict.** The room reads its file by session id (D3), so a rename, a delete-then-create or a burst of events reads as what is on disk now.

### D3. Own writes are told from others' by what the tab last read or wrote

- **Rolling:** the slot's bytes against the store's expected revision (`rollingRevisions`), the value the rolling write's claim checks.
- **Named:** the file's bytes against a named revision the store records beside it. That is the SHA-256 of the bytes it last read or wrote for the tab's session, set in the steps that set the accepted checkpoint. Equal means unchanged. Different bytes are then decoded and compared with the accepted checkpoint by `hasSameWorkshopCheckpoint`, the save's own equality. Equal content (another window wrote what this tab holds) adopts the new revision and is unchanged.
- **The check runs on the session-operation queue, after the autosave queue drains.** A write in flight finishes and records its revision first, so the tab's own write never reads as a change. An autosave scheduled after the check waits for it.
- **Removed is a transition: a file the tab read or wrote, now gone** (W7).
  - A named session the tab has accepted is removed only when the store's `decideMissing` says missing under the lock, after the debounce and never from a `deleted` event.
  - A rolling slot is removed only when its expected revision names bytes (the tab read or wrote the file) and the file is now absent with its claim reading `none`.
  - **Expected absence is unchanged.** A fresh Branch's slot, or a first room's before its first write, expects absence; finding none is no change. Its first load and send go through.
  - A held lock or claim reads `busy` and is checked again on the next change, at send or at load. Busy never reads as changed or removed.

### D4. A clean tab reloads on its own (W3)

- **Clean** means everything the room holds is in the file it follows, once the autosave queue has drained. That is, every committed revision was written there (`writtenRevision >= dirtyRevision`), with no unwritten Branch (`unwrittenBranch()`) and no protected checkpoint (`currentCheckpointError`).
  - It is not `localWorkPending`. That flag means "work not in a named file", so it stays set on a fully autosaved unnamed room. Read as dirty, such a room would ask where it should follow disk.
  - A named room's pending rolling mirror doesn't make it dirty: the mirror is the slot, not the file the room follows.
  - A refused or failed write leaves its revision unwritten, so the room is dirty and asks (D5).
- **The reload is a room replacement** through the coordinator's transaction, as Open is. A named session goes through `promoteNamedSession`. A rolling slot follows activation's restore rule (`initializeOnce`): the slot locates the session, and its named checkpoint, when there is one, owns the truth. A slot that holds work its named checkpoint lacks is kept as a local recovery session before the mirror is written over it, and a keep that fails loads nothing (PR #438 Astra P2-2). Each opens a fresh room instance, as reopening a named session does (held results dropped, Earlier Turns reset).
- **The writer sees one quiet line:** "Reloaded: this session changed on disk."
- **The composer and a widget draft are untouched.** A reload is a session-state post; nothing clears or seeds the composer. The webview notes the top visible turn before it applies a reload and lands on it through the wrapped turn jump when the new room holds it. Otherwise it stays at the end.

### D5. A dirty tab asks, and its work is already safe (W4)

- **First the work is kept.** The room's checkpoint goes to its episode's recovery session (`WorkshopNamedSessionRecoveryCopy.keep`, D6c), the same one a refused save would write. A refused save is now one more way into this banner, not a silent fork. The copy is written before the banner shows, so a crash while the writer decides loses nothing.
- **The banner:** "This session changed on disk. Your unsaved changes are kept as "<recovery title>"." Two choices:
  - **Reload.** The tab loads the file on disk (D4's replacement). The recovery session stays in Sessions.
  - **Save mine as a copy.** The tab goes on as the recovery session. It becomes the tab's named session and accepted checkpoint, updated with the room's latest first, under the title it was kept with. A rename is one press away, and a second write here would only add a way to fail. The synced file is never written. For a rolling slot, the slot is the tab's address (ADR 2026-11-25 D3) and its mirror will write there next. So the synced slot's version is first kept whole as an Unsaved Session in a fresh slot (`keepClosedRoom`, the claimed rolling write, never over anything).
- **Every byte of both versions is kept on every path.** The file on disk is untouched, or kept whole in a fresh slot. The tab's version is in the recovery session. Nothing overwrites a synced file.
- **While the banner shows, a refused save updates that one recovery session** (the episode) and the save status reads the banner's state, not an error. A send is refused by D6's check, with the draft returned.
- **The choice carries ids only:** `WORKSHOP_SESSION_FILE_SYNC_CHOICE { requestId, syncId, roomRevision, choice }`. The host checks the room revision and that the sync is still the one shown, then answers `WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT { requestId, outcome }`. The outcome is one of `done`, `stale` (the file moved again), `room-changed`, `run-active`, `busy` or `failed`. A stale choice re-reads and shows the banner for what is on disk now.
- **A choice acts only on the disk its banner described** (PR #444 Astra P2-2). The banner records the followed file's revision as it is raised (host-only evidence: the bytes' hash, `absent`, or `unknown`, which never matches). Each choice reads it again before anything moves. A file that changed, went or came back since is `stale`. Save mine as a copy never brings back a slot that went; it keeps the slot's exact version first, and the mirror's claimed write compares against it.

### D6. A running reply waits; the send and the load check too (W5, W2's backstop)

- **A change during a run is noted, never acted on.** The room's sync records it, and the room handler's run-settled path, where deferred settings flush, runs the check. The run's commit makes the tab dirty, so D5's banner follows. Nothing interrupts or cancels the run.
- **What counts as running** (PR #445 release review P2-1; the orchestrator's decision on paid searches, 2026-12-09). The sync's `runActive` is the room's own busy rule, `activeRunLabel()` (a reply, or the Context wizard), or a persona's paid search (Passage or Category) running in this room, or a result of one held but not yet sent. A git pull therefore never costs the writer a paid search: a reload would abort a running search and drop every held result (ADR 2026-11-20 D20), so it waits. Each settles into the check: the room's run-settled path, the wizard's own settle (its `finally`, once its slot is free), and each passage-search card route's settle (after any delivery it started, so a fully read result is sent before the check, and Send or Discard of a held one frees the reload). A result never sent or discarded keeps the reload waiting; meanwhile the tab's saves still meet the changed file, so its work is kept (D5's way in).
- **A held reload says why** (the follow-up to PR #445's review; `.todo/archive/tech-debt/2026-12-09-session-reload-waits-on-held-search-silently.md`). The run rule has two parts. A reply, the Context wizard or a *running* search defers the check (`runActive`), and ends on its own. A paid search, running or holding a result not yet sent, *holds* the reload: the room's sync handler registers that hold with the coordinator (`addReloadHold`). The coordinator applies it wherever it would replace a clean room: the watch's check, the load check and a send's check. A held check reads `held`, replaces nothing, and leaves the room waiting (`sessionFileWaiting`). The tab shows the banner's `waiting` line, "This session changed on disk. Send or discard the search results to follow it.", with no choice: the card's Send or Discard ends it, and that route's settle checks again. A dirty tab still keeps its work and asks (D5), but its Reload answers `run-active` while the hold stands; Save mine as a copy replaces nothing and goes. A send while waiting goes on its guarded save.
- **The send check.** Before a writer-started run stages anything (a send or a guest invite, at the room handler's admission), the sync compares the tab's file once (D3). If it changed, the run is refused, the draft goes back (a correlated send through `WORKSHOP_SEND_ACKNOWLEDGED { accepted: false }`, re-seeded with `keepDraft`; one without an id through the shared restore, `WORKSHOP_COMPOSER_DRAFT_RESTORED`), and the tab reloads (D4) or asks (D5). While the room is busy (above), the check does not run, since a reload then would replace the room under the run: the send goes on its guarded save, and the change is checked once the room settles. Watchers miss events (excluded folders, network drives, Linux watch limits). The send already waits on the host, and an unchanged file costs one read and a hash.
- **A change the check confirms but cannot settle refuses the run** (PR #444 Astra P2-1). When the reload rolls back, or the tab's work cannot be kept first (`failed`), the run is refused in its own words, retryable, which claim no copy was saved, and the draft comes back. A check that cannot run at all (no store, a read that failed or met another writer's lock) lets the run go, as before the check existed: its save is still guarded.
- **A directed run's press is not checked** (as built, slice 4). An edit offer's press, a passage search's Send and Try again each check their room and dispatch with nothing awaited between (ADR 2026-11-20 D19a), so an await here would let the room move under them. The run's commit makes the tab dirty; its save is refused against the changed file, and that refusal starts a check (D5's way in), so the banner follows with the work kept.
- **The load check.** A webview load (`handleRequestSession`) runs the same check for named and rolling slots alike. It covers a tab that was hidden or detached when the change came: the watch reaches only rooms with an attached handler.

### D7. A removed file asks (W7)

The banner reads "This session's file was removed on disk." Two choices:

- **Save again** writes the room back as the same session, at the one place that session's file was. Two windows can choose it at once, so nothing else may become that file.
  - **A named session** is published at its own recorded file name (the store's immutable path for the id) under `WorkshopNamedSessionLock` on that name. Absence is checked again under the lock (`decideMissing`), and the publish is a rename that never overwrites. Around that, a lock of the session id itself (`.<id hash>.recreate.lock`, which no session-name rule reads) spans a fresh absence check by id and the publish, so windows that remember different names for one id (an outside rename, then a removal) leave one file (PR #444 Astra P2-3). Like every lock here, it has no takeover: one left by a window that stopped mid-publish reads busy, then recovery-required. There is no collision fallback to another name: `saveNamed`'s slug-and-retry would let two windows create two files for one id, which lookup then refuses as ambiguous.
  - **A rolling slot** is written expecting absence, under the slot's claim (D3c's write).
  - **The window that loses either race** finds the file present and reads it as D4 or D5, never as a second copy.
- **Close** closes the tab through a close port the panel provider hands the room's handler (new, as `openSavedWorkshopSession` is handed in). A named room's link to its gone file ends (`detachMissingNamedSession`); its rolling slot already holds its mirror. An unnamed room with work is first kept whole as an Unsaved Session in a fresh slot (`keepClosedRoom`, never over anything) and read back. Then every revision counts as written, so the closing flush writes nothing, and the slot keeps the revision it last knew, so a later write meets the gone file as a conflict rather than writing it back (PR #444 Astra P2-4). The room is never lost.

Nothing recreates the file or closes the tab on its own. A delete followed by a recreate within the debounce reads as D4 or D5, never as removed.

### D8. Routes, owners and state

- **Host to webview:** `WORKSHOP_SESSION_FILE_SYNC { syncId, roomRevision, kind: 'named' | 'rolling', state }`. The state is one of:
  - `reloaded`, the quiet line;
  - `changed`, with `recoveryTitle`;
  - `removed`;
  - `waiting`, the held reload's line (D6), with no choice;
  - `settled`, which clears the banner.

  It never carries a path or a file name.
- **Owner:** a new composed route owner, `WorkshopSessionFileSyncHandler`. It registers the choice route, subscribes to the window watch for its room on construction and unsubscribes on dispose, and drives a per-room `WorkshopSessionFileSync`. That service holds the pending change, the banner's sync and the run deferral. It reaches the coordinator through a narrow port: the file the room asks for, the check, reload, keep mine, save again. Replacement stays the coordinator's transaction. The coordinator gains only that port's methods.
- **The webview** holds the banner in a controller (`useWorkshopSessionFileSync`, empty persistence). The banner sits in the full tab's banner slot. Nothing about it persists.
- **No session-codec change.** The named revision is in-memory store state, like `rollingRevisions`.
- **Module list.** `sessionSync/` is a closed module list in `boundaries.test.ts` (`WORKSHOP_SESSION_SYNC_MODULES`). It imports nothing of `recall/`, `memory/` or `lens/`.

### D9. Lane A's index backfill (2.19, `epic/recall-paging`)

The legacy-overflow backfill writes only search-index files (`*.summary.json`). It takes no named-session lock, each index records its source's byte length and SHA-256, and an index never alone decides that a session is missing (lane A's ADR, revised).

- **Its index writes never reach a room** (D2's name rule), so they never reload a tab.
- **It cannot make a tab read busy or removed:** it holds no lock a check could meet, and a check reads the session file itself, never an index.
- **Lane A's ADR states the converse:** the backfill writes no session file.

## Logs

Logs carry the room's session id, the file's kind (`named`, `rolling`), the change kind and a closed outcome: `unchanged`, `reloaded`, `asked`, `removed`, `busy`, `deferred`, `refused-send`, `choice:<choice>:<outcome>`. Never a title, a file name or a path.

## Consequences

- **A git pull with a clean tab open reloads it.** A dirty tab asks, and both versions survive. Closing tabs before a sync stops being the safe habit.
- **Two windows sharing `current.json` converge** (W6, W8). A clean window follows the other's writes; a dirty one asks. That is D3c's winner rule, now shown to the writer.
- **One more read per send.** Bounded by the session file's size; nothing is decoded unless the bytes moved.
- **Help** (`workshop.md`) says what a sync does. `AGENTS.md`'s Workshop tab ownership names the watcher and the check.

## Witnesses

- With a fake watcher: a changed named file and a changed rolling slot each reload a clean tab, with the notice, the draft kept and the landing turn.
- The tab's own autosave fires the watcher and reloads nothing, including a write in flight when the debounce ends.
- A dirty tab shows the banner. Reload and Save mine as a copy each keep every byte of both versions, rolling included.
- A run in progress is never interrupted. The banner follows its commit.
- With no event at all, a send after an outside change is refused with the draft returned, and then the tab reloads or asks.
- A deleted file asks and is never recreated. A delete-then-recreate within the debounce reloads.
- A fully autosaved unnamed tab (edit, a successful autosave, then an outside change) reloads; it does not ask.
- A fresh Branch's first load and first send find no slot file and go through; a formerly written slot that disappears asks.
- Two windows choosing Save again for the same missing named session leave one file for the id; the second reads it as changed or unchanged.
- The backfill's index write reloads nothing, and an image file under `assets/` reaches no room.
- Logs name no title or path.
