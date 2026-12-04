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
