# Epic: Workshop Tabs and Session Files (2.19, lane B)

**Status:** Started 2026-12-09. **Branch:** `epic/workshop-tab-sync`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 1 | About you off during an import stops the bio (tabs follow-ups item 0, High) | `fix/about-you-import-bio`, its PR straight into `release/v2.19.0` | [item 0](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md) | Merged into `release/v2.19.0`: PR [#427](https://github.com/okeylanders/prose-minion-vscode/pull/427), `8da940f` |
| 2 | ADR slice: #72's watcher port, host-started reload, routes | `sprint/workshop-tab-sync-02-adr` | [#72 note](../../features/feature-workshop-tab-reloads-changed-session/README.md) W1–W9 | [ADR 2026-12-09](../../../docs/adr/2026-12-09-workshop-session-file-sync.md); merged: PR [#430](https://github.com/okeylanders/prose-minion-vscode/pull/430), `3961def` |
| 3 | The watcher port, the VS Code adapter, a clean tab reloads, own writes ignored | `sprint/workshop-tab-sync-03-clean-reload` | the slice 2 ADR | Merged: PR [#438](https://github.com/okeylanders/prose-minion-vscode/pull/438), `3f731e7` (Astra's two P2s fixed in `2de5448`) |
| 4 | A dirty tab asks, a running reply waits, a deleted file asks, the send-time check | `sprint/workshop-tab-sync-04-dirty-and-send` | the slice 2 ADR | Merged: PR [#444](https://github.com/okeylanders/prose-minion-vscode/pull/444), `19dc526` (Astra's four P2s fixed in `3d2c630`, `4932d0d`) |
| 5 | #420's P3-2, P3-3 and ADR 2026-11-25 D6a's clause | `sprint/workshop-tab-sync-05-open-p3s` | [note](../../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md) (archived) | Merged: PR [#433](https://github.com/okeylanders/prose-minion-vscode/pull/433), `f82ab30`; D6a's clause went in with slice 2's ADR edit |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Slice 1 | Where the install's record of its prompts' profile lives | A small `WorkshopPromptedProfile` beside `WorkshopPromptedGrammars`, not more state on the settings service (already over 500 lines) |
| Slice 1 | A rollback after an install | The restored prompts read as unknown, so the next send rebuilds; a rollback with no install since keeps the record, so it forces no rebuild |
| Slice 1 | Behavior and grammars share the install window | Recorded as tabs follow-ups item 0c (Low); item 0 only |
| Slice 2, W2 | Port shape | Its own `FileWatcher` port, not a `watch` on `FileSystem` (ADR 2026-12-09 D1) |
| Slice 2, W2 | Debounce | 500 ms per file name after the last change |
| Slice 2, W4 | Where a dirty tab's work goes before it chooses | D6c's episode recovery session, written before the banner shows; Reload leaves it in Sessions, Save mine as a copy continues as it under its kept title |
| Slice 2, W4/W6 | Save mine as a copy for a rolling slot | The synced slot's version is first kept whole as an Unsaved Session in a fresh slot, then the tab's mirror writes its own slot |
| Slice 2, W2 | Which runs the send check covers | A send and a guest invite, at the room handler's admission. Slice 4 left a directed run's press (edit offer, passage search Send, Try again) unchecked: each dispatches with nothing awaited after its own room check, and an await there would let the room move. Its refused save starts the check instead, with the work kept (ADR D6) |
| Slice 3, D4 | Whether a sync reload rescans context files, as Open does | No: a rescan can mark the room dirty and write the file back, which another window would read as a change. Context files refresh on the next explicit action |
| Slice 3, D4 | How the tab finds the turn to land on | The host posts `reloading` just before it replaces the room; the webview notes the thread's top turn while the old room is drawn |
| Slice 2, W7 | Close for an unnamed room whose slot was removed | Kept as an Unsaved Session first; the tab never closes on its own |
| Slice 4, D5 | A banner over a room replaced meanwhile (New, Open, Rewind) | The coordinator clears its banner in the replacement transaction; the webview shows a banner only for the room revision it names; the next check raises one for the new room if needed |
| Slice 4, D5 | What a landed choice says | Reload: the reload line. Save mine as a copy: "This tab now works in “…”." Save again: "Saved again." Close: the tab closes. A choice that didn't land says why under the banner |
| Slice 4, D7 | Two windows choose Save again at once | One publishes; the other meets its lock (`busy`) or its file (`stale`), and pressed again reads the file as present. Never a second file for the id |
| Slice 4, D7 | Close for a named room whose file was removed | The link ends (`detachMissingNamedSession`); its rolling slot already holds its mirror, so the room is not lost and the gone file is not written back |
| Slice 4, D6 | A send the check reloaded for | Refused, draft returned: the writer sees the new room before anything goes |
