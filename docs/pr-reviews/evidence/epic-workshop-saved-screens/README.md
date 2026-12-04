# Workshop Saved-Item Screens: visual evidence

Lane A1 of the 2.18 bundle ([epic](../../../../.todo/epics/epic-workshop-saved-screens-2026-12-04/README.md), [ADR 2026-12-04](../../../adr/2026-12-04-workshop-saved-item-screens.md)).

## Slice 1: the To-dos screen (#68)

`todos-harness.js` renders the built `webview.js` as the Workshop surface in Chromium at `deviceScaleFactor: 2`. It replays one session snapshot with to-dos, opens **Sessions → To-dos…**, answers the screen's own requests as the host would, echoing each request's id, and captures each state at 760 and 1240 px. The text is made-up *Alice* text, and nothing reaches a provider.

```
npm run build
node docs/pr-reviews/evidence/epic-workshop-saved-screens/todos-harness.js apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/epic-workshop-saved-screens/todos
```

| File (`todos/<theme>-<width>-<state>.png`) | What it shows |
|---|---|
| `screen-open` | The default Open filter: this conversation first, then saved sessions grouped by session, newest first. It includes the coverage line, the counts, a recovery-required session and a session open in another tab |
| `row-details` | A row's Details: the source, the finding, the session, the original wording, and Preview the message |
| `row-states` | A completed row left in place under Open with "Completed. Undo", and a refused change that offers Try again |
| `completed` | The Completed filter: struck-through rows marked "closed by Wren" or "closed by you", each with Reopen |
| `nothing-open` | No to-dos in this conversation and every saved session read |
| `search-and-coverage` | A search for "dormouse" while saved sessions remain unread, with the coverage note and Load more |

`facts.json` records, for each state, the rows, row notes, filter chips, the focused control and whether the page scrolls sideways. `errors.txt` is empty: no capture failed.

**Dark and light.** The Workshop has one warm-dark palette and does not follow VS Code's theme. The `light` captures use VS Code's light body class and a white page behind the tab. They show that the screen keeps its own palette there.
