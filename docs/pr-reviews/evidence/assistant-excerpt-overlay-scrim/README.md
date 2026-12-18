# Assistant excerpt overlay scrim (2.20)

Evidence for [the feature note](../../../../.todo/features/feature-assistant-excerpt-overlay-scrim/README.md), leans S1–S4.

`harness.cjs` renders the built sidebar (`apps/vscode-extension/dist/webview.js`) in Chromium with only the VS Code bridge simulated. It chooses a whole file through **Choose file → Explore project folders…**, using made-up *Alice* text and a long file name (`drafts/wonderland/part-one/down-the-rabbit-hole/chapter-01-the-riverbank-and-the-white-rabbit.md`). The host answers **Saved reports (3)**. It captures the excerpt card in dark, light and High Contrast (`body.vscode-high-contrast`, black canvas, `#6fc3df` contrast border) at 300px and 440px, at `deviceScaleFactor: 2`.

```bash
npm run build
node docs/pr-reviews/evidence/assistant-excerpt-overlay-scrim/harness.cjs            # after
node docs/pr-reviews/evidence/assistant-excerpt-overlay-scrim/harness.cjs "" before  # captures only
```

The `before` images were taken with `index.css` from `release/v2.20.0` at `67ebabe`, with the same harness.

## What the `after` run checks (S3)

For each theme and width:

- The scrim's computed `pointer-events` is `none`, and `elementFromPoint` on the box beside the pill returns the textarea.
- The scrim sits inside the textarea's 1px border, so the border and its focus color still show.
- The blur is `blur(3px)` in dark and light and `none` in High Contrast.
- × clears the file and the overlay leaves.
- After choosing the file again, a click on the box and a typed character end the whole-file state.
- No page errors, and no horizontal scroll at either width.

## Images

| Theme | 300px | 440px |
|---|---|---|
| Dark, before | ![](whole-dark-300-before.png) | ![](whole-dark-440-before.png) |
| Dark, after | ![](whole-dark-300-after.png) | ![](whole-dark-440-after.png) |
| Light, before | ![](whole-light-300-before.png) | ![](whole-light-440-before.png) |
| Light, after | ![](whole-light-300-after.png) | ![](whole-light-440-after.png) |
| High Contrast, before | ![](whole-high-contrast-300-before.png) | ![](whole-high-contrast-440-before.png) |
| High Contrast, after | ![](whole-high-contrast-300-after.png) | ![](whole-high-contrast-440-after.png) |

`forced-colors: active` uses the same solid layer on `Canvas` with a `CanvasText` pill border. It is checked in `AssistantExcerptOverlayScrim.test.ts`, not captured here.
