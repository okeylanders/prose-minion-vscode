# Workshop

## Start a conversation

Run **Open Workshop** from the Command Palette. Choose a host, such as Jill, to discuss a passage or start an open chat. Invite a specialist guest for a different perspective and choose the participant you want to address. The thread identifies the speaker and the model that wrote each reply. Writer and persona messages show their time in your local format. Hover over the time for the full date and time. Tools run a focused writing pass in the room. The host can synthesize its findings and you can keep actions as to-dos.

Ask a persona to run an analysis such as Fresh on a chapter from your configured project files. The tool reads the whole file if it fits its limits. It can also analyze your pinned excerpt. The report still appears in the conversation. By default, a verified file or selection also gets a copy in [Saved reports](overview.md#saved-reports), and so does a tool you run yourself on a pinned excerpt from a file. If a report isn't saved, a line on it says why. A pinned excerpt keeps the text it was pinned with, so if you've changed the file since, choose **Re-read from file** before you run a tool.

Ask your host or a guest to check saved reports before running another analysis. Name the configured chapter and ask for the latest report or an earlier version. You can also ask about a previous dictionary entry by word, definition or recorded file name. Only the participant you ask receives those records. Checking saved results adds no lookup or analysis charge. The conversation itself still uses your model.

Press **Enter** to send your message. For a new line at the cursor, press **Shift+Enter** or **Alt+Enter** (**⌥+Enter** on macOS). The reminder above the composer buttons stays visible as you type. To [find a message in the open conversation](#earlier-turns-and-saved-sessions), press **Ctrl+F** (**⌘F** on macOS).

## Run a batch of reports

Ask your host or a guest to run one or more Assistant tools on a group of files, a configured chapter or a complete pinned file. For example, ask for Fresh on each chapter. A selection or shortened pin needs a whole file first.

Check the files, tools, skipped items, storage and price on the card. Each eligible file and tool uses one call. The estimate can differ from the final charge. **Run** authorizes the calls and saves the results, even with automatic saving off. If anything changes, review the new estimate and press **Run** again.

**Cancel** dismisses a request before it starts. **Stop** keeps completed saves. A call already in progress can still cost money. The receipt shows results by tool, gaps and reported charges. Open [Saved reports](overview.md#saved-reports) for the full text, or ask the requesting persona about the results in your next message.

## Pin a model to a session

Choose **Pin** beside the model name in the Workshop header to keep the displayed model, speed tier and reasoning level for this session. The chip shows Economy or Fast when selected. Focus the chip for its full choice. The host and invited personas use it, including when the host discusses a tool report. The tool itself uses its own model setting. Other rooms can follow the Workshop setting or have a pin of their own.

Open the model chip to choose a model. In an unpinned room, your choice changes the Workshop setting. In a pinned room, choosing a model re-pins this session to it and starts a new cache. The new pin takes that model’s saved Workshop speed and reasoning, or Standard and the model’s default reasoning if you have no saved choices. Use **Speed & price** or **Reasoning** in this picker to adjust just this room. Other rooms and your saved Workshop preferences keep their choices.

A pinned room keeps its model across saves, reopen, Rewind and Branch. When the setting changes, the differences appear under the pinned chip as **Workshop setting:**. Choose **Pinned** to follow the setting again. When that would change the model, tier or reasoning, a confirmation names what the next reply will use. Choose **Unpin** to accept or **Keep pinned** to stay. Finish the current reply before changing the pin.

If OpenRouter no longer offers the pinned model, **Not available** appears under the chip and nothing is sent while the pin stands. Choose **Unpin and use** followed by the setting’s model in the notice to continue on the Workshop setting. Your draft stays in the composer so you can send it when ready.

## Multiple Workshop tabs

Click **Workshop** in the sidebar or run **Open Workshop** to open your primary room or bring its tab to the front. **+** and **New Workshop Tab** also open the primary room if no Workshop tabs are open. Once any Workshop tab is open, **+** opens a fresh room so you can discuss two chapters side by side. Each tab has its own excerpt, conversation history and reply in progress. You can send a message or stop a reply in one room while the other keeps working. A message stays with the room you sent it from. If that room is replaced before the send is accepted, for example by opening another session in the same tab, the message is not sent and its text returns to the composer, ahead of anything you typed since.

**Branch from here** opens an unsaved copy at the chosen turn in a new tab in the same editor group. The title names the source and ends in “— branch, unsaved”. Like other rooms, a branch has its own checkpoint.

Before using **Add Selection to Workshop Message**, **Send to New Workshop Excerpt**, or a Lightbox action that sends material to Workshop, focus the tab you want to receive it. You can then return to the editor or Lightbox to send. If you have no Workshop tab open, the command opens one.

The arrow beside **+** opens the Workshop sessions menu. **Recent Saved Sessions** lists up to three named sessions, most recently updated first. Choose one to open it in a Workshop tab or return to its existing tab. **Unsaved Sessions** lists closed rooms with recoverable work, newest first. Choose a room by its preview and last-used time. **Manage…** opens Settings at **Unsaved Sessions**, where each closed room has **Open** and **Delete**. A room that is still finishing a save can be opened but not deleted.

A closed secondary room stays available if it contains work you haven’t saved elsewhere. Blank rooms and rooms fully saved to a named session drop out of the list. A tab you never used leaves nothing behind when you close it: the files from your pinned context that a new room starts with don't count as work, so a room holding only those is blank. Rooms from before version 2.21 don't know which files came from pinned context. One closed before the upgrade can still list; **Delete** removes it. An open tab from before the upgrade counts its pinned files until you press **New** in it. Edits made after a named save stay available until they are saved too. You can open a named session from Workshop Sessions. If that session is already open elsewhere in the window, Workshop takes you to its tab.

In a single-folder workspace, checkpoints survive a window reload. With no folder or with several workspace folders, closed rooms stay available while the extension is running. Reloading or closing that window ends those in-memory rooms. You can also run **Reopen Closed Workshop Room…** from the Command Palette.

If two VS Code windows write to the same room checkpoint, the first successful save stays in place. Workshop preserves the other window’s edits in a separate local recovery session. If the recovery write also fails, keep the window open and reopen the room to retry. When you close that tab, choose **Open saved recovery** to continue in a fresh tab. You can also open the preserved session by name from Workshop Sessions.

If an interrupted write left a closed room locked, run **Reopen Closed Workshop Room…**. When the picker offers **Open a recovery copy**, choose it to continue from the last saved checkpoint in a separate room.

Below the composer, **Tokens Processed** totals prompt and completion tokens across every Prose Minion tab and tool in this VS Code window. Sending retained history counts those tokens again. Focus or hover over the count for its prompt and completion split. Focus the OpenRouter balance to see the last request’s price in this window when available, including whose key it was billed to.

When the selected participant has a cache estimate, the footer shows the estimated time remaining. Focus the clock to read how the estimate was made. Press a footer item to keep its explanation open, and press Escape to dismiss it. **Include selected text** sits beside **+** above the footer.

## Reply cost and cache usage

A reply’s usage line shows what the turn cost when every call has a figure. A call OpenRouter billed shows its reported cost. A call on your own provider key says so: **$0.04, billed to your Anthropic key**, or an estimate marked ≈ when the provider's charge wasn't reported (see [Using your OpenAI or Claude account](overview.md#using-your-openai-or-claude-account)). A turn with calls on both names each part. A turn with a call that has no figure shows no total and says which part is unavailable. A turn can make several calls to read material and write the reply. The line shows the call count when there is more than one. **Fresh** means prompt tokens read at full input price. **Cached** means prompt tokens that OpenRouter reported reading from cache. Missing cache data leaves those totals unknown.

Focus or hover over the usage line for the calls and their totals, including processed tokens, output, and any reported reasoning tokens. Press to hold the explanation open, or press Escape to dismiss it.

The line shows the service tiers OpenRouter reported. The breakdown identifies a requested tier separately when it differs from the served tier or OpenRouter did not report what served. After an Economy capacity refusal, Workshop can retry the request at Standard and says when it did. The charge is shown only when OpenRouter reports it for every call.

## Estimated cache time and cold reads

The clock below the composer follows the selected participant and model. For Gemini 4 Neon, a positive cached-token count from OpenRouter starts a three-minute estimate from the beginning of that request. A later hit within the interval keeps the original deadline. OpenRouter can evict cached input earlier.

When an estimated cache window ends, the footer says the cache has likely expired. If the room has a context measure and a live input price, the approximate amount covers one full-price read of that context. A turn that reads additional files can make several calls. You can send immediately or leave the draft in the composer.

## Hosts and guests

Choose a host when opening the room. Use **Invite guest** beside the participants to bring in a second perspective. Select a participant under **Talking to** to address your next message to them. Use the close button on a guest's chip to dismiss them once a reply finishes.

Jill works across developmental and line craft. Sister Agnes reads theme and symbolism, Cliff cliché and repetition, Dev dialogue and microbeats, Edna reader-breaking logic, and Felix rhythm and pacing. Harper draws craft lessons from the passage, Margot tracks voice and point of view, Penny reports the reader experience, Quinn follows continuity, Theo tests stakes and engagement, and Wren works at the sentence level.

## Writing tools and private follow-ups

Use **Tools** to select an analysis. **Primary** includes Dialogue & Beats, Prose, and Gestures for turning static states into live events. In **Craft & Voice**, choose Cliché for stock phrasing, Repetition for echoes, Decision Points for safe, hedged word choices, Show & Tell for where to summarize or dramatize, Choreography for movement, Stock & Signature for stock beats and your signature moves, Craft Steering for sound and rhythm, Placeholders for language too vague at the peaks or too precise in the background, Scansion for a read-aloud report built on measured syllables and stress, Restraint & Resonance for what could go quiet so the strongest lines are heard, or Verbs & Vitality for where a sentence’s energy sits and which still lines to keep. **Technical** includes Style for tense, point of view and register drift, Editor for copyediting, Continuity for logic inside a scene, and Fresh for reader engagement.

A tool run posts its report to the room. To ask about that report privately, select the tool under **Instruments**. The direct follow-up thread is between you and that tool. It cannot read your other conversations, and persona voice and writer profile settings do not apply there. Select your host or guest under **Talking to** to return to the room. Hosts and guests can look up Prose Minion help. A tool's private thread has its own analysis instructions.

## Conversation settings

Open Conversation settings in the Workshop. **Behavior** sets durable preferences for interaction, expression, relational depth, carrying cues through a session and proactive help. **About you** holds an optional global profile with your preferred address and bio for personas. **Pinned context** sets the project template for new conversations. **Memory** controls whether to use project notes, suggestion frequency, the starting list size and helper drafts. **Advanced** includes **Allow live web research** and **Drawings in replies**. Optional web research can share active conversation context with OpenRouter and search providers. Set the web research option for the window if a persona needs current web sources.

You can react to a message with an emoji. The reply's author hears about your reaction with your next message. A persona can occasionally react to a writer's message. Turn off Workshop persona reactions to disable those responses. Adding a reaction alone makes no model call.

A persona may answer distinct points in separate bubbles. The expression level affects how often it does this. React to an individual bubble to let the persona know which part your reaction was about. Copy, Save, Bookmark, Rewind and Branch use the whole reply. Transcript exports keep its parts together as one reply.

Your preferred address labels your own messages and exports, including earlier turns. Changing it updates the display across Workshop. Turn off About you to keep that profile out of persona prompts while still seeing your name.

## Drawings in replies

A persona can draw in its reply when a picture explains better than prose. For structure, such as plot beats, who knows what, a sequence of scenes or a timeline, it writes a diagram, and Prose Minion lays it out. Flowcharts and sequence, state, timeline, mind map, quadrant and journey diagrams draw. For a curve, an arc or a sketch, it draws a small SVG picture. Either shows on a light card in the bubble once the reply finishes.

Prose Minion removes anything in a drawing that could run or load, such as scripts, links, images and fonts, and shows what's left as a picture. A drawing that is too large, can't be read, or is another kind of diagram shows as its code, with a note saying why. Images written in Markdown never show.

Drawings are off by default. Turn them on under **Conversation settings → Advanced → Drawings in replies**. The choice saves at once and applies from your next message. Drawings cost output tokens, and their instructions take room in each persona's context. When they're off, personas only know drawings exist and may offer one; a drawing a persona writes anyway, because you asked for it, still shows. Session search and the Markdown and JSON exports keep a drawing as its code. The HTML export draws it as a picture; the Workshop tab must be open while it exports for diagrams to draw, and a diagram it couldn't draw stays code.

## Excerpts and message attachments

Select text in the editor, open the Prose Minion submenu and choose **Send to New Workshop Excerpt** to make it the room's excerpt. **Add Selection to Workshop Message** stages a Selected Text pill for just your next message. In the composer, **Include selected text** lets you stage a selection directly. Review the pills before sending. When continuing with a chapter carried into another room, **Continue** re-reads it from file. Use **Re-read from file** to pick up subsequent edits.

The **Context wizard** can read the file around your excerpt when the file is in an open workspace folder. For an excerpt from a file outside those folders, it uses the excerpt you supplied and can consult your configured project resources. To give it the surrounding text, open the file’s folder in this workspace.

Pasting 500 or more characters into the composer creates a **Pasted text** pill and keeps your draft in place. Click the pill's label to inspect or edit it. Press the clipboard button on the pill, **Insert into message**, to move its text to the cursor, or send the pill on its own. Like every pill above the composer, it rides the next message only; each pill's tooltip says so. The pill shows how much was kept if the paste exceeds 20,000 words or 240,000 characters.

Click a pill on a sent writer message, including one in **Show earlier turns**, to inspect the copy that went with that message. The sheet shows its source and any cut. **Open current file** opens the file as it is now when the project can identify it. A private instrument message has no attachment copy in the room.

Type @ in the composer and start a file name. The list groups matching configured files and offers **Browse project…** for the full picker. Use Up or Down to move, Enter or Tab to pick, or Escape to close. Picking adds a text token and stages a pill for that message. Picking an already staged file inserts its token again without duplicating the pill. To remove the attachment, remove its pill. Deleting only the token leaves the attachment staged.

## Images on a message

Attach a picture to your next message: a map, a marked-up page, a screenshot. Choose **Attach image…** in the composer's **+** menu, paste an image, or drop image files anywhere on the composer. A paste that also holds text, such as a range copied from a spreadsheet, stays a text paste. If a drop from VS Code's own Explorer doesn't land, hold Shift while dropping.

Each image becomes a pill showing a thumbnail, **Image**, and its format and size; it never shows a file name. Prose Minion takes PNG, JPEG, WebP and GIF images up to 10 MB and 50 megapixels. A picture whose long edge is over 1,568 pixels is scaled down for sending, and its pill says **scaled**. PNG, JPEG and WebP images are always re-encoded, so no camera details or location go with them. A GIF is sent as it is, so it can be at most about 2.5 megapixels (1,568 × 1,568). A message carries at most 4 images, and each takes one of its 7 attachment slots. A conversation holds at most 20 images. While an image is being added, its pill reads **Adding image…** and Send waits for it. An image that can't be attached gets one line under the pills saying why; several at once are counted first. Images need exactly one project folder open in the window, because that's where they are kept.

Click a pill's thumbnail to see the image, or its **×** to remove it. Only models that can see images are sent them. The model browser marks those models **sees images**. When the conversation's model can't see images, a line under the pills says so and Send stays off until you choose another model or remove the image; **Choose a model…** opens the model browser. If the model list hasn't loaded, Prose Minion can't check, and the send is refused with that reason. A message sent straight to a writing tool can't carry an image.

A sent message shows its images as thumbnails above the bubble. A message of images alone reads **Shared N attachments**. Click a thumbnail to open the image in a sheet that fits it to the window, with **Previous** and **Next** (or the arrow keys) when the message carries several. **Open in editor tab** opens the stored file in VS Code's image preview, which zooms.

Images are kept beside your sessions, in `prose-minion/sessions/assets/`, named by their content, so the same picture is stored once. Prose Minion never deletes an image that was sent. Removing a pill before sending deletes the file that pill added, when nothing else in the window uses it; a file another session already had is kept. If you move a session to another machine, bring that folder along too. An image whose file is missing shows as a dashed tile; the conversation goes on, and the model is told an image was attached. If you switch to a model that can't see images, later messages tell it what was attached instead of sending the pictures. Exports and session search list an image as **Image: PNG, 1200×800**; they never include the picture.

## Pinned context

To pin a file, open **Conversation settings → Pinned context** in the Workshop. Choose **Add from project…**, select the file, then press **Pin 1 file**. For files already attached to the room, choose **Pin what’s attached now**. Pin files from this project only. Changes save as you make them. Use the arrows beside a row to change attachment order, or **Unpin** to remove it from the template.

Each new conversation copies these files once, in order, subject to its context limits. The project list holds up to 50 files in prose-minion/pinned-context.json. To bring newly pinned files into the current room, choose **Attach missing to this conversation** after the current reply finishes. Removing a room attachment leaves the pin in place. Unpinning leaves existing conversations as they were. **New session: full reset, empty context** skips the template.

Before the room’s first message, choose **Remove all** at the top of the Context panel and confirm the file count to clear every context attachment in this room. The project’s pinned list, the room’s excerpt and any attachments staged above the composer stay in place.

Use **×** at the end of any Context row to remove that attachment. While the list stays in place, click the same spot to remove several files. You can also press Enter or Space repeatedly. Focus moves to the next **×**, back to the previous one at the end of the list, or to **Add from project…** when the list is empty.

## What a participant's context holds

The context gauge in the Workshop shows how much of the selected participant's context window its conversation fills, measured by the provider after its last reply. Open it to see **By part**: a bar and a table that split the total into persona and behavior, tool-use instructions, project memory, to-dos, room notes, the excerpt and context, what the persona requested, and the conversation itself. Select a part to see its sections, such as the interaction mode or the memory start block. Prose Minion estimates each part as it writes it. Conversation is the rest of the measured total, so the parts add up. In conversations started before 2.15.0, some parts can appear as unmeasured. Each host and guest shows its own conversation. A writing tool's private thread shows the total only.

## Side pane and bookmarks

Use **Side pane** in the Workshop header to fold or reveal the rail. The **Material** tab holds the excerpt, standing context and **Read in** entries for the selected participant. The **Notes** tab holds to-dos and bookmarks. A badge can tell you about additions while a tab is hidden. Attach standing context in the Context panel for the whole conversation, up to its 100,000-word budget. Ask a persona to look up configured project files on demand. One file-read card can cover up to ten files. Large reads may continue across multiple calls as the conversation window allows. If a result a persona asked for does not fit the room left in its conversation, the result is left out, its card says it did not fit, and the persona can ask for a narrower read.

When you refer to a line in a to-do, a Problem or a search result, a persona can request line numbers for a file read. Each file keeps its own line numbers, including blank lines. The numbers take some space, so fewer lines may fit. Expand the read card to see whether it included line numbers. **Read in** still shows the original text. Quotes for edits and highlights use the text without the added numbers.

Ask a persona where a word or phrase appears in your project files. It can follow the results 20 matches at a time. Each file’s name match comes before its matching lines. Each line counts once even if the phrase appears twice. The persona sees the total and how many files matched. If a file couldn’t be read or the scan reached a limit (100 files, 256 KiB per file, 2 MiB overall), it sees “at least” and the reason. Every page reads live files, so edits can move matches between pages. For an exact count of occurrences, ask the persona to measure the text instead.

Under **Read in**, the **Searched** well lists the searches personas ran in this conversation, oldest first: each Passage Search and Category Search whose results were sent to the persona, and each session search. A row shows the kind of search, what it asked on one line, what it found, when it ran and which persona asked. A session search says whether it looked in this conversation, in saved sessions or in both. Press a row to scroll to its card in the thread, which holds the full question; a card from earlier in a long conversation loads the earlier messages first, and Escape on the row stops that. A search that arrives while the Material tab is hidden badges the tab. A search card you cancelled or never ran isn't listed, nor are file reads and project file searches, which show under **Read in** or only in the thread. The well is read from the conversation itself, so a session saved before it existed lists its searches too.

Bookmark a message to find it again. **Sessions → Bookmarks…** includes saved sessions as well as this room. Preview a bookmark, open its session, or use **Remember this** to create a project note. **Open at bookmark** opens the session where it is already open, or in a new tab, at the bookmarked message; it never replaces the room you're in. To-dos track actions from the discussion; **Sessions → To-dos…** lists them across sessions (see “All your to-dos”). A persona can read bookmarks visible to it. Open a bookmark on an older message and the thread loads the earlier turns back to it, then scrolls there; while it loads, press Escape on the bookmark to stop. A bookmark more than three pages of earlier turns back opens in a read-only preview instead.

## Earlier turns and saved sessions

With the Workshop tab focused, press **Ctrl+F** (**⌘F** on macOS) to find a message anywhere in the open conversation. Type part of a word or phrase. Find ignores case and accents and searches your messages and persona replies, including replies in several parts. The count shows your position. Use the arrow buttons or **Enter** and **Shift+Enter** to move between matches. The current match has its own highlight.

An older match loads into the thread when it is within three earlier pages. A match farther back opens in the read-only reader. If more than 200 turns match, narrow the query to reach the rest. Press **Escape** to close Find and return focus. The query belongs only to this view.

At the top of a long conversation, press **Show earlier turns** to load the preceding page. The count tells you how many turns remain hidden. Repeat to reach the start of the thread. Earlier turns stay in the saved conversation and are available to export and recall while off screen.

**Sessions** lets you save, reopen or start a room. Use **Export…** for Markdown, JSON or styled HTML in prose-minion/exports/. See “Opening a saved session keeps your room” for where an Open lands.

**Save session** opens with a name already filled in: the excerpt's file name, the host persona and the day the room started, such as `alice-ch3.md - Jill - Nov 4, 2026`. The date is the room's start in the time zone it started in, not the day you save. An open conversation, or a pasted excerpt, leaves out the file name: `Jill - Nov 4, 2026`. Type over it to name the session yourself. **Export…** starts from the same name.

To explore another direction, choose **Branch from here** under a turn in any saved or unsaved room. A new tab opens with a copy through that reply. On a writer message the copy ends just before the message, and its text returns to the new composer for editing, or its widget reopens there. The original tab keeps its conversation, draft and unsent search results. In a single-folder workspace, choose **Sessions → Save session…** in the new tab when you want to name the branch.

If the new tab fails to open, find the branch under **Unsaved Sessions**. Reopen it to pick up the message or widget. The message goes above anything you have already typed in the new tab. Wait for the draft to open before sending. Once it opens, edits to the draft have the usual composer or widget lifetime. With no folder or several folders open, reopen the branch before closing the window.

Choose **Rewind to here** to remove later turns from the current room, or **Edit from here** on a writer message to edit it and send again. In either confirmation, choose **Branch in new tab instead** to try the same cut in a new room and keep the original.

Ask a persona about earlier work to let it search saved transcripts and cite the session and turns. Session Recall shows a card for the lookup.

To find something in the room you have open, ask a persona, for example, “Find my message about the lighthouse in this conversation.” It can search your messages and the replies it could see, even if they are off screen. You can also ask it to search this conversation and your saved sessions together. The open conversation comes first. Its results stay between you and the persona you asked.

Choose a message in the results card to go to it. If you ask the persona to take you there, its reply can include **Go to message**. The thread moves there once when the reply arrives if you have stayed in place since sending. If you have moved on, use the chip when you want to return. Older messages follow the same earlier-page and reader behavior as Find in chat.


Session search, the session catalog and open to-do lookups each consider the newest 200 saved sessions that match the session filters. For to-dos, you can ask for the most recent 1–200 sessions or name a particular session. A persona’s session search, catalog and to-do list each continue across pages. Each page shows the range of sessions it covered, such as “sessions 1–200 of 640, newest first”, and gives the persona the next call when older sessions remain, so nothing is searched twice or skipped. A page can stop sooner at its reading budget, or for the catalog when the conversation runs out of room, and the next page starts where it stopped. Search results are ranked within each page. If you save a session while a persona is paging, the page says so; ask again from the start to include it. The session you have open is never listed; if you open one the persona hadn't reached yet, the next page says so. Sessions saved by much older versions are indexed in the background the first time Prose Minion lists them, so a persona's to-do list can say that a few older files aren't indexed yet; that clears on its own shortly. Each session's `.summary.json` index records the size and fingerprint of the file it describes, so after a git sync an index that no longer matches its file is ignored and rebuilt.

Transcript exports include visible reactions. HTML places them on the message bubble, Markdown lists them under the message, and JSON includes them with the turn. Exports label your messages with your preferred name. JSON exports are format version 2, which adds your name, the reactions and a split reply’s parts. That number belongs to exported transcripts; it is not the saved-session format.


## Saved sessions across versions and windows

Prose Minion 2.21.1 opens sessions from earlier versions, including every session saved with 2.17.0. **If you sync or share a project between computers, update every one of them before opening its sessions.** Once a session has a reply made in 2.21.1, it needs 2.21.1 or later, whichever OpenRouter key you use, and 2.20.0 can't open it. A session from a project with pinned context can need 2.21.1 or later even before its first reply. A report saved by 2.21.1, and a Lightbox board it analyzed, can't be read by 2.20.0 either: it leaves them out of its lists, says how many it couldn't read, and doesn't change the files. A session an older version refuses isn't damaged: it opens once that computer is updated.

Earlier versions have their own limits. A session with a model pin, turn billing or tier details, split replies, Category Search, highlights, a File Problems read, or a pasted-text attachment can require 2.17.0 or later. A session with a summary, a persona's measurement or reaction list, a persona's link to a message or a saved session, or a dismissed or retried request warning requires 2.18.0 or later. A session with an image or a suggested next message requires 2.19.0 or later. A session with a Proofread or Craft Flags card, a batch of reports, a created-file card, a persona's saved-report or dictionary read, Category Search sections, a whole-note rewrite longer than 16,000 characters, an edit dropped for its size or a request cut off at the response limit requires 2.20.0 or later. Images live beside the sessions in `prose-minion/sessions/assets/`; move or back them up with the sessions.

Before updating, close VS Code and copy the entire `prose-minion/sessions/` folder, including rolling checkpoints and any `assets/` folder. Workshop rebuilds older search indexes (`*.summary.json`) without changing the conversations. Saving new features such as Topics discussed can make a session unreadable in 2.17. An older reader may skip the session or pause rolling autosave. To go back, keep newer files separately and restore the pre-upgrade folder with VS Code closed. Open newer work in the version that saved it or later. A session that may have come from a newer version says so when you open it, and updating Prose Minion is what helps. **Browse all sessions** counts saved sessions it couldn't list, because they're damaged, too large or from a newer version, and leaves them as they are.

A saved session left mid-save, usually by a window that closed, reads **Recovery required** in Sessions, and saving or opening it says so. Close any other Prose Minion window on this workspace, then press **Recover…** on that notice or on the session's row and confirm. Recovery puts the saved session back and keeps any unsaved work as a session named "(local recovery)"; an older copy that a finished save already replaced is dropped. A session another window is writing reads busy until that window finishes.

## Opening a saved session keeps your room
Opening a saved session from **Sessions**, **Browse all sessions** or a saved-item screen never loses the room you're in. An empty room, or a saved session with nothing unsaved, is replaced by the session you open, and nothing is asked. A room with anything in it stays as it is, and the session opens in another Workshop tab: a conversation, to-dos, a guest, an excerpt, a set-aside passage, context files you added or attachments waiting above the composer all count. The pinned context a new room starts with doesn't, and neither does text you've typed but not sent, which stays in the composer. If another tab already has the session open, that tab is shown. If a room ever has to give way to an Open, it is kept under **Unsaved Sessions** first, and **Open** there brings it back whole. If it can't be kept, the session doesn't open, and your room stays.

## When a session file changes on disk
Workshop notices when the file behind an open tab changes on disk, for example after a git pull or when another VS Code window or another app saves it. The file is the tab's saved session, or its unsaved room's checkpoint. A tab with nothing unsaved loads the new version on its own and says **Reloaded: this session changed on disk.** Anything you're typing in the composer stays, and the thread returns to the message you were reading when the new version still has it. A reply in progress is never interrupted: Workshop checks the file once the reply ends. The same goes for the Context wizard and for a persona's Passage or Category Search, running or with results you haven't sent yet: Workshop waits until you send or discard them, so a git pull never costs you a search you paid for. While results wait, the banner says **This session changed on disk. Send or discard the search results to follow it.**, and the tab loads the new version as soon as you do. Workshop's own saves never cause a reload, and changes to other sessions' files don't touch this tab.

When the tab has unsaved changes too, your work is saved first, as a session named "(local recovery)" in **Sessions**, and a banner says so: **This session changed on disk.** Choose **Reload** to load the version on disk; your copy stays in Sessions. Choose **Save mine as a copy** to go on in your copy; the file on disk is left as it is, and for an unsaved room its version is kept under **Unsaved Sessions**. Either way, both versions are kept.

If the file a tab follows is deleted, a banner says **This session’s file was removed on disk.** **Save again** writes the session back where it was. If another window saves it back first, this tab reads that file instead of making a second copy. **Close** closes the tab without writing the file back; an unsaved room with anything in it is kept under **Unsaved Sessions** first. Nothing is written back or closed until you choose.

While a banner shows, a message or a guest invite isn't sent: the text goes back to the composer, and the banner waits for your choice. Workshop also checks the file before each send and when the tab opens, so a change it didn't hear about is still caught. If it finds a change it can't catch up with, the message isn't sent and your text comes back; send it again in a moment. If the file changes again while a banner is up, your choice is set aside and the banner shows what is on disk now.

## Ask about another open tab

A persona can look at another Workshop tab you have open. Name the tab as you see it: “Look at the last few turns in the Chapter 5.7 tab.” This suits a side quest: branch or open a second tab, try something, and ask about it from either side.

It works for saved and unsaved tabs. The persona reads the tab as it is at that moment, including messages that aren't saved to disk yet. If a reply is still being written there, it reads what is finished and says so. It can only read. Nothing in the other tab changes.

Session Recall cards show what the persona looked up: the list of open tabs, then the tab and how many messages it read. The list stays between you and that persona. What it reads is shared with the others in the room when its reply arrives, as with a saved session. Attachments and widgets appear by name only.

If two tabs have the same name, say which one you mean by its excerpt, its host or when you last used it. A tab that VS Code restored but you haven't clicked yet isn't loaded, so click it once, then ask again. If its session is saved, a persona can still read the saved version. Workshop tabs in another VS Code window aren't listed.

The reply can include **Show the other tab**, with **· at this message** when it points to one. Press it to go there. When the tab holds a saved session, you see **Open "Session title" in a new tab** instead, which shows the tab that already has it. If the tab has been closed, or you opened another conversation in it, the line under the reply says so and nothing opens.

## Open a saved session a persona points to

Ask a persona for earlier work and it can point you to a saved session it found, or to a message in one. Its reply then shows **Open "Session title" in a new tab**, with **· at this message** when it named a message. Nothing opens until you press it. The session opens in a new Workshop tab at that message; if another tab already has it open, that tab is shown there instead. A message outside the newest turns loads through the earlier pages, and one farther back opens in the read-only reader. If the message is no longer in the session, the session opens at its end and says so. A session that no longer exists, is being saved in another window, needs recovery, or shares its id with another file doesn't open, and the line under the reply says why. A persona can only point to sessions and messages its own searches and recall results showed it.

## All your to-dos

Choose **Sessions → To-dos…**, under **Bookmarks…**, to see every to-do you kept, in this conversation and in your saved sessions. This conversation's to-dos come first, in their list's order, then each saved session's, newest first. Saved sessions are read a page at a time; **Load more** reads the next page, and the line under the filter says how many have been read. **Show** chooses Open (the default, remembered per window), Completed, Dismissed or All, each with its count so far. Search covers a to-do's text, the finding it came from, who it came from and the session's title. Group by **Session** or **Date**.

Each row has **Complete** and **Dismiss**, or **Reopen** once it is closed. The row stays where it is with **Undo** until you change the filter or close the screen. Undo reverses only that change, and only while the to-do still has the status it set. A to-do in a session open in another Workshop tab changes through that tab. If a saved session changed on disk while the screen was open, or another window is saving it, nothing is changed and the row says so; **Try again** reads it afresh. **Details** shows the finding the to-do came from, its original wording if you edited it, **Preview the message** and **Open session**. **Open at message** opens the session at the reply the to-do came from: in the tab that already has it open, or in a new tab, never over the room you're in. Earlier turns load back to the reply if needed. **Show in thread** does the same in this conversation. To add, reword or reorder to-dos, use the room's own list in the **Notes** tab.

## Your reactions

Choose **Sessions → Reactions…**, under **To-dos…**, to see every message with a reaction, yours or a persona's, in this conversation and in your saved sessions. **Bookmarks…**, **To-dos…** and **Reactions…** open one screen; the tabs under its description move between them, with the arrow keys too. This conversation's reacted messages come first, in thread order, then each saved session's, read a page at a time with **Load more**. A split reply's part is its own row, marked "Part 2 of 3"; a reaction made before the reply was split is marked "Whole reply". Each row shows the message's opening, who said it, and each reaction with who made it.

**Reaction** has a chip for each reaction that occurs, with how many messages have it. Press several to see messages with any of them; **All** clears them. **By** chooses Anyone, You or A persona. The two work together on one reaction, so a heart and You shows the messages you hearted. Both are remembered per window. Search covers the message, who said it and the session's title. Group by **Date** or **Session**.

**Preview** shows the whole message, with who reacted and the part reacted to under its heading. **Open session** opens the session, and **Open at message** opens it at the message, landing on the part reacted to. Either way, a session open in another Workshop tab is shown there, and otherwise it opens in a new tab rather than over the room you're in. **Show in thread** does the same in this conversation, loading earlier turns back to the message if needed. To add or remove a reaction, use the thread.

A host or guest can list reacted messages too, from this conversation and from your saved sessions, when you ask what you loved or which notes landed. It sees reactions by name and who made them, only on messages it could see, and reads a saved message whole when it needs to. A list that holds a message from another persona's private work stays with the persona that asked.

## All your saved reports

Choose **Sessions → Saved reports…**, under **Reactions…**, to see every report Prose Minion has saved on your files: from the Assistant, the Workshop and batch runs. It opens the same screen as **Bookmarks…**, **To-dos…** and **Reactions…**, on its **Reports** tab. A report belongs to its file, not to a conversation, so the tab lists the whole project. The Assistant's **Saved reports** beside a file name still shows that one file's reports.

Group by **File** (the default), **Date** or **Tool**. By file, each heading shows the file's path, how many reports it has and how many are current, and **Open file**. By date or tool, each row names its file and has its own **Open file**. **Show** chooses **Newest per tool** (the default) or **All versions**; **Version** chooses **Any**, **Current** or **Earlier**. Each chip shows its count, and both choices are remembered per window. Under Newest per tool, **N earlier versions** opens a report's earlier runs beneath it.

Each row says whether the report is **Current** or **From an earlier version**, in the words of [Saved reports](overview.md#saved-reports). **Open** shows the report read-only, with **Copy**, **Open file** and **Delete**; an earlier version offers **Show the current one** when there is one. **Delete** asks first, with **Keep** chosen; it removes just that report and never changes your chapter.

Files are read a page at a time. The line under the filters says how many files with reports have been read, and **Load more** reads more. The search box matches file and tool names in the reports read so far, and after a pause searches the text of every saved report, folding case and accents; what you type is matched as plain text, so `(`, `*` and `?` mean themselves. Each hit shows a short passage around the match, and a report in a file not yet read joins the list. A search reads at most a few hundred reports at once; the line says how many files it covered, and **Search further** carries on. A report changed elsewhere while the list was open is counted and not searched; **Refresh** reads the list again.

A file no longer at its path keeps its reports, and its **Open file** is off and says why; renames aren't followed. Report files that couldn't be read are counted, never named, and left as they are. With no folder or several, the tab says **Session only** and lists what this window has kept.

## Suggested next messages

When a persona sees a clear next step, it can suggest your next message. The suggestion shows as faint text in the empty message box, with "Tab to use Jill's suggestion · Esc to dismiss" beneath it. Press **Tab** to make it your draft, ready to edit or send; press **Esc** to dismiss it for that reply, so Tab moves on as usual; or just type, and it goes. It shows only while the box is empty, the latest message is that persona's reply, and your message would go to that persona, so it comes back after a reload or a Rewind and goes once you send anything. It is never sent unless you send it, and the persona isn't told whether you used it. Most replies carry none. Suggestions are on by default. Turn them off under **Conversation settings → Advanced → Next prompt suggestions**; the choice saves at once and applies from your next message. When they're off, personas only know suggestions exist and may say so, and suggestions already given stop showing; turn them back on and those show again.

## Suggested session names

Open Save session or Export… in an unnamed room after you send a message to a persona or run a tool and get a reply. A public report or a persona’s take on it counts, even if you never typed a message. The helper suggests a name while you look. “Suggesting a name…” shows under the field. Its name keeps the file name and the date and puts a few words about the session between them, such as `alice-ch3.md - The Rabbit's watch runs backward - Nov 4, 2026`. If you have not touched the field, the suggestion replaces the default, still selected, so typing replaces it; **Undo** puts the default back. If you already typed, your name stays and the suggestion waits beside it with **Use it**. Save is available throughout: saving before the suggestion arrives keeps what is on screen. A named room suggests nothing on opening. The helper's model is **Helper model** in Settings, and **Helper drafts** on the Memory tab of Conversation settings turns these automatic suggestions off.

## Session summaries

Each saved session can carry a summary: **Topics discussed**, what the session was about, and **Changes performed**, what it changed. Prose Minion lists the changes from the session's own records: file edits applied, to-dos added, completed or dismissed, project notes saved or updated, and passage or category searches run. No model writes them, and they are counted again at every save.

**Open prior session…** shows each session's topics and changes under its name, and who wrote the topics. Search reads summaries too; a session found by its summary says **Matched in summary**, with the matching words marked. A session saved before summaries keeps its preview line until it is saved again.

**Save session** has a **Summary** section under the name. In an unnamed room with a conversation, the helper drafts **Topics discussed** from a few of the session's messages while the sheet is open; **Changes performed** is listed from the session's records at once. **Draft again** asks for a new draft, **Suggest a draft** asks for one beside your own words, and **Try again** follows a draft that failed. These buttons work even with Helper drafts off. If there is too little to draft from, the sheet explains why. **Suggest a draft** stays available to try again. A named room's topics say how many turns have passed since they were drafted, and **Draft again** refreshes them.

The helper can read the name of a tool you ran and the persona’s public reply. It skips report bodies and private conversations with an instrument.

To write or change a session's topics, press **Edit the summary** on its row, type at most 600 characters, and press **Save summary**. **Draft again** (or **Suggest a draft**) asks the helper to draft from the saved session. Leaving the box does not save; **Cancel** or **Escape** leaves the summary as it was. Your own words are never replaced by a draft: a draft beside them is shown as **The helper's draft**, with **Use this draft** and **Keep mine**.

Personas see a session's topics when they look through past sessions: the session catalog shows them, and session search matches them. A room's own personas are not shown its summary.

## To-dos a persona closes

A host or guest can mark your to-dos **Done** or **Dismissed** once they are handled, here and in saved sessions. Ask it to gather open to-dos from a chapter's sessions, work through them together, and it marks each one as you finish. It copies each to-do's id from the to-do list it was shown, so it never guesses. One reply can change up to 20 to-dos in up to 10 saved sessions. Only you reopen a to-do.

The change lands at once. A receipt under the reply lists each to-do, its session and its new status, with **Undo** beside each. A saved session's change shows **Saving…** until it is written. If that session changed on disk since the persona read it, or another window is writing it, nothing is overwritten and the receipt says so. If Prose Minion closed before the change was saved, the receipt says so when the room opens again; the change is never retried. A closed to-do then reads, for example, "Done · by Jill in Polish 6.11". Your own tick or reopen clears that line. Undo works only in the room that made the change, and only while the to-do still has the status it set. If a saved session is open in another window, that window's next save is refused rather than writing the old status back; reopen the session there to load the change.

## Ask for Proofread or Craft Flags

Try “Proofread the file behind this excerpt” or “Check Chapter 7 for gestures and continuity.” A host or guest can request one file per reply. Pin an excerpt from the editor or name a file in a configured context group. Pasted text has no file to check.

The card estimates a whole-file pass. If you pinned a selection from that file, you can choose its lines instead. Craft Flags uses only categories enabled in Settings. It may read the whole chapter for context while flagging only your selection. When the chapter is too long, choose a shorter selection to read it alone.

Review the file, scope, model, requests and estimated cost. **Run** opens the file beside Workshop and starts the pass. **Cancel** dismisses the request without sending text. A changed price needs another press. Only one paid run can use the room at a time.

**Stop** on the card cancels the run. Once it starts, the editor can finish it even if you close Workshop or switch rooms. To stop it then, choose **Cancel** in the VS Code progress notification for that file. Requests already sent may cost money. If a reopened card has no confirmed result, it cannot run again.

Look in the editor and **Problems** for flags. You choose whether to fix anything. Your next message to the requesting persona carries counts. Ask that persona to read Problems to discuss individual flags.

## A passage search a persona asks for

A host or guest can ask for a passage search when a question needs many files read for moments, not words: every time a character does something, each place a motif returns. The persona names where to look: context groups, single files in them, or this room's excerpt. It can narrow a group with up to 8 patterns, written as you write a context path in Settings and separated by commas, so it can search only Book 1's chapters, say. A narrowed group still reads only that group's files, and a request with a pattern that finds none of them is dropped. The persona cannot name a folder or a file outside your groups, so set your context paths first if the files are not in a group.

Ask a persona to list a group's files, such as every chapter. It lists exactly the files a search of that group reads, 100 to a page, and can narrow the list by the same patterns, showing how many files each pattern finds before it asks for a search.

Nothing runs when it asks. A card under the reply shows the question, where it would look (a narrowed group with its patterns), and a line such as "23 calls · ≈ $0.42 · model": the number of calls, an estimated price, and the model. The price is an estimate, and it covers the search only; the persona's reply to the results is an ordinary turn. The search runs on the **Passage Search** model from Settings, which follows the Category Search model until you pick one. The persona's own model never reads the files.

Press **Run** to start it, or **Cancel** to turn it down. If the files or the price changed since the card was shown, Run shows the new price and waits for another press. While it runs the card shows progress and **Stop**. A Workshop room runs one paid search at a time, whether it is Passage Search or Category Search. Closing its tab, replacing its session or pressing **Stop** ends the search. Calls already made may still be billed.

When the search has read every file it planned, in full, and the room is free, the results go to the persona, who replies as on any turn. If a reply was in progress, or a session is being saved or opened, the card waits with **Send to** the persona. A search that did not read everything is never sent for you: one you stopped, one cut short by a changed API key or a provider that refused its calls, or one where a read failed, a reply was cut off, or a read did not fit the model's window and was not sent. The card shows what was found and what was not searched, with **Send partial results to** the persona, **Open report** and **Discard**. If sending fails, the results stay on the card and you can send them again without searching again.

On a partial Passage Search card, you can see which files the persona missed and why. **Retry failed reads** shows the estimated cost of another pass over the missing reads. Approve it to add any new findings to the held result. Changed files are skipped. If every read finishes and the room is free, the card sends the combined result to the persona. You can also choose **Send partial results** to share what the search already found.

**Open report** saves a Markdown report in prose-minion/reports/ and opens it: what was read, the labels with their counts, and every instance with its file, line and quote. When there are more instances than fit in the persona's message, it is sent an even spread of them and told so; the report has them all. If not even a summary of the results fits in what is left of the persona's conversation, nothing is sent and the card says so; open the report instead.

Each Workshop room can hold up to four results that have not been sent. With four waiting, **Run** on another card says so and searches nothing: send or discard one first. The results stay with their room while its tab is open, even when you switch tabs. A rewind that keeps the card unchanged keeps its results, so they can be sent again; opening a session, even the same one again, or starting a new room drops them. A branch opens its own tab. Unsent results stay in the original tab. After a reload the card can be run again, and a delivered card says the report is no longer held.

## A category search a persona asks for

Ask your host or guest to look for a category such as emotion verbs, or for two- or three-word phrases that convey hesitation. A Category Search model picks possible matches, and Workshop counts the matches in your text. The persona can search this room’s excerpt, configured groups or files in those groups. A request can set relevance, words or phrases, and a maximum number of terms.

The card shows the category, places, sections for the persona, number of planned calls and an approximate price when available. The search uses the **Category Search** model from Settings. Press **Run** to approve it. If the files or the estimate changed, review the new plan and press **Run** again. Use **Stop** on the card to stop this room’s search. The sidebar has its own Stop control.

When it completes in an idle room, the persona normally receives a summary with each term’s count and up to three examples per term. Ask for counts by file or for just the summary to save space. The search sends whole terms that fit in the conversation. If it skipped files, reached the word limit, lost a batch or you stopped it, use **Send partial results** to share what it found. **Open report** opens the full results, including terms that did not fit in the persona’s conversation. The same room and rewind rules apply to both kinds of search. For an incomplete search, the report shows how many candidates were checked in completed batches and how many never reached the model.

## A passage read aloud

Ask your host or a guest what a passage sounds like, or to pick one worth hearing. A persona can ask for the pinned excerpt, a passage quoted from it, or lines of a file in your context groups to be read aloud. It says what to read, never how: the voice, how it's read and the price are yours.

The card shows how the passage starts and ends, where it is, and what one reading would cost. Pick a **Voice** and the direction above **Generate**, as you do in [Read aloud](sidebar-tools.md#read-aloud) in the sidebar. They're the same choices, so a change in one place changes the other. The voice model is chosen in Settings or the sidebar. **Generate** buys the reading at the price shown. If the price, your choices or the passage changed, nothing is sent and the card says so. **Cancel** turns the request down for good.

While the audio is made, **Stop** ends the wait. A stopped call can still be charged in full, and the card says what it cost once OpenRouter reports it. When the audio arrives, press **Play**. Starting one player pauses any other in the window. **Generate again…** offers another reading and keeps this one until the new one arrives. **Delete audio** removes it.

The audio is kept on your computer, outside your project and the session's file, with the newest 20 readings. In a Remote or WSL window it is on the remote machine. A session opened on another computer, or after the audio was cleared, says it's no longer available and offers to make it again. If the file has changed since the persona asked, ask again to hear it as it stands. The persona can't hear the audio and isn't told whether you made it, so tell it what you heard.

## When a persona's request doesn't go through

A persona asks for things by writing a request at the end of its reply: a passage or category search, a passage to be read aloud, a suggested file edit, a memory note, a context-path suggestion, a to-do change, a link to a message, or highlights. When Prose Minion can't use one, the reply says only what did land, and a warning appears under it, centered, such as "**Jill's passage search couldn't run:** it named a group that isn't one of your context groups." A reply that dropped several requests lists each kind on its own line, and counts come first when some landed: "2 of Jill's 3 suggested edits couldn't be shown". A request whose tag is misspelled, such as one written without its `prose-minion` prefix, counts as one that couldn't be read. A dropped reaction never warns.

The warning names no group, file or quoted text: only what kind of request it was and why it couldn't be used. The persona is told what happened with your next message, as before.

Press **Dismiss** to remove the warning. Nothing is left behind, and the persona isn't told. Once you've sent another message, the warning says the persona was told with it. If the kind of request was turned off, it says where to turn it on. If the persona has left the conversation, it says that too.

## Try again on a request

While the reply is the conversation's latest, a warning about a dropped request offers **Try again**, which asks the persona to send that request again. The persona is told why it didn't go through and is shown the request it wrote. When it named a group or a file that isn't configured, the nearest configured names come with it ("Did you mean…"). The button reads "Asking Jill again…" while the persona answers; Stop in the composer stops it, and the warning stays as it was. Each press is one attempt.

If the persona answers with only the request, its card appears under the original reply, and that reply's token count includes the second answer. If the persona also writes something, your request shows as a line in the conversation and the answer as its own reply. If the request is dropped again, the warning says so under the same reply. Rewind to before the retry and the warning comes back with Try again.

For a passage or category search, Try again also asks the helper (`proseMinion.workshop.toolCallRepair`, on by default) to correct the request's form. The helper sees only the request's shape: its question, category, patterns and file names are replaced with numbered placeholders before anything is sent, and a group name shows only when it is one of your configured groups. Prose Minion checks a correction with the same code that refused the request, and the persona sees it only if that check passes, with a line saying what changed. Prose Minion never sends a correction itself: the persona decides what to send. Each correction is a small call on the helper's model. Turn the setting off to retry without it.

When the response limit cut a request off, raise `proseMinion.maxTokens` before you press Try again: the persona answers under the same limit. It sends only the request, so a request that shared its reply with a long message may fit on its own.

Try again isn't offered for highlights, once you've sent another message, when the kind of request is turned off, or when the persona has left the conversation.

The same setting covers a persona's capability requests, such as reading a project file or looking up a word. When Prose Minion can't read one, the persona is told why and asked again while it is still answering, and with the setting on, the helper's checked correction comes with the reason. You see only the reply taking a moment longer. A persona that writes a request meant for the end of a reply (a passage search, a suggested edit) as a capability request is shown that request's form instead, with no helper call.

## Highlight passages in the excerpt file

To highlight the current excerpt, pin a file as your Workshop excerpt, or select text from a file and choose **Send to New Workshop Excerpt**. Ask your host or guest to “Highlight the lines Fresh called predictable and leave a note on each” or “Highlight where Mara puts on the blue sweater.” A persona can also propose a set when specific passages would help with the writing task you are discussing. It can use the conversation, an attached report or a Lightbox reading to find places in the excerpt's file. A reply can propose up to 24 places. If the persona finds more, it tells you and waits for you to ask for another set. To mark a different file, name it and its configured project group in your request.

Workshop asks before it keeps a set. The question names the set, the number of highlights and the file. Choose **Apply highlights** to save it with the reply or **Skip** to discard it. If the excerpt's file is already open, applying the set draws its read-only marks in the editor. Hover a mark to read its note, or use the **Problems** panel and **F8** to visit the marks. Workshop checks each quote against the live file. When a quote appears more than once, the persona can give the words around it, and Workshop uses them to find the right place. A quote it cannot find, one that is still ambiguous, or one inside protected markup such as code or a link target is left out.

Sets from different replies can appear together. A reply with a kept set shows the set’s title and highlight count in its footer, with **Show** and **Clear**. Use **Clear** to remove that set’s current marks, or run **Prose Minion: Clear All Workshop Highlights** from the Command Palette to clear all Workshop marks in the window. **Show** on a reply opens the source file if needed and directly redraws that set against the live text.

When you reopen a saved conversation, Workshop may offer to restore its kept sets for the excerpt. If the release notice is open, close it to see the question. Choose **Restore highlights** to redraw the offered sets, **Not now** to skip this opening, or **Don’t ask again for these highlights** to skip future prompts for the offered sets. New sets you keep can still appear in a future restore prompt. **Show** remains available on each saved reply.

## Highlight passages in a configured file

Ask your host or guest, “In chapter two, highlight each place Mara changes her mind and leave a note explaining what tipped you off.” Name a file in one of your configured project groups. The persona can propose highlights there even when the file is closed or the room has no excerpt. Each reply can mark one file. Ask for a second file in a follow-up.

Without a named target, the marks go in the pinned excerpt’s source file. If your excerpt was pasted or the room has no excerpt, name a configured file in your request. A **Selected Text** pill can show the persona *what* to look for. The file named in the proposal, or the pinned excerpt’s source when none is named, determines *where* the marks go.

Check the filename when Workshop asks **Apply highlights**. Workshop checks that the target is still the same file before keeping the set. On the reply, **Show** opens the file if needed and places the marks against its current text. **Clear** removes that set’s marks and leaves the set on the reply so you can show it again.

## Read file Problems

Ask a Workshop host or guest “What’s marked in the editor for this excerpt?” or “Read the Problems for Chapter Two.” The persona can read the current **Problems** for the excerpt's file or a configured project file, including highlights made in another Workshop tab in the same VS Code window. It can distinguish Workshop highlights, Proofread, Craft Flags, and other publishers by source.

The read uses the diagnostics published for that file. When the file is open, the persona may also see a short quote from the current marked text, including unsaved changes. The read is private to the persona that asked, and the **File Problems** card records a count. Ask again for an updated read after editing or clearing marks.

## Suggested file edits

Under **Conversation settings → Behavior**, **Suggested file edits** controls whether a persona may propose changes to project files. Each card shows changes against a specific file. Inspect the card and choose **Apply**, **Review in editor…**, or **Decline**. Apply makes an undoable change in the editor; save the file to keep the change. When a reply describes small fixes or offers a rewrite, select its footer chip to ask that author to turn the offer into edit cards.

If protected Markdown blocks an edit or a quote no longer matches the file, choose **Copy replacement** to paste the proposed text yourself. If only some changes went through, look for this option beside replacements marked **Not applied**. Deletions have no text to copy.

When a persona proposes a memory note, file edit, context-path change or paid search, the Workshop tells that persona on its next relevant turn how many proposals reached you and why any were dropped. For to-do changes it can also report how many were made, are still being saved, or could not be written. For Passage Search and Category Search, the first feedback tells the persona whether you received the request card. The search findings arrive in a later turn.

### Create a new file

Ask for a new character note, a theme document or a chapter. **Suggested file edits** controls these suggestions too. A new Markdown or plain-text file can go in any configured project group. If the path falls outside that group, ask for a project location first. Open exactly one trusted local folder in VS Code desktop. Workshop cannot create a file with multiple workspace folders open. It refuses links and ambiguous paths.

**Create and Remove are unavailable on Windows**, including on cards from a saved conversation. Workshop needs VS Code desktop on macOS or Linux and a local drive that can safely publish a complete file without replacing another. You can still decline a suggestion, copy its contents into a file you save yourself or request edits to an existing file.

Review the group, path and any new folders. Expand **Proposed contents** to read the whole file, up to 65,536 characters including any front matter. A reply that long needs a higher `proseMinion.maxTokens` than its 10,000-token default. At the default, a reply stops near 40,000 characters: the warning under it says the suggestion was cut off at the response limit, and the persona is told the same. **Decline** leaves the project alone. **Create** makes missing folders and saves the file to disk. Workshop opens it beside the conversation. Use **Open** to return to it. If another file takes that name, Workshop leaves it untouched. Ask for an edit instead.

**Remove** asks you to confirm **Move to Trash**. Workshop checks the file again, including unsaved edits in this window. Changed files stay in place. If Trash is unavailable or Workshop cannot verify its original file, inspect the project folder yourself. Check other windows for unsaved work too.

Folders stay in place after Remove. If Create stops partway through, any folders already made stay in place too. Workshop cannot verify which folders it made. Removing a folder could also move a new arrival to Trash or leave a changed or populated folder without a safe way back.

**Restore may put the file in a hidden folder.** To recover it, drag the file from Trash to the project folder shown on the card. Recreate missing folders in your file manager first. If the name is taken, keep both files. If you already used Restore, return to Workshop. **Show in file manager** appears when Workshop can verify a recovered item or a holding folder.

If an action says **Unknown**, check your project and Trash before doing anything else. An interrupted removal can leave another writer’s file in the holding folder. Inspect the item before moving it. Reopening the conversation never repeats an interrupted action.

**Before committing or sharing this project**, check for hidden folders if an action was interrupted or private cleanup failed. A folder starting with `.pm-create-` beside the proposed file may contain draft text. A folder starting with `.pm-remove-` in the project root may hold a file under `out`. Inspect each item before moving or deleting it. Keep any work you need and leave these folders out of your commit. Workshop leaves these folders alone when it starts.

## Conversation widgets

Choose a widget in the Workshop to explore an idea before committing it to the conversation. **Gesture Playground** explores a gesture's associations and alternatives. **Creative Variations Explorer** compares different versions of a passage while preserving the constraints you specify. **Show vs. Tell Playground** moves a beat between stating and inhabiting it. Select the choices that fit and commit the result to the thread. These actions leave the manuscript for you to edit. The widget model setting controls model-powered widget generation.

In **Gesture Playground**, **Write the Gesture Dictionary first** starts on. Leave it on for a craft scan followed by alternatives, or turn it off to generate alternatives directly. Workshop remembers this preference in the window. Changing it keeps the result on screen. **Regenerate all** uses the new choice. **More gestures** adds alternatives using the dictionary already on screen, if there is one.

Select a direction to commit it to the conversation. When the result includes a dictionary, you can also choose **Include the full Gesture Dictionary for the room**. An alternatives-only result can be committed on its own. Reopen a committed chip to see the choices it held.

## Lexical Gravity

Open **Lexical Gravity** in Widgets to explore how a lens changes which details, vocabulary and associations a passage foregrounds. Preview it, adjust its weight and reach, and install it as a standing influence until you remove it. A lens build can offer the usable candidates even when some returned candidates fail validation. A count tells you how many could not be used. The preview and builder accept supported minor JSON formatting mistakes when the original content can be preserved.

Ask a host or guest what lenses are available. The persona uses lens.catalog to page through built-in and readable project lenses, 50 per page. Built-ins win duplicate slugs. With no usable project folder it can still list built-ins. With a slug, lens.read returns whole requested sections as room permits. These are private reads for the requesting persona. Looking up a lens does not install it.

## A file's git history

If the project is a git repository, a host or guest can read the history of the excerpt's file or of any configured project file. There is no setting: ask, for example, what you cut from a chapter since last week, or how a new ending differs from the one you committed in March. The persona uses history.log to list a file's commits, newest first, 20 per page, with each commit's short id, date, author and subject. It uses history.diff to compare two commits, or a commit with the file as currently saved on disk. Unsaved changes in the editor are not included. A diff matches paragraphs first, then marks the words that changed inside a paragraph, and continues across calls when the conversation window is short. A diff is shared with the room when the reply commits and appears under **Read in**; the list of commits stays private to the persona. History is read through VS Code's built-in Git extension, so git must be installed and enabled, and the workspace must be trusted. The history does not follow a file across a rename: a renamed file's history starts at its rename.

## Clear Workshop highlights

Run **Prose Minion: Clear All Workshop Highlights** from the Command Palette to clear Workshop highlights in every file in the current window. For marks in just one set, use **Clear** on its reply. Use **Show** there to reopen the source file if needed and bring its set back.

## Measuring prose

Ask a Workshop host or guest “How often do I use *just* in this excerpt and the chapters folder?” or “Where do my sentences get long in the Selected Text?” Each measurement uses one of the persona's tool calls for the turn. It runs locally without a separate model call. Its result adds billable input to the persona's next model request. Name the pinned excerpt, attach Selected Text to the message, or identify a configured group or file. You can combine sources, including more than one Selected Text attachment, and narrow a group to matching files. Overlapping group and file choices count the same file once. The pinned excerpt and each Selected Text are independent sources. If they overlap one another or a file you also include, the shared words count again. The report tells you how many sources it measured and how many it could not read.

Prose statistics, style flags, frequency and word search accept up to 100 sources and 1 MiB per source. Narrow a group by asking for a folder or filename pattern. The persona uses the group’s `match` attribute. For a file above the size limit, select a smaller passage.

When the pinned excerpt or a Selected Text attachment was clipped, the report says how many words were kept out of the original. Those counts cover the retained portion. To measure the whole configured file, ask the persona to use its catalog path in place of the excerpt.

- **Prose statistics** gives the totals and readability measures. It uses the publishing standard in Settings when a genre comparison is available. Ask for the sentence table to see each line's source and sentence ID, excerpt, word count and pause lengths in words. A comma, semicolon, en dash, em dash, double hyphen, ellipsis or sentence-ending mark can end a pause unit. A hyphenated word stays together. The sentence table keeps decimal numbers together. The summary follows Metrics and counts a decimal point as a sentence boundary, so its sentence count can be higher.
- **Style flags** gives the types detected with their counts and examples. **Word frequency** gives ranked counts and the lists enabled in your frequency settings, such as parts of speech and repeated word pairs.
- **Word search** finds occurrences in context and groups nearby matches. It follows your Word Search settings for case sensitivity, surrounding words and clusters. Phrases and clusters stay within their source.
- **Cadence** measures syllables and stress. Ask “Do these sentences end on the same beat?” or “Where do the consonants bunch up?” The persona can run `measure.cadence` on the same sources as the sentence table. Each sentence keeps its source-local ID, so you can match the counts to the passage across pages.

For a chapter, ask for the **summary** first. It gives totals for sentences, syllables, twins, sags and pileups in each source, counts by terminal stress, and the median and longest breath in syllables. It lists each sentence with a twin, a sag or a pileup of 5 or more consonants. Source totals count all pileups and give the heavier count separately. Cadence accepts up to 64 KiB total across all source texts (UTF-8). A catalog file above 64 KiB is refused before reading. If the request is too large, ask for one chapter or a shorter passage.

Use **sentences**, the default view, for the compact stress map, syllable count, ending, twin and counts of sags, breaths and all pileups per sentence. Ask for **words** to see the individual word pronunciations, sag positions, breath lengths and consonant pileups for specific lines. Use the same sources in the same order and name 1 to 8 sentence IDs from the scan. After an edit or a change of source order, ask for a fresh scan before following up on a sentence ID.

Read a cadence row from left to right. The syllable total includes estimated syllables in unfamiliar words. In the stress map, **0** is weak, **1** is primary stress, **2** is secondary stress, and **?** marks an estimated syllable with unknown stress. A **twin** names the preceding sentence in that source when both stress maps are fully known and have the same syllable count and stressed positions. Primary and secondary stress both count as stressed here. A **sag** gives the start and length of a run of at least three known weak syllables. **Terminal stress** tells whether the last beat is stressed, weak, unknown or absent. **Breaths** count syllables between pauses. A **pileup** gives the number of consonant sounds where two adjacent words meet in the same breath, at least one from each word and at least three in total.

A whole-word entry in `proseMinion.cadence.pronunciations` takes precedence, followed by the dictionary. An unlisted singular possessive takes its known base’s stress. Straight and curly apostrophes both work. A sibilant ending adds a weak syllable, as in *Jones’s*. Other endings add one consonant, as in *Dinah’s*. A plural possessive is read as its plural, so an unlisted plural name stays unknown. For an unlisted hyphenated compound like *tea-cup*, each part keeps its dictionary stress. If any part is unknown, the whole compound has unknown stress.

The part-of-speech tagger can soften function words or choose a noun or verb reading of *record*. Unfamiliar words get a fallback count with unknown stress and at least one beat each. **1984** contributes one **?**, and **3.5** contributes two, one for each group of digits. Reading a number aloud can take more syllables. Dictionary entries describe words spoken in isolation. Dialect and emphasis can change a reading. See **Project pronunciations** for the Workspace Settings example.

The persona can continue through a long table in the same turn. A page holds up to 200 complete rows and may be shorter to fit the available conversation window. Each page uses the original measurement, even if you edit the document. Once the persona's reply commits, the other participants can read the measurements it shared, including a partial table.

## Word search in Workshop

**Word search** answers questions like “How often do I use this phrase?” and “Which chapters use it most?” By default the persona gets a summary and a table of counts by word and file. Ask for context to see individual hits or clusters to see nearby groups. A follow-up page keeps the same sections and measured text. Start a new measurement to change sections.

## Project pronunciations

Workshop and the [Cadence sidebar](sidebar-tools.md#cadence) share the same pronunciation list across every folder in a workspace. To set a word’s stress in **Metrics → Cadence**, choose the word from its sentence details, set its syllables and beats, then choose **Save for this project**. The sidebar remeasures the passage. Use **Pronunciations in this project** to edit or remove an entry. You can also open **Preferences: Open Workspace Settings (JSON)** and add this property to the workspace settings object.

```json
{
  "proseMinion.cadence.pronunciations": {
    "Dinah": "D AY1 N AH0"
  }
}
```

Use either CMU ARPABET sounds for a whole word or one space-separated stress digit per syllable. **0** means weak, **1** primary stress and **2** secondary stress. In ARPABET, mark each vowel with its stress digit. *Dinah* has two syllables, stressed on the first, and explicit consonant sounds for measuring pileups. To add *Quillaby* with three syllables and stress on the first, add `"Quillaby": "1 0 0"` to the same list. It supplies no consonant sounds, so Cadence skips pileups at its edges.

Cadence considers the first 128 entries, with up to 64 characters per name and 32 phonemes per pronunciation. A stress-only entry can contain up to 32 stress digits. Measured shows how many project entries Cadence skipped. Check Workspace Settings for invalid names or pronunciations, duplicate names, or entries beyond the first 128. When the list is full, you can edit existing entries or remove one to make room. Names can include an internal hyphen or apostrophe. Case and straight or curly apostrophes match, and the first valid spelling of a normalized name wins.

Cadence checks the whole word in the project list first, then the dictionary. A listed name also supplies the base for an unlisted singular possessive, so the example covers *Dinah’s* as well. For an unlisted hyphenated compound, cadence looks up each part. If lookup fails, a fallback estimates the syllable count and marks its stress unknown. Dictionary stress describes a word spoken in isolation. A speaker's dialect, the surrounding words and the way a line is delivered can change what you hear.
