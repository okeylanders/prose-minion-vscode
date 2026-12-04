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
- [ ] (slice 4) Save session on an unnamed room with an exchange: "Suggesting a name…" shows, then the name becomes `alice-ch3.md - <a few words> - Nov 4, 2026`, still selected; **Undo** puts the default back and **Use it** brings the suggestion back. Topics discussed fills with the helper's draft ("Drafted by the helper.").
- [ ] (slice 4) Type in the name field before the draft arrives: the typed name stays and the suggestion waits with **Use it**. Type topics first: the draft shows under them as **The helper's draft**, with **Use this draft** and **Keep mine**.
- [ ] (slice 4) Press **Save session** while "Suggesting a name…" still shows: the name on screen is saved, and nothing changes after the sheet closes (Output shows the draft cancelled).
- [ ] (slice 4) Close Save, then open **Export…** without a new turn: the suggested name shows at once, with no second call in Output.
- [ ] (slice 4) Turn **Helper drafts** off (Memory tab): Save opens with the default name and no line; **Suggest a draft** still drafts the topics.
- [ ] (slice 4) A named room: Save opens with no name line; a helper's topics read "Drafted by the helper at N turns. M turns since."; **Draft again** refreshes them.
- [ ] (slice 4) No API key (or a model that fails): the name line goes quiet and the topics read "Couldn't draft the topics." with **Try again**.
- [ ] (slice 4) Open prior session… → Edit the summary → **Draft again** on a saved session: the draft fills an empty or helper-written box; Save summary keeps "Topics drafted by the helper".
- [ ] (slice 4) Output shows `[WorkshopSessionDraftHandler]` lines with ids, outcomes and counts only: no name, topics or message text.
