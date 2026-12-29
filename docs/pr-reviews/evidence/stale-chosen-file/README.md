# A chosen file is reloaded at each run: evidence

`harness.js` renders the built `webview.js` under Dark Modern, Light Modern and
High Contrast. Every text is made up. `facts.json` holds each new line's words
and its contrast against what is painted behind it (4.57:1 at the least), and
records that nothing scrolls sideways. The harness fails under 4.5:1.

    node harness.js apps/vscode-extension/dist/webview.js <outDir>

- `sidebar-result-*`: a changed file reloaded, and a report that wasn't saved.
- `sidebar-slow-*`: a reload that takes over a quarter of a second, with Stop.
- `sidebar-refused-*`: a file that couldn't be read, so nothing was sent.
  Each line sits under the tool buttons, where the press was.
- `workshop-*`: the line on the writer's own report and on a persona's.

The sidebar is 300 and 440 px wide, the Workshop 760 and 1240 px.

`vscode-*.png` are from the packaged extension in VS Code 1.151.1, with no
network and no API key: Prose pressed after the file changed on disk while the
editor held an unsaved edit, and again after the file was deleted.
