# Workshop Drawings evidence (lane D, #45)

## Slice 1: SVG

- `slice-1-{dark,light}-{1240,760}.png`: a persona reply with a drawing (its `<script>` and remote `<image>` removed), and below it a broken block shown as code with the host line. `node slice-1-harness.js <apps/vscode-extension/dist/webview.js> .`
  - Every capture: no sideways scroll; the image 480×200 (its viewBox size); no request left the page; the script did not run; no live `<svg>` in the thread.
- `slice-1-{dark,light}-advanced.png`: Conversation settings → Advanced, with **Drawings in replies**.
- `slice-1-export.html` and `slice-1-export-{1240,760}.png`: the HTML export through the production renderer (`export-page.evidence.ts`, run with jest as its header says), opened under its own policy (`img-src data:`) by `slice-1-export-shot.js`. The drawing loads; nothing is blocked or fetched.
