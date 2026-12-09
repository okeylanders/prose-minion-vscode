# Live pass

What Okey checks by hand in the Extension Development Host. The build session adds a line per slice.

From the ADR (slice 0), to check in the Extension Development Host once slices 3 and 4 land:

- [ ] Drag an image from VS Code's own Explorer onto the composer, with and without Shift held. Help says what is found (ADR open point).
- [ ] Paste a screenshot and drop a 9 MB photo: the bytes reach the host as typed arrays, and the tab stays responsive (ADR D3, open point).
- [ ] Paste a range copied from a spreadsheet: it stays a text paste (P6).
- [ ] Attach a phone photo with a location in its metadata: the stored file in `prose-minion/sessions/assets/` has none (P8).
- [ ] A conversation with twenty large images on a vision model: the request goes through, and its size and time are noted for P15.

Slice 1 (the store):

- [ ] After attaching one image, `prose-minion/sessions/assets/` holds exactly two files for it, `<64 hex>.<ext>` and `<64 hex>.thumb.webp`, and the session browser lists the same sessions as before (ADR D5).
- [ ] Attach the same picture to two messages, or in two sessions: one pair of files, not two (content addressing).

Slice 2 (the wire and the gate):

- [ ] Send an image to a model that sees images: the reply speaks to the picture. Switch the room to a text-only model and send another image: refused before anything is sent, in words naming the model, with the draft and the pill kept (ADR D9).
- [ ] With an image already in the conversation, switch to a text-only model and send text: the send goes through, and the model is told an image was attached (D8, I4).
- [ ] Delete an image's file from `prose-minion/sessions/assets/`, then send a text message: the conversation goes on and the model is told the file is missing (P4). Stage an image and delete its file before sending: refused, "Not sent. An image's file is no longer on this machine." (D9).
- [ ] Message an analysis tool directly with an image staged: refused, "Not sent. {Tool} reads text only." (P12).
- [ ] With the model list offline (no network at start), send an image: refused with "the model list didn't load" (unknown means no).

Slice 3 (the composer):

- [ ] **Attach image…** in the `+` menu opens the system picker filtered to images; a picked photo becomes a pill with its thumbnail, "Image" and its format and size, `· scaled` when its long edge was over 1568 (D3, C3, C4).
- [ ] Paste a screenshot: one pill. Paste a range from a spreadsheet: it stays text. Drop three images and a `.md` file at once: three pills and one line, counts first (C12).
- [ ] While a large photo is being added, "Adding image…" shows and Send is off; press Enter the moment it settles: the message carries it (C8; the stage joins the message-attachment reads).
- [ ] Remove a pill before sending: its two files leave `prose-minion/sessions/assets/` when nothing else in the window holds them; send an image, Rewind, then remove the restaged pill: the files stay (P10).
- [ ] With the header on a text-only model and an image staged, the line names the model and Send is off but reachable by Tab; **Choose a model…** opens the header's model browser, where only the image models carry **sees images** (C13–C15).
- [ ] In a window with no folder open, and one with two, Attach image…, a paste and a drop each say "Images are kept in the project's folder…" (P11).
- [ ] Bytes cross as typed arrays both ways (the picker's to the webview, the stage's to the host): a 9 MB photo attaches without the tab stalling (ADR D3's transport check).

Slice 4 (the bubble and the viewer):

- [ ] Send a message with two images and a file: the images draw as thumbnails above the bubble, the file as a chip; images alone read "Shared 2 attachments" (D11, P14).
- [ ] Click a thumbnail: the viewer opens on it, "Image 1 of 2"; the arrow keys step; Escape returns focus to the thumbnail (C21).
- [ ] **Open in editor tab** opens the stored file in VS Code's image preview, which zooms and pans (P3).
- [ ] Delete an image's file from `prose-minion/sessions/assets/` and reopen the session: its thumbnail is a dashed "Image missing" tile, and its viewer says where the file would be (C23, C24).
- [ ] Export the session as Markdown, JSON and HTML, and search it from a persona: each lists the image as "Image: PNG, 1200×800" and never draws it (D12).
- [ ] Ask a persona about the Workshop's images: `help.search` finds "Images on a message".

Before the release (the kickoff's list):

- [ ] Sync a session that holds images to another checkout of the project, `prose-minion/sessions/assets/` included: its thumbnails, its viewer and later sends work there. Without the folder: dashed tiles, the viewer's words, and later sends go through with the model told an image was attached (D5, P4).
- [ ] With lane B's tab sync on, attach and remove images in one tab while another tab holds the same session: no "changed on disk" banner and no reload from an image file arriving or leaving (ADR D5; lane B's watcher passes over `assets/`).
