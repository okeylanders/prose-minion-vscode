# Read aloud: evidence

`render.js` opens the built `dist/webview.js` in Chromium and answers its messages with fixed replies. No list is read and no model is called. The passage is *Alice*-style.

Each picture holds one state at 300 and 440 px, in dark, light and both High Contrast themes. Numbers follow the [design](../../../../.todo/features/feature-read-aloud-voice/design.md)'s states. For every frame the script also checks:

- nothing overflows its box;
- text in the panel holds 4.5:1 (button labels and controls that can't act aside);
- one press sends one call, and nothing is sent without one;
- new audio moves focus to Play and doesn't start it, and a key on the slider moves the real audio element.

The High Contrast palettes are stand-ins for VS Code's, so buttons without a fill there show the stand-in, not the product.

```bash
npm run build && node docs/pr-reviews/evidence/read-aloud/render.js [state …]
```
