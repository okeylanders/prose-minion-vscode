# Feature #69: A Reactions Screen, and Personas Search Reacted Messages Across Sessions

**Date Identified:** 2026-12-03
**Status:** Done: in `release/v2.18.0` (the screen in #405, merge 611706a; `transcript.reactions` in #415, merge d14bbcb), lane A1 of the 2.18 bundle. Decided; building in the 2.18 bundle's lane A1 (`epic/workshop-saved-screens`). Medium. R1 decided with #68's design (Okey, 2026-12-03); R2–R4 decided as written (Okey, 2026-12-04). The persona half builds after round three's slice 12 (`<scope>` in `transcript.search`) merges, since both change the `transcript.*` family. Sibling of [#68 To-dos screen](../feature-workshop-todos-screen/README.md).
**Epic:** [epic-workshop-saved-screens-2026-12-04](../../epics/epic-workshop-saved-screens-2026-12-04/README.md) (2.18 bundle, 2026-12-04).
**Leans decided (Okey, 2026-12-04):** "yes on all": R2, R3 and R4 as written below.
**Priority:** Medium
**Origin:** Okey, 2026-12-03: "It might also be cool to have an item that allows for viewing messages with reactions (similar to bookmarks) and the persona being able to search and see messages with reactions across all sessions."

## What exists (checked on `release/v2.18.0`)

- **Reactions are stored on the session** as `reactions`, beside `bookmarks`: `(turnId, part?, author, reaction)`, from a closed vocabulary (`WORKSHOP_REACTIONS`). The writer reacts to a persona's reply; a persona only to the writer's message its reply answers (ADR 2026-11-07).
- **A persona hears of a reaction once,** in its next message (`<workshop-reactions>`). Nothing lets it look back at reactions later, in this room or another.
- **Recall leaves reactions out on purpose:** the shared transcript projection omits them (ADR 2026-11-07 D7). Export adds them back on its own.
- **The pattern exists twice over:** the Bookmarks screen for the writer, and `transcript.bookmarks` for personas, with `<scope>` (current, saved, all) and the open room read through a types-only port that only returns turns the reader could see (ADR 2026-11-05).

## Idea

1. **"Reactions…" in the sessions menu, under "To-dos…"** (R1). A screen built like the Bookmarks screen: messages with reactions, across the open room and saved sessions.
   - Filter by reaction (the palette's glyphs as chips) and by who reacted (you, a persona).
   - Search the message's text.
   - Preview, **Open session**, **Open at message**.
   - Read-only: reacting and un-reacting stay in the thread.
2. **`transcript.reactions` for personas** (R2), shaped like `transcript.bookmarks`:
   - `<scope>` current, saved or all; optional `<reaction>` ids and `<by>` (writer, persona);
   - each row gives the turn's ref, its reactions and who made them, and a short snippet. The persona reads the whole message with `transcript.read`;
   - the open room through a types-only port, only turns the reader could see; a result with an open-room row it couldn't see is withheld from publication, as bookmarks' are.
3. **The ADR amendment:** D7 still keeps reactions out of the shared projection. `transcript.reactions` is the one door, and its rows carry ids and counts, never a glyph a model wrote.
4. **Logs** carry reaction ids and counts, never message text.

## Design

[On-screen design](design.md) of the Reactions tab, a short note. Okey approved it on 2026-12-04, as drawn: "these look good! approved!" It reuses [#68's approved design](../feature-workshop-todos-screen/design.md) wherever that applies.

- **The Bookmarks screen's shape,** with two filters: by reaction (a chip per glyph that occurs) and by who reacted.
- **A row is one reacted message,** or one part of a split reply, with a pill for each reaction on it. Preview, Open session and Open at message.
- **It draws R2–R4 as decided,** and settles four questions as drawn: the reaction chips are pick-several (its Q1); only reactions that occur get a chip; a row is a message, or a split reply's part; Open at message opens here, behind Open's confirmation.

## Decisions

| # | Question | Decision or lean |
|---|---|---|
| R1 | One screen per menu item, or one screen with tabs (Bookmarks, To-dos, Reactions)? | **Decided (Okey, 2026-12-03, approving [#68's design](../feature-workshop-todos-screen/design.md) Q6):** three menu items, one screen with three tabs; each item opens it on its own tab. To-dos ships first as a second user of the Bookmarks screen's parts, and the three fold into tabs when Reactions arrives. |
| R2 | Do personas' own reactions count? | Yes, labeled by who made them; `<by>` narrows. The writer's are the likely use ("the replies I loved"). |
| R3 | Do a split reply's parts show apart? | Yes: a reaction on part two names the part, and Open at message lands on it. |
| R4 | Does the screen come before the persona op? | The screen can ship first; the persona op waits for round three's slice 12. |

## Completion criteria

- [x] "Reactions…" opens the screen; rows filter by reaction and author, search, preview and jump (tests). Slice 2 of `epic/workshop-saved-screens`.
- [x] `transcript.reactions` lists reacted messages by scope and filter; open-room rows follow the visibility rule and publication is withheld when they must be (tests). Slice 3.
- [x] Every taught form and continuation decodes through the codec (prompt sync test).
- [x] Help and `AGENTS.md`; the ADR 2026-11-07 D7 amendment (ADR 2026-12-04 D11).

## Follow-up (after slice 2)

- **The preview's parts.** The design's frame 7 labels each part of a split reply in the preview's body and marks the part reacted to. Slice 2 names the part under the preview's heading ("Part 2 of 3 is the part reacted to.") and shows the reply whole. Labelling the body needs the read-only text sheet to draw parts; low priority.
- **Session in the meta line.** Grouped by session, the design moves the session's title from each row's meta line to the group's label. The shared browser does not tell a row its grouping, so the row keeps it. Low priority.

## Related files

- `packages/core/src/shared/constants/workshopReactions.ts`
- `packages/core/src/presentation/webview/components/workshop/bookmarks/` (the screen's pattern)
- `packages/core/src/application/services/workshop/recall/` (`transcript.bookmarks`, `WorkshopLiveRoomBookmarks`)
- [ADR 2026-11-07](../../../docs/adr/2026-11-07-workshop-message-reactions.md); [ADR 2026-11-05](../../../docs/adr/2026-11-05-workshop-bookmark-recall.md)
- [Reactions in export](../feature-workshop-reactions-in-export/README.md)
