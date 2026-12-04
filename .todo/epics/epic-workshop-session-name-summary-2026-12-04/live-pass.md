# Live pass: Workshop Session Name Draft and Summary

What Okey checks by hand in the Extension Development Host. Each slice adds its lines.

- [ ] (slice 1) Save session on an unnamed room opens with `alice-ch3.md - Jill - Nov 4, 2026`, the room's start date.
- [ ] (slice 1) Save session on an open conversation (no excerpt file) opens with `Jill - Nov 4, 2026`; Export… on the same room starts from the same name.
- [ ] (slice 1) A room started before midnight and saved after it keeps the start day.
- [ ] (slice 1) The Current session row in Sessions reads `Jill - Nov 4, 2026` for a new unsaved room.
- [ ] (slice 2) With `proseMinion.workshop.memory.helperDrafts: false` in user settings before upgrading, start Prose Minion: the setting is now `proseMinion.workshop.helperDrafts: false`, the old key is gone, and Save to memory… drafts nothing.
- [ ] (slice 2) The same at workspace level (`.vscode/settings.json`). (Not at a folder's level: both keys are window-scoped, so VS Code reads neither from folder settings.)
- [ ] (slice 2) Conversation settings → Memory → Helper drafts: choosing **Only when I ask** writes `false` at once (VS Code Settings shows it), and choosing it back writes `true`.
- [ ] (slice 3) Open prior session…: a session saved by this build shows TOPICS (after a summary is written), CHANGES and the provenance line in place of the preview; one saved before still shows its preview.
- [ ] (slice 3) Edit the summary on a row: type, Save summary; the row shows "Topics written by you". Escape cancels and returns focus to the button without closing the browser; clicking in the box does not open the session.
- [ ] (slice 3) Edit the summary of the session open in this tab, then send a message: after the autosave the summary is still yours.
- [ ] (slice 3) Search a word only the topics hold: the row reads **Matched in summary** with the words marked.
- [ ] (slice 3) Ask a persona "list my past sessions": the catalog shows each session's Summary line; "search past sessions for <a topics word>" finds it as a summary hit.
- [ ] (slice 3) A saved session file with a `description` opened by v2.17.0 is refused (forward-only), as the help says.
