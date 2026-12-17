# BYOK costs: visual evidence

#88, lane B of 2.21. These captures come from the built webview bundle, rendered in Chromium at `deviceScaleFactor: 2` under VS Code's own themes: Dark Modern, Light Modern and High Contrast. Each theme sets its body class and `--vscode-*` variables, and the palette follows VS Code (`proseMinion.ui.theme: follow-vscode`). All text is made-up *Alice* text.

The cost words are the host's own fields, `costView` on a turn and `lastRequestCost` on the window, written as the one helper writes them (`shared/utils/inferenceCost.ts`). That helper's tests pin each line.

Harness: [`harness.js`](harness.js).

| File | What it shows |
|---|---|
| `workshop-{dark,light,hc}-{1240,760}.png` | The Workshop thread with three replies. A reply on the writer's Anthropic key whose charge was reported shows **$0.0055 · your Anthropic key**. One whose charge wasn't reported shows an estimate, **≈ $0.0055 · your Anthropic key**. A mixed reply shows **≈ $0.0056 · your keys + OpenRouter**. No reply reads "$0.00". |
| `workshop-{dark,light,hc}-{1240,760}-calls.png` | The mixed reply's call table, opened by focusing its usage line. Each cost cell shows its figure with who paid beneath it, and the whole breakdown follows the table. |
| `sidebar-{dark,light,hc}-{440,300}.png` | The sidebar balance pill: **Last request in this window $0.0055, billed to your Anthropic key**. At 300 px the line wraps instead of widening the pill. |

Measured (`facts.json`):
- no capture scrolls sideways;
- the call table's tooltip stays inside the viewport;
- the pill's line ends inside the sidebar at both widths (right edge at 396 px at 440, and at 256 px at 300).

Each usage line's accessible name carries the whole sentence, for example "Cost ≈ $0.0056: ≈ $0.0055 estimated, billed to your Anthropic and OpenAI keys; < $0.0001 billed by OpenRouter. 3 calls. …". Each cost cell's name is its call's sentence.

Two layout fixes came from these captures:
- **The usage line.** The mixed turn's full sentence widened the bubble past 760 px and squeezed the table's first column to one letter per line. The line now shows the figure and a short payer, and keeps the sentence in its name and tooltip.
- **The pill.** At 300 px the last-request line pushed the pill off the sidebar. It now wraps at 160 px.

To reproduce:

```sh
npm ci && npm run build   # apps/vscode-extension/dist/webview.js
node docs/pr-reviews/evidence/byok-cost-display/harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/byok-cost-display
```
