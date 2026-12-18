# Workshop Context rows

The first file is pinned, the long name on the second row reveals Pin on hover, and the wizard suggested Garden.md. The smaller screenshots show the Context panel. The larger ones show the full Workshop with an overlay or docked rail.

| Viewport | Light | Dark | High Contrast |
| --- | --- | --- | --- |
| 300 px | [Panel](light-300.png) | [Panel](dark-300.png) | [Panel](high-contrast-300.png) |
| 440 px | [Panel](light-440.png) | [Panel](dark-440.png) | [Panel](high-contrast-440.png) |
| 760 px | [Overlay](light-760.png) | [Overlay](dark-760.png) | [Overlay](high-contrast-760.png) |
| 1240 px | [Docked](light-1240.png) | [Docked](dark-1240.png) | [Docked](high-contrast-1240.png) |

The [pending wizard](pending-wizard.png) has a separate Cancel button in the same column. While the wizard runs, the file removal buttons stay disabled.

## Reproduce

From the repository root, with Playwright available on the Node module path and Chromium installed, run

```sh
npm run build
node docs/pr-reviews/evidence/workshop-context-rows/check.cjs
```

Set `CHROMIUM_PATH` for a system browser. The script takes an optional path to another built webview. It uses the production bundle with invented files, simulated VS Code messages and no provider calls.

The script measures the full row widths and × centers before and after hovering and during a wizard run. It cancels the wizard, clicks twice at the same coordinates, then presses Enter and Space. Each request must remove the expected file and focus the next × or **Add from project…**. The two attachments staged above the composer must remain in a horizontal tray.

The 300 and 440 px captures use a 1350 px viewport height to show the entire panel. The full-tab captures use 1100 px. A separate 440 × 1100 check scrolls to the bottom before removing a file. Chromium then shortens the scroll range and moves the next row down on screen. The × column and keyboard focus stay aligned, but the pointer can need repositioning at that boundary.

The [panel tests](../../../../packages/core/src/__tests__/presentation/webview/components/workshop/ContextPanel.test.tsx) also check the previous-row fallback, overlapping removals, natural wizard completion and moving focus before an answer arrives.
