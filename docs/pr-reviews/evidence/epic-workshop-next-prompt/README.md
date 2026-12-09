# Recommended Next Prompt: visual evidence (#75)

Captures from the built webview bundle rendered in Chromium as the Workshop
surface, at deviceScaleFactor 2, by `slice-2-harness.js`:

    npm run build
    node docs/pr-reviews/evidence/epic-workshop-next-prompt/slice-2-harness.js \
      apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/epic-workshop-next-prompt

The room's latest reply (Jill's, made-up Alice text) carries a `nextPrompt`.

| File | Shows |
|---|---|
| `slice-2-{dark,light}-1240.png` | The ghost as the empty composer's placeholder, the hint "Tab to use Jill's suggestion · Esc to dismiss" above the usual hint; full tab at 1240 px |
| `slice-2-{dark,light}-760.png` | The same at 760 px (rail collapsed) |
| `slice-2-{dark,light}-accepted.png` | After Tab: the suggestion is the draft, the hint gone |
| `slice-2-{dark,light}-dismissed.png` | After Escape: the usual placeholder, no hint |

The harness's measures, each run: the textarea is described by the hint
(`aria-describedby`) while it shows; no capture scrolls sideways; no page
errors. Light is the frame's tokens swapped for a light set, as the
trailer-repair harness does.
