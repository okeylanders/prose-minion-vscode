# Kickoff addendum: slices 11 and 12 (#59 find in chat, #60 persona room search)

Okey, 2026-12-03. For Astra, part way through round three. Okey decided #59 and #60 the same day ("go with your leans"), so they join the epic. Everything in the [kickoff](kickoff-prompt.md) applies to these slices too: the per-slice rules, the help, `AGENTS.md`, screenshots, logs and the hard stops.

---

## Add them to the epic

- **Add two rows to the README's slice table,** after slice 10 and before Close:
  - 11, find in chat, #59, `sprint/conveniences-r3-11-find-in-chat`;
  - 12, persona room search, #60, `sprint/conveniences-r3-12-persona-room-search`.
- **Build them after slice 10,** 11 before 12. Slice 12 uses slice 11's host search and jump.
- **The closing slice and the release PR** cover them as they cover the other ten.
- **Slice 0's ADR work** for these two is part of each slice, written before its code: ADR 2026-11-17's earlier-turns decisions for slice 11's search and jump, and the recall ADR (2026-10-05, with the bookmark recall ADR, 2026-11-05) for slice 12's open-room search.

## 11. Find in chat (#59)

[The note](../../features/feature-workshop-find-in-chat/README.md), with F1–F4 decided.
- **The host search is a read route,** never behind the mutation gate, built like `WorkshopEarlierTurnsHandler`. It's bound to the room it was asked in (`roomRevision`, a webview-minted `requestId`), and it waits out queued room replacements. It writes nothing.
- **What it searches (F2)** is decided by one pure function, which slice 12 calls too. It takes the message text the writer and personas see, split replies included. It leaves out card bodies, attachments and host-only frames. Draw the line with `projectWorkshopTranscriptTurn`'s include rules, so find can never reach text the transcript leaves out.
- **The answer is turn ids, in thread order, with a match count for each.** It carries no snippet.
- **Moving to a result** goes through the wrapped jump (`jumpToTurn`, which cancels any jump in flight first; AGENTS.md, Workshop Earlier Turns). A turn past the jump's limit opens the reader (F4).
- **Ctrl+F (⌘F on a Mac)** is taken only while the Workshop tab has focus. Don't turn on VS Code's own webview find (F1).
- **Bounds go in `PROMPT_BUDGETS`:** the longest query, and the most turns one answer lists. Over the second, say so in the count ("200+ results").
- **Nothing is persisted.** Logs carry counts only, never the query.

## 12. Personas search the open room (#60)

[The note](../../features/feature-workshop-persona-room-search/README.md), with P1–P4 decided. P1 was refined: the source is `<scope>`.
- **`transcript.search` gains `<scope>`,** with the values and meaning `transcript.bookmarks` already teaches.
  - `saved` stays the default, so a call written today means what it did.
  - `current` searches the open room, and `all` searches it first.
  - `<scope>current</scope>` can't be combined with `<session>`, `<persona>` or `<match>`, which choose saved sessions. That's bookmarks' rule.
- **The open room is read only through a types-only port in `recall/`,** like `WorkshopLiveRoomBookmarks`, implemented over the full ledger and built only in `extension.ts`. Recall never imports the session service. The port returns only turns the persona could see (`isWorkshopTurnVisibleToParticipant`), and uses slice 11's pure search function.
- **Hits name their turn by bookmarks' ref form,** `current@{liveSessionId}/{turnId}`. A replaced room's ref is stale, and never retargeted.
- **A result holding an open-room hit is never published to another participant** (P4). Stamp it as bookmark results are stamped (`WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD`).
- **The results card** draws one row per hit. Pressing a row goes through slice 11's jump.
- **The go-to trailer** (`<prose-minion-go-to-turn>`, at most one a reply) names one ref copied from a result.
  - It's read in `extractWorkshopReplyControls`' one pass, and settled before the reply commits.
  - The ref must be the open room's, in the ledger, and visible to the persona. Anything else is dropped with a typed reason, mapped in `WorkshopTrailerDropReasons`, and counted on a new side of the trailer outcomes.
  - A kept one gives the reply a **Go to message** chip in `WorkshopTurnFoot`.
  - The view scrolls once when the reply lands, only if the writer hasn't moved to another turn since sending (P2).
- **The session codec gains an optional, exact field** on the reply turn, with no `schemaVersion` bump. Add a fixture from before it that must keep reading.
- **Every hint and continuation decodes as written,** held by `transcriptRecallPromptSync.test.ts`. The grammar teaches `<scope>` for search and the trailer.
- **Logs** carry counts, ids and closed reasons, never the query or a snippet.
