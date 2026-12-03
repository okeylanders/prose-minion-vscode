# Workshop composer newline hint

Each image shows the full viewport width around the composer. Compare the hint's position above the buttons with the cache clock or expired-cache notice below. Dark-host captures exercise the Linux Alt label. Light-host captures exercise the macOS Option label using an emulated platform string. The Workshop's production full-tab theme uses the same warm-dark palette in both VS Code host themes.

| Host and key label | 300 px, warm | 300 px, cold | 440 px, warm | 440 px, cold |
|---|---|---|---|---|
| Dark · Alt | [Warm](dark-300-warm.png) | [Cold](dark-300-cold.png) | [Warm](dark-440-warm.png) | [Cold](dark-440-cold.png) |
| Light · ⌥ | [Warm](light-300-warm.png) | [Cold](light-300-cold.png) | [Warm](light-440-warm.png) | [Cold](light-440-cold.png) |

Build the extension and run `node docs/pr-reviews/evidence/conveniences-r3/01-newline.js` from the repository root. The harness uses the built webview bundle, a synthetic host session and Playwright Chromium. Set `NODE_PATH` when Playwright is installed outside the project, and `CHROMIUM_PATH` to use a system Chromium. It asserts the hint fits inside the viewport, sits above the controls, and describes the input. It also exercises native insertion and Undo at a caret and selection, an active file mention, and an IME composition event.
