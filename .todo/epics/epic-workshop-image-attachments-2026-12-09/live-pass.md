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
