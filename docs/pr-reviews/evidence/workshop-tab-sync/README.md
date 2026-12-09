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

## Slice 4: a dirty tab asks, a removed file asks (ADR 2026-12-09 D5, D7)

Harness: [`slice-4-harness.js`](slice-4-harness.js). The writer types a draft into the composer. The harness then replays what the host posts for a dirty tab (`changed`, with the kept copy's title), presses **Save mine as a copy**, answers it `done` and settles the banner; then replays a removed file (`removed`), presses **Save again** and answers it `busy`, as when another window is saving the same session.

| File | What it shows |
|---|---|
| `slice-4-changed-{dark,light}-{1240,760}.png` | The changed banner in the tab's banner slot: "This session changed on disk. Your unsaved changes are kept as “Alice and the watch (local recovery)”." with **Reload** and **Save mine as a copy** at its end. At 760 px the choices wrap under the line. |
| `slice-4-pending-{dark,light}-{1240,760}.png` | Save mine as a copy pressed: both choices dimmed and `aria-disabled`, still focusable so focus stays on the press (PR #445 release review P3-6; recaptured, unchanged to the eye), the pressed one reading "Saving…". |
| `slice-4-removed-{dark,light}-{1240,760}.png` | The removed banner after a Save again that met another window's save: "This session’s file was removed on disk. Your room is still open here.", the line "Another window is saving this session. Try again in a moment." under it, and **Save again** and **Close**. The toast is the earlier Save mine as a copy's line, "This tab now works in “…”." |

Measured at each size: neither the page nor the banner scrolls sideways, the choice posted carries only `choice`, `requestId`, `roomRevision` and `syncId`, and the composer holds "Alice, half a thought about the watch" throughout.

To reproduce:

```sh
npm ci && npm run build   # apps/vscode-extension/dist/webview.js
node docs/pr-reviews/evidence/workshop-tab-sync/slice-4-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-tab-sync
```

## A held reload's waiting line (ADR 2026-12-09 D6; the follow-up to PR #445)

Harness: [`held-search-waiting-harness.js`](held-search-waiting-harness.js). The writer types a draft. The harness then replays what the host posts when the session file changed while a persona's search result waits to be sent (`waiting`).

| File | Shows |
|---|---|
| `held-search-waiting-{dark,light}-{1240,760}.png` | The banner's one line, "This session changed on disk. Send or discard the search results to follow it.", with no choice to press: the search card's Send or Discard ends it. The composer keeps its draft. No sideways scroll at either width. |

```bash
npm run build
node docs/pr-reviews/evidence/workshop-tab-sync/held-search-waiting-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-tab-sync
```
