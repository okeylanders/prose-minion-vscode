# Extension Development Host · C · Create a file in a project location

Okey, use a disposable Alice workspace. Check these on the integrated release. Record the build, result and any failure beside the step.

- [ ] Before merging #484, run the [Mac D20 check](https://github.com/okeylanders/prose-minion-vscode/blob/da8c8b16adfd5a4852ef63f6f4ac3e840b381d1b/scripts/workshop-create-files-mac/README.md) on [`da8c8b16a`](https://github.com/okeylanders/prose-minion-vscode/commit/da8c8b16adfd5a4852ef63f6f4ac3e840b381d1b). Use the Terminal block, follow the Finder prompts for the two test notes in the real Trash and share only **D20 result to share**. Cancel on a replacement prompt. Keep the PR open on a failure, missing result or changed implementation.
- [ ] On Windows, confirm a new proposal and an older restored card explain why Create is unavailable. Neither should write a file or create a folder.
- [ ] Ask for a nested character note and a new chapter. Expand the proposed text and folders. Check off suppresses the operation, ask writes only on Create, and the new file joins its catalog.
- [ ] Create a competing file after the card appears, then press Create. Check the competing contents survive. Try an unmatched pattern, duplicate root and linked parent.
- [ ] Use Remove on an unchanged creation. Check the trash and pre-existing folders. Repeat with dirty text, a disk change and another file in a created folder. Preserve all later work. Confirm that a folder left in place because cleanup was unsafe comes with a clear explanation. Repeat after a failed Create.
- [ ] Check that Remove explains the Trash restore location. Drag a trashed file to its project folder. Repeat with OS Restore and reveal the verified item from the card. A new file at the original name must survive.
- [ ] Reopen a saved room and inspect card state, export and retry after a failed creation. No duplicate write or exported body.
- [ ] Use the competing-writer fixture. Replace the file with a populated folder just before Remove. Its child must remain accessible. Repeat with a competing regular file and another arrival. Both survive, with the verified holding folder available for recovery.
- [ ] Open Remove, switch to another room with a proposal in the same position, then return. Confirm that the dialog closed and neither file changed. Repeat with a delayed Create.
- [ ] Make an unsaved change before Remove, then discard that change and reopen the room. Verify that the refusal is clear and Remove becomes available after the host confirms the unchanged file. Simulate a failed pre-removal checkpoint and check that the file remains and the card explains the refusal.
- [ ] Make a disk change after a clean Remove preview and try the action. Confirm refusal. Restore the original bytes in place and reopen the room. A fresh clean check should offer Remove again with a new confirmation.

## Preliminary Linux check

The isolated VS Code 1.148.0 Linux x64 host exercised Create, Open, duplicate requests, the named and rolling room saves, catalog membership and Remove through the system Trash. The replacement-room check also passed with the built webview and simulated host responses. The revised Linux host also passed Restricted Mode, 125 two-worker races and the automated provider checks. APFS and Finder still require the Mac test. Run the integrated steps above on the release build.
