# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slice 1 (host)

- [ ] Ask Jill something with an obvious next step (e.g. "Look at the opening, then tell me what to read next"). If she suggests, the reply shows no tag or "[next prompt removed]" text, and Output shows `Workshop next prompt: {"kept":1,"dropped":[]}` with no suggestion text.
- [ ] Add a guest and ask it the same; a guest reply can suggest too.
- [ ] Settings → **Workshop › Next Prompt: Suggestions** off: Output logs "Next prompt suggestions off; persona prompts rebuilt" on the next message; the Context panel's system prompt no longer lists "Next prompt suggestions". Back on: it returns.
- [ ] Save the session with a suggestion on the latest reply, reopen it: it reads without error.

## Slice 2 (composer)

- [ ] After a reply that suggests, the empty composer shows the suggestion faintly, with "Tab to use Jill's suggestion · Esc to dismiss" under it. A screen reader reads the suggestion as the placeholder and the hint as the box's description.
- [ ] **Tab** makes it the draft, caret at the end; edit it and send. The next reply's own suggestion (if any) shows afresh.
- [ ] Type a few words: the ghost goes; delete them: it comes back. **Shift+Tab** and Tab with a draft move focus as before.
- [ ] **Esc** dismisses it; the next Tab moves focus. A new reply's suggestion shows again.
- [ ] Type `@` and a file name: Tab still picks the active file, not the suggestion. IME input (e.g. Japanese) composes normally; Enter in an empty composer sends nothing.
- [ ] Reload the window: the ghost is back. **Rewind** to a reply that suggested: its ghost shows. Switch the chat target to a guest: the host's ghost goes.
- [ ] Settings → **Workshop › Next Prompt: Suggestions** off: the ghost disappears at once; on: it returns.

