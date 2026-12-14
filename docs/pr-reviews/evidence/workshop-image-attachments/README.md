# Image Attachments: visual evidence

Captures from the built webview bundle rendered in Chromium as the Workshop
surface at `deviceScaleFactor: 2`, from replayed session snapshots (made-up
*Alice* text; every picture is drawn in the page). The Workshop ships
warm-dark only, so "light" is the design's theme check: the full tab's tokens
swapped for a light set, showing the new rules name no colour of their own.

P15's measurement (slice 2) is in [`p15/`](p15/README.md).

## Slice 3: the composer (ADR 2026-12-09 D3, D4, D9, D10; design frames 1–5, 9, 10)

Harness: [`slice-3-harness.js`](slice-3-harness.js).

| File | What it shows |
|---|---|
| `slice-3-{dark,light}-{1240,760}-staged.png` | The full tab (frame 1): an image pill (thumbnail, "Image", `PNG · 1200×800`) beside a file pill and a Pasted text pill |
| `…-four.png` | Four images, the most a message carries, with a file; two were scaled and say so (frame 3) |
| `…-adding.png` | A dropped image on its way in: the dashed "Adding image…" pill; Send is off until it settles (frame 2) |
| `…-menu.png` | The `+` menu's new second item, **Attach image…** (frame 2) |
| `…-drop.png` | A file held over the composer: dashed edge, "Drop to attach the image to this message" (frame 2) |
| `…-refused-several.png` | Five dropped on a message holding two: counts first, one line, with its × (frame 4) |
| `…-model-before-send.png` | The room's model can't see images: the line says so, offers **Choose a model…**, and Send is off but focusable (frame 5) |
| `…-model-refused.png` | Refused at the send, the model list unknown: the host's words, the draft and pills back (frame 5) |
| `…-later-note.png` | The quiet note when the conversation holds images its model can't see (frame 9) |
| `slice-3-{dark,light}-1240-model-browser.png` | The model browser's **sees images** badge on the model that can, and not on the one that can't (frame 5) |
| `slice-3-{dark,light}-440-narrow.png` | Two images, a file and a refusal in a 440 px column (frame 10) |

The pixel path is the real one (D4: the canvas calls are this harness's to
cover). A 3024×4032 PNG and a 900×600 JPEG, drawn in the page, are dropped on
the composer; the bundle's `browserWorkshopImagePixels` decodes, scales and
re-encodes them, and the harness reads the stage the webview posts:

```
pixel path (dropped 3024×4032 PNG and 900×600 JPEG):
  png  1176×1568 from 3024×4032, 64,842 bytes, 89504e47 (PNG), thumbnail WEBP 2,152 bytes
  jpeg  900×600  (not scaled),   25,045 bytes, ffd8ffe0 (JPEG), thumbnail WEBP 2,640 bytes
```

Measured: at 440 px neither the thread nor the composer scrolls sideways.

To reproduce:

```sh
npm ci && npm run build   # apps/vscode-extension/dist/webview.js
node docs/pr-reviews/evidence/workshop-image-attachments/slice-3-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-image-attachments
```

## Slice 4: the bubble and the viewer (ADR 2026-12-09 D10, D11; design frames 6–8)

Harness: [`slice-4-harness.js`](slice-4-harness.js), which reuses slice 3's
page and answers the viewer's image requests with pictures drawn in the page.

| File | What it shows |
|---|---|
| `slice-4-{dark,light}-{1240,760}-sent.png` | Frame 6: a map above its bubble with the chapter as a chip; three images alone above "Shared 3 attachments" |
| `…-viewer.png` | Frame 7: the viewer on image 2 of 3, fitted to the sheet, with its facts, Previous and Next, Open in editor tab and Close |
| `…-missing.png` | Frame 8: an image whose file is missing keeps its place as a dashed tile |
| `…-missing-viewer.png` | Frame 8: its viewer says what the session knows and where the file would be |
| `…-staged-viewer.png` | The viewer opened from a staged pill's thumbnail: "Message attachment" |

Measured: after Close, focus returns to the thumbnail that opened the viewer
("Show the image that was sent: PNG, 1568 by 1018"), at both widths and in
both themes.

To reproduce:

```sh
npm ci && npm run build
node docs/pr-reviews/evidence/workshop-image-attachments/slice-4-harness.js \
  apps/vscode-extension/dist/webview.js docs/pr-reviews/evidence/workshop-image-attachments
```
