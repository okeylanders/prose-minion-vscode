# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slice 3 (#72: the watcher, a clean tab reloads)

- [ ] With a saved session open in a tab and nothing unsaved (the status reads **Saved**), run `git pull` (or `git checkout` a commit) that changes its file under `prose-minion/sessions/`. Within a second the tab shows **Reloaded: this session changed on disk.**, the new turns appear, a draft in the composer stays, and the thread returns to the message you were reading.
- [ ] Repeat with an unsaved room (no session name): change its `current-….json` from another window on the same workspace. The tab reloads the same way.
- [ ] Type and send a message in a tab: its own autosaves never show the reload line.
- [ ] Start a reply, and while it streams change the tab's file on disk: the reply finishes undisturbed. Slice 4 adds what happens next for a dirty tab; for now the tab is checked once the reply ends.
- [ ] Change another session's file, or a `*.summary.json` beside it: no tab reacts.


## Slice 5 (#420's P3s)

- [ ] In a tab holding a saved named session with a conversation, wait for **Saved**, then open another session from Sessions: it loads in this tab. Edit the room (the status reads Saving or Unsaved) and open another: it opens in a new tab and this room stays.
