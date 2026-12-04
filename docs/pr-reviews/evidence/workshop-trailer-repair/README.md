# Trailer Repair: visual evidence

Captures from the built webview bundle rendered in Chromium as the Workshop
surface at `deviceScaleFactor: 2`, from replayed session snapshots (made-up
*Alice* text). The Workshop ships warm-dark only, so "light" is the design's
theme check: the full tab's tokens swapped for a light set, showing the
warning reads no colour of its own.

## Slice 1: the warning and Dismiss (ADR 2026-12-04 D1–D3)

Harness: [`slice-1-harness.js`](slice-1-harness.js).

| File | What it shows |
|---|---|
| `slice-1-{dark,light}-1240.png` | The full tab at 1240 px. Jill's latest reply ("Replied without a message.") dropped two kinds of request; the warning lists a line a kind, counts first where some landed ("2 of 3 suggested edits…"), with Dismiss |
| `slice-1-{dark,light}-760.png` | The same room at 760 px, the rail collapsed to its strip; the warning keeps its rules |
| `slice-1-{dark,light}-off.png` | A suggested edit dropped because file edits are off: the design's "turned off" second line, Dismiss alone |

Measured: the thread never scrolls sideways; the warning's box is 642 and
680 px wide at 1240 px, 596 px at 760 px. Try again joins the warning in
slice 2, on the full tab's button tokens (lane D1).

To reproduce:

```sh
npm ci && npm run build   # apps/vscode-extension/dist/webview.js
node docs/pr-reviews/evidence/workshop-trailer-repair/slice-1-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-trailer-repair
```
