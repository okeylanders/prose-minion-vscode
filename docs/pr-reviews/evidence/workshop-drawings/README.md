# Workshop Drawings evidence (lane D, #45)

## Slice 1: SVG

- `slice-1-{dark,light}-{1240,760}.png`: a persona reply with a drawing (its `<script>` and remote `<image>` removed), and below it a broken block shown as code with the host line. `node slice-1-harness.js <apps/vscode-extension/dist/webview.js> .`
  - Every capture: no sideways scroll; the image 480×200 (its viewBox size); no request left the page; the script did not run; no live `<svg>` in the thread.
- `slice-1-{dark,light}-advanced.png`: Conversation settings → Advanced, with **Drawings in replies**.
- `export.html` and `export-{1240,760}.png`: the HTML export through the production renderer (`export-page.evidence.ts`, run with jest as its header says), opened under its own policy (`img-src data:`) by `export-shot.js`. Its drawings and diagrams load; nothing is blocked or fetched. (Regenerated in slice 2 with diagrams.)

## Slice 2: Mermaid

- `slice-2-{dark,light}-{1240,760}.png`: one reply per writer diagram type (flowchart, sequence, timeline, mind map, quadrant, state, journey), then a pie (refused: not a writer type) and a broken block. `node slice-2-harness.js <apps/vscode-extension/dist/webview.js> .` (1× scale: each capture is the whole, tall thread).
  - Every capture: all seven draw as images; no live `<svg>`; no request left the page; no sideways scroll.
  - It also writes `diagrams-rendered.json`, each diagram as the webview drew it, which the export page uses as the host would.
- `node slice-2-harness.js <bundle> . first`: what one flowchart loads.

| Measure (production build) | Before | After |
|---|---|---|
| webview.js, loaded up front | 2,643,615 B | 2,650,761 B (+7,146) |
| First diagram (a flowchart) | n/a | 707,477 B in 4 chunks |
| All seven writer types | n/a | 1,529,536 B in 12 chunks |
| Added to the package | n/a | 1,658,477 B in 17 chunk files (untrimmed: about 3.4 MB in about 107); 1,710,151 B in 18 before the release review found `classDiagram-v2` slipping the trim (P3-2) |
