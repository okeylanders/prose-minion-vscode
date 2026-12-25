# 2.21.1 cost lines: visual evidence

Two places a writer couldn't read the whole cost: a reply's call table broke "OpenRouter" as "OpenRoute / r", and a Reports tab row cut its last line, where the cost is.

[`harness.js`](harness.js) draws the built webview bundle in Chromium at `deviceScaleFactor: 2` under VS Code's Dark Modern, Light Modern and High Contrast themes, and measures it. "Before" is the base bundle (`16338cb`). All text is made up.

| File | What it shows |
|---|---|
| `popover-plate-{dark,light,hc}-{500,900,1240}-{before,after}.png` | The README plate's reply: three calls on the writer's own keys and OpenRouter |
| `reports-by-file-{dark,light,hc}-{480,760,1240}-{before,after}.png` | The Reports tab, grouped by file, with own-key, mixed and unavailable costs |

Measured, 36 states each (`facts-before.json`, `facts-after.json`). They add a harder reply, with seven-digit counts and the longest call name, and the tab grouped by date:

| | Before | After |
|---|---|---|
| States with a broken word, a cut cost or sideways scroll | 36 | 0 |
| Popover width | 450 px | 450 px |

[`parity.js`](parity.js) compares the other Workshop screens that draw the shared row: the session browser and the Bookmarks, To-dos and Reactions tabs, at 480, 760 and 1240 px. Markup, boxes and every computed style match the base bundle on all 12 (`facts-parity.json`).

```
npm run build
node harness.js <webview.js> <outDir> <before|after>
node parity.js <base webview.js> <head webview.js> <facts.json>
```
