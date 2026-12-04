# Extension Development Host live pass

Use a disposable manuscript workspace with two saved Workshop rooms, a configured chapter and a second editor group. The checkboxes are for the release live pass. Scripted checks and screenshots are linked alongside each feature.

## 0. Runway and ADRs

- [ ] Follow the [runway](runway.md) to the amended Branch, tabs, Room Controls and Gesture Playground decisions. Check that the feature behaviors below match the decisions.

## 1. Newlines

- [ ] Type on both sides of the caret and insert a line break with Alt+Enter or ⌥+Enter. Undo once to restore the text. Repeat with a selection. Check the shortcut in the composer hint on your platform.
- [ ] Open the mention list and compare the shortcut with Shift+Enter. Try composing with an IME and confirm the composing keystroke leaves the message unsent. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/01-newline)

## 2. Model picker settings

- [ ] Open the picker at 500 px wide. Select two models with different controls and check that the settings heading names the selected model. Scroll the model list. Verify the controls and Done remain reachable below the list. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/02-picker)

## 3. Pinned room model picks

- [ ] Give two Workshop rooms different model pins. Pick a new model in one. Confirm the notice explains the new cache and the selected model takes its saved Workshop settings, or its defaults if it has none.
- [ ] **P3 confirmation for Okey.** Change Speed & price and Reasoning in the pinned room. Reopen the picker, then inspect another room and the saved Workshop preferences. Confirm the two changes belong only to the original room. Click the already checked model again and verify both settings survive. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/03-pinned)

## 4. Memory settings

- [ ] Open Project memories from the sessions menu. Choose Memory settings and confirm the Memory tab receives focus. Repeat from Manage memories in an existing settings draft and check the draft survives the round trip. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/04-memory)

## 5. Remove all context attachments

- [ ] In a fresh room, pin a context file, attach more files and stage a message attachment above the composer. Confirm Remove all in the Context panel. Check the excerpt, staged attachment and pinned list survive.
- [ ] Start another room, send its first message and check that context can no longer be cleared as a fresh room. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/05-remove-all)

## 6. Branch into a new tab

- [ ] Branch at an older writer turn in a saved room, then in an unsaved one. Check the new tab is labelled as an unsaved branch and the source retains its draft and full history. Save the branch under a new name and reopen each room.
- [ ] Use Branch in new tab instead from Rewind's confirmation. Check identical behavior and that the new room keeps its model pin. The [native evidence](../../../docs/pr-reviews/evidence/conveniences-r3/06-branch) also compares session files before and after the new tab opens.

## 7. Highlights in any configured file

- [ ] Ask for highlights in a configured chapter other than the excerpt. Apply the offer, close the chapter in the editor, then use Show and Clear. Confirm the marked phrases are in that chapter. Repeat with an excerpt-only offer.
- [ ] Move a target out of the configured group before applying. Confirm the notice says nothing was applied and the original proposal cannot mark a different file. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/07-highlights)

## 8. Gesture Playground

- [ ] Generate once with Write the Gesture Dictionary first enabled and once with it off. Check four announced stages with a dictionary and three without. Change the checkbox while looking at a completed menu. Confirm the menu stays put until Regenerate all.
- [ ] With a menu-only result, keyboard-focus the unavailable include option, read its explanation and press Space. Commit a selection, reopen it and add More gestures. Confirm the menu works throughout with an empty dictionary.
- [ ] At 380 px check the two-row footer. With a 640 px-high modal scrolled to its end, scroll up to reach the toggle label. The supplemental 720 px frames show both. The excerpt title follows Workshop's extensionless display. The light host uses Workshop's warm-dark palette. [Fable and implemented states](../../../docs/pr-reviews/evidence/conveniences-r3/08-gestures)
- [x] Six live model calls compared three invented beats in both modes. All six decoded, and the shorter path preserved distinct scene-specific alternatives in this sample. [Paired results](../../../docs/pr-reviews/evidence/conveniences-r3/08-gesture-menu-comparison.md)

## 9. One window for saved-session recall

- [ ] Ask for to-dos in the most recent 200 saved sessions. On a workspace with large sessions, check the reported number scanned and how many were skipped. Repeat the request. Matching documents already in the cache can be returned without another cold read.
- [ ] Ask for the saved-session catalog in a nearly full room. Check that every displayed entry is complete and the response says how many matching sessions were omitted. [Before-and-after cards](../../../docs/pr-reviews/evidence/conveniences-r3/09-recall)

## 10. OpenRouter BYOK help

- [ ] Ask a Workshop persona how to use a Claude account or an OpenAI key, and ask where BYOK is documented. Read **Using your OpenAI or Claude account** and follow the guide. Confirm the section distinguishes a developer API key from a ChatGPT or Claude subscription. [Screenshots](../../../docs/pr-reviews/evidence/conveniences-r3/10-byok)

## 11. Find in chat

- [ ] In a Workshop tab, put focus in the composer, then press Ctrl+F or ⌘F. Search for part of a word, including a differently capitalized or accented spelling. Check the position, current highlight and the other marks. Cycle forward and back across a split reply.
- [ ] In a long room, choose a match a page back, then one more than three pages back. Confirm the first appears in the thread and the second opens the read-only reader. Close the reader, then Find, and check the original control regains focus.
- [ ] Search for a common term in more than 200 matching turns and look for the plus sign on the count. Switch to a regular text editor and use its native Find. The [native Workshop captures](../../../docs/pr-reviews/evidence/conveniences-r3/11-find) exercise both paths.

## 12. A persona searches the open room

- [ ] Ask a persona to find an earlier message in the current room. Open a hit from the results card, including a hit far enough back to open the reader. Check the speaker, timestamp and snippet at narrow sidebar width. Replace the room and confirm an old ref cannot jump into its replacement.
- [ ] Ask for both current and saved sessions and follow the next page. Check that current hits come first. Try the same search with a guest who could not see the original message. In a window without a workspace folder, current-room hits should still work and the combined search should explain that saved history is unavailable.
- [ ] Ask the persona to take you to a message it found. Stay put while its reply arrives, then try again and scroll elsewhere before it arrives. The first reply should take you there once. The second should leave you where you moved, with **Go to message** still available. [Search and navigation captures](../../../docs/pr-reviews/evidence/conveniences-r3/12-room-search)

## 13. The Assistant reads the excerpt’s source

- [ ] In a fresh Extension Development Host, select two lines in a chapter and use the editor’s **Prose Minion → Assistant** command. Check that the excerpt and the inclusive file lines both arrive on the first invocation. Generate context and ask about something in the chapter outside the selection.
- [ ] Choose **×** beside the source. The file association should clear while the excerpt stays available. Use **Paste** with the same chapter lines selected and confirm their source returns. [Assistant source and clear captures](../../../docs/pr-reviews/evidence/conveniences-r3/13-excerpt-source)

- [ ] Paste a selected line into the middle of existing text. A file containing only that line should not become the source for the combined excerpt. Now select the entire excerpt and replace it with the same clipboard text. The matching file should appear. From a source larger than 1 MiB, verify that context generation can proceed with the selected excerpt.

## 14. Scansion opens on the diagnostic and cites file lines

- [ ] Select a passage that begins below line 1 and spans several lines. Run Scansion in the Assistant. Check a citation against the first printed line of a multiline sentence. Run it again from Cadence, moving the editor selection after measuring. The report should still cite the measured passage.
- [ ] Ask a Workshop persona to run Scansion on a whole configured chapter. Check the first and last sentence lines. Repeat with pasted text that has no source. Those rows and revision rows should have no Line column.
- [ ] Watch the reply open with Quick Diagnostic. On a complete report, look for the light-check note if one was warranted, then any measured revisions, then the original **Measured** section. Stop another report midway, including in a revision fence. Its original table should still be last. [Report, stop and line-citation captures](../../../docs/pr-reviews/evidence/conveniences-r3/14-scansion)

## 15. Find the source of a pasted excerpt

- [ ] With the editor selection empty, paste four or more words from a configured chapter. Try the clipboard Paste button and a native paste. A unique match should display its file, inclusive lines and **found**. Clear it with ×. An exact editor selection should keep its original source.
- [ ] Repeat a passage in one or several files. Open **Choose…**, inspect the lines, and try both a place and **None**. With one matching file and another over 1 MiB, that single known place should also be offered for confirmation. Paste again before an older search returns and confirm only the new answer takes effect. [Native paste and chooser captures](../../../docs/pr-reviews/evidence/conveniences-r3/15-find-excerpt)

- [ ] Choose a place that starts below line 1, then run Scansion. Check each Measured sentence’s file line against the chosen place. Move a line break while keeping the same number of breaks, then find and choose that passage again. The source range should remain visible and the report should use sentence numbers alone. Clear the source and repeat the report to check its unlocated form.

## 16. Choose a whole file as the Assistant excerpt

- [ ] Type a short excerpt, then select **Choose file** beside Paste. Browse Chapters or search for a phrase using **Names + content**. Pick a chapter and check its first and final lines in the excerpt and source. Verify Scansion uses the file’s line numbers.
- [ ] Choose a chapter above 100,000 characters and check the explanation. The previous excerpt and its source should still be there. Select **Explore project folders…** and cancel, then try again and choose a text file outside the configured groups but inside the workspace. Check its complete text and source. [Native project picker, system dialog and refusal](../../../docs/pr-reviews/evidence/conveniences-r3/16-choose-file)

- [ ] Choose a 3,600-word file under 100,000 characters. Scansion should suggest selecting one scene before a model request. Repeat with a 1,600-word file and check the original sentence lines in Measured.

### December 4 review follow-up

- [ ] In Workshop, open an excerpt from a file that matches a configured project resource outside the open workspace. Run the Context wizard and verify that the surrounding passage is available. Remove the resource from the project configuration and rerun. The wizard should still have the excerpt. In the Assistant tab, the same outside file should provide no surrounding text. [Workshop help](../../../docs/pr-reviews/evidence/conveniences-r3/13-excerpt-source)
