# Full tabs follow the VS Code theme: evidence (#80)

`harness.js` renders the built `webview.js` as the Workshop and the
Lightbox, stamped as `webviewHtml.ts` stamps `#root`, under a VS Code theme
(its body class and `--vscode-*` variables from Dark Modern, Light Modern,
High Contrast and High Contrast Light), pushes the palette setting as
`SETTINGS_DATA`, and captures each state. It writes `<prefix>-facts.json`:
the `data-pm-theme` stamp on `#root`, the resolved frame tokens, sideways
scroll and page errors. The Workshop room is made up (Alice-style); the
Lightbox board is `../lightbox-slice-5a2-visual/states/boards.json`'s
`library` state.

    node harness.js apps/vscode-extension/dist/webview.js <outDir> <prefix> [themes] [widths]

## Slice 1: the switch

- `slice-1-{workshop,lightbox}-{warm-dark,light}-{1240,760}.png`: the toggle
  in each tab's header ("Warm dark" off, "Editor theme" on). The stamp on
  `#root` is `warm-dark` and `follow` respectively (`slice-1-facts.json`).
  The tokens don't follow yet (slice 2), so both palettes still draw
  warm-dark. No page errors, no sideways scroll.
