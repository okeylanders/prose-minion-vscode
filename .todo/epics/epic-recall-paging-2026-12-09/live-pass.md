# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.


## Slice 1: search and catalog page (#55)

- [ ] In a workspace with more than 200 saved sessions (or a dev build with `sessionWindow` lowered), ask a persona to search saved sessions for a word that appears in old and new sessions. The card's first result says "Searched sessions 1–200 of N saved, newest first" and the persona can follow the next call to older sessions; no session's hits repeat.
- [ ] Ask for the catalog of all sessions in a small room (little context space). The list stops where the room ran out of space and the next page continues the numbering from the first session left out.
- [ ] Ask an all-scope search ("this conversation and saved sessions"). On its last page, the result offers the saved-only call for older saved sessions.
- [ ] While a persona pages a search, save another session. The next page says one session was saved after the search began.

## Slice 3: the session index backfill

- [ ] In a workspace with sessions saved before 2026-07 (no `.summary.json`), open the Workshop. Within a minute every named session has a `.summary.json` with a `source` field, and the Output channel shows `[WorkshopSessionIndexBackfill] run …` lines with counts only.
- [ ] Edit a saved session's file by hand (or `git pull` a changed one) with the Workshop open. The session still lists and opens, showing the new content, and its `.summary.json` is rebuilt shortly after.
- [ ] Autosave a named session while the backfill is running (right after opening a large older workspace). No "(local recovery)" session appears.
- [ ] With an open Workshop tab, let the backfill write indexes. No tab reloads or asks to reload (lane B's watcher, once it lands).
- [ ] Make the sessions folder read-only (or full), with a pre-2026-07 session in it, and open the Workshop. Output shows one `[WorkshopSessionIndexBackfill] run … failed=1 failures=write:…` line per ask, never a run every few seconds, and no unhandled-rejection error in the extension host log (PR #443 review P2-1).

## Slice 4: #418's P3s

- [ ] With `sessionWindow` lowered in a dev build, ask a persona for open to-dos. Before following its next call, open a saved session it hasn't reached yet as the room. The next page says the open session is never listed, and doesn't list it.
- [ ] Same setup, with a saved session holding many open to-dos: when a page stops partway through that session, open it as the room before following the next call. The next page says the open session is never listed, lists none of its to-dos, and goes on with the next older session (PR #434 review P3, fixed in #439).
