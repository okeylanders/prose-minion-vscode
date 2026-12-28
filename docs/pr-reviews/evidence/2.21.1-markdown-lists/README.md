# Bullets, numbers and links in rendered Markdown

Evidence for the 2.21.1 fix of lists with no markers (`.todo/archive/tech-debt/2026-12-28-markdown-lists-have-no-markers.md`).

`harness.js` draws one invented report in the built bundle: bullets, nested bullets, a numbered list past nine, a list in a quotation, and a link. It covers the Assistant's result and a Dictionary entry at 300 and 440px, and a Workshop reply at 760 and 1240px. The themes are Dark Modern, Light Modern, High Contrast and High Contrast Light, plus the pinned warm-dark palette over a light theme. `-before` is the same page with the new rules deleted.

```bash
npm run build
```

```bash
node docs/pr-reviews/evidence/2.21.1-markdown-lists/harness.js apps/vscode-extension/dist/webview.js /tmp/lists
```

`facts.json` holds every run's measurements; the folder keeps ten of the pictures.

| | Before | After |
|---|---|---|
| Bullets and numbers | none | shown on every screen and theme |
| A link | no underline, the text's own color | underlined; contrast 5.03 (Light Modern, sidebar) to 11.99 |
| Room for "10. " (31–33px) | | 67px or more before anything clips it |
| Sideways scroll | none | none |

The Workshop's report and context sheets draw through the same root, and keep their own list inset. They were not captured here.
