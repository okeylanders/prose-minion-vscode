# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.


## Slice 1: search and catalog page (#55)

- [ ] In a workspace with more than 200 saved sessions (or a dev build with `sessionWindow` lowered), ask a persona to search saved sessions for a word that appears in old and new sessions. The card's first result says "Searched sessions 1–200 of N saved, newest first" and the persona can follow the next call to older sessions; no session's hits repeat.
- [ ] Ask for the catalog of all sessions in a small room (little context space). The list stops where the room ran out of space and the next page continues the numbering from the first session left out.
- [ ] Ask an all-scope search ("this conversation and saved sessions"). On its last page, the result offers the saved-only call for older saved sessions.
- [ ] While a persona pages a search, save another session. The next page says one session was saved after the search began.

## Slice 4: #418's P3s

- [ ] With `sessionWindow` lowered in a dev build, ask a persona for open to-dos. Before following its next call, open a saved session it hasn't reached yet as the room. The next page says the open session is never listed, and doesn't list it.
