# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

## Slice 1: SVG

- [ ] Ask a persona for a drawing of a chapter's tension arc: it draws on a light card in the bubble, in the warm-dark tab, scaled to the bubble at a narrow width.
- [ ] Ask for an SVG with a `<script>` or a link to a web image: the picture draws without it, and nothing is fetched (no network request in the webview's developer tools).
- [ ] Ask for a drawing that is broken or huge: the code shows, with "Not drawn: …" under it.
- [ ] A fresh install: **Drawings in replies** is off; the context breakdown shows "Drawings in replies (off)" under Tool-use instructions; asking for a drawing anyway still draws it. Turn it on: the next reply's breakdown shows "Drawings in replies".
- [ ] Export the room as HTML and open the file in a browser: the drawing shows as a picture; a broken one shows as code with its note.

## Slice 2: Mermaid

- [ ] With drawings on, ask for a flowchart of a chapter's beats: "Drawing the diagram…" shows briefly, then the diagram on the light card. Ask for a timeline, a mind map, a sequence and a journey too.
- [ ] Ask for a pie chart or a gantt chart: the code shows with "Not drawn: Prose Minion draws flowcharts and …".
- [ ] Open the webview's developer tools → Network: nothing loads before the first diagram; Mermaid's files load from the extension (no outside request).
- [ ] Export the room as HTML with the tab open: the diagrams show as pictures in the browser.

