# Evidence: Workshop Session Name Draft and Summary

Captures from the built webview bundle (`apps/vscode-extension/dist/webview.js`) rendered in Chromium as the Workshop surface by [`harness.js`](harness.js), at 760 px and 1240 px, `deviceScaleFactor: 2`, with a replayed session snapshot (made-up *Alice* text). The full tabs are pinned warm-dark (`styles/fulltab/tokens.css`), so there is no light theme to capture.

The room started at 23:50 on Nov 4, 2026 in `America/Los_Angeles`, already Nov 5 in UTC, so every default name shows the room's own day.

## Reproduce

```bash
npm ci && npm run build
node docs/pr-reviews/evidence/epic-workshop-session-name-summary/harness.js \
  apps/vscode-extension/dist/webview.js /tmp/out [scenario ...]
```

## Slice 1: the default name (`slice-1/`)

| File | What it shows |
|---|---|
| `save-default-excerpt-{760,1240}.png` | Save session on an excerpt room: `alice-ch3.md - Jill - Nov 4, 2026`, selected, and the path line following it. |
| `save-default-open-{760,1240}.png` | An open conversation: `Jill - Nov 4, 2026`, no "Untitled session" part (design Q9). |
| `export-default-excerpt-{760,1240}.png` | Export… starts from the same name. |

The harness printed `horizontalScroll: false` for every capture.

## Slice 3: the summary in the browser (`slice-3/`)

| File | What it shows |
|---|---|
| `browser-rows-{760,1240}.png` | Four rows: helper-drafted topics, the writer's own, a session with no topics ("No topics yet", "No changes"), and one from an older index keeping its preview. TOPICS clamps at two lines; CHANGES is counts only. |
| `browser-search-match-{760,1240}.png` | A search for "treacle" finds a row by its topics: **Matched in summary**, the topics shown whole, the word marked (tint, bold, underline). |
| `browser-edit-summary-{760,1240}.png` | The row's editor: Topics discussed with its counter and provenance, Changes performed with the file name as code, Save summary and Cancel. |

The "Loading session summaries…" line in two captures is the harness's own artifact: the browser's newest request is still answered after the frame is taken.

## Slice 4: the helper's draft (`slice-4/`)

The helper's answer is replayed as the host would send it (`workshop_session_draft_result` naming the sheet's own request id); no provider is called. Numbers match design states 1–8.

| File | What it shows |
|---|---|
| `s4-save-drafting-{760,1240}.png` | State 1. The default name, selected; "Suggesting a name…"; the topics box empty with "Drafting topics…"; Changes performed already listed. |
| `s4-save-drafted-{760,1240}.png` | State 2. Both fields untouched, so both took the draft; the name stays selected; **Undo**; "Drafted by the helper." with **Draft again**; the path line follows the name. |
| `s4-save-writer-typed-a-name-{760,1240}.png` | State 3. The typed name stays; "Suggested: … **Use it**"; the untouched topics took their draft. |
| `s4-save-draft-failed-{760,1240}.png` | State 4. The name line is quiet; "Couldn't draft the topics." with **Try again**. |
| `s4-save-writer-topics-and-a-draft-{760,1240}.png` | State 5. The writer's own topics stay; the draft sits under them as **The helper's draft** with **Use this draft** and **Keep mine**. |
| `s4-save-topics-over-the-limit-{760,1240}.png` | State 6. Over 600: the counter in the error color, the dashed box, the error line, and Save held with the footer's reason. |
| `s4-save-named-room-{760,1240}.png` | State 7. A named room: no name line, no call; the helper's topics with their age ("… at 2 turns. 2 turns since.") and **Draft again**. |
| `s4-export-drafting-{760,1240}.png`, `s4-export-drafted-{760,1240}.png` | The Export sheet's name line, drafting and landed; no Summary section. |
| `s4-browser-edit-draft-again-{760,1240}.png` | A row's summary editor after **Draft again**: the helper's new draft replaced its own text in place; **Draft again** sits with Save summary and Cancel. |
