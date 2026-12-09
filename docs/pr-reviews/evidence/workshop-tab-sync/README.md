# Workshop tab sync: visual evidence

These captures are from the built webview bundle, rendered in Chromium as the Workshop surface at `deviceScaleFactor: 2`. They replay session snapshots and the host's sync messages, with made-up *Alice* text. The Workshop ships warm-dark only, so "light" is the design's theme check: the full tab's tokens are swapped for a light set to show the toast takes no colour of its own.

## Slice 3: a clean tab reloads (ADR 2026-12-09 D4)

Harness: [`slice-3-harness.js`](slice-3-harness.js). The writer types a draft into the composer. The harness then replays what the host posts for a clean reload: `reloading`, the new room's session state (two more turns another window wrote), and `reloaded`.

| File | What it shows |
|---|---|
| `slice-3-{dark,light}-1240.png` | The full tab at 1240 px. The quiet line "Reloaded: this session changed on disk." shows with the refresh icon, and the composer still holds the draft. The thread has landed back on the turn it showed before the reload: Jill's reply has focus. |
| `slice-3-{dark,light}-760.png` | The same at 760 px, with the rail collapsed to its strip. |

Measured at each size: the thread never scrolls sideways, the toast reads the line above, and the composer holds "Alice, half a thought about the watch" after the reload.

To reproduce:

```sh
npm ci && npm run build   # apps/vscode-extension/dist/webview.js
node docs/pr-reviews/evidence/workshop-tab-sync/slice-3-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-tab-sync
```
