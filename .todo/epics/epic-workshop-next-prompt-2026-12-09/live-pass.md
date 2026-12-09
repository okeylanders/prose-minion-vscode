# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slice 1 (host)

- [ ] Ask Jill something with an obvious next step (e.g. "Look at the opening, then tell me what to read next"). If she suggests, the reply shows no tag or "[next prompt removed]" text, and Output shows `Workshop next prompt: {"kept":1,"dropped":[]}` with no suggestion text.
- [ ] Add a guest and ask it the same; a guest reply can suggest too.
- [ ] Settings → **Workshop › Next Prompt: Suggestions** off: Output logs "Next prompt suggestions off; persona prompts rebuilt" on the next message; the Context panel's system prompt no longer lists "Next prompt suggestions". Back on: it returns.
- [ ] Save the session with a suggestion on the latest reply, reopen it: it reads without error.

