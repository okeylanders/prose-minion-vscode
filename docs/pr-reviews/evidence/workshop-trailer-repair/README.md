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
680 px wide at 1240 px, 596 px at 760 px. Recaptured in slice 2 against the
build with the full tab's button tokens (PR #398): the latest reply's
warning now shows Try again beside Dismiss.

To reproduce:

```sh
npm ci && npm run build   # apps/vscode-extension/dist/webview.js
node docs/pr-reviews/evidence/workshop-trailer-repair/slice-1-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-trailer-repair
```

## Slice 2: Try again (ADR 2026-12-04 D5, D6)

Harness: [`slice-2-harness.js`](slice-2-harness.js). Try again is the full
tab's primary button, on `--pm-primary`, `--pm-primary-text` (the dark ink)
and `--pm-primary-hover`; nothing in the warning names a colour of its own.

| File | What it shows |
|---|---|
| `slice-2-{dark,light}-{1240,760}.png` | The full tab: Jill's latest reply dropped a passage search; the warning offers **Try again** beside Dismiss (the design's frame 2) |
| `slice-2-{dark,light}-asking.png` | After pressing Try again by keyboard: the button keeps its place and focus and reads "Asking Jill again…"; Dismiss waits beside it (frame 3) |
| `slice-2-{dark,light}-landed.png` | Answered with the request alone: the ask and the answer draw no turns, and the card lands in the original bubble (frame 4) |
| `slice-2-{dark,light}-again.png` | That answer dropped it again: the same bubble warns, "Jill tried again, and the passage search still couldn't run" (frame 6) |
| `slice-2-{dark,light}-prose.png` | Answered with prose too: the request line with "That reply ↑", then Jill's own bubble with its card (frame 5) |

Measured: the thread never scrolls sideways in any capture; after the
keyboard press, focus is on "Asking Jill again…"; the landed and again rooms
draw one persona bubble, the prose room two.

To reproduce:

```sh
npm ci && npm run build
node docs/pr-reviews/evidence/workshop-trailer-repair/slice-2-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-trailer-repair
```

