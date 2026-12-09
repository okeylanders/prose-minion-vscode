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
