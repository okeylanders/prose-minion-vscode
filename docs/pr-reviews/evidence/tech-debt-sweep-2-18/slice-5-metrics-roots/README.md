# Slice 5: the Metrics tab across two roots, before and after

Rendered by `harness.js` in Chromium through Playwright at `deviceScaleFactor: 2`, at 300 px and 440 px, in the pinned warm-dark sidebar theme and in a VS Code light theme followed. The text is made up, Alice-style.

**Where the reports come from.** Both are the real `MetricsHandler` results for the layout in `MetricsTabMultiRoot.test.ts`: two roots, `alice` and `hatter`, each holding `ch01.md`. Each was dumped by a throwaway test, "before" on `epic/tech-debt-sweep-2-18` before the slice and "after" on `sprint/debt-05-metrics-roots`. Both are drawn by the slice's webview bundle, so a single-root label is unchanged.

```bash
(cd apps/vscode-extension && npx webpack --mode development)
node docs/pr-reviews/evidence/tech-debt-sweep-2-18/slice-5-metrics-roots/harness.js \
  apps/vscode-extension/dist/webview.js <report.json> <outDir> after-
```

| Figures | Before | After |
| --- | --- | --- |
| Chapters | 1 | 2 |
| Words | 11 | 16 |
| Chapter table | `ch01.md` (alice's only) | `ch01.md · alice`, `ch01.md · hatter` |

| Capture | Before | After |
| --- | --- | --- |
| Warm dark, 300 px | `before-metrics-dark-300.png` | `after-metrics-dark-300.png` |
| Warm dark, 440 px | `before-metrics-dark-440.png` | `after-metrics-dark-440.png` |
| Light, 300 px | `before-metrics-light-300.png` | `after-metrics-light-300.png` |
| Light, 440 px | `before-metrics-light-440.png` | `after-metrics-light-440.png` |
