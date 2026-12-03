# Feature #60: Personas Search the Open Room, and Take You to a Message

**Date Identified:** 2026-12-03
**Status:** Decided (Okey, 2026-12-03: Ada's leans on P1–P4; P1 refined to `<scope>`, below). Medium. In [Everyday Conveniences, round three](../../epics/epic-everyday-conveniences-round-three-2026-12-03/README.md), slice 12, after #59, added by its [addendum](../../epics/epic-everyday-conveniences-round-three-2026-12-03/addendum-59-60.md). Shares #59's host search and jump.
**Priority:** Medium
**Origin:** Okey, 2026-12-03: "I'd like the persona also to be able to search in session and trigger scrolls to messages (and have a card that includes the results with clickable links). But be able to say, take me to your message where you talked about breath as character, and it scroll there would be awesome."

## What exists (checked on `release/v2.18.0`)

- **Recall reads saved sessions only.** `transcript.search`, `catalog`, `read` and `todos` read saved sessions (ADR 2026-10-05).
- **The one open-room read is `transcript.bookmarks`,** through a types-only port (`WorkshopLiveRoomBookmarks`, implemented by `WorkshopLiveRoomBookmarkReader`). It returns only bookmarks on turns the persona could see (`isWorkshopTurnVisibleToParticipant`).
- **A persona doesn't know turn ids.** Its conversation holds the room's text, not the host's ids. So to point at a message it needs a search that returns ids, as to-dos are copied from a result, never guessed.
- **The jump exists:** `jumpToTurn` and `loadThrough` (see #59).

## Idea

1. **An open-room search for personas.** A read that searches the turns the persona could see, and returns each hit's turn id, who wrote it, when, and a short snippet.
   - It reads only through a port like the bookmarks one, built in `extension.ts`; recall never imports the session service.
   - It applies the room's own visibility rule.
   - It's paged by the shared rule. Hints decode as written, with a prompt sync test.
2. **A results card** in the thread. Each row is a link that jumps to its message, through the same jump as #59.
3. **"Take me to your message about…":** a reply trailer, for example `<prose-minion-go-to-turn>`, naming one turn id copied from a search result.
   - The host checks the id is in the room and visible to the persona; anything else is dropped, with its reason in the trailer outcomes.
   - The reply gets a **Go to message** chip in its footer row (`WorkshopTurnFoot`).
   - When the writer asked to be taken there, the view also scrolls once when the reply lands (P2).
4. **Logs** carry counts and ids, never a query or a snippet.

## Decisions (Okey, 2026-12-03: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| P1 | A new operation, or `transcript.search` with the open room as a source? | `transcript.search` gains the open room as a source. One grammar for searching sessions, and it amends recall's ADR, which today keeps the open room to bookmarks. **Refined while writing the kickoff:** the source is chosen with `<scope>`, the word and values `transcript.bookmarks` already teaches (`current`, `saved`, `all`), not `<session>current</session>`. Search's default stays `saved`, so a call written today means what it did. `all` searches the open room first. Open-room hits are named by bookmarks' ref form (`current@{liveSessionId}/{turnId}`). |
| P2 | Does the view scroll by itself, or only through the chip? | It scrolls once when the reply lands, if the trailer is there and the writer hasn't moved to another turn since sending. The chip stays, for going back. |
| P3 | Only the persona's own messages, or the writer's too? | Any turn the persona could see, the writer's included. |
| P4 | Is the results card shared with guests? | No. It's the asking persona's, like other private discovery reads. |

## Completion criteria

- [ ] A persona's open-room search returns only turns it could see, with ids, and pages by the shared rule (tests).
- [ ] The results card's rows jump to their messages, earlier turns included (tests).
- [ ] The go-to trailer settles to a chip and, per P2, one scroll. A bad or invisible id is dropped and reported (tests).
- [ ] The grammar prompt and its sync test hold the source, the trailer and every hint to the codec.
- [ ] The help section explains asking a persona to find a message.

## Related files

- `packages/core/src/application/services/workshop/recall/` (`WorkshopLiveRoomBookmarks.ts`, `WorkshopRecallBookmarkQuery.ts`)
- `packages/core/src/application/services/workshop/WorkshopLiveRoomBookmarkReader.ts`
- `packages/core/src/utils/workshopReplyControls.ts` (trailers)
- `packages/core/src/presentation/webview/components/workshop/editOffers/WorkshopTurnFoot.tsx`
- `docs/adr/2026-10-05-workshop-session-transcript-recall.md`
