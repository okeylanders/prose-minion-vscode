# Composer pill and Passage Search layout: before and after

Rendered by `harness.js` from a built webview bundle, in Chromium through
Playwright at `deviceScaleFactor: 2`. "Before" is `main` at `be91faf`;
"after" is this branch. The sidebar is in the warm-dark theme at 380 px;
the Workshop has one palette (warm dark). The text is made up, Alice-style.

```bash
(cd apps/vscode-extension && npx webpack --mode development)
node docs/pr-reviews/evidence/composer-pill-and-passage-search-layout/harness.js \
  apps/vscode-extension/dist/webview.js <outDir> after-
```

| Capture | Before | After |
| --- | --- | --- |
| The composer, 900 px: a file pill and a Pasted text pill | `before-pill-composer.png` | `after-pill-composer.png` |
| The composer held to 420 px | `before-pill-composer-narrow.png` | `after-pill-composer-narrow.png` |
| A paste on its way in, and one the host refused | `before-pill-states.png` | `after-pill-states.png` |
| The Insert into message icon button with keyboard focus | | `after-pill-insert-focus.png` |
| Passage Search in the sidebar, 380 px | `before-passage-search.png` | `after-passage-search.png` |
| A running search at 1 of 5 calls: the line centered over a progress bar | (a spinner beside left-aligned text) | `after-passage-search-progress.png` |
| The same search before its first count: the bar only moves | | `after-passage-search-starting.png` |
| A persona's passage-search card in the Workshop at 1 of 5 calls: the same bar | (left-aligned text, no bar) | `after-workshop-card-progress.png` |

In the 420 px captures the send button stands past the composer's edge in
both: the harness narrows the composer with a `max-width`, which the real
tab never does. It is the harness's, not a change.
