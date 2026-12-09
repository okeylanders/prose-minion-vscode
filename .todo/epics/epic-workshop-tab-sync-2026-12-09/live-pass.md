# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slice 3 (#72: the watcher, a clean tab reloads)

- [ ] With a saved session open in a tab and nothing unsaved (the status reads **Saved**), run `git pull` (or `git checkout` a commit) that changes its file under `prose-minion/sessions/`. Within a second the tab shows **Reloaded: this session changed on disk.**, the new turns appear, a draft in the composer stays, and the thread returns to the message you were reading.
- [ ] Repeat with an unsaved room (no session name): change its `current-….json` from another window on the same workspace. The tab reloads the same way.
- [ ] Type and send a message in a tab: its own autosaves never show the reload line.
- [ ] Start a reply, and while it streams change the tab's file on disk: the reply finishes undisturbed. Slice 4 adds what happens next for a dirty tab; for now the tab is checked once the reply ends.
- [ ] Change another session's file, or a `*.summary.json` beside it: no tab reacts.

## Slice 4 (#72: a dirty tab asks, a removed file asks, the send check)

- [ ] **git pull with the tab dirty.** With a saved session open, type an excerpt change (the status reads Saving or Unsaved), then `git pull` a commit that changes its file. The banner reads **This session changed on disk. Your unsaved changes are kept as “… (local recovery)”.** and that session is in Sessions before you choose. **Reload** loads the pulled version; the recovery session stays. Repeat and choose **Save mine as a copy**: the tab's title becomes the recovery title, and `git status` shows the pulled file untouched.
- [ ] **git pull with the tab clean** (status **Saved**): no banner, only **Reloaded: this session changed on disk.**
- [ ] **A reply streaming when the file changes.** Start a reply, change the file mid-stream: the reply finishes, then the banner appears with the reply in the kept copy.
- [ ] **Send while the banner shows.** Type a message and press Enter: nothing is sent, the text is back in the composer, and an error says **This session’s file changed on disk, so nothing was sent.**
- [ ] **Deleted file.** Delete the open session's `.json` under `prose-minion/sessions/`. The banner reads **This session’s file was removed on disk.** **Save again** writes it back under the same name (one file, check the folder). Delete it again and choose **Close**: the tab closes, the file stays gone, and the room reopens from **Unsaved Sessions** (an unnamed room) or the Workshop's rolling slot (a named room).
- [ ] **Another window on the same workspace.** Open the same saved session in two VS Code windows on one workspace. Edit and wait for **Saved** in window A: window B, clean, reloads. Edit in both: B shows the banner. Delete the file and press **Save again** in both windows at once: one file comes back, and the other window says to try again or reads it as present.
- [ ] **A hidden tab.** Put another editor in front of the Workshop tab, change its file, then bring the tab back: it has reloaded, or reloads or shows the banner as it comes back (the load check covers a change the watch didn't reach).


## Follow-up: a reload held on a search result says why (after #445)

- [ ] Ask a persona for a Passage Search, Run it, then press **Stop** so the result waits on the card. `git pull` a commit that changes this session's file. The banner reads **This session changed on disk. Send or discard the search results to follow it.**, with no button, and the room doesn't reload. Press **Discard** (or **Send**): the tab reloads and the line goes.

## Slice 5 (#420's P3s)

- [ ] In a tab holding a saved named session with a conversation, wait for **Saved**, then open another session from Sessions: it loads in this tab. Edit the room (the status reads Saving or Unsaved) and open another: it opens in a new tab and this room stays.
