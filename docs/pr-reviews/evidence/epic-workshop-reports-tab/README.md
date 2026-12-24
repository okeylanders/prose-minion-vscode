# Workshop Reports tab: visual evidence

Lane A of the 2.21 bundle (#86 phase 1; [ADR 2026-12-15 addendum](../../../adr/2026-12-15-saved-reports.md#addendum-2026-12-16--the-reports-tab-86-phase-1), R1–R12).

`reports-harness.js` renders the built `webview.js` as the Workshop surface in Chromium at `deviceScaleFactor: 2`. It runs under VS Code's Dark Modern, Light Modern and High Contrast themes (body class and `--vscode-*` variables, as the full-tab theme evidence does), with locale `en-GB` and UTC.

For each state it opens **Sessions → Saved reports…**, answers the tab's requests as the host would (pages, Open, the text search, each by its request id) and captures the state at 760 and 1240 px. The text is invented *Alice* text, and nothing reaches a provider.

```
npm run build
node docs/pr-reviews/evidence/epic-workshop-reports-tab/reports-harness.js apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/epic-workshop-reports-tab/shots
```

| File (`shots/<theme>-<width>-<state>.png`, theme `dark`, `light`, `hc`) | What it shows |
|---|---|
| `by-file` | Group by File (the default): each file's heading with its counts and Open file, Newest per tool with "2 earlier versions" open beneath its row, Current and earlier badges, "Cost unavailable", the coverage line, and two report files that couldn't be read, counted, never named |
| `by-date-delete-confirm` | All versions grouped by date, each row naming its file and its own Open file; a row's Delete confirm with focus on Keep |
| `by-tool-current` | Grouped by tool with Version set to Current |
| `search-text-and-coverage` | "pepper" while 40 of 112 files are read. A report's text hit shows its snippet, the text search's coverage line offers Search further, and the names note offers Load more |
| `moved-file` | A file no longer at its path: its report kept, Open file off but focusable, and why |
| `session-only` | No folder or several: #81's Session only sentence |
| `empty` | Nothing saved yet |
| `open-report` | An earlier version opened read-only: "From an earlier version" with Show the current one, then Copy, Open file, Delete and Close |

`facts.json` records, for each state:
- the rows, badges, file headings and status lines;
- the snippets and the tab row;
- whether any row offers Rename (none does);
- the controls that are off but focusable;
- the focused control, and whether the page scrolls sideways (none does).

`errors.txt` is empty: no capture failed.

At 760 px the shared browser puts a row's utility actions (Delete) in their own line under the meta, as the Workshop's sessions browser already does at that width.
