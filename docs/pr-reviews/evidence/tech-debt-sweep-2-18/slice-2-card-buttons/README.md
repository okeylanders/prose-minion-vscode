# Slice 2: the Workshop cards' buttons, before and after

Rendered by `harness.js` from a built webview bundle in Chromium through Playwright, at `deviceScaleFactor: 2`. "Before" is `epic/tech-debt-sweep-2-18` before the slice and "after" is `sprint/debt-02-card-button-tokens`. The text is made up, Alice-style.

The full tab is pinned warm dark and doesn't follow VS Code's theme. The "light" captures put it under a VS Code light body to show that nothing leaks in from the theme. A thread holds a persona's paid-search card in its ready state (Send, Open report, Discard; Send is hovered) and a context-paths card (Apply, Decline).

```bash
(cd apps/vscode-extension && npx webpack --mode development)
node docs/pr-reviews/evidence/tech-debt-sweep-2-18/slice-2-card-buttons/harness.js \
  apps/vscode-extension/dist/webview.js <outDir> after-
```

| Capture | Before | After |
| --- | --- | --- |
| VS Code dark, 760 px | `before-cards-dark-760.png` | `after-cards-dark-760.png` |
| VS Code dark, 1240 px | `before-cards-dark-1240.png` | `after-cards-dark-1240.png` |
| VS Code light, 760 px | `before-cards-light-760.png` | `after-cards-light-760.png` |
| VS Code light, 1240 px | `before-cards-light-1240.png` | `after-cards-light-1240.png` |

Before the slice, every `.settings-button` on both cards draws as plain text: no background, the frame's text color, and a transparent border. After it, they draw as coral primary buttons, with the hover shade on Send.
