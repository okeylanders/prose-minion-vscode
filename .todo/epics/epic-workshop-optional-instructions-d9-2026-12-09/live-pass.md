# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slice 1: the fold

- [ ] **Both rows.** Conversation settings → Advanced shows **Drawings in replies** (off) and **Next prompt suggestions** (on) on a fresh profile, each saying it saves at once. Toggle each: VS Code Settings shows `Workshop › Instructions: Drawings` and `Workshop › Instructions: Next Prompt` follow, and toggling there moves the row.
- [ ] **The old key is gone.** Settings has no `Workshop › Next Prompt: Suggestions`. (No migration: a dev profile that set it to `false` reads on again until the new row is turned off.)
- [ ] **A mid-room change.** In a room with a reply that suggested a next message (ghost showing), turn Next prompt suggestions off: the ghost goes at once. Send a message; the Output channel shows `Next prompt suggestions off; persona prompts rebuilt`, and the reply carries no suggestion. Turn it back on: the earlier suggestion shows again if it is still the latest reply, and the next reply may suggest.
- [ ] **The off line.** With it off, ask the persona "Can you suggest what I should ask next?": it says suggestions are off and names Conversation settings → Advanced → Next prompt suggestions. The Context panel lists the section as "Next prompt suggestions (off)"; on, as "Next prompt suggestions".
- [ ] **Ghost, Tab and Escape** behave as #75 shipped (Tab makes it the draft, Esc dismisses it for that reply).
