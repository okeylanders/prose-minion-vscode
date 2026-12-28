# Changelog

For detailed technical documentation, see [docs/CHANGELOG-DETAILED.md](https://github.com/okeylanders/prose-minion-vscode/blob/main/docs/CHANGELOG-DETAILED.md).

## [2.21.1] - 2026-12-28

### Updating from 2.20.0

- **Update every computer that shares a project before opening its sessions.** Once a session has a reply made in 2.21.1, 2.20.0 can't open it. That is true for everyone, whichever OpenRouter key you use. In a project with pinned context, a session 2.21.1 saves can be refused even before its first reply. 2.20.0 won't tell you that updating is the fix: it says it could not read the session and names an "unknown field", and reports and boards go missing from its lists with a count of files it couldn't read. Nothing is damaged. They open once that computer is updated.
- **Before updating, close VS Code and copy the entire `prose-minion/sessions/` folder**, including any `assets/` folder. To go back to 2.20.0, keep newer work separately and restore that copy with VS Code closed.
- **2.21.0 was not published on its own.** It ships inside 2.21.1, so read the 2.21.0 notes below too: every saved report in one place, two new writing tools, reports that no longer come back empty, costs that say who billed you, and nine more models.
- The Workshop startup tour opens again after this update, with the new pages first.

### Changed

- A saved report opened in the Assistant is now formatted like any other result, with **Copy** and **Save** in its corner. Before, it showed raw Markdown and had neither.
- With automatic saving off, the Assistant says **Automatic saving is off** beside **Saved reports**, with **Open setting** to change it.
- Opening a session that a newer version may have saved now says to update Prose Minion, instead of "Try again". Counts of reports and Lightbox boards that couldn't be read mention the same possibility.
- **Browse all sessions** says how many saved sessions it couldn't list. Before, they were missing without a word.

### Fixed

- A persona can correct a request that Prose Minion turned down later in the same turn too, up to three times, and is told which field was missing. Before, one small slip early on could end the turn at the next one.
- Lists show their bullets and numbers again, and links look like links, in results, saved reports, Dictionary entries, Metrics, Search, Workshop replies and a conversation exported as a web page.
- After a restart, a whole file or selection restored in the Assistant shows its saved reports again, instead of "File unavailable".
- After a restart, a whole file chosen as the excerpt shows its name over the text again, not a line range. Once you edit the text, it's an ordinary excerpt, as before.
- **Save session** keeps the helper's topics when the name it suggested can't be used. Before, a suggested name with a date or too many words lost both.
- A reply's cost table no longer breaks words, and a row in the **Reports** tab shows its whole cost in a narrow tab.
- Messages about a cut-off or refused reply name **Max Tokens** only when that setting is the limit.
- Deleting a report no longer clears the Assistant's warning that the latest report couldn't be saved. The warning stays until a save on that file works.

## [2.21.0] - 2026-12-24

### Shipped inside 2.21.1

- 2.21.0 was not published on its own. For how to update from 2.20.0, see the 2.21.1 notes above.

### Added

- **Every saved report in one place.** In the Workshop, choose **Sessions → Saved reports…** to see every report Prose Minion has saved on your files, from the Assistant, the Workshop and batches. Group them by **File**, **Date** or **Tool**, and show the newest per tool or every version. Search by file or tool name, or for words inside the reports themselves. **Open** reads a report without running the tool again, and **Delete** asks first and never touches your chapter.
- **Two new writing tools.** Restraint & Resonance weighs what a passage could lose so its strongest lines are heard, and Verbs & Vitality reads where each sentence's energy sits. Both name what to keep before suggesting any change. Find them under **Craft & Voice** in the Assistant's Writing Tools and the Workshop's **Tools**.
- **Nine more OpenRouter models.** The writing, Workshop, and Category Search pickers now include Claude Opus 5.6, Claude Sonnet 5.6, Gemini Helium, Hy4.1 Flash, INTELLECT-4, Mistral 5 Flash, Mistral 5 Nano, Muse Glimmer 1.5, and SubQ Savant 1.5. SubQ offers a 4.19M-token context window and requires allowing provisional providers in OpenRouter.

### Changed

- **Costs say who billed you.** If you use your own OpenAI or Anthropic key through OpenRouter, a request on that key used to read "$0.00". Now it shows the provider's charge, such as "$0.04, billed to your OpenAI key". When the provider's charge isn't reported, you see an estimate marked "≈", or "Cost unavailable" when there is nothing to estimate from. A reply that mixes your key and OpenRouter's own capacity shows each part. The same words appear on Workshop replies, saved reports, batches, Proofread and Craft Flags, and Lightbox boards.
- **Max Tokens now means the length of the reply.** Room for thinking is added on top of it, set by the model's Reasoning level.
- Placeholders, Decision Points, Style, Continuity, Gestures and Fresh have corrected descriptions in the Workshop's **Tools** picker and in help. The tools work as before.

### Fixed

- **Reports no longer come back empty because the model used up its limit thinking.** In 2.19 and 2.20, writers on the default settings could get an empty or cut-off report, or a cut-off dictionary entry, and still be billed. Thinking now gets its own room on top of **Max Tokens**, which means the length of the reply. Thinking is billed on top of the reply, so a run can use more tokens than that setting. If a model still spends everything thinking, you're told so and which settings to change.
- Prices shown before a run now count a typical amount of thinking, and say that thinking can cost more than shown.
- **When a model still spends its whole reply thinking, nothing is built on it.** In the Workshop, a tool that wrote no report is no longer followed by a second paid reply about it, and the app's message is no longer passed to the persona as if it had said it. The Dictionary no longer saves such a lookup, and a fast entry says which sections are missing and why.
- When OpenRouter refuses a request for insufficient credits, the message says that room for thinking counts toward what it reserves, and which settings lower it.
- **A Workshop tab you never used leaves nothing behind.** Closing one no longer adds an entry to **Unsaved Sessions**, even in a project with pinned context, and opening a saved session from an untouched tab uses that tab. A tab or closed room from before this update can still count its pinned files: press **New** in the tab, or **Delete** the old entry.
- Decision Points no longer flags plain *said*, *told* or *asked*, or suggests a louder tag in their place.
- Files Workshop creates and saved reports now get your system's normal permissions instead of owner-only. Files made in 2.20.0 keep the permissions they have.

### Upgrade notes

- A session with a reply made in 2.21 requires 2.21 or later, and so can any session 2.21 saves in a project with pinned context. A report saved by 2.21, and a Lightbox board it analyzed, also need 2.21: 2.20.0 leaves them out of its lists, says how many it couldn't read, and doesn't change the files. Update every installation that shares the project.
- A run can use more tokens than **Max Tokens** suggests, because thinking is billed on top. To spend less, lower the model's Reasoning level.
- Replies and reports from before 2.21 keep the cost they were saved with, so older ones on your own key still read "$0.00".
- If you already raised **Max Tokens** to avoid empty reports, you can set it back to the 10,000 default.

## [2.20.0] - 2026-12-15

### Updating from 2.19.0

- **Before updating, close VS Code and copy the entire `prose-minion/sessions/` folder**, including any `assets/` folder. Update every installation that shares sessions: a session saved in 2.20.0 with one of its new cards may not open in 2.19.0. To go back, keep newer work separately and restore the pre-upgrade copy with VS Code closed.
- The Workshop startup tour opens again after this update, with the 2.20.0 pages first.

### Added: saved reports

- **Saved reports.** The Assistant and the Workshop keep a copy of each completed analysis of a file or a verified selection. In the Assistant, select **Saved reports** beside the file name to see them: **Newest per tool** or **All versions**, with **Open** to read a report without running the tool again and **Delete** to remove one. A report is marked current while the file, or the selected lines, still match the text that was analyzed. In a single local project folder, each report is its own file under `prose-minion/reports/files/`, so reports can travel with the project. Reports can quote your manuscript, so check them before sharing the project. Turn off **Reports: Save Automatically** (`proseMinion.reports.saveAutomatically`) to stop new copies; Copy and the Assistant's dated Save work as before.
- **Personas check saved results first.** Ask a host or guest for the latest report on a chapter, or an earlier version, or ask about a previous dictionary entry by word, definition or file. Only the persona you ask sees those records, and checking them costs no lookup or analysis. A dictionary lookup a persona requests now joins the dictionary history, marked **Workshop**.
- **A persona can run an Assistant tool on a project file.** Ask for an analysis such as Fresh on a chapter from your configured files, and the tool reads the whole file if it fits.
- **Run a batch of reports.** Ask a persona to run one or more Assistant tools on a group of files, a chapter or a whole pinned file, such as Fresh on each chapter. The card shows the files, tools, what it skips, where the results are kept and an estimated price. **Run** approves the calls and saves each result, even with automatic saving off. **Stop** keeps the results already saved. The receipt shows results by tool, gaps and reported charges, and the persona that asked hears a short summary with your next message.

### Added: personas create files and start editor passes

- **A persona can propose a new file.** Ask for a character note, a theme document or a chapter. The card shows the group, the path, any new folders and the proposed contents (up to 65,536 characters). **Create** saves the file and opens it beside the conversation; **Decline** leaves the project alone. A file that already holds the name is never replaced. **Remove** moves the file to the Trash after you confirm, while it is still unchanged; folders stay. **Suggested file edits** controls these suggestions too. Create and Remove need VS Code desktop on macOS or Linux with exactly one trusted local project folder; on Windows they are unavailable for now.
- **A persona can ask for Proofread or Craft Flags.** Try "Proofread the file behind this excerpt" or "Check Chapter 7 for gestures and continuity." The card shows the file, the whole file or a pinned selection's lines, the model, the requests and an estimated price. **Run** opens the file beside the Workshop and starts the pass; flags appear in the editor and **Problems**, and you choose what to fix. **Stop** on the card cancels it. Once the pass has started, it finishes even if you close the Workshop; use **Cancel** in VS Code's progress notification to stop it then. Your next message to the persona carries the counts.
- **A persona's project search pages through every match.** A search of your project files returns 20 matches at a time, with the total and how many files matched, and says "at least" when it couldn't read everything.
- **Line numbers on a file read.** When you refer to a line in a to-do, a Problem or a search result, a persona can read the file with its real line numbers. Quotes for edits and highlights still use the text without numbers.
- **Search results choose their sections.** A persona's Word Search returns a summary and counts by file unless it asks for context or clusters; a Category Search returns a summary and examples unless it asks for counts by file. The Category Search card shows the sections the persona will receive.

### Changed

- **Context files are full-width rows.** In **Material → Context**, each file takes its own row with its count, Pin and × at the right. Removing a file moves focus to the next ×, so you can click the same spot or press Enter repeatedly to remove several.
- A whole file chosen as the Assistant's excerpt now covers the text behind its name with a soft scrim (solid in High Contrast), so the file name and **Saved reports** read clearly.
- **Save session** and **Export…** suggest a name and topics after a Tools run, even if you never typed a message. A public report or a persona's take on it counts; private messages with an instrument stay out of what the helper reads.
- A persona may ask for a whole-note rewrite of up to 65,536 characters (64K), of a note up to 64 KiB. A rewrite up to 88,000 characters is accepted, so a persona that slightly overshoots isn't refused. A new file or rewrite that long needs a higher `proseMinion.maxTokens` than the 10,000 default.

### Fixed

- If a Branch's new tab fails to open, the branch keeps its editable starting message or widget. Find it under **Unsaved Sessions** and reopen it; the text goes above anything you've typed.
- When a suggested edit is too long, a warning names which part (the quote, the insertion, the replacement or the rewrite), so **Try again** fixes the right thing. Try again keeps the other edits of the same reply.
- When a reply reaches the response limit in the middle of a suggestion (a new file, a rewrite or any other request), the warning says it was cut off at the response limit and that raising `proseMinion.maxTokens` lets a reply that long finish, instead of saying it couldn't be read. The reply keeps its "Response truncated" note, and the persona is told its request was cut off.
- A quote a persona copied from a file read with escaped characters (such as `&amp;`) now matches the file.
- When protected Markdown blocks an edit or a quote no longer matches, **Copy replacement** lets you paste the proposed text yourself.

### Upgrade notes

- Existing Workshop sessions remain readable. A session saved with a Proofread or Craft Flags card, a batch of reports, a created-file card, a persona's saved-report or dictionary read, Category Search sections, a whole-note rewrite longer than 16,000 characters, an edit dropped for its size, or a request cut off at the response limit requires 2.20.0 or later. Update every installation that opens shared sessions, and back up `prose-minion/sessions/` before downgrading.
- **Create and Remove are unavailable on Windows** until they are verified there, including on cards in saved conversations. **Decline** still works, and you can copy the proposed contents into a file yourself.
- **Saved reports on Remote, WSL and dev containers stay in the window.** With no folder, several folders, a remote or WSL workspace, a linked folder or a drive where a safe save can't be verified, reports are kept for this window only (**Session only**) and are gone when you close it or change folders. Open the real project folder on a local drive to keep them on disk.
- Automatic saved reports are on by default. A report is one small file per analysis under `prose-minion/reports/files/`; add `prose-minion/reports/files/*/.stage-*/` and `prose-minion/reports/files/*/.claim-*/` to your `.gitignore` to keep temporary and recovery folders out of Git.
- A batch, a Proofread or Craft Flags pass, and a persona's Assistant tool each make paid model calls only when you press **Run**.

## [2.19.0] - 2026-12-14

### Updating from 2.17.0

- **Before updating, close VS Code and copy the entire `prose-minion/sessions/` folder**, including any `assets/` folder. Update every installation that shares sessions. Rebuilding the search indexes leaves conversations intact. Saving topics, images or suggested messages can make a session unreadable in 2.17. To go back, preserve newer work separately and restore the pre-upgrade copy with VS Code closed.

- **2.18.0 was not published on its own.** It ships inside 2.19.0, so if you are updating from 2.17.0, read the 2.18.0 notes below too: Cadence and the Scansion Report, personas that measure your prose, session names and summaries, the To-dos and Reactions screen, request warnings with **Try again**, **Find in chat**, and more.
- The Workshop startup tour opens again after this update, with the 2.19.0 pages first, then 2.18.0's.

### Added

- **Images on a Workshop message.** Choose **Attach image…** in the composer's **+** menu, paste an image, or drop image files on the composer. Up to 4 PNG, JPEG, WebP or GIF images ride one message. A model that can see images is sent the picture; the model browser marks those models **sees images**, and a send to a model that can't see them is refused before anything goes out, with your draft and pills kept. A sent message shows its images above the bubble; click one to open it in a viewer, or **Open in editor tab** to zoom. Images are kept in `prose-minion/sessions/assets/`, and PNG, JPEG and WebP images are re-encoded, so no camera details or location go with them. Images need exactly one project folder open in the window.
- **The Workshop and Lightbox tabs follow your VS Code theme.** Light, dark, High Contrast and High Contrast Light all draw in the tabs as in the sidebar, and the coral accent stays. One **Theme** setting sets the sidebar and every tab together; the toggle sits in each tab's header as well as the sidebar's, and an open tab switches at once. Pin Prose Minion's warm-dark palette to keep the look you had.
- **Suggested next messages.** When a persona sees a clear next step, it can suggest your next message as faint text in the empty message box. Press **Tab** to make it your draft, or **Esc** to dismiss it. It is never sent unless you send it. Turn suggestions off under **Conversation settings → Advanced → Next prompt suggestions**.
- **Drawings in replies.** Turn on **Conversation settings → Advanced → Drawings in replies** and a persona can draw when a picture explains better than prose: a flowchart, sequence, state, timeline, mind map, quadrant or journey diagram, or a small SVG sketch. Prose Minion removes anything in a drawing that could run or load. Drawings are off by default; the HTML export draws them too.
- **Ask a persona "What's new?"** A host or guest can answer "What's new in this version?" or "When did Find in chat arrive?" from the release notes that ship with Prose Minion, and names the release it read.
- **A tab follows its session file on disk.** After a `git pull`, a checkout, or a save in another window, a tab with nothing unsaved reloads the session in place and keeps your draft. A tab with unsaved work keeps it as a "(local recovery)" session first, then asks: **Reload** or **Save mine as a copy**. If the file is removed, choose **Save again** or **Close**. A reply in progress, or a persona's search with results you haven't sent, is never interrupted.
- **GPT-6.3 Astra** joins the shared model pickers and Category Search as an opt-in choice.

### Changed

- The theme setting is now **Theme** (`proseMinion.ui.theme`), and it covers the Workshop and Lightbox tabs as well as the sidebar. The tabs follow VS Code by default. The old sidebar setting is not carried over: if you pinned warm-dark, pin it again with the toggle.
- **Conversation settings → Advanced** holds optional sets of persona instructions, **Drawings in replies** and **Next prompt suggestions**. Turning one off frees room in each persona's context; the persona still knows the feature exists and can tell you where to turn it on.
- A persona's search of your saved sessions, and its list of them, now page through every session rather than stopping at the newest 200. Each page ends with the exact call for the next one.
- Older session index files (`*.summary.json` beside your sessions) are rewritten once, in the background, to record which version of the session they describe. If you commit your sessions folder, expect one round of changes to those files.
- **Design touches.** A whole file chosen as the Assistant's excerpt shows its name over the dimmed box. Cadence's file name is a pill, and its three buttons share one row in a wider sidebar. Save session keeps its name and **Save** in view while the middle scrolls. Lists and sheets that are loading show one clear loading line. The startup tour and Conversation settings keep one height from page to page.

### Fixed

- Turning off **About you** while a saved session was opening, or during a Rewind or Branch, now stops your writer profile being sent with later messages.
- The Open conversation pill no longer crowds the context well below it on a narrow rail.

### Upgrade notes

- Existing Workshop sessions remain readable. A session holding an image or a suggested next message requires 2.19.0 or later; one with a summary, a measurement, a reaction list or a request warning requires 2.18.0 or later. Update every installation that opens shared sessions, and before downgrading, back up `prose-minion/sessions/`, including its `assets/` folder.
- If you move or share a session that holds images, bring `prose-minion/sessions/assets/` along with it. An image whose file is missing shows as a dashed tile, and the conversation goes on.
- Images are sent only to models that can see them, and each image adds input tokens. Drawings cost output tokens when they are on.

## [2.18.0] - 2026-12-09

### Added

- **Hear how a passage moves with Cadence.** Open **Metrics → Cadence**, choose **Selection** or **Active File**, and press **Measure** to count syllables and map stress locally, for free. Switch on overlays for sags, consonant pileups, breaths and twin sentences, jump from a sentence to the editor, and correct a word's stress for the whole project. **Listen** shows an estimated price, then asks a model whether the rhythm serves the moment. Cadence checks each claim against the measured sentences. **Cadence model (Listen)** follows the Workshop model until you choose one.
- **A Scansion Report.** **Craft & Voice → Scansion** in Writing Tools, the Workshop Tools picker and the Cadence tab's **Scansion Report** button measure the passage before any model call. The report opens with a **Quick Diagnostic** and ends with a measured table. When Prose Minion knows the passage's file location, it cites each sentence's line. Suggested revisions are measured too.
- **Personas measure your prose.** Ask a host or guest how often you use a word, where your sentences run long, or whether lines end on the same beat. Personas can run prose statistics, style flags, word frequency, word search and cadence on the excerpt, Selected Text, configured groups and files. These measures run locally, with no separate model call.
- **Sessions get a name and a summary.** **Save session** starts with a name built from the excerpt's file, the host persona and the day the room started, such as `alice-ch3.md - Jill - Nov 4, 2026`. In an unnamed room, the helper can suggest a few words for the middle and draft **Topics discussed**. It never replaces what you typed. **Changes performed** lists the session's file edits, to-dos, notes and searches from its own records. Session browser search matches summaries, and personas can see them when they look through past sessions.
- **One screen for to-dos, reactions and bookmarks.** **Sessions → To-dos…** lists every to-do in this conversation and your saved sessions, with **Complete**, **Dismiss**, **Reopen** and **Undo**. **Sessions → Reactions…** lists every message with a reaction, filtered by reaction and by who reacted. Bookmarks, To-dos and Reactions share one screen with a tab for each. Personas can list reacted messages too.
- **See a request that didn't go through.** When a persona's search, suggested edit, memory note, to-do change, link or highlights can't be used, a warning under the reply says what kind of request it was and why. Press **Dismiss** to remove it, or **Try again** on the latest reply to ask the persona to resend the request. For a passage or category search, the helper can suggest a corrected request. The helper sees only the request's shape, and Prose Minion checks its correction before the persona sees it. Turn the helper's part off with **Workshop: Tool Call Repair**.
- **Open a saved session a persona points to.** A persona can link to a session or a message it found in its search results. **Open "Session title" in a new tab · at this message** opens it in a new tab, or brings forward the tab that already has it.
- **Find in chat.** Press **Ctrl+F** (**⌘F** on macOS) in a Workshop tab to find a message anywhere in the open conversation, including earlier turns.
- **Personas search the open room.** Ask a persona to find a message in this conversation, or in this conversation and your saved sessions. Choose a result to go to it, or ask the persona to take you there.
- **A Searched list.** Under **Read in** on the **Material** tab, **Searched** lists the passage, category and session searches personas ran in this conversation. Press a row to go to its card.
- **Choose a whole file as the Assistant's excerpt.** **Choose file** beside **Paste** browses your configured project folders, or any text file in the workspace.
- **A pasted excerpt finds its file.** When pasted text matches a place in your Chapters or Manuscript files, the Assistant adds that file and its lines to the source line. If several places match, **Choose…** lists them. The search runs locally.
- **More Workshop conveniences.** Branch from any room, saved or unsaved, into a new tab, and choose **Branch in new tab instead** in Rewind's and Edit's confirmation. **Remove all** clears a new room's context files. Personas can highlight passages in any configured file, not only the excerpt's. Gesture Playground can skip the Gesture Dictionary for faster alternatives. The composer shows its newline shortcut, and the Memory modal links to Memory settings.
- **Help for using your OpenAI or Claude account.** The bundled help explains how OpenRouter's Bring Your Own Key settings bill OpenAI or Anthropic models to your own account.
- **GLM 5.4** joins the shared model pickers and Category Search as an opt-in choice with a 1M-token context window.
- **MiniMax M4 and Amazon Ergo** join the shared model pickers and Category Search as opt-in choices.
- **GLM 5.4 in Workshop** shows an estimated five-minute cache window after the first reported cache read. The footer explains that the provider's retention period is unpublished.

### Changed

- **Opening a saved session never loses an unsaved room.** An Open from **Sessions**, the session browser or the Bookmarks, To-dos or Reactions tab replaces the room only when there is nothing to lose. Otherwise the session opens in the tab that already has it, or in a new tab. A room that ever has to give way is kept under **Unsaved Sessions** first.
- In a pinned room, picking a model changes that room's pin, not the Workshop model setting. The model picker's speed and reasoning settings sit apart from the model list.
- **Workshop: Helper Drafts** replaces **Workshop › Memory: Helper Drafts** and covers both memory and session sheets. Your existing choice carries over.
- **Passage Search** retries a rate-limited or temporarily unavailable read, names the files a partial search missed and why, and offers **Retry failed reads** for just those parts.
- A **Pasted text** attachment can hold up to 20,000 words or 240,000 characters.
- An applied file edit's card now reads "Applied in the editor. Save the file to keep the change."
- The Workshop Context wizard and the Assistant's **Generate context** can read the file around a selected excerpt when it is in an open workspace folder.
- A persona can list to-dos across all your saved sessions a page at a time, and its session search covers the newest 200 saved sessions.
- The Workshop rail says "to-do" in place of "task", and the Decisions widget is retired.
- The Workshop startup tour opens again after this update, with the 2.18.0 pages first.

### Fixed

- A reply made only of requests that were all dropped no longer claims them. Its line names only what landed, or says "Replied without a message."
- A send the Workshop refuses while a session operation is running now puts your draft back in the composer.
- The Metrics tab counts same-named chapters in different workspace folders separately and names each folder.
- Buttons on the Workshop's search and context-paths cards draw in the accent color with readable labels.
- A board rename or memory save paused in one window can no longer bring back a file another window deleted.

### Upgrade notes

- Existing Workshop sessions remain readable. A session saved with a summary, a persona's measurement, a reaction list, a persona's link to a message or saved session, or a dismissed or retried request warning may require 2.18.0 or later. Update every installation that opens shared sessions. Before downgrading, back up `prose-minion/sessions/`.
- Cadence **Measure** runs locally. **Listen** and the Scansion Report each make one model call. Automatic session name and topic suggestions and request corrections each make a small call on the helper model. **Workshop: Helper Drafts** turns off the automatic suggestions, and **Workshop: Tool Call Repair** turns off the corrections.

## [2.17.0] - 2026-11-30

### Added

- **Work in several Workshop tabs.** Keep chapters and conversations side by side, with their own excerpts, drafts, and replies. Use **+** beside **Workshop** to open another tab. The menu beside it lists recent saved sessions and recoverable closed rooms. Opening a saved session that already has a tab brings it forward. **Branch from here** opens a saved branch in a new tab, so you can keep writing in the original.
- **Pin a model to a Workshop session.** Choose **Pin** next to the model name to keep the model, speed tier, and reasoning level with that room when you save, reopen, rewind, or branch. The model picker remembers **Speed & price** and **Reasoning** choices per model and tool. Where supported, choose Economy, Standard, or Fast and compare their input and output prices.
- **See what a Workshop reply used and cost.** A reply can show the speed tier OpenRouter served, fresh and cached input, and the total OpenRouter billed when it reported every call’s cost. An Economy request can retry at Standard when capacity is unavailable. The reply shows the fallback when it occurs. Gemini 4 Neon’s cache clock shows an estimated three-minute window after a reported cache hit.
- **Mark passages from Workshop.** Ask a persona to highlight passages or review a set it proposes for the writing task at hand. Workshop asks before it draws anything. Choose **Apply highlights** to keep the set. Workshop can offer to restore kept highlights when you reopen a saved conversation. **Show** on a saved reply redraws that set.
- **Discuss a file’s Problems in Workshop.** Ask a host or guest about the marks on the excerpt or a configured project file. A persona can read the live Problems in this VS Code window, including another Workshop session’s highlights and their notes.
- **Workshop message attachments.** Paste 500 or more characters to stage an editable **Pasted text** pill. You can insert it at the cursor or send the attachment on its own. Click a sent attachment in the conversation to read the text that went with that message.
- **Ask a Workshop persona for a Category Search.** Search an excerpt, configured groups, or selected files for words or phrases in a category, such as verbs that convey hesitation. Review the scope and estimated cost before you choose **Run**. Complete results can go straight back to the persona. You choose whether to send partial results or open the full report.
- **React to a specific part of a reply.** Personas can answer in several bubbles, each with its own reaction controls. Copy, Bookmark, Rewind, and Branch still work on the whole reply. Markdown, HTML, and JSON transcript exports include visible reactions.

### Changed

- The Workshop startup tour opens again after this update. Its first six pages cover Workshop tabs, model pinning, what a reply used and cost, editor highlights, a persona’s Category Search, and pasted text with replies in parts.
- **Workshop layout.** The cache clock, **Tokens Processed**, and OpenRouter balance sit below the composer. The token count covers activity across this VS Code window. **Include selected text** sits by the attachment button. Message bubbles show local timestamps and use your preferred name when set.
- **Default models.** Assistant and Conversation Widgets now use Claude Sonnet 5.5, Dictionary uses Claude Haiku 5.5, and Context uses GPT-6.2 Sol. These defaults apply to scopes where you haven’t chosen a model. Lightbox and Craft Flags follow Assistant by default. Sonnet 5.5 and GPT-6.2 Sol always reason, which can affect response time and token use.
- **Craft Flags** now requests reasoning whenever the model supports it. Choose Light, Standard or Deep. A saved Off setting uses Standard. The cost estimate includes the reasoning budget in its calculation.

### Fixed

- **Passage Search** uses the same scope layout as Category Search. A late file or selection response stays with the search that asked for it. Changing the model clears an out-of-date estimate. The sidebar and Workshop card show progress and distinguish stopping from a search that is still running.
- The Workshop startup tour no longer cuts off the top of a screenshot in a short editor pane. Scroll the picture to see the rest.
- A Workshop send stays with the room that started it. If the room changes before the send is accepted, Workshop puts the draft back in the composer.
- If two VS Code windows try to write the same room checkpoint, Workshop preserves the second window’s edits in a separate recovery session when possible.

### Upgrade notes

- Existing Workshop sessions remain readable. Sessions saved with a model pin, tier or billing details, split replies, Category Search, highlights, a File Problems read, or pasted text may require 2.17.0 or later. Update every installation that opens shared sessions. Before downgrading, back up `prose-minion/sessions/`, including rolling checkpoints, and keep a pre-upgrade copy for use with 2.16.0. Reopen newer saves and secondary Workshop rooms with 2.17.0 or later.
- JSON transcript exports now use format version 2. This version applies to exported transcripts. Saved Workshop sessions continue to use schema 2.

## [2.16.0] - 2026-11-25

### Added

- **Find moments across a manuscript with Passage Search.** In **Search → Passage Search**, ask a question like “Where does Jasper adjust his glasses?” Search the active file, a selection, configured context groups, or project paths and patterns. Estimate the calls and cost before running. Results show source-checked quotes with file and line links, labels, and counts. Optionally organize them into an analysis with citations, or copy or save the report.
- **Run a Passage Search from the Workshop.** A persona can propose a search of the room’s excerpt, configured files, or a context group narrowed by patterns. The card shows the scope, model, and estimated cost before you choose **Run**. Complete results can go straight back to the persona. You decide whether to send partial results after a stop or an incomplete search.
- **Close Workshop to-dos with a persona.** Ask a host or guest to mark to-dos **Done** or **Dismissed** in the current conversation or in saved sessions. A receipt shows each change and offers **Undo** while it still applies.
- **Ask a Workshop persona what changed in a draft.** In a trusted Git workspace, personas can list commits for the excerpt’s file or a configured project file. Compare two revisions or a revision and the file as saved on disk. The diff aligns paragraphs and highlights changed words.
- **Set up context paths from your project folders.** In **Settings → Context Resource Paths**, choose **Suggest from my folders**, or work through the patterns with a persona in the Workshop. Review the matches and examples, choose the groups you want, and press **Apply** to write those groups to your user settings.

### Changed

- The Workshop startup tour opens again after this update. Its first five pages cover Passage Search in the sidebar and Workshop, closing to-dos, comparing a draft with Git, and setting up context paths.
- Workshop protects named sessions from overlapping saves. If a window leaves a save unfinished, use **Recover…** on the session’s row in **Sessions**. Available unsaved work is kept in a separate local recovery session.

### Upgrade notes

- Existing Workshop sessions remain readable. A session saved with a persona’s to-do changes, Git lookups, context-path proposal, or Passage Search card or receipt may require 2.16.0 or later. Update all installations that open those sessions if you sync or share them.
- Passage Search makes model requests and uses the Category Search model until you choose a separate Passage Search model. **Organize the results** adds a model call. **Suggest from my folders** uses one helper-model request based on file and folder names.

## [2.15.0] - 2026-11-20

### Added

- **See what fills a persona’s context.** Open **Context** in the Workshop to see how much room the persona’s instructions, project memory, excerpt, attachments, and conversation take up. The panel labels estimates and shows the parts it knows when the provider has yet to report a total.
- **Load earlier turns in long Workshop conversations.** Choose **Show earlier turns** at the top of the thread to load older messages in place, with their usual actions. Opening an older bookmark can load the pages it needs and scroll to the message. A bookmark farther back opens in the read-only reader.
- **Attach a project file with `@`.** Type `@` in the Workshop composer and pick a configured project file. Its attachment pill shows what will go with your next message.
- **More control over Project Memory.** In conversation settings, use **Suggest notes** to choose **Sparingly**, **Readily**, or **Aggressively**. Use **List at the start of each conversation** to choose **Standard**, **Larger**, or **Largest**. New conversations can see titles for more notes, and personas can page through the full catalog.
- **Ask your persona about Prose Minion or a Lexical Gravity lens.** Personas can search the bundled product help for questions about features, commands, and settings. They can also list and read built-in and project lenses to explain how a lens works.
- **Support and community links.** The sidebar’s Settings panel has a **Support** section above the OpenRouter key, with a copyable email address and links to r/proseminion and the Prose Minion website.
- **More OpenRouter models.** Gemini 4 Neon, GPT-6.2 Sol, Sol Pro, Astra, Astra Pro, and Ling 3.2 Flash (free) are available in the shared model pickers and Category Search. Your current model selections stay in place.

### Changed

- Workshop personas get feedback on whether their proposed memory notes and file edits reached you as cards or were dropped. If a proposal was dropped, the persona gets a brief reason it can use on its next reply.
- Opening or refreshing a Workshop conversation with several attached files does less repeated work. Pinned context reads share the same improvement.
- The Workshop startup tour opens again after the update. It begins with the context breakdown, earlier turns and bookmark jumps, `@` file attachments, and the new memory and help features.

### Fixed

- Lexical Gravity can recover from some malformed model replies and keep usable lenses from a batch that also contains invalid ones. The widget tells you when it leaves a lens out.

### Upgrade notes

- Prose Minion 2.15.0 can open existing Workshop sessions. A session saved with new proposal-outcome records or with help or lens lookup results requires 2.15.0 or later. Update all installations that open those sessions if you sync or share them.

## [2.14.1] - 2026-11-17

### Fixed

- **Workshop replies with web research.** Fixed cases where a persona returned a blank reply when it tried to use a Workshop tool as a native tool call. Recognized requests now continue through the existing Workshop tool checks; untranslatable requests are not executed and can trigger a bounded retry.

## [2.14.0] - 2026-11-16

### Added

- **Selected Text on a Workshop message.** Turn on **Include selected text** beside the composer and the editor's selection shows as a **Selected Text** pill, with its file, lines, and word count; it goes with your next message and leaves the excerpt as it was. Or right-click a selection and choose **Prose Minion → Add Selection to Workshop Message**. The toggle starts off and is remembered. A selection over 5,000 words is cut to its first 5,000, and the pill says so before you send.
- **Multi-file reads.** A Workshop persona can read up to ten project files in one look-up, shown as one card that names them.
- **Dictionary history search.** The **Lookup history** popup has a search box that matches each lookup's word, context, and file as you type. **Also search definitions** looks inside the saved entries and shows the matching line under each result. Search asks no model.
- **A collapsible Workshop rail.** Press **Side pane** in the header, or the arrow on the rail, to fold the rail to a strip of icons with its counts. The choice is remembered. In a narrow window the rail starts folded and opens over the conversation.
- **Re-read from file in a new conversation.** When a new conversation keeps a chapter chosen as a file, **Re-read from file** is offered before you start, and choosing **Continue** on a carried chapter re-reads it.
- Three opt-in OpenRouter choices join the model pickers: Gemini 4 Hydrogen, Qwen4 Max, and Hy4 Flash. Existing model selections and defaults are unchanged; these additions have not been qualified for prose quality.

### Changed

- A persona's file reads are fitted to the room left in the model's context window. A long file stops early with a way to ask for the rest, and a read too large for the room is refused with the reason, where a full window could previously fail the turn. Conversations begun before this version keep reading one file per look-up.
- The editor command **Send Selection to Workshop** is renamed **Send to New Workshop Excerpt**. It still replaces the excerpt.
- When a send is refused or rolled back, or Rewind or Branch returns a message to the composer, the returned text no longer replaces what you have typed since. It is placed ahead of it.
- The Workshop's startup tour opens once more and begins with Selected Text, the bigger reads and folding rail, and Dictionary history search.

### Fixed

- Show vs. Tell, Creative Variations, and Lexical Gravity no longer reject a model's reply because it omitted a field that would have been empty. The omitted field is read as empty.

### Security

- Updated the DOMPurify sanitizer to 3.4.18. The advisories it addresses concern modes Prose Minion does not use.

### Upgrade notes

- Older Prose Minion versions cannot open a Workshop session that contains a Selected Text attachment. If you sync or share sessions, update the other installations you use with them. Existing sessions remain readable in this version.
- OpenRouter lists GLM 5.1 as expiring on November 20, 2026 and GLM 4.5 on December 31, 2026. Both remain selectable; if you use one, choose a replacement before then. Saved settings are not rewritten.
- These features were tested by the author before they were merged and have automated and review coverage. Acceptance of the final release package, and live-provider quality checks, remain separate release checks.

## [2.13.0] - 2026-11-12

### Added

- **Suggested file edits.** A Workshop persona can suggest an edit to a text file in your project: a note, a chapter, or the excerpt's document. Each edit is a card under the reply with its changes shown against your text, and **Apply**, **Review in editor…**, and **Decline**. Apply makes one change you can undo; Review opens it in VS Code's Refactor Preview. Nothing changes in a file until you apply a card, and the file is never saved for you.
- **Edit chips on a reply.** When a reply names small fixes or writes out a rewrite, its footer shows a chip for each: one for the fixes, and one for each version of a rewrite. Pressing a chip asks the reply's author for exactly those edits, which arrive as cards, or as one line saying there is nothing to change.
- **Project Memory.** Turn it on in conversation settings, on the **Memory** tab. With **Ask first**, a persona can suggest a memory under its reply and you choose whether to save it; with **Save and tell me**, personas save what's worth keeping and tell you in the thread. Save any message yourself with **Save to memory…**. Memories are Markdown files in `prose-minion/memory/`; later conversations in the project start with each memory's title and summary, and personas open a full note when they need it. Manage them from **Sessions → Memory…**.
- **A drafted memory sheet.** When you save a message to memory, a helper drafts the title, summary, and kind while the sheet is open. Anything you type first is kept, and the note itself is never changed. The helper has its own model setting, which follows Proofread's until you choose one. Turn drafting off with `Workshop › Memory: Helper Drafts`.
- **Pinned context.** A **Pinned context** tab in conversation settings keeps a list of up to 50 files that every new Workshop conversation in the project starts with. Pinned files are marked with a pin in the Context panel. The list is saved in `prose-minion/pinned-context.json`.
- **Bookmarks.** Bookmark any message, name the bookmark, and jump back to it from the rail's **Notes** tab. **Sessions → Bookmarks…** browses every bookmark in the open conversation and your saved sessions, with preview, **Open at bookmark**, and **Remember this**, which saves a bookmarked message as a project memory. Personas can read your bookmarks when you ask them to.
- **Reactions.** React to a persona's reply with an emoji; its author hears of it with your next message. Personas can react to your messages too, at most once a reply. Turn personas' reactions off with `Workshop › Reactions: Personas`.
- **A two-tab rail.** **Material** holds the excerpt, the context, and a **Read in** list of the files a persona read and the tools it ran; **Notes** holds to-dos and bookmarks. A tab gets a badge when something arrives while it is hidden.
- **Model names on replies.** Each reply's header names the model that wrote it, and says so when a different model served the request. A divider marks where the model changed. Exported transcripts show the same.
- Four opt-in OpenRouter choices join the model pickers: Claude Fable 5.2, Gemini 4 Carbon, Muse Ember, and Tencent Hy4. Existing model selections and defaults are unchanged; these additions have not been qualified for prose quality.

### Changed

- A suggested memory that speaks of you near a personal word is now shown as a card for you to decide on, in both Project Memory modes. It was previously left out without notice. It is never saved automatically.
- Personas can make up to 15 look-ups in one turn (was 5), including up to 10 saved-session reads, 5 memory reads, and 2 tool runs.
- **New session** and **New session: full reset** start with your pinned context. **New session: full reset, empty context** starts with none. Opening, branching, or rewinding a saved session leaves its context as it was.
- The Workshop's startup tour opens once more and begins with suggested edits, Project Memory, pinned context, and bookmarks and reactions.

### Removed

- Removed Mercury 2.5, Mercury 3, Hermes 3 70B, and Hermes 3 405B from the curated choices after they were unavailable in the November 11 OpenRouter catalog check. Saved settings are not rewritten.
- The rail's Tools block is retired; the composer's **Tools** button opens the same tools.

### Upgrade notes

- Existing Workshop sessions remain readable. Sessions saved by this version can hold bookmarks, model names, reactions, memory cards, and edit cards, and earlier Prose Minion versions cannot open a session that holds them. Because every new reply records its model, that is most sessions you continue in this version. If you sync sessions between machines, update every machine first.
- Project Memory is off by default. Suggested file edits are on by default, set to ask first; turn them off under **Suggested file edits** in conversation settings.
- Asking for edits, memory suggestions, and memory drafts are model requests and may incur provider charges. Saved memories add to what each conversation sends. Read a suggested edit before you apply it; model output is not a substitute for editorial judgment.
- These features have extensive automated and review coverage and were used live by the author. Wider native VS Code acceptance and live-provider quality checks remain separate release checks.

## [2.12.0] - 2026-11-02

### Added

- **Lightbox** opens a chapter or selection as an interactive board. Explore measured prose, paragraph connections, word patterns, rhythm, and story structure before making an AI request. Optional AI lenses read the chapter for voice, motifs, characters, subtext, craft, plot, and more; the board shows estimated costs before a run.
- Choose individual Lightbox lenses or calls, finish an incomplete run, or re-analyze. Earlier readings stay visible until a usable replacement arrives. Inspect the passages behind counted items, build a Lexical Gravity lens, or bring a reading to the Workshop.
- Lightbox boards save automatically in a single-folder workspace. Browse, name, reopen, or delete saved boards; a reopened snapshot keeps its original text and readings and can be refreshed against current text. In other workspace arrangements boards are available for the session only.
- **Draft Edit** adds editor commands for **Proofread and Flag**, **Proofread and Fix**, and **Craft Flags**. Proofread identifies spelling, punctuation, consistency, and narration issues; Fix offers eligible corrections through VS Code's Refactor Preview by default, as one undoable edit. It does not save the file for you. Judgment calls remain flags.
- Craft Flags offers notes on cliché, shifts in register, repeated gestures, and continuity, with configurable categories. Proofread supports spelling conventions and a personal word list; both passes have separate model and reasoning settings. The confirmation for Craft Flags shows its planned requests and estimated cost.
- Six opt-in OpenRouter choices join the model pickers: GPT-6.1 Terra and Terra Pro, Kimi K3.1 Pro, MiniMax M3.1 Flash, DeepSeek V4.1 Flash 1017, and Mercury 3. Existing model selections and defaults are unchanged; these additions have not been qualified for prose quality.

### Changed

- Lightbox and Craft Flags follow the Workshop model until you choose a model for them. Proofread has its own model setting and default. Changing a Lightbox or Craft Flags model does not change the Workshop model.
- Lightbox brings selected readings into the Workshop as staged material; you decide whether to use them.
- The Workshop's startup tour opens once more and begins with the Lightbox, then Proofread and Craft Flags.

### Removed

- Removed DeepSeek R1, L3.3 Euryale 70B, and Trinity Large Thinking from the curated choices after they were unavailable in the October 27 OpenRouter catalog check. Saved settings are not rewritten.

### Upgrade notes

- Existing Workshop sessions remain readable. Sessions saved with Lightbox tile attachments cannot be opened by earlier Prose Minion versions. If you sync sessions between machines, update every machine before opening sessions saved with these attachments.
- AI readings and Draft Edit make model requests and may incur provider charges. Review estimates and proposed edits; model output is not a substitute for editorial judgment.
- Lightbox and Draft Edit have extensive automated and integration review coverage. Native VS Code acceptance and live-provider quality checks remain separate release checks.

## [2.11.0] - 2026-10-16

### Added

- **Dictionary lookup history.** Use the arrows beside the Dictionary heading to revisit recent lookups, or open the history popup to choose an entry. Restoring brings back the word or phrase, extra context, entry options, source, and full result without generating again or changing your selected model. Moving forward past the newest entry restores your unsaved draft.
- Keep up to **500 lookups**, newest first. In a single-folder workspace, history is saved in `prose-minion/history/dictionary.json` and survives a restart. The popup lets you delete entries or clear the history after confirmation, and tells you when history is available only for the current session.
- Before generating a phrase already in history, Dictionary offers to open the newest matching lookup or look it up again. The offer works with standard, Fast, and right-click lookups; rerunning the entry already on display starts a fresh lookup directly.

### Changed

- Completed Dictionary-tab lookups record the models that actually generated their results. Failed lookups and lookups cancelled before their result is committed are not added to history. Workshop persona lookups stay outside Dictionary history.

### Fixed

- Right-click Dictionary lookups preserve the manuscript source path in the form and saved history, including when you choose to look up a phrase again after seeing its prior results.

## [2.10.1] - 2026-10-14

### Added

- Google Gemini 4 Argon is available as an opt-in model for writing tools, Workshop, Conversation Widgets, and Category Search. Existing model defaults and saved selections are unchanged; prose quality has not been evaluated in this release.

## [2.10.0] - 2026-10-13

### Added

- **Show vs. Tell Playground** in Workshop lets you move a beat along a five-position continuum, compare four groups of alternatives, and keep selected prose or compact directions in a room artifact. You choose what to commit; the widget does not edit your manuscript.
- **Chromatic Palettes** in the Writer's Dictionary adds named color swatches with short definitions and hex values. The switch beside Topic & Related Lexicon remembers your choice; standard and Fast lookups use it, while Workshop persona lookups omit palettes.
- Muse Wonder and Step 5 Preview are available as opt-in choices for writing tools, Workshop, and Category Search. OpenRouter lists their model IDs, prices, and context limits; their prose quality has not been evaluated in Prose Minion. Defaults and saved selections are unchanged.
- Muse Spark and Muse Wonder show an approximate five-minute Workshop cache countdown after a completed request, including the first reply, with a note that Meta does not guarantee the cache window. The timer assumes the prompt was cached; each reply's cached-token count confirms actual reuse.
- The Workshop's startup tour opens once more and begins with Show vs. Tell and Chromatic Palettes.

### Fixed

- Show vs. Tell ignores delayed selection replies after you edit the beat, request a newer selection, reopen the sheet, change rooms, or start generation or commit.
- Dictionary output keeps later sections readable when a generated palette fence is left open, including in Fast Generate.

### Removed

- Retired Qwen3 Coder Plus, Qwen3 Max, Qwen3 Max Thinking, and Qwen3.6 Max Preview from the curated model picker. Qwen3.8 Max (0902) remains available.

## [2.9.0] - 2026-10-08

### Added

- Claude Haiku 5.5 and Mistral Large 4 are available as opt-in text model choices for writing tools, Workshop, and Category Search. Existing model defaults and saved selections are unchanged; prose quality has not been evaluated in this release.
- Export the current Workshop conversation from the Sessions menu as Markdown, JSON, or styled HTML. Exports include the full visible thread, even when older turns have scrolled out of the webview. Files are saved under `prose-minion/exports/` with numbered names so an earlier export is never replaced. Markdown and JSON open beside Workshop; HTML opens in your default browser.
- Workshop personas can look back at other named sessions in the same workspace when you ask about an earlier conversation or past to-dos. They can list sessions, search visible transcript text, read selected turns, and list to-dos. Replies identify the saved session and cite turns where useful. The current room is excluded; private attachment bodies, widget payloads, and hidden tool evidence are not exposed through recall.
- The Workshop's startup tour opens once more and begins with transcript export and saved-session recall.

### Fixed

- Promoting a guest persona's finding to a to-do no longer makes Workshop autosave and named saves fail. The to-do survives reopening the session.
- Markdown transcript exports preserve leading and trailing message whitespace. Exported Markdown and JSON open beside Workshop so the panel stays visible.

### Upgrade notes

- Existing saved sessions remain readable. Sessions containing the new recall activity cannot be opened by earlier Prose Minion versions. If you sync sessions through Git, update every machine before opening rooms saved with recall activity.
- Saved-session recall has extensive automated coverage and a reviewed live-test protocol. Its full Extension Development Host pass on real saved sessions remains open; do not treat a persona's recalled answer as independently verified memory. Review the cited session and turns for consequential decisions.

## [2.8.0] - 2026-10-04

### Added

- Workshop retained conversations request prompt caching for Claude and supported Alibaba/Qwen routes. Other providers keep their native caching behavior. Cache reuse depends on the model, serving provider, matching conversation prefix, and time between requests.
- Choose Claude's five-minute cache duration (the default) or one hour in General settings. Cold cache writes cost more than ordinary input; one-hour writes cost more than five-minute writes. The choice affects subsequent retained requests.
- A clock beside the Workshop composer shows an estimated cache window after the provider reports qualifying cache activity. The response's cached-token badge remains the evidence of actual reuse; the countdown does not guarantee a cache hit.
- Standing context can contain up to 100,000 words, and each message can carry up to seven attachments of up to 10,000 words each. The selected model still needs room for the excerpt, conversation history, and reply.
- The Workshop's startup tour opens once more and begins with prompt caching and the larger context budgets.

### Fixed

- Updating standing context sends only added or changed attachments and explicit removals after successful delivery. Small edits no longer append the whole context list again. Failed turns keep updates pending for retry, including when a tool starts the host conversation.
- Requests that are estimated to exceed a known live model's context window stop before sending. Workshop restores the draft or reports the refused tool request clearly; a completed tool report remains available if its follow-up discussion is refused. Sidebar analysis reports the error without showing it as an analysis result.
- Persona context limits and Gesture Playground source limits follow the shared attachment budgets.

### Upgrade notes

- Existing sessions remain readable. Sessions saved with the new context-delivery bookkeeping cannot be opened by older Prose Minion versions. If you sync sessions through Git, update every machine before opening sessions saved by this release.
- Model-window checks are estimates. Unknown or offline model-window metadata leaves validation to the provider; the attachment intake limit is not a promise that every model can use all of it.
- Automated caching checks pass; live Claude/Qwen cache-hit and duration acceptance remain pending.

## [2.7.0] - 2026-10-02

### Added

- Workshop replies and your own messages have new actions underneath.
  - **Rewind to here** returns the room to a reply, including what every participant remembers, and removes everything after it.
  - **Edit from here** removes one of your messages and everything after it. The message goes back to the composer, or its widget reopens, so you can change it and send it again to the same participant.
  - **Branch from here** leaves the conversation as it is and opens a new saved session that starts at that point. Save the session first; an unsaved room asks you to. If the saved file changed on disk, for example after a Git pull, Branch asks you to reopen it or save the room as a new session first.
- Rewind and Branch keep your excerpt, context, and to-do statuses as they are now.
- **Craft Steering** analysis in both the sidebar and Workshop tools, inspired by Ursula K. Le Guin's *Steering the Craft*. Examines sound, rhythm, sentence handoffs, and narrative control while preserving intentional pauses, repetition, and voice. Includes a structured report with sample revisions, Creative Variations, Bound Creative Variations, a fidelity check, and passage-specific read-aloud practice. Workshop personas can invoke it for an isolated analysis too.
- Dictionary entries can end with **Topic & Related Lexicon**, an optional encyclopedia entry with developed topic explanations, related vocabulary, writing examples, and one or two suggested books per topic. A switch above the lookup buttons follows your selected theme and remembers your choice for standard lookup and Fast Generate. Persona tool calls omit the encyclopedia entry.
- The Workshop's startup tour opens once more and begins with this release's new features: Rewind and Branch, Craft Steering, and Topic & Related Lexicon.

### Fixed

- Branching a branch increments its title suffix (`— branch 2`, `— branch 3`, and so on) instead of adding another `— branch`.
- A host or guest that starts a fresh conversation now gets its date and time context on its first reply, instead of up to an hour later. This covers editing the first message, re-inviting a dismissed guest, and a conversation reset after settings change.

### Upgrade notes

- **Sessions saved by this release can't be opened by earlier versions of Prose Minion.** If you sync Workshop sessions through Git, update Prose Minion on every machine before you open sessions saved by this release. An earlier version refuses such a session and leaves it unchanged.
- In sessions saved by earlier versions, Rewind and Branch work from the point you reopen them. Earlier turns show a disabled action with the reason "Saved before rewind support".
- If you rewind past a widget's message instead of editing that message, the widget doesn't reopen. To use it again, start it from the Widgets browser.

## [2.6.2] - 2026-09-29

### Added

- GPT-6.1 Sol and GPT-6.1 Sol Pro are available as opt-in choices for writing tools and Category Search.

Existing model defaults and saved selections are unchanged. Both interactive routes and their advertised capabilities were checked against OpenRouter; prose quality has not been evaluated in this release.

## [2.6.1] - 2026-09-29

### Added

- Claude Sonnet 5.5 and Solar Mini 4 are available as opt-in choices for writing tools and Category Search.
- GLM 5.3 Prime and Qwen3.8 Max Prime offer faster, higher-priced alternatives to their base models.

Existing model defaults and saved selections are unchanged. Model availability was checked against OpenRouter; prose quality has not been evaluated in this release.

## [2.6.0] - 2026-09-24

### Added

- Workshop response headers show how many prompt tokens OpenRouter reported reading from cache. A reported zero appears as `0 cached`; if the provider does not report cache reads, no cache count appears. Hovering over the count shows the prompt-token total and any reported cache writes.
- Repeated Dictionary saves keep every entry: the first uses `<word>.md`, followed by `<word>-2.md`, `<word>-3.md`, and so on. Existing files are not replaced, including when two saves start together.

### Upgrade notes

- Cache counts observe provider behavior; this release does not enable provider-specific caching or change the Workshop context bar.
- Workshop sessions saved with cache-usage fields may be rejected by older strict readers such as v2.5.0 after a downgrade. Reopen those sessions with v2.6.0 or newer. Existing sessions remain readable by v2.6.0.

## [2.5.0] - 2026-09-23

### Added

- Added GPT-6 Luna, Luna Pro, Sol, and Sol Pro as opt-in choices in every shared model picker and Category Search. GPT-5.6 Luna, Terra, and Sol remain available, and existing defaults are unchanged.
- Added a parameter-count tag to every Model Explorer card. Published counts are shown directly, public-weight estimates use `≈`, routed systems are identified, and proprietary counts remain explicitly undisclosed.
- Added a **By Release Date** Model Explorer view that groups models by month and year, newest first, and orders models within each month by release day.
- Added Aion 3.5 Mini and Aion 3.5 as opt-in storytelling models in the shared model pickers.

### Fixed

- Dictionary lookup failures now show OpenRouter's provider response beneath the readable error message and record the same diagnostic in the Prose Minion output channel.

## [2.4.0] - 2026-09-22

### Added

- Added opt-in Claude Opus 5.5, Grok 4.7, DeepSeek V4.1 Flash, GPT-6 Astra Pro, GLM 5.3 FlashX, and MiMo V2.6 Flash, Pro, and Pro UltraSpeed to the model pickers and Category Search.
- Added the available Hermes 3 70B and 405B choices for writing and Workshop conversations. Hermes 4 405B remains available.

### Changed

- Updated Mercury 2.5 and Qwen3.8 Max to their current OpenRouter IDs. Qwen3.8 Max is now also available for Category Search.
- Replaced unavailable interactive choices for Mistral Large 2512 and Hermes 4 70B with Mistral Large 2407 and Hermes 3 70B. Existing model defaults are unchanged.

## [2.3.0] - 2026-09-10

### Added

- GPT-6 Astra (`openai/gpt-6-astra`) in shared model selectors and Category Search;
  existing defaults are unchanged.
- Refresh changed Workshop context files, with a loading indicator during scans.

### Changed

- Polished Workshop context/excerpt cards and made file-backed attachments
  read-only; text briefs remain editable.
- Increased the writer-profile biography limit to 20,000 characters.

### Fixed

- Manual context refresh now holds the session busy until file reads finish, preventing delayed refresh results from changing another session or racing a new message.

- Keep restored Workshop rooms and recovery notices intact if updating current.json
  fails. Cache retries no longer rewrite named sessions or their timestamps.
- Report successful named saves separately from cache-copy failures. Git reverts
  of named sessions also replace their clean caches, including autosaved turns.
- Clear stale Workshop status messages when opening or starting a session and
  before loading context, so a previous session's refresh result does not linger.
- Opening or revealing saved Workshop sessions no longer writes resume notices or
  activity timestamps into named files. Resume is recorded on the first interaction.
- Automatic context rereads remain pending until author activity or explicit
  Save/Refresh. A verified clean rolling cache can follow incoming Git changes
  without a recovery copy; unsaved author work remains recoverable.
- Show Workshop loading feedback while the initial saved room is being restored,
  including after dismissing the startup notice before context scanning begins.
- Named Workshop sessions take precedence over current.json when loading,
  including returning to a retained tab after Git sync. This supersedes the
  v2.2.3 conflict-selection behavior.
- Reject stale named saves while retaining live work in rolling recovery. Handle
  unrelated corrupt session files and externally deleted named files safely.
- Preserve meaningful displaced local work in a separate recovery session before
  loading its named checkpoint, with a notice showing where to find it. Automatic
  resume notices alone do not create recovery files.
- Serialize context scans with session loads and replay scan state on reveal.

### Upgrade notes

- Older rolling caches may produce one conservative recovery on first load. Once
  a clean cache is established, simply opening a session does not create recovery
  copies or modify its named file.
- Reverting a named session through Git also replaces its clean cache, including
  autosaved author turns. Work not successfully saved to named remains recoverable.
- Existing V1/V2 sessions remain readable. No manual session migration is needed.

## [2.2.4] - 2026-09-03

### Added

- **Muse Spark 1.3**: Added `meta/muse-spark-1.3` to the shared Recommended
  Models and Category Search catalogs. It is available to Assistant,
  Dictionary, Context, Workshop, and Conversation Widget selectors as an
  opt-in 1M-context multimodal model; Muse 1.1, Muse 1.2, existing defaults,
  and saved choices are unchanged.

## [2.2.3] - 2026-09-02

### Added

- **Gemini 3.8 Flash**: Added `google/gemini-3.8-flash` to the shared
  Recommended Models and Category Search catalogs. It is available to
  Assistant, Dictionary, Context, Workshop, and Conversation Widget selectors
  as an opt-in 1M-context model; existing defaults and saved choices are
  unchanged.

### Fixed

- **Cross-machine Workshop checkpoint conflicts**: When a machine-local
  `current.json` and its portable named checkpoint share an identity but carry
  different state, Workshop now preserves both and stops automatic named-file
  autosave. Opening the named session explicitly promotes it, avoiding a
  timestamp guess that could silently overwrite newer work.

## [2.2.2] - 2026-09-01

### Added

- **Current model choices**: Added Claude Fable 5.1 to the shared Recommended
  Models catalog and retained Fable 5 for its distinct editorial voice. Added
  Mercury 2.5 Preview to Recommended Models and Category Search as an opt-in,
  high-throughput choice for Dictionary and other utility work.

### Fixed

- **Portable Workshop excerpts**: File-backed passages can reconnect after a
  project moves to another computer or filesystem location. Recovery still
  enforces workspace containment, rejects traversal and symbolic-link escapes,
  and does not create a false passage revision when the content is unchanged.

### Removed

- Removed the unavailable `arcee-ai/virtuoso-large` model and the deprecated
  dedicated Claude Opus Fast IDs. OpenRouter now exposes supported fast mode
  through a request tier on the corresponding base model instead.

## [2.2.1] - 2026-08-28

### Added

- **Curated model choices**: Added GLM 5.3, GLM 5.3 Flash, DeepSeek V4 Flash
  0731, and Qwen3.8 Flash. The three Flash models are also available for
  Category Search.

### Removed

- Retired OpenRouter model IDs that are no longer served, including the older
  Cogito, Ling, Ring, GPT Chat, and Rocinante entries.

## [2.2.0] - 2026-08-24

### Added

- **Conversation Widgets**: Workshop now includes three interactive writing
  surfaces that let you explore and shape an idea before committing it to the
  room:
  - **Gesture Playground** develops a gesture into a scene-aware lexical and
    embodied field, then lets you keep and commit the directions that land.
  - **Lexical Gravity** applies an editable, passage-scoped interpretive lens
    that remains active until you remove it.
  - **Creative Variations** generates three to five distinct takes under your
    declared invariants, supports side-by-side comparison, and commits only
    your selected direction or prose.
- **Durable widget work**: Committed widgets leave re-openable transcript chips.
  One-shot widgets clone into a new turn instead of rewriting history, while
  standing Lexical Gravity directives can be edited or removed between runs.
- **Widget recovery**: Workshop restores supported older Gesture Playground and
  Lexical Gravity drafts through feature-owned recovery rules, while malformed
  or unknown widget data still fails closed before session hydration.
- **OpenRouter catalog refresh**: Added Muse Spark 1.2 alongside 1.1, Grok 4.6
  alongside 4.5, DeepSeek V4 Pro 0813, GPT-OSS 120B Nitro, and Gemini 3.7
  Flash to the Recommended Models catalog.
- **Category Search choices**: Added Muse Spark 1.2, GPT-OSS 120B Nitro, and
  Gemini 3.7 Flash to the Category Search catalog.

### Changed

- **Workshop architecture hardening**: Split room orchestration, session state,
  presentation workflows, and each widget family into named owners with
  executable architecture boundaries. This keeps the extension host in charge
  of session truth, persistence, and model-facing frames as Workshop grows.
- **Safer widget persistence**: A closed lifecycle registry now requires every
  persisted widget type to own checkpoint recognition, normalization, current
  validation, and semantic integrity checks.
- **Faster Category Search default**: Changed the Category Search default to
  `openai/gpt-oss-120b:nitro`, which selects the model's highest-throughput
  available OpenRouter provider.

### Fixed

- Fresh Workshop host conversations now include their session-start time
  context in the first model request before marking that notice delivered.
- Removing a standing Lexical Gravity directive now leaves a valid terminal
  audit marker, so the saved Workshop session can be reopened after removal.
- Persisted excerpt re-read paths are re-authorized against the current
  workspace or configured-resource catalog before disk access. Forged catalog
  claims, traversal, non-file URIs, and symbolic-link paths fail closed.
- Rejected structured widget responses can be recovered without discarding the
  healthy Workshop session, and an unavailable AI provider no longer causes
  otherwise valid session state to be lost.

### Security

- Updated DOMPurify to a patched release used by the shipped Markdown-rendering
  boundary.
- Updated vulnerable transitive packages used by release publication, linting,
  testing, and bundling. Full and production-only npm audits report zero known
  vulnerabilities after the non-breaking remediation.

### Compatibility

- No manual migration or editor-content changes are required. Released
  pre-widget Workshop session files upgrade automatically from schema v1 to
  v2 when opened; new checkpoints write v2 only.
- Supported development widget checkpoints are normalized at the Workshop
  hydration boundary. Malformed local beta widget state still fails closed and
  is not silently repaired by the public v1-to-v2 migration.
- Existing saved model selections remain unchanged; the new Category Search
  default applies only when no selection has been stored.

## [2.1.1] - 2026-08-03

### Added

- **Curated model catalog refresh**: Added Meta Muse Spark 1.1 and Qwen3.8 Max
  to the Recommended Models list, with 1M-context options for manuscript-scale
  critique and mixed-media editorial work.
- **Category Search option**: Added Meta Muse Spark 1.1 to the curated Category
  Search model options. Existing model defaults remain unchanged.

## [2.1.0] - 2026-07-28

### Added

- **Workshop · beta**: Added a full editor-tab writers' room for sustained
  manuscript work. Start from an excerpt or an open conversation, choose Jill
  or one of eleven specialist hosts, invite persona guests, and keep the work
  in one persistent thread.
- **Persona-hosted conversations**: Added retained multi-turn host and guest
  conversations, participant switching, truthful bounded room catch-up, and
  distinct private instrument follow-ups.
- **Writing tools in the room**: All 14 Workshop tools can run as isolated
  sidecars. Their verbatim reports remain visible, feed the host as evidence,
  and can be addressed directly without making the tool impersonate a persona.
- **Bounded agent capabilities**: Workshop personas can request Writer's
  Dictionary lookups, focused analyses, allowlisted project-resource search
  and reads, and optional live web research through typed, budgeted host
  boundaries.
- **Excerpt and context workflow**: Added passage/open-session intake, excerpt
  provenance and revision continuity, multiple standing context attachments,
  one-shot message attachments, project browsing, a Context wizard, and
  retained-context visibility.
- **Conversation controls**: Added Analyze/Balanced/Converse interaction modes,
  Subtle/Full/Amplified expression, Reserved/Attuned/Reflective relational
  depth, and an optional writer-authored profile.
- **Actionable findings**: Tool and persona findings can become attributable,
  persistent Workshop tasks visible to the room.
- **Durable sessions**: Added atomic workspace autosave, named checkpoints,
  session search/browse/rename/duplicate/reveal/delete actions, degraded
  recovery, and seamless restoration of retained conversation histories after
  restart.
- **Workshop beta tour**: Added a versioned, illustrated startup guide,
  configuration walkthrough, categorized tool and widget-preview sheets, and
  release-candidate visual polish.
- **Model catalog additions**: Added Claude Opus 5, Claude Opus 5 Fast,
  Kimi K3, Gemini 3.6 Flash, and Fugu Ultra without changing existing defaults.

### Changed

- **Shared agent runtime**: Consolidated Workshop and existing assistant routes
  onto the same cancellation-aware agent-run engine, resource catalog policy,
  capability gate, and usage accounting.
- **Host-side session truth**: Workshop state, participant ownership, delivery
  offsets, persistence, and active-run guards live in the extension host;
  React renders typed snapshots rather than owning the aggregate.
- **Markdown and resource safety**: Model/workspace Markdown is sanitized,
  resource paths remain allowlisted and contained, and prompt/session/resource
  budgets fail closed.

### Fixed

- Restored Workshop editor tabs now activate without first opening the Prose
  Minion sidebar.
- Persisted Workshop JSON is limited to 25 MiB and 100 nesting levels on both
  read and write, preventing hostile workspace files from exhausting the
  extension host or creating checkpoints that cannot be restored.
- Hardened stale-run handling, cancellation, excerpt replacement, participant
  delivery, session rollback, focus return, notice privacy, and citation
  persistence across the incremental Workshop review series.

### Technical Details

- Epic integration PR: [#95](https://github.com/okeylanders/prose-minion-vscode/pull/95).
- Developed and reviewed incrementally through Workshop PRs #66–#94.
- Final epic validation: 139 Jest suites / 1,518 tests, all three TypeScript
  projects, lint, production bundles, bundle sentinels, and GitHub Actions.
- Workshop remains explicitly labeled beta. Web research is opt-in and
  disabled by default.

## [2.0.3] - 2026-07-13

### Added

- **OpenRouter Catalog Refresh**: Added the GPT-5.6 base tiers (`Luna`, `Terra`, and `Sol`), Grok 4.5, Aion 3.0, and Aion 3.0 Mini to the curated Recommended catalog. The GPT-5.6 `-pro` variants are intentionally excluded because they are the same underlying models with a forced reasoning mode.

### Removed

- **Expiring OpenRouter ID**: Removed `openai/gpt-5.2-chat` from the Recommended and Category Search catalogs before its announced August 10, 2026 expiration.

### Technical Details

- Re-verified every retained curated ID against OpenRouter's live `/models` catalog; no other stale IDs were found.
- Kept all scoped defaults unchanged and synchronized the Category Search manifest enum with `CATEGORY_MODELS`.

## [2.0.2] - 2026-07-02

### Added

- **Claude Fable 5**: Added `anthropic/claude-fable-5` to the curated OpenRouter model catalog for long-context prose analysis, manuscript-scale critique, and revision planning.

### Changed

- **Marketplace README Refresh**: Rebuilt the Marketplace README around the current four-tool experience, updated screenshots, and pointed package homepage metadata to `https://proseminion.app`.
- **VSIX Package Cleanup**: Excluded the README banner asset from the packaged extension because it is Marketplace documentation media, not runtime UI.

### Fixed

- **Catalog Preflight**: Verified Claude Fable 5 against its OpenRouter model page after the aggregate `/models` response did not include the new slug.

## [2.0.1] - 2026-06-30

### Added

- **Claude Sonnet 5 Default**: Added `anthropic/claude-sonnet-5` to the curated OpenRouter model catalog and promoted it to the default Assistant and Category Search model.

### Fixed

- **API Key Warning Cleanup**: Transient "no API key" warnings now clear correctly after a key is saved instead of lingering in the webview.
- **AI Service Refresh**: Assistant, Context, and Dictionary services now refresh when the OpenRouter secret changes, so newly saved or changed keys take effect without a reload.

### Changed

- **Model Catalog Audit**: Re-checked the curated model list against OpenRouter's live `/models` endpoint and removed stale `anthropic/claude-opus-4.6-fast`.
- **Release Cleanup**: Tidied completed v2 planning docs, archived shipped work, and expanded regression coverage around warnings, streaming cancellation, source resolution, and tool-domain hooks.

## [2.0.0] - 2026-06-26

### Added

- **Model Browser**: Model selectors now open a searchable browser with provider and family pivots, full descriptions, live OpenRouter metadata, pricing, release dates, and context windows.
- **OpenRouter Account Balance**: Added a header widget that shows remaining OpenRouter credits and refreshes after AI requests.
- **Debug Output Shortcut**: Added a title-bar bug icon that opens the Prose Minion Output channel for faster troubleshooting.
- **Streaming Progress Stats**: AI streaming headers now show chunk count, elapsed time, first-chunk latency, and average chunks per second.
- **Model Catalog Refresh**: Added GLM 5.2 and Qwen3.7 Plus, updated Category Search to Mistral Large 2512, and removed stale/deprioritized recommendations.

### Changed

- **Sidebar Refresh**: Prose Minion now follows the active VS Code theme by default while keeping the warm-dark palette as an option.
- **Monorepo Ports-and-Adapters Architecture**: Moved the host-agnostic core into `packages/core` and kept VS Code-specific behavior in `apps/vscode-extension`.
- **Composition Root Consolidation**: Centralized service construction in the VS Code extension shell and tightened core/app boundaries.
- **All Tools Modal Copy**: Updated writing-tool descriptions to better match actual prompt behavior.
- **Marketplace Documentation**: Reworked README links for the monorepo package root and replaced the sister-extension callout with FrameMinion.

### Technical Details

- React 18 webview runtime with refreshed presentation components.
- Category Search setting enum synced with `CATEGORY_MODELS`.
- Package contents verified from the app workspace VSIX root.
- Validation run during release prep: typecheck, Jest, production build, lint, and VSIX packaging.

---

## [1.10.4] - 2026-05-29

### Added

- **OpenRouter Same-Day Model Audit**: Added newly available prose-relevant OpenRouter models: Claude Opus 4.8, Claude Opus 4.8 Fast, Qwen3.7 Max, Step 3.7 Flash, Mistral Medium 3.5, OpenAI GPT Chat Latest, inclusionAI Ling 2.6 Flash, Ling 2.6 1T, and Ring 2.6 1T.
- **Category Search Options**: Added Claude Opus 4.8/4.8 Fast, Qwen3.7 Max, Step 3.7 Flash, Mistral Medium 3.5, GPT Chat Latest, and inclusionAI Ling/Ring options to the Category Search model enum.

### Technical Details

- Verified the curated model catalog against OpenRouter's live `/models` endpoint on May 29, 2026.
- Confirmed all retained curated model IDs are still present in OpenRouter.
- Updated package metadata for v1.10.4.

---

## [1.10.3] - 2026-05-20

### Added

- **OpenRouter Catalog Refresh**: Curated assistant/dictionary/context catalog expanded with verified models including Claude Opus 4.6/4.7 Fast, GPT-5.5 Pro, Gemini 3.5 Flash, GLM 5/5.1, GLM 4.7 Flash, DeepSeek V3.2 (stable + Speciale), Mistral Large 2512, Mistral Medium 3.1, Qwen3 Max Thinking, Qwen3.6 Max Preview, Kimi K2.5, Hermes 4 70B, TheDrummer Cydonia 24B / Skyfall 36B, Arcee Maestro Reasoning / Trinity Large Thinking, and Grok 4.20 / 4.20 Multi-Agent / 4.3.
- **Codex Family Update**: Added GPT-5.1 Codex Max, GPT-5.2 Codex, and GPT-5.3 Codex alongside the existing GPT-5.1 Codex.
- **Category Search Options**: Added Claude Opus 4.7 Fast, GPT-5.5 Pro, Gemini 3.5 Flash, GLM 4.7 Flash, and GLM 5.1 to the Category Search model list.

### Removed

- **Stale OpenRouter IDs**: Removed `anthropic/claude-3.7-sonnet`, `x-ai/grok-4`, `x-ai/grok-4-fast`, `x-ai/grok-4.1-fast`, and `x-ai/grok-code-fast-1` because they are no longer returned by the OpenRouter API.

### Technical Details

- Verified all new and retained model IDs against the live OpenRouter `/models` endpoint.
- `proseMinion.categoryModel` enum in `package.json` re-synced with `CATEGORY_MODELS`.
- Updated package metadata for v1.10.3.

---

## [1.10.2] - 2026-04-29

### Added

- **OpenRouter Model Refresh**: Added recent OpenRouter models to the curated assistant/dictionary/context list, including Claude Opus 4.7, GPT-5.5, DeepSeek V4 Pro/Flash, Qwen 3.6 Plus/Flash, Kimi K2.6, Gemini 3.1 Flash Lite, GPT-5.4 Mini/Nano, Mistral Small 4, and Aion 2.0.
- **Aion 2.0 Storytelling Option**: Added `aion-labs/aion-2.0` as an experimental storytelling-focused model worth trying for narrative tension, character context, and rewrite exploration.
- **Category Search Options**: Added lower-cost category search choices including GPT-5.4 Mini/Nano, Gemini 3.1 Flash Lite, DeepSeek V4 Flash, Qwen 3.6 Flash, and Mistral Small 4.

### Fixed

- **Dictionary Default Alignment**: Aligned the webview model settings default with `package.json` so dictionary defaults consistently resolve to `anthropic/claude-haiku-4.5`.

### Removed

- **Unavailable OpenRouter IDs**: Removed `mistralai/magistral-medium-2506` and `thedrummer/anubis-70b-v1.1` from the curated model list because they are no longer returned by OpenRouter.

### Technical Details

- Verified all curated model IDs against the current OpenRouter model API.
- Added focused coverage for word-frequency and text-trimming utilities.
- Cleared high/critical npm audit findings with a non-breaking lockfile dependency refresh; remaining advisories are low-severity test-environment transitive dependencies.
- Updated package metadata for v1.10.2.

---

## [1.10.1] - 2026-03-10

### Fixed

- **Fast Dictionary Special Focus Duplication**: Batch fan-out dictionary generation now keeps the `Special Focus` section confined to its dedicated block instead of repeating it across multiple sections when context is provided.

### Changed

- **Fast Dictionary Assembly Guardrails**: Added defensive cleanup so stray `Special Focus` output from non-focus blocks is removed before the final dictionary entry is assembled.

### Technical Details

- PR: [#57](https://github.com/okeylanders/prose-minion-vscode/pull/57)
- Tightened fast dictionary block prompting and added regression coverage for duplicate-section prevention

---

## [1.10.0] - 2026-03-09

### Added

- **Dictionary Special Focus**: Dictionary lookups now add a dedicated Special Focus section when context or author notes are supplied, making the output respond directly to the writer's immediate use case.

### Changed

- **Fast Dictionary Prompt Set**: Added a Special Focus block and shifted the AI Advisory Notes block to keep the parallel dictionary output aligned with the richer contextual response.

### Technical Details

- PR: [#56](https://github.com/okeylanders/prose-minion-vscode/pull/56)
- Updated dictionary prompts, examples, service wiring, and test coverage for context-aware dictionary output

---

## [1.9.0] - 2026-03-05

### Added

- **Placeholders Focus Tool**: New assistant focus for finding and revising placeholder words, vague gestures, and generic descriptive stand-ins in prose

### Changed

- **Gestures Focus Tool**: Reframed the guidance toward choreographic events and scene-level physical action choices
- **Model Catalog and Defaults**: Refreshed model ordering, Gemini category mapping, and scoped default model selections
- **Release Workflows**: Added Codex prompt workflows for PR approval and VSCE release steps

### Technical Details

- PR: [#55](https://github.com/okeylanders/prose-minion-vscode/pull/55)
- Updated writing tools prompt assets, model settings hooks/tests, and analysis message wiring

---

## [1.8.0] - 2026-02-11

### Added

- **Decision Points Tool**: Analyzes character decision moments, stakes, and consequences in scenes
- **Show & Tell Tool**: Evaluates the balance of showing vs telling in prose passages
- **Gestures Focus Tool**: Analyzes body language variations for show-centric writing
- **Choreography Tool**: Scene-wide movement pattern analysis for spatial storytelling
- **Stock & Signature Tool**: Cognitive economy analysis distinguishing stock descriptions from distinctive ones
- **Opus 4.6 Model**: Added Claude Opus 4.6 to available models

### Fixed

- **Streaming Cancellation**: Cancelling a streaming analysis now preserves already-received content instead of wiping it

### Changed

- **Analysis UI**: Writing tools grid reorganized to 2x4 layout (4 columns full width) for expanded toolset

### Technical Details

- PR: [#54](https://github.com/okeylanders/prose-minion-vscode/pull/54)
- Added behavioral tests for streaming cancellation and useStreaming hook

---

## [1.7.0] - 2025-12-30

### Added

- **🤖 Z.AI GLM 4.7 Model**: New Chinese-developed LLM available in all model dropdowns
  - Added to both Category Models and Recommended Models
  - Competitive reasoning and language capabilities

### Changed

- **🔄 Default Fallback Model**: Changed from `z-ai/glm-4.6` to `anthropic/claude-sonnet-4.5`
  - More reliable default when no model is explicitly selected
  - Applies to all model scopes (assistant, dictionary, context)

### Removed

- **🗑️ Legacy Model Setting**: Removed deprecated `proseMinion.model` setting
  - Scoped settings (`assistantModel`, `dictionaryModel`, `contextModel`) are the standard approach
  - Simplifies configuration and reduces confusion

### Technical Details

- PR: [#53](https://github.com/okeylanders/prose-minion-vscode/pull/53)

---

## [1.6.1] - 2025-12-18

### Added

- **🤖 Gemini 3 Flash Preview Model**: New high-speed thinking model for agentic workflows
  - Near Pro-level reasoning at lower latency
  - Available in all model dropdowns

- **📚 New Craft Guides**: Added 3 new creative writing guides
  - Deep POV guide for immersive narration
  - Indirect dialogue techniques
  - Subtext and implication patterns

### Fixed

- **📂 Documentation Path References**: Fixed stale `.todo/architecture-debt/` → `.todo/tech-debt/`
- **📖 Domain Hooks Documentation**: Updated list from 8 to 14 hooks

### Technical Details

- Documentation cleanup: central-agent-setup.md reduced by 58% (1,653 → 694 lines)
- PR: [#52](https://github.com/okeylanders/prose-minion-vscode/pull/52)

---

## [1.6.0] - 2025-12-16

### Added

- **🔤 N-gram Mode for Category Search**: Search for 2-word (bigrams) or 3-word (trigrams) phrases
  - Tab-based mode selector: Words / Bigrams / Trigrams
  - Min occurrences filter (1-5) to reduce noise from rare phrases
  - Useful for finding full names, compound concepts, or multi-word expressions
  - Warning message about increased token usage for phrase-based searches

- **⏹️ Category Search Cancellation**: Cancel long-running searches with partial results
  - Red "✕ Cancel" button during search
  - Preserves matches found before cancellation
  - Warning message indicates how many batches completed

### Enhanced

- **🧹 Punctuation Stripping**: N-grams now strip punctuation for cleaner phrase matching
  - Preserves apostrophes for contractions (e.g., "don't", "it's")
  - Prevents artifacts like "cold," or "night." in results

### Technical Details

- New types: `NGramMode`, `MinOccurrences` with const arrays for UI iteration
- New message type: `CANCEL_CATEGORY_SEARCH_REQUEST`
- AbortController pattern for graceful cancellation
- Mode-aware batch sizing: 400 words, 200 bigrams, 150 trigrams
- System prompt updated with bigram/trigram examples
- PR: [#51](https://github.com/okeylanders/prose-minion-vscode/pull/51)

---

## [1.5.0] - 2025-12-11

### Added

- **✍️ Writing Tools Assistant**: Six specialized writing analysis tools
  - **Cliche Analysis**: Detects dead metaphors, stock phrases, and overused expressions
  - **Continuity Check**: Finds scene choreography issues and timeline inconsistencies
  - **Style Consistency**: Identifies tense shifts, POV breaks, and register drift
  - **Editor (Grammar)**: Copyediting for grammar, spelling, and punctuation
  - **Fresh Check**: Engagement analysis for character depth, pacing, and stakes
  - **Repetition Analysis**: Detects echo words, recycled metaphors, and structural redundancy

- **📖 Narrative Sequence Context**: Context Assistant now outputs structured sequence info
  - Previous scene summary with tension level and function
  - Excerpt's structural role in the narrative
  - Following scene preview (when available)
  - Position in story arc

### Enhanced

- **🔄 Streaming Improvements**: Cancel preserves partial content instead of clearing
- **📋 Ctrl+V Source Detection**: Native paste now detects source file from clipboard
- **🔒 Security Hardening**: Context assistant validates resource paths
- **🧪 Test Coverage**: Added WritingToolsAssistant tests (11 new tests)

### Fixed

- Type safety improvements (removed `any` assertions in orchestration layer)
- Missing message types added to union exports
- React ref cleanup for memory leak prevention
- Logging consistency (console.warn → outputChannel)

### Technical Details

- New `ANALYZE_WRITING_TOOLS` message type with `WritingToolsFocus` discriminant
- FILE_PREFIX_MAP for Open/Closed Principle compliance
- Strategy pattern in useSelection for message handling
- PR: [#50](https://github.com/okeylanders/prose-minion-vscode/pull/50)

---

## [1.4.0] - 2025-12-06

### Added

- **🌊 Streaming Responses**: AI responses now stream in real-time
  - Watch dialogue analysis, prose analysis, context generation, and dictionary lookups as they generate
  - Live token count display during streaming
  - Progressive rendering for faster perceived performance

- **⏹️ Request Cancellation**: Stop AI operations mid-stream
  - Cancel button appears during all streaming operations
  - Graceful abort with "(Cancelled)" message instead of errors
  - Immediate token savings when you cancel early

- **🔄 Race Condition Protection**: Prevents wasted API tokens
  - Starting a new request automatically cancels any in-progress request
  - Backend receives cancel signal to stop generating immediately
  - No orphaned requests burning tokens in the background

### Enhanced

- **Context Preview UX**: Toggle button with flash animation for context visibility
- **AbortError Handling**: User-friendly cancellation messages across all services
- **HTTP Cleanup**: Stream connections closed immediately on abort
- **Debug Logging**: SSE parsing issues logged to Output Channel

### Technical Details

- New message types: `STREAM_STARTED`, `STREAM_CHUNK`, `STREAM_COMPLETE`, `CANCEL_*_REQUEST`
- AbortSignal threads through entire stack (UI → handlers → services → OpenRouter)
- Shared `useStreaming` hook for consistent streaming state management
- PR: [#49](https://github.com/okeylanders/prose-minion-vscode/pull/49)

---

## [1.3.3] - 2025-12-04

### Enhanced

- **⚡ React.memo Performance**: All tab components wrapped in React.memo
  - `AnalysisTab`, `SearchTab`, `MetricsTab`, `UtilitiesTab`, `SettingsOverlay` memoized
  - Prevents unnecessary re-renders when parent state changes
  - displayName added for React DevTools debugging
  - PR: [#47](https://github.com/okeylanders/prose-minion-vscode/pull/47)

---

## [1.3.2] - 2025-12-04

### Added

- **🛡️ Error Boundaries**: Graceful error handling prevents UI crashes
  - `ErrorBoundary` component catches React rendering errors
  - `TabErrorFallback` provides friendly error UI with retry/reload buttons
  - All 5 tabs wrapped in isolated error boundaries (one crash doesn't affect others)
  - MarkdownRenderer wrapped in 7 panel components for parsing error fallback
  - Errors logged to Output Channel via `WEBVIEW_ERROR` telemetry

### Enhanced

- **🏗️ Architecture Health Pass (Sub-Epic 4, Sprint 01)**
  - Error boundary pattern with refs for programmatic reset
  - Unified error logging through UIHandler
  - VSCode-themed fallback UI with retry functionality

### Technical Details

- Components created: `ErrorBoundary.tsx`, `TabErrorFallback.tsx`
- Files modified: App.tsx, UIHandler.ts, 7 panel components
- PR: [#46](https://github.com/okeylanders/prose-minion-vscode/pull/46)

---

## [1.3.1] - 2025-11-29

### Fixed

- **Dictionary Save**: Fast Dictionary results now save correctly to dictionary-entries folder
  - Previously only standard Dictionary Lookup results were saved
  - Fast Generate results now follow the same save path

---

## [1.3.0] - 2025-11-27

### Added

- **📝 Phrase Lookup**: Dictionary now supports multi-word phrases up to 6 words
  - Look up idioms, expressions, and contextual phrases
  - Improved dictionary UX with auto-scroll to results
  - Cleaner "More to explore" display format

- **🤖 New AI Models**:
  - Claude Opus 4.5 - Anthropic's frontier reasoning model for complex tasks
  - Cogito v2.1 671B - One of the strongest open models globally

- **📝 Experiment with Larger Passages**: Assistant tab now allows up to 2000 words before warning
  - Try analyzing whole chapter scenes for larger revision suggestions

### Enhanced

- **🏗️ Architecture Health Pass**: Major internal refactoring (2 sub-epics, 8 sprints)
  - Result Formatter decomposition: 769 lines → 8 focused files
  - Shared types & semantic import aliases (zero relative imports)
  - Prop drilling elimination + comprehensive type safety
  - Domain-oriented component directory structure
  - Shared components: ScopeBox, LoadingIndicator, WordCounter, TabBar
  - StatusEmitter unification with ticker message support

### Fixed

- Context assistant max turns recovery and catalog prioritization
- Dictionary auto-run race condition (multiple root causes addressed)
- SearchTab and MetricsTab UI spacing improvements
- SearchHandler ticker forwarding
- Ticker animation reset on content updates
- @messages alias webpack runtime resolution

### Developer Tools

- `/release-vsce` slash command for streamlined extension releases
- Release branch strategy with orchestration support

---

## [1.1.1] - 2025-11-20

### Added

- **⚡ Fast Generate (Experimental)**: Parallel dictionary generation using concurrent API calls (2-4× faster)
  - 14 dictionary blocks generated in parallel with 7-thread concurrency
  - Progress bar UI with real-time updates
  - Token usage aggregation across all API calls
  - Fan-out pattern using `p-limit` for rate limiting

### Fixed

- Error recovery for fast generation loading state (UI no longer gets stuck on API errors)
- Added loading widget consistency for fast generation loading indicator

---

## [1.1.0] - 2025-11-20

### Added

- **Context Search**: AI-powered semantic word discovery - search by category or concept (e.g., `[clothing]`, `[angry]`, `[color red]`) to find related words in your manuscript
- **Custom Model IDs**: Power users can now enter any OpenRouter model ID directly in VS Code's settings interface. ( Curated dropdown remains in Prose Minion settings pane )
- **Testing Framework**: 207 automated tests protecting core functionality (43.1% coverage)
- **Agent Commands**: `/archive-epic` and `/resume-epic` for development workflow

### Enhanced

- Added clear description for N-gram filter behavior in Settings
- Better model selection sync across UI
- Improved category search loading states

### Fixed

- Token totals not resetting on extension startup
- Context model selection refresh issues
- Word search save functionality
- Category search parsing and export errors
- UI blocking during long category searches
- Category model config watcher not triggering updates

### Refactored

- Eliminated 916-line god component into 11 focused services
- Improved code maintainability and developer velocity
- Resolved 3 architecture debt items
- Better test coverage for settings hooks

### Documentation

- 5 new Architecture Decision Records
- Updated agent guidance and testing documentation
- Archived 5 completed epics (19 sprints total)
- Added Context Search section to README with usage examples
- Added clickable model reference guide link in Settings (opens RECOMMENDED_MODELS.md)
- Reformatted RECOMMENDED_MODELS.md for better raw markdown readability (no tables)
- Created architecture debt document for Tailwind + Custom CSS pattern
- Added 6 screenshots to README showing complete setup flow: accessing settings, API keys, model selection, AI configuration, and new features

---

## [1.0.0] - 2025-11-09

### Overview

First stable release of Prose Minion: Writing Toolkit - a complete AI-powered writing assistant for fiction authors.

### Key Features

- **AI-Powered Analysis**: Dialogue microbeat suggestions, prose analysis with multiple critique modes
- **Context-Aware Dictionary**: Fiction-focused word definitions with manuscript context
- **Comprehensive Metrics**: Prose statistics, style flags, word frequency analysis (with POS tagging, bigrams, trigrams, hapax)
- **Manuscript Search**: Word pattern search with clustering and chapter detection
- **Publishing Standards**: Compare your manuscript against industry standards
- **Offline Features**: Metrics and search work without API key

### Architecture & Infrastructure

- Message Envelope Architecture with Strategy Pattern routing
- Domain-organized message system (11 domain-specific contracts)
- Presentation Layer Domain Hooks (8 hooks mirroring backend handlers)
- Unified Settings Architecture (6 specialized settings hooks, 100% persistence)
- Clean Architecture (9.8/10 score)

### Security

- Secure API key storage via OS-level encryption (macOS Keychain, Windows Credential Manager, Linux libsecret)
- Automatic migration from legacy plain-text storage

### Settings & Configuration

- Multi-model orchestration (separate models for assistant, dictionary, context)
- Context window safety with color-coded UI feedback and automatic trimming
- Publishing standards presets (genre + trim size selection)
- 11 word frequency settings for fine-grained control
- 8 context path groups for manuscript organization

### UI/UX Improvements

- Full-screen Settings overlay with gear icon access
- Professional marketplace documentation with 6 screenshots
- Custom loading animations
- Clickable resource pills in Context Assistant
- Word length filter for metrics (1+ to 6+ characters)
- Focused dialogue analysis buttons (General, Action & Emotions, Dialogue Lines, Creative Variations)

### Models & AI

- Claude Haiku 4.5, Claude Sonnet 4.5 (default)
- Kimi K2 Thinking, Virtuoso Large
- Custom model ID support
- Verbalized sampling for creative diversity (1.6-2.1× more creative range)

### Known Features

- Dialogue microbeat analysis with action beats and emotional subtext
- Prose assistant for general prose improvement
- Context assistant with multi-turn conversations
- Word search with clustering (smart grouping of nearby matches)
- Chapter-by-chapter prose statistics
- Publishing standards comparison (word count, pages, readability)
- Export results to markdown reports

---

## Support & Feedback

**Issues**: [GitHub Issues](https://github.com/okeylanders/prose-minion-vscode/issues)

**Documentation**: See [README.md](README.md) for comprehensive usage guide

**Support Development**: [Buy me a coffee](https://buymeacoffee.com/okeylanders) ☕

---

**Thank you for using Prose Minion! Happy writing!** 🎉
