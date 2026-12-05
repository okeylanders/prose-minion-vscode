# Live pass: Dropped Trailers, Repairs, and Opening a Saved Session

What Okey checks by hand in the Extension Development Host. Each slice adds its lines.

- [ ] (slice 1) A persona reply whose Passage Search names a group that doesn't exist shows the centered warning, in host words, with Dismiss.
- [ ] (slice 1) The warning's sentence reads as the design's, with Dismiss beside it; pressing Dismiss removes it and moves focus to the reply, and it stays gone after closing and reopening the session.
- [ ] (slice 1) A reply whose Passage Search tag is misspelled (`<passage-search>`) warns that the request couldn't be read, and the bubble shows no raw tag.
- [ ] (slice 1) A reply that mentions a tag-like word in its prose (`<passage-search>`) mid-sentence, with a real reaction after it, keeps the prose and the reaction.
- [ ] (slice 1) After you send another message, the warning reads "Jill was told with your next message."; with suggested file edits turned off, a dropped file edit says how to turn them on.
- [ ] (slice 2) On the latest reply's warning, **Try again** asks the persona; the button reads "Asking Jill again…" in place and keeps focus, and Dismiss waits beside it.
- [ ] (slice 2) A persona that answers with only the corrected request: its card appears under the original reply, the request line and a second bubble don't draw, and the reply's token count grows by the answer's.
- [ ] (slice 2) A persona that answers with prose too: a request line ("Asked Jill to send the passage search again.") and its own reply bubble draw.
- [ ] (slice 2) An answer that drops again warns under the same bubble: "Jill tried again, and the passage search still couldn't run:".
- [ ] (slice 2) Stop in the composer during a retry leaves no new turns and the warning as it was, Try again included.
- [ ] (slice 2) Rewind to before the retry brings the warning back with Try again; Rewind on a merged bubble keeps what it shows.
- [ ] (slice 2) A search naming `chaptrs` gets "Nearest configured names: chapters." in the retry, and, with `proseMinion.workshop.toolCallRepair` on, a checked correction with "What changed"; the Output channel shows `tool-call-repair suggested` with counts only.
- [ ] (slice 2) With `proseMinion.workshop.toolCallRepair` off, Try again still runs, with no helper call in the Output channel.
- [ ] (slice 2) Try again isn't offered once another message is sent, for highlights alone, or when the persona has left.
- [ ] (slice 3) A persona whose capability call names a misspelled field (a `resource.read` with `<pth>`) is corrected in the same turn: the Output channel shows `tool-call-repair suggested (operation=resource.read, …)` with counts only, and the reply arrives with no extra bubble.
- [ ] (slice 3) A persona that writes `<prose-minion-tool-call name="passage.search">` is told it is a trailer and shown the form; the reply then ends with a passage-search card, or answers without one.
- [ ] (slice 3) With `proseMinion.workshop.toolCallRepair` off, a rejected call's correction is today's words alone, and the Output channel shows `tool-call-repair off`.
- [ ] (slice 4) Ask a persona for earlier work ("Didn't we decide which way the watch runs?"): its search result's saved rows show `message {session id}/{turn id}`, and its reply can end with **Open "Session title" in a new tab · at this message**; nothing opens until you press it.
- [ ] (slice 4) Pressing it opens the saved session in a new tab, on that message (focused), and the chip gets a check with "Opened in a new tab, at the message." under the row; pressing again shows that tab.
- [ ] (slice 4) With the session already open in another tab, the press shows that tab at the message, and the line says it was already open.
- [ ] (slice 4) A message more than three pages back opens in the read-only reader; one rewound away opens the session at its end with the toast, and the line under the source reply says so in amber.
- [ ] (slice 4) A link to a session deleted since says "This saved session no longer exists." and opens nothing; the chip stays focusable.
- [ ] (slice 4) A persona that names a session or message it never received gets no chip, and the warning reads "Jill's link to a saved session couldn't be shown:".
- [ ] (slice 4) A link naming the open room's own session scrolls this thread to the message instead of opening a tab.
