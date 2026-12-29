# Prose Minion

## About this reference

Reference version: 2.21.1

Open Prose Minion in the VS Code activity bar for the Assistant, Search, Metrics and Dictionary. Open Workshop for an ongoing conversation about a draft. Use **New Workshop Tab** to keep a second room open beside it. Open Lightbox for a board of measurements and readings about one chapter. For proofreading and line notes, right-click a Markdown or plain-text editor and open the Prose Minion submenu.

Any Workshop host or guest can look up a product question with help.search and read the matching section with help.read. Ask for the section behind an answer. A persona can also answer "What's new?" or "When did this change?" from the release notes that ship with Prose Minion: it reads the newest release's notes, or searches every release for a feature's name, and names the release it read. See the [Prose Minion README](https://github.com/okeylanders/prose-minion-vscode/blob/main/apps/vscode-extension/README.md) for the latest release highlights and the [extension changelog](https://github.com/okeylanders/prose-minion-vscode/blob/main/apps/vscode-extension/CHANGELOG.md) for every release.

## What's new in 2.21.1

2.21.0 was not published on its own. Everything in it is here.

Choose **Sessions → Saved reports…** in the Workshop to see every report Prose Minion has saved on your files. Group them by file, date or tool, search their names or their text, and open one without running the tool again. See **All your saved reports** in the Workshop help.

Two new writing tools join **Craft & Voice**. **Restraint & Resonance** asks what a passage could lose so its strongest lines are heard, and **Verbs & Vitality** asks where each sentence's energy sits. See **Restraint & Resonance** and **Verbs & Vitality** in the Assistant's help.

Reports no longer come back empty because the model used up its limit thinking. **Max Tokens** is now the length of the reply, and thinking gets its own room on top, which is billed too. If a model still spends everything thinking, you're told why and nothing is built on it. See **Settings and models** and **Speed, price and reasoning**.

If you use your own OpenAI or Anthropic key through OpenRouter, a cost now says what that provider charged you instead of "$0.00", with an estimate marked "≈" when the charge wasn't reported. See **Using your OpenAI or Claude account**.

A Workshop tab you never used leaves nothing under **Unsaved Sessions**, and opening a saved session from it uses that tab. Decision Points leaves plain *said*, *told* and *asked* alone. Files Workshop creates, and saved reports, get your system's normal permissions. Nine more models join the pickers.

Small fixes: a saved report opened in the Assistant is formatted, with **Copy** and **Save** in its corner. Lists show their bullets and numbers, and links look like links. After a restart, a whole file chosen as the excerpt keeps its name over the text, and the Assistant finds a restored file's saved reports again. With automatic saving off, it says so. **Save session** keeps the helper's topics when its suggested name can't be used. Opening a session that a newer version may have saved tells you to update.

**Update every computer that shares a project before opening its sessions.** 2.20.0 can't open a session once 2.21.1 has replied in it. See **Saved sessions across versions and windows** in the Workshop help. The Workshop startup tour opens again after this update, with the 2.21 pages first.

## What's new in 2.20.0

Prose Minion now keeps a copy of each finished analysis of a file or selection. In the Assistant, select **Saved reports** beside the file name to open an earlier report without running the tool again. Ask a persona to check saved reports or past dictionary entries first, or to run a batch of reports across your chapters; the batch card shows the price before you press **Run**. See **Saved reports** and **Run a batch of reports** in the Workshop help.

A persona can propose a new project file, such as a character note or a chapter, and you choose **Create** or **Decline**. **Remove** moves an unchanged file to the Trash. Create is unavailable on Windows for now. See **Create a new file** in the Workshop help.

A persona can ask to run Proofread or Craft Flags on a file. The card shows the scope and price, and the flags appear in the editor. See **Ask for Proofread or Craft Flags**.

A persona's project search pages through every match, a file read can carry line numbers, and search results send only the sections a persona asks for. Context files are full-width rows, and Save session can suggest a name after a Tools run.

See **Saved sessions across versions and windows** in the Workshop help for upgrade guidance.

## What's new in 2.19.0

2.18.0 was not published on its own, so if you are updating from 2.17.0, read **What's new in 2.18.0** below too.

Attach images to a Workshop message: choose **Attach image…** in the composer's **+** menu, paste an image, or drop image files on the composer. A model that can see images is sent the picture; the model browser marks those models **sees images**, and a send to one that can't is refused before anything goes out. See **Images on a message** in the Workshop help.

The Workshop and Lightbox tabs now follow your VS Code theme, light, dark or high contrast, as the sidebar does. One **Theme** setting covers them all, with a toggle in each tab's header. The setting was renamed, so if you had pinned warm-dark, pin it again. See **Appearance and diagnostics**.

When a persona sees a clear next step, it can suggest your next message as faint text in the empty message box: **Tab** takes it, **Esc** dismisses it. Turn on **Drawings in replies** under **Conversation settings → Advanced** and a persona can draw a diagram or a small sketch in its reply; drawings are off by default. Ask a persona "What's new?" and it answers from these release notes.

A Workshop tab now follows its session file on disk. After a `git pull` or a save in another window, a tab with nothing unsaved reloads; one with unsaved work keeps it and asks. See **When a session file changes on disk**. A persona's search of your saved sessions now pages through all of them.

The Workshop startup tour opens again after this update, with the 2.19.0 pages first and 2.18.0's after them. See **Saved sessions across versions and windows** in the Workshop help for upgrade and rollback guidance.

## What's new in 2.18.0

Open **Metrics → Cadence** and press **Measure** to see a passage's stress, sags, consonant pileups, breaths and twin sentences, counted locally for free. **Rhythm reading** shows a price, then asks a model whether the rhythm serves the moment. **Scansion** in Writing Tools, or **Scansion Report** on the Cadence tab, measures a passage first and writes a full report that opens with a quick diagnostic and cites file lines when it knows them. A Workshop persona can measure your prose too: word frequency, style flags, sentence lengths, word search and cadence, run locally.

**Save session** starts with a name built from the excerpt's file, the host persona and the day the room started, and the helper can suggest a few words for the middle and draft the topics. Each session can carry a summary of its topics and the changes it made. **Sessions → To-dos…** and **Sessions → Reactions…** open one screen with **Bookmarks…**, listing every to-do and every reacted message across your sessions.

When a persona's request can't be used, a warning under its reply says why, with **Dismiss** and, on the latest reply, **Try again**. A persona can link to a saved session or a message in one, and the link opens in another tab. Press **Ctrl+F** (**⌘F** on macOS) to find a message in the open conversation, or ask a persona to search it. **Searched** under **Read in** lists the searches personas ran. Opening a saved session never replaces a room with work in it: the session opens in another tab instead.

In the Assistant, **Choose file** uses a whole file as the excerpt, and a pasted excerpt can find its file in your Chapters and Manuscript. Branch from any room into a new tab, remove all context files before the first message, and let personas highlight any configured file. **Using your OpenAI or Claude account** explains Bring Your Own Key billing through OpenRouter.

The Workshop startup tour that came with 2.18.0 listed its pages first. See **Saved sessions across versions and windows** in the Workshop help for upgrade and rollback guidance.

## What's new in 2.17.0

Open a second Workshop tab to discuss another chapter while the first room keeps working. Use the sidebar menu to return to recent saved sessions or reopen a closed room with recoverable work. **Branch from here** opens an unsaved copy at that turn in a new tab, even when the original room is unsaved.

Use **Pin** to keep the model, speed tier and reasoning level with a Workshop session. The model picker shows available choices and prices. The footer shows an estimated cache time where available, and a reply shows its tier, tokens and billed cost when OpenRouter reports them.

Ask a persona to highlight passages in the excerpt's file, read the current Problems for a file or propose a Category Search. Long pastes can be sent as message attachments. A persona can answer in several bubbles, and you can react to each part.

The cache clock, **Tokens Processed** and your OpenRouter balance now sit below the Workshop composer. Passage Search in the sidebar uses the same scope layout as Category Search and has its own model selector. Tools where you have not chosen a model start on new defaults (see Settings and models). Craft Flags asks for reasoning whenever the model supports it.

The Workshop startup tour opens again after this update, with the 2.17.0 pages first. See **Earlier turns and saved sessions** in the Workshop help for upgrade and rollback guidance.

## What's new in 2.16.0

In **Search → Passage Search**, ask where a gesture, image or kind of scene recurs. Choose the files, estimate the model calls and cost, then run the search. Each match has a quote checked against its source. A Workshop persona can propose the same search for your approval. A complete search can go straight back to the persona. If it stops early, you decide whether to send the partial results.

A Workshop host or guest can mark to-dos **Done** or **Dismissed** across saved sessions and compare a draft with a committed Git revision. If the chapter you want is missing from the project picker, ask the persona to help configure your context paths, or choose **Suggest from my folders** in Settings. Review the matching files before you apply the patterns.

The Workshop startup tour introduces these features. Use the arrows or dots to move between notices. Choose **Don’t show again** and then **Dismiss** to hide this edition on this machine. The next revised tour can appear after an update.

## Settings and models

Open Settings from the Prose Minion sidebar header, or run Prose Minion: Settings from the Command Palette. Add an OpenRouter API key for model-powered tools. VS Code keeps the key in secret storage. Metrics, ordinary Word Search and Lightbox measurements run locally.

Choose the assistant model for the Assistant and Workshop personas. Dictionary, Context, Category Search, conversation widgets and Proofread have separate model choices. Lightbox readings and Craft Flags follow the assistant model while their own model settings are empty. Passage Search follows Category Search until you choose a separate Passage Search model. Memory drafts and context-path suggestions use the helper model, which follows Proofread until you choose one. The model picker and Model Explorer let you inspect choices. Each reply's header identifies the model used.

Where you have not chosen a model, the Assistant, Workshop personas and conversation widgets use Claude Sonnet 5.5, Dictionary uses Claude Haiku 5.5 and Context uses GPT-6.2 Sol. A model you already chose stays in place. Sonnet 5.5 and GPT-6.2 Sol always reason, which can add response time and tokens.

Temperature controls variation in generation. Max Tokens limits the length of a reply. A model that thinks before it answers gets extra room for that, set by its Reasoning level, and the thinking is billed on top. If a model still spends all its room thinking, you see why instead of an empty reply. Lower its Reasoning, raise Max Tokens or choose another model. In the Workshop, the persona doesn't comment on a report that never came. The Dictionary doesn't save that lookup, and a fast entry names the sections it is missing. Context window trimming sizes the input for supported analysis tools. Include craft guides adds writing guidance at the cost of input tokens. Retained Claude conversations can reuse cached input. Choose a five-minute or one-hour cache in General settings. When you reopen a saved Workshop conversation, it keeps its OpenRouter routing key. If its estimated cache window is still open on the selected model, the Workshop clock shows the remaining time. A branch or rewind can reuse the shared prompt prefix within that window. The cached count on a reply shows the reuse the provider actually reported.

## Saved reports

In the Assistant sidebar, select **Saved reports** beside the file name. The count includes every saved version for that file. To see every saved report in the project, choose **Sessions → Saved reports…** in the Workshop ([All your saved reports](workshop.md#all-your-saved-reports)). The Assistant uses your excerpt’s source first. Without a source it uses the active editor file. Use **Choose file** to switch files or pick a source when none is available.

**Newest per tool** shows the latest result from each tool. **All versions** includes earlier runs. **Open** shows the report, formatted as the Assistant shows a result, without running the analysis again. In its corner, **Copy** takes the report's text and **Save** writes a copy under `prose-minion/assistant/` and opens it. **Delete** asks for confirmation and removes just that report. Your manuscript and other versions stay intact. Unreadable reports stay on disk.

Choosing **Run** on a [Workshop batch](workshop.md#run-a-batch-of-reports) saves each successful result here, even with automatic saving off.

By default, the Assistant and Workshop keep a copy of each completed analysis of a file or a verified selection. A persona can use any Assistant tool on one configured file. A pasted passage without a verified source and text a persona supplies or prepends do not create a file report. Copy and the Assistant’s dated Markdown Save still work as before. Turn off `proseMinion.reports.saveAutomatically` to stop new automatic copies. A User setting of off wins even if the workspace turns it on. While it is off, the Assistant shows **Automatic saving is off** beside **Saved reports**, and **Open setting** takes you to it. Turning it back on saves new analyses only. You can still open existing reports.

When a finished analysis of a file isn't saved, a line beside the result says **Report not saved** and why, in the Assistant and the Workshop alike. For example, the text may no longer be an exact copy of what's in the file, or the analysis may have stopped before the end. Pasted text has no file to save against, so it shows no line. Nor does a result while automatic saving is off; the Assistant and the Workshop's **Reports** tab say that once, with **Open setting**.

In a supported local workspace with one folder, each report has its own file under `prose-minion/reports/files/`. A report can quote your manuscript. Check these files before sharing the project or committing it to Git. To keep temporary work and recovery copies out of Git, add `prose-minion/reports/files/*/.stage-*/` and `prose-minion/reports/files/*/.claim-*/` to your project’s `.gitignore`. Leave these folders in place while checking for missing reports.

**Session only** means reports stay in this window until you change workspace folders or close it. This applies with no folder or multiple folders, in Remote and WSL, through linked folders and on providers or drives where safe publication cannot be verified. This can include removable and network drives. To keep new reports on disk, open the real project folder directly on a supported local drive. Session reports stay separate. If a save fails after storage was selected, the analysis remains available in the Assistant or the chat.

A report is current when the saved file or the selected span still matches the text that was analyzed. A change elsewhere can leave a selection current. **From unsaved text** marks a verified excerpt that differed from disk during analysis. Saving the matching text makes the report current. Repeating a tool keeps both results. Reports stay with the old path when you rename a file.

## Using your OpenAI or Claude account

Prose Minion reaches its models through OpenRouter, so it always needs an OpenRouter API key. To have requests for OpenAI or Anthropic (Claude) models billed to your own account with that company, add that company's API key to OpenRouter's Bring Your Own Key (BYOK) settings. OpenRouter then sends those requests with your key, and the provider bills you for them. OpenRouter may charge a small fee for BYOK use beyond a free allowance, and its terms change, so check [OpenRouter's BYOK guide](https://openrouter.ai/docs/guides/overview/auth/byok) for the current ones. There you also choose whether OpenRouter falls back to its own capacity when your key runs out or fails.

BYOK needs an API key from the provider's developer platform: OpenAI's API platform or Anthropic's Console. A ChatGPT or Claude subscription is not an API key, and it can't be used this way.

When a request runs on your own key, Prose Minion shows what the provider charged you, never "$0.00": for example **$0.04, billed to your OpenAI key**. OpenRouter reports that charge with the request. When it doesn't, Prose Minion estimates it from the request's tokens at the model's listed rates, cache reads and writes included, and marks it: **≈ $0.04, estimated, billed to your Anthropic key**. An estimate uses today's listed rates, so it can change when a price does. Without a listed rate it reads **Cost unavailable**, never a guess. If OpenRouter charged its own BYOK fee, the fee shows beside the provider's charge. OpenRouter can still serve a request from its own capacity, for example a model only another host offers, and that request shows as billed by OpenRouter. A reply that mixes both shows each part and their total. Apart from that fee, requests on your own key don't draw on your OpenRouter balance.

Then choose that provider's models in Prose Minion's Settings as usual, such as an `anthropic/…` or `openai/…` model ID.

## Speed, price and reasoning

In the model picker, select a model. The **Settings for** panel below the model list names the selected model and tool. Choose **Speed & price** and **Reasoning** there. Each choice applies immediately. Select **Done** to close the picker. When you open the picker from Settings or an unpinned room, it remembers your choices for that model and tool. Returning to the model restores them. Each card compares input and output prices per million tokens. **Catalog** marks the published price for that exact model. **Standard** marks a rate shared by its Standard endpoints. If those endpoints disagree, the card shows **pricing unavailable**. The free edition of a model has its own prices and choices.

Economy requests a discounted endpoint. Standard uses ordinary routing. Fast requests a priority endpoint at its advertised price. Percentages are approximate. Availability comes from the model’s endpoints. Economy is unavailable on discounted reduced-precision builds. If Economy is busy, a request can run at Standard and cost more. If the endpoint check fails, select **Try again**. The tool uses Standard while the choices are unavailable. It still sends the reasoning level you picked. If you picked none and the model catalog can’t be reached, the provider’s default applies.

Reasoning shows the levels the model supports. A model that requires reasoning starts at its lowest supported level. Thinking is billed as output, on top of the reply. A price shown before a run counts a typical amount of it, so a run where the model thinks for longer can cost more than shown. If your OpenRouter balance is low, a request can be refused for insufficient credits even when it would have cost less than you have, because OpenRouter reserves the most it could cost, room for thinking included. Add credits, or lower Reasoning or Max Tokens. A speed change starts another cache. Opening the picker from a pinned Workshop room lets you change that room’s model, speed and reasoning. Choosing a new model starts a new cache. See [Pin a model to a session](workshop.md#pin-a-model-to-a-session).

## Appearance and diagnostics

One setting, Theme, sets the palette for the sidebar and the Workshop and Lightbox tabs together. By default they follow your active VS Code color theme, light, dark or high contrast; the coral accent stays. Turn the toggle off to pin Prose Minion's warm-dark palette instead. The toggle sits below the sidebar's header and among each tab's header controls, and every one of them changes the same setting, so the sidebar and any open tab switch at once. Show Token Usage Widget controls the sidebar’s **Tokens Processed** display. The same count appears in the Lightbox header and below the Workshop composer. It totals prompt and completion tokens across all Prose Minion activity in the current VS Code window. Show Debug Output in the sidebar title bar opens the extension's Output channel. The Debug Logging setting may include rejected model replies containing manuscript text in that channel.

## Project files and context paths

Put character sheets, locations, themes, objects, chapter drafts, manuscript files, the project brief and general reference material in the project's folders. In Settings, the context path for each group takes comma-separated glob patterns. The catalog uses matching Markdown and plain-text files. Change the appropriate patterns if a project file is missing in a picker, or let Prose Minion suggest them from your folder names (see Suggest context paths). One chapter per file also makes chapter-level comparisons easier.

The Workshop can keep files as standing context, attach them to one message, or read configured files on demand. Pins supply the starting files for new conversations. Project Memory stores decisions and other durable notes separately. The extension keeps sessions, pinned-context lists, memories, Lightbox boards and Dictionary history under the project's prose-minion folder.

## Suggest context paths

In Settings, the Context Resource Paths section has a **Suggest from my folders** button. When none of the groups finds a file in the open project, a line above it points to it. Pressing it reads the project's folder and file names, never their contents. It skips hidden folders, `node_modules`, build output and the prose-minion folder. The helper model then proposes patterns for each group. This is one paid model call, made only when you press the button.

Before you see anything, Prose Minion checks each proposed pattern against your files with the same rules the pickers use. A pattern that starts at the top of the disk, names a drive, climbs out of the project with `..`, or holds a comma or a backslash is refused. A pattern that matches no file is dropped. When a search can't be completed, the group is left as it is rather than counted as empty.

The review lists each proposed group with its current patterns, the patterns kept, how many files each finds, a few example files, and any files another group would also find. Each group has a checkbox, ticked where something was kept. Groups the suggestion left out keep their patterns. Nothing changes until you press **Apply**, which writes only the ticked groups.

Apply writes to your user settings, so the new patterns apply to all your projects. A group your workspace's own settings file sets is shown but can't be ticked, because a user-level change wouldn't change it in this project; edit the workspace's settings file instead. If a group's patterns changed after the suggestion, or its files no longer match, Apply leaves it as it is and says why. Suggest again to see the current picture.

You can also ask a Workshop persona to work the paths out with you. She can read the current paths, look through the folder names and check patterns, but she can't change a setting. When you agree, she proposes the patterns, and they appear as a card under her reply: the same review, checkboxes and **Apply**, with **Decline** beside it. Applying the card changes your user settings, as the button's review does.
