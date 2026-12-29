# Open tabs (#90): visual evidence

The built webview bundle in Chromium as the Workshop, at `deviceScaleFactor: 2`,
from a replayed room with made-up *Alice* text. Dark, light and High Contrast
follow the VS Code theme.

| File | What it shows |
|---|---|
| `{dark,light,hc}-{1240,760}.png` | Jill's lookup card for the tab, and the reply's **Show the other tab · at this message** |
| `{dark,light,hc}-shown.png` | After the press: the chip is checked and the line says that tab is showing the message |
| `{dark,light,hc}-closed.png` | After the press when the tab is closed: the line says what to do, and the chip can be pressed again |

Measured: the thread never scrolls sideways. The chip's text is at least 8.87:1
and the line under it at least 5.25:1 in every theme. Focus stays on the chip.

```sh
npm ci && npm run build
node docs/pr-reviews/evidence/workshop-open-tabs/harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-open-tabs
```
