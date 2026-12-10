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

## Slice 2: the ramp

- `warm-dark-parity.js <base> <head> <outDir>` renders both bundles under
  the warm-dark setting and compares the computed colour properties of every
  element (colour, background, borders, outline, shadows, fill, stroke…) and
  every `--pm-*` token on `#root`, then the screenshots' pixels.
  `warm-dark-parity.json` is slice 2 against slice 1: **0 differences** across
  2,122 Lightbox and 368–383 Workshop elements at 1240 and 760 px. The few
  differing pixels at 1240 are run-to-run noise (an animation): the base
  bundle against itself differs by as many (14 to 20).
- `slice-2-{workshop,lightbox}-{warm-dark,dark,light}-{1240,760}.png`: the
  follow block at work on Dark Modern and Light Modern. Surfaces, text and
  hairlines follow; the literal colours that assume a dark backdrop (the
  Lightbox's ribbon block, low-contrast coral text on white, washes) are
  slice 3's.

## Slice 3: the light-theme pass

- `slice-3-{workshop,lightbox}-{dark,light}-{1240,760}.png`: follow mode on
  Dark Modern and Light Modern after the literal colours moved to tokens:
  the Lightbox's text ribbon draws from the theme's backdrop, coral and
  status text take their light shades (4.5:1), the read periwinkle and the
  Opinion's warm frame darken on light, the Workshop's switched-off pill and
  error toast draw from the ramp.
- `warm-dark-parity.json` regenerated: slice 3 against slice 1, **0
  computed-colour differences** on every element at both widths (pixels are
  reported only; the base bundle against itself differs as much).

## Slice 4: high contrast and the full set

- `final-{workshop,lightbox}-{warm-dark,dark,light,hc-dark,hc-light}-{1240,760}.png`:
  every palette the setting can show, at both widths: warm-dark pinned, and
  follow on Dark Modern, Light Modern, High Contrast and High Contrast
  Light. `final-facts.json`: 20 captures, no page errors, no sideways
  scroll; the stamp is `warm-dark` or `follow` as set.
- On high contrast, surfaces sit on the theme's backdrop and every hairline
  is `--vscode-contrastBorder` (cyan on High Contrast, navy on High Contrast
  Light).
- `final-*-hc-*-1240-focus.png`: keyboard focus on the header's palette
  toggle: a 1px outline in `--vscode-focusBorder` (orange `#f38518`, blue
  `#006bbd`; `final-facts.json`'s `focusOutline`).
