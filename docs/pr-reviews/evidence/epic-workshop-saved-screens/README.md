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

## Slice 2: the Reactions tab and the tab row (#69)

`reactions-harness.js` renders the same bundle the same way. It replays one session snapshot, opens **Sessions → Reactions…**, answers the tab's requests as the host would (the open room's reacted messages and saved sessions' pages, echoing each request's id), and captures each state at 760 and 1240 px. The text is made-up *Alice* text, and every glyph is the registry's.

```
npm run build
node docs/pr-reviews/evidence/epic-workshop-saved-screens/reactions-harness.js apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/epic-workshop-saved-screens/reactions
```

| File (`reactions/<theme>-<width>-<state>.png`) | What it shows |
|---|---|
| `tab-open` | The tab row with Reactions selected, the Reaction chips (only those that occur) and By, this conversation's reacted messages in thread order (a persona's reaction on your message, a split reply's "Part 2 of 3"), then saved sessions by date |
| `filtered` | Heart and You pressed together: only messages you hearted, a "Whole reply" row among them |
| `by-session` | Grouped by session, every saved session read |
| `search-and-coverage` | A search for "teapot" while saved sessions remain unread |
| `nothing-to-show` | No reactions in this conversation and every saved session read |
| `preview` | A split reply's preview: who reacted and the part reacted to under the heading |
| `to-dos-tab` | The To-dos tab, reached from the tab row |

`facts.json` records, for each state, the rows, badges, pills, chips, tabs, empty lines, the preview's line, the focused control and whether the page scrolls sideways. `errors.txt` is empty. Slice 2 also regenerated `todos/`: its Show chips now use the shared `pm-ws-marks-filter` rules, whose declarations are the same.
