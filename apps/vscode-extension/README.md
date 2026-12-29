<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/apps/vscode-extension/assets/prose-minion-banner.png" alt="Prose Minion — AI-powered writing tools for VS Code: dialogue, pacing, voice, metrics" width="100%"/>
</p>

<p align="center">
  <a href="https://github.com/okeylanders/prose-minion-vscode/blob/main/apps/vscode-extension/LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--with--Commons--Clause-6b5b4a?style=flat-square" alt="License"/></a>
</p>

<h3 align="center">Workshop your prose where you already write it.</h3>

<p align="center">
  Select an excerpt, attach a context brief built from your own story bible, and run focused craft passes — dialogue, gesture, cliché, continuity, metrics — without leaving VS Code. Bring your own OpenRouter key; Metrics, Word Search, and the Lightbox's measurements need no key at all.
</p>

<p align="center">
  <a href="https://proseminion.app"><img src="https://img.shields.io/badge/Website-proseminion.app-c8552c?style=for-the-badge" alt="Website"/></a>
  <a href="https://proseminion.app/setup-guide"><img src="https://img.shields.io/badge/Setup%20Guide-no%20coding%20required-c8552c?style=for-the-badge" alt="Setup Guide"/></a>
  <a href="https://proseminion.app/examples"><img src="https://img.shields.io/badge/Examples-real%20output-c8552c?style=for-the-badge" alt="Examples"/></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/hero-four-tools.png" alt="The four Prose Minion tools side by side: Assistant, Search, Metrics, and Dictionary" width="100%"/>
</p>

---

## What's new in v2.21.1 — Every report in one place, two new writing tools, and reports that finish

> **Update every computer that shares a project before opening its sessions.** Once a session has a reply made in 2.21.1, 2.20.0 can't open it, whichever OpenRouter key you use. In a project with pinned context, that can be true even before the first reply. 2.21.1 still opens your older sessions, and a session 2.20.0 refuses isn't damaged: it opens once that computer is updated.
>
> 2.20.0 won't tell you that updating is the fix: it says it could not read the session and names an "unknown field", and reports and boards go missing from its lists. Update that computer and they're back.
>
> **Back up first.** Close VS Code and copy each project's entire `prose-minion/sessions/` folder, including any `assets/` folder, to a safe location.

**2.21.0 wasn't published on its own.** Everything in it is here, with a round of fixes.

### Every saved report in one place

In the Workshop, choose **Sessions → Saved reports…** to see every report Prose Minion has saved on your files, from the Assistant, the Workshop and batches. Group them by **File**, **Date** or **Tool**, and show the newest per tool or every version. Search by file or tool name, or for words inside the reports themselves. **Open** reads a report without running the tool again, and an earlier version offers the current one. **Delete** asks first and never touches your chapter.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/17188bbe4a5783712d4c5b27dbe22fc71cee6ace/screenshots/readme/workshop-reports-tab.png" alt="The Workshop’s Saved reports screen on its Reports tab, beside Bookmarks, To-dos, and Reactions, grouped by File: a search box for file names, tools, and report text; Group by File, Date, or Tool; Show with Newest per tool and All versions; Version filters; then chapters/07-a-mad-tea-party.md with its Restraint & Resonance and Verbs & Vitality reports, each with its date, where it came from, model, cost, and Open. Below, the same tab after searching for “pepper”: the Restraint & Resonance report is found by its text, with the words around the match shown under it and the match highlighted. The files, reports, snippets, prices, and model name are demo content." width="100%"/>
</p>

### Two new writing tools

**Restraint & Resonance** is for a passage full of good lines that still feels crowded. It lists the lines to protect, then shows where strong lines compete, where the prose goes on after a moment has landed, and which beats and tags could go. Its changes only cut, use plainer words or move a line. A **Volume Ladder** shows one stretch as written, quieter and plainest.

**Verbs & Vitality** is for sentences that are correct and feel stalled. It asks where each sentence's energy sits: in the verb, or in a noun, a trailing participle, or a hand that acts for its owner. It names the still lines and unusual verbs to keep, then offers a minimal, a structural and a discovery change for each candidate.

Find both under **Craft & Voice** in the Assistant's Writing Tools and the Workshop's **Tools**, or ask a persona to run one.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/1281dcb2ef56b6c395fc8bae584f13a988bf2931/screenshots/readme/writing-tools-restraint-verbs.png" alt="The Workshop’s Writing tools picker showing the Restraint & Resonance and Verbs & Vitality cards beside Scansion under Craft & Voice. Beside it, part of a Restraint & Resonance report: the Volume Ladder, with a stretch as written, a Quieter version, a Plainest version, what is heard and lost at each, and a recommended rung. Below, part of a Verbs & Vitality report: a candidate sentence, where its energy sits, Minimal, Structural, and Discovery versions, a recommendation, and its cost. Both reports are written by hand on made-up Alice-style text to show the format; no model wrote them." width="100%"/>
</p>

### Reports that finish

On the default settings, a model could spend its whole limit thinking and return an empty or cut-off report, and you were still billed. **Max Tokens** is now the length of the reply, and thinking gets its own room on top, set by the model's Reasoning level. That thinking is billed too, so a run can use more tokens than the setting, and prices shown before a run now count a typical amount of it. If a model still spends everything thinking, you're told why and which settings to change, and nothing is built on the missing reply.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/17188bbe4a5783712d4c5b27dbe22fc71cee6ace/screenshots/readme/reports-that-finish.png" alt="The Max Tokens setting, set to 10000, with its description: Maximum length of a reply. A model that thinks first gets extra room for it, set by its Reasoning level, and that thinking is billed on top. A notice appears when a reply is cut off. Beside it, a Fresh run in the Workshop that returned no report: the line reads The model spent 18,000 of its 18,000 output tokens thinking and reached its limit before it wrote a reply. Lower its Reasoning in the model picker, raise Max Tokens in settings, or choose another model. The run and its token counts are demo content." width="100%"/>
</p>

### Costs that say who billed you

If you use your own OpenAI or Anthropic key through OpenRouter, requests on that key used to read "$0.00". Now each cost names who billed it, such as **$0.04, billed to your OpenAI key**. When the provider's charge isn't reported, you see an estimate marked "≈". A reply that mixes your key and OpenRouter's own capacity shows each part. The same words appear on Workshop replies, saved reports, batches, Proofread and Craft Flags, and Lightbox boards.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/0d6f852978f66a3a587458053364e4b086bd375e/screenshots/readme/costs-own-key.png" alt="Two of Jill’s replies in the Workshop. The first has the usage line $0.04 · your Anthropic key. The second reads ≈ $0.0426 · your keys + OpenRouter · 3 calls. Beside them, the second reply’s usage table: one call estimated and billed to your Anthropic key, one billed to your OpenAI key, one billed by OpenRouter, a total, and a sentence listing each part. Below, a saved Restraint & Resonance report’s row in the Reports tab, ending $0.06, billed to your Anthropic key. The conversation, token counts, prices, and model name are demo content." width="100%"/>
</p>

**Untouched tabs leave nothing behind.** Closing a Workshop tab you never used no longer adds an entry to **Unsaved Sessions**, and opening a saved session from one uses that tab.

**Smaller touches.** Decision Points leaves plain *said*, *told* and *asked* alone. Six tools have corrected descriptions in the Workshop's **Tools** picker. Files Workshop creates, and saved reports, get your system's normal permissions.

**Fixes along the way.** A saved report opened in the Assistant is formatted, with **Copy** and **Save** in its corner. Lists show their bullets and numbers, and links look like links, wherever a result or reply is shown. After a restart, a whole file chosen as the excerpt keeps its name over the text, and the Assistant finds a restored file's saved reports again. With automatic saving off, it says so. **Save session** keeps the helper's topics when its suggested name can't be used. A persona gets more chances to correct a request that was turned down. And opening a session that a newer version may have saved now tells you to update.

**New models.** Claude Opus 5.6, Claude Sonnet 5.6, Gemini Helium, Hy4.1 Flash, INTELLECT-4, Mistral 5 Flash, Mistral 5 Nano, Muse Glimmer 1.5 and SubQ Savant 1.5 join the pickers as opt-in choices.

**What calls a model.** Browsing, searching and opening saved reports costs nothing. Each new writing tool makes one model call when you run it, and in the Workshop the persona's take on a report is another.

## What's new in v2.20.0 — Saved reports, files a persona proposes, and editor passes a persona can start

### Saved reports, and a batch of them

Prose Minion now keeps a copy of each finished analysis of a file or a verified selection. In the Assistant, select **Saved reports** beside the file name: **Newest per tool** or **All versions**, **Open** to read a report without running the tool again, and **Delete** to remove one. A report says whether the file, or the lines it read, still match. In a single local project folder each report is its own file under `prose-minion/reports/files/`, so reports can travel with the project. Turn off **Reports: Save Automatically** to stop new copies.

In the Workshop, ask a persona to check saved reports, or an earlier dictionary entry, before it runs anything. Or ask for a batch, such as Fresh on each chapter: the card shows the files, tools, what it skips and an estimated price, and **Run** approves the calls and saves each result. **Stop** keeps what is already saved.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/9dadcda4d1b7400808a77fa4c8fff4fe19ea8e19/screenshots/readme/saved-reports.png" alt="The Assistant’s Saved reports list for chapters/alice-ch1.md under Newest per tool: Fresh, Dialogue & Beats, and Stock & Signature, each with its date, model, cost, Open, and Delete, above the Saved reports (3) button beside the file name. Beside them, a Workshop card, Save a batch of reports: three Alice chapters, Fresh and Dialogue & Beats, six requests, an estimated $0.29, Run and Cancel; then the same card after Run, six reports saved and $0.27 spent. The files, reports, prices, and model name are demo content." width="100%"/>
</p>

### A persona proposes a new file

Ask for a character note, a theme document or a new chapter. The card shows the group, the path, any new folders and the whole proposed file. **Create** saves it and opens it beside the conversation; **Decline** leaves your project alone, and a file already at that path is never replaced. **Remove** moves the new file to the Trash after you confirm, while it is still unchanged. Create needs VS Code desktop on macOS or Linux with one trusted local project folder; **on Windows it is unavailable for now**.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/9dadcda4d1b7400808a77fa4c8fff4fe19ea8e19/screenshots/readme/workshop-create-file.png" alt="Jill’s reply proposing a new file. The card shows the Characters group, the path characters/cheshire-cat.md, the new folder characters/, the reason, and the whole proposed note under Proposed contents, with Create and Decline. Beside it, the card after Create: Created, saved to disk, with Open and Remove. The conversation and the character note are demo content." width="100%"/>
</p>

### A persona asks for Proofread or Craft Flags

Try "Proofread the file behind this excerpt" or "Check Chapter 7 for gestures and continuity." The card shows the file, the whole file or your pinned lines, the categories, the model and an estimated price. **Run** opens the file beside the Workshop and starts the pass; the flags land in the editor and **Problems**, and you choose what to fix. Once a pass has started it finishes even if you close the Workshop, and **Cancel** in VS Code's progress notification stops it.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/9dadcda4d1b7400808a77fa4c8fff4fe19ea8e19/screenshots/readme/workshop-draft-edit-run.png" alt="Jill’s reply with a Craft Flags card for chapters/alice-ch2.md: Whole file or Excerpt, lines 12–40; the Gesture and Continuity categories; the model, two requests, an estimated $0.09; Run and Cancel. Beside it, the card when the pass finishes: seven flags in Problems, five gesture and two continuity, and what was spent. The editor and the Problems panel are not pictured. The conversation, counts, prices, and model name are demo content." width="100%"/>
</p>

### Searches that page, and reads with line numbers

A persona's search of your project files now pages through every match, 20 at a time, with the total and how many files matched. When you mention a line in a to-do, a Problem or a search result, a persona can read the file with its real line numbers. And search results send only the sections a persona asks for, which the Category Search card shows.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/9dadcda4d1b7400808a77fa4c8fff4fe19ea8e19/screenshots/readme/workshop-reads-search.png" alt="A Project Resources card for alice-ch1.md, lines 21–26 of 148, delivered with line numbers: each line of the passage starts with its number in the file. Beside it, Jill’s reply with a Category Search card for “Clocks and time”, whose Sections for Jill row reads summary, context, above the calls, estimated price, Run, and Cancel. The passage is from Alice’s Adventures in Wonderland; the conversation, prices, and model name are demo content." width="100%"/>
</p>

**Tidier context rows.** In **Material → Context**, each file takes its own row with its × at the right, and removing one moves focus to the next ×.

**Smaller touches.** **Save session** suggests a name after a Tools run, even before you type a message. A whole file chosen as the Assistant's excerpt dims the text behind its name. When a suggested edit is too long or can't be applied, the warning says which part, and **Copy replacement** lets you paste it yourself. A failed Branch keeps its starting message under **Unsaved Sessions**.

**Sharing Workshop sessions?** v2.20.0 opens every existing session. A session with a Proofread or Craft Flags card, a batch, a created-file card, a persona's saved-report read, Category Search sections, a long whole-note rewrite or a request cut off at the response limit needs v2.20.0 or later, so update each installation that opens them. Before downgrading, back up `prose-minion/sessions/`.

**Remote, WSL and dev containers.** Saved reports are kept for the window only (**Session only**) with no folder, several folders, a remote or WSL workspace, or a drive where a safe save can't be verified.

**What calls a model.** Checking saved reports and dictionary history costs nothing extra. A batch, a Proofread or Craft Flags pass, and a persona's Assistant tool each call a model only after you press **Run**, and each card shows its estimate first.

## What's new in v2.19.0 — Images in the Workshop, tabs that follow your theme, and drawings

> **Updating from 2.17? Back up your Workshop sessions first.** Close VS Code and copy each project’s entire `prose-minion/sessions/` folder, including any `assets/` folder, to a safe location. Update every installation that opens those sessions.
>
> Workshop rebuilds search indexes (`*.summary.json`) without changing the conversations. Saving topics, images or suggested messages can make a session unreadable in 2.17. If you go back, keep newer work separately and restore the pre-upgrade copy with VS Code closed. Open newer work in 2.19 or later.

**Updating from v2.17.0?** v2.18.0 was not published on its own; it ships inside v2.19.0. See it under [Earlier releases](#earlier-releases) below as well.

### Show a persona a picture

Attach a map, a marked-up page, or a screenshot to your next message. Choose **Attach image…** in the composer's **+** menu, paste an image, or drop image files on the composer. Up to four PNG, JPEG, WebP, or GIF images ride one message. A model that can see images is sent the picture, and the model browser marks those models **sees images**. If the conversation's model can't see them, Prose Minion says so and keeps your draft rather than sending. A sent message shows its images above the bubble; click one to open it, or **Open in editor tab** to zoom. PNG, JPEG, and WebP images are re-encoded, so no camera details or location go with them.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/f2ac2ba8c7b1f1c675dd1339043ed7910b246881/screenshots/readme/workshop-image-attachments.png" alt="Top: the Workshop composer with two image pills and a file pill above a message about a garden map. A line under the pills reads Llama 3.3 70B can’t see images, with Choose a model. Bottom: the sent message with its two image thumbnails above the bubble and the file chip, then Jill’s reply comparing the map with chapter 8. The map, the marked-up page, the model line, and the reply are demo content." width="100%"/>
</p>

### The Workshop and Lightbox follow your VS Code theme

Light, dark, High Contrast, and High Contrast Light now draw in the Workshop and Lightbox tabs as they do in the sidebar, and the coral accent stays. One **Theme** setting covers the sidebar and every tab, with a toggle in each tab's header; an open tab switches at once. The setting was renamed (`proseMinion.ui.theme`), so if you had pinned Prose Minion's warm-dark palette, pin it again with the toggle.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/f2ac2ba8c7b1f1c675dd1339043ed7910b246881/screenshots/readme/full-tab-theme.png" alt="Top: a Workshop header under VS Code’s Light theme with the Editor theme toggle circled. Below, four tabs: the Workshop and the Lightbox under the Light theme, the Workshop under High Contrast, and the Lightbox under High Contrast Light, each keeping the coral accent. The conversation and the board are demo content from Alice’s Adventures in Wonderland." width="100%"/>
</p>

### A suggested next message

When a persona sees a clear next step, it can suggest your next message as faint text in the empty message box. Press **Tab** to make it your draft, or **Esc** to dismiss it. It is never sent unless you send it. Turn suggestions off under **Conversation settings → Advanced → Next prompt suggestions**.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/f2ac2ba8c7b1f1c675dd1339043ed7910b246881/screenshots/readme/workshop-next-prompt.png" alt="Jill’s reply about the opening’s pace, and below it the empty message box showing faint text: Can you show me where the Rabbit’s hurry first slows down, line by line? Under it a hint reads Tab to use Jill’s suggestion, Esc to dismiss. The reply and the suggestion are demo content." width="100%"/>
</p>

### Drawings in replies

Turn on **Conversation settings → Advanced → Drawings in replies** and a persona can draw when a picture explains better than prose: plot beats as a flowchart, who knows what as a sequence diagram, a timeline, a mind map, or a small sketch of an arc. Prose Minion removes anything in a drawing that could run or load and shows the rest as a picture; the HTML export draws it too. Drawings are off by default, because they cost output tokens and their instructions take room in each persona's context.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/f2ac2ba8c7b1f1c675dd1339043ed7910b246881/screenshots/readme/workshop-drawings.png" alt="The writer asks Jill to draw the beats of the hall of doors. Jill’s reply holds a flowchart on a light card: Finds the golden key, Small enough for the door?, no, Drinks and shrinks, The key is left on the table. The question, the reply, and the diagram are demo content." width="100%"/>
</p>

### A tab that keeps up with `git pull`

A Workshop tab now follows its session file on disk. After a `git pull`, a checkout, or a save in another window, a tab with nothing unsaved reloads in place and keeps your draft. A tab with unsaved work keeps it as a "(local recovery)" session first, then asks: **Reload** or **Save mine as a copy**. A reply in progress, or a persona's search with results you haven't sent, is never interrupted.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/f2ac2ba8c7b1f1c675dd1339043ed7910b246881/screenshots/readme/workshop-session-reload.png" alt="A Workshop tab with a banner under its header: This session changed on disk. Your unsaved changes are kept as “Alice and the watch (local recovery)”, with Reload and Save mine as a copy. The thread and a half-typed draft in the message box are still there. The conversation and the session name are demo content." width="100%"/>
</p>

**Ask a persona "What's new?"** A host or guest answers from the release notes that ship with Prose Minion, and can tell you when a feature arrived.

**Personas page through every saved session.** A persona's session search and session list no longer stop at the newest 200.

**Design touches.** A whole file chosen as the Assistant's excerpt shows its name over the box, Cadence's buttons share one row, Save session keeps **Save** in view, and loading lists say so plainly.

**New model.** GPT-6.3 Astra joins the model pickers as an opt-in choice.

**Sharing Workshop sessions?** v2.19.0 opens every existing session. A session holding an image or a suggested next message needs v2.19.0 or later, so update each installation that opens them, and move `prose-minion/sessions/assets/` along with any session that holds images. Before downgrading, back up `prose-minion/sessions/`.

**What calls a model.** Images add input tokens to each message that carries them, and drawings add output tokens when they're on. Suggested next messages ride the persona's own reply, with no extra call.

### Earlier releases

- **v2.18.0 — Cadence, persona measures, and a Workshop that keeps track.** Hear how a passage moves, ask a persona to measure your prose, and find sessions, to-dos, reactions and messages again. It shipped inside v2.19.0. [See Cadence](#hear-how-a-passage-moves) and [the Workshop](#ask-a-persona-to-measure-your-prose).
- **v2.17.0 — Workshop tabs, model controls, and editor highlights.** Several Workshop tabs, a model pinned to a session with speed and reasoning, reply costs, highlights in the editor, persona Category Search, and pasted-text pills. [See the Workshop](#work-in-several-workshop-tabs).
- **v2.16.0 — Passage Search and Workshop persona tools.** Find moments across a manuscript, close to-dos with a persona, compare a draft with its Git history, and set up context paths from your folders. [See Passage Search](#find-a-gesture-across-a-manuscript) and [the Workshop](#ask-a-persona-to-find-the-passages).
- **v2.15.0 — A clearer view of long conversations.** See how a persona uses its context, load earlier turns, attach files with `@`, tune Project Memory, and ask about Prose Minion or a lens. [See the Workshop](#see-what-fills-a-personas-context).
- **v2.14.1 — Workshop reply fix.** Fixed cases where a persona using web research could return a blank reply after trying to use a Workshop tool.
- **v2.14.0 — Everyday conveniences.** Selected Text on a Workshop message, multi-file reads, a folding side pane, Re-read from file, and Dictionary history search. [See the Workshop](#the-workshop-a-writers-room-in-an-editor-tab) and [the Dictionary](#a-dictionary-that-writes-fiction).
- **v2.13.0 — A Workshop that remembers, and edits with you.** Suggested file edits you apply, Project Memory, pinned context, bookmarks across sessions, and reactions. [See the Workshop](#the-workshop-a-writers-room-in-an-editor-tab).
- **v2.12.0 — Lightbox and Draft Edit.** A chapter on one board, measured by code and then read through AI lenses with checked quotes; and Proofread and Craft Flags from the editor's right-click menu. [See the Lightbox](#the-lightbox-hold-a-chapter-up-to-the-light) and [Draft Edit](#draft-edit-proofread-in-place).
- **v2.11.0 — Dictionary lookup history.** Step back through up to 500 lookups, reopen one without generating again, and get offered a saved result before you look up a phrase twice. [See the Dictionary](#a-dictionary-that-writes-fiction).
- **v2.10.1 — Gemini 4 Argon** joins the model pickers.
- **v2.10.0 — Show vs. Tell and Chromatic Palettes.** A Workshop widget that moves one beat along a five-position continuum, and named color palettes at the end of Dictionary entries.
- **v2.9.0 — Workshop transcripts across sessions.** Export a conversation as Markdown, JSON, or styled HTML, and let personas read your other saved sessions.
- **v2.8.0 — Cache-aware Workshop conversations.** Prompt caching for Claude and supported Qwen routes, a cache clock, and room for 100,000 words of standing context.
- **v2.7.0 — Rewind, branch, and explore.** Rewind, edit, or branch a Workshop conversation; Craft Steering; and the Dictionary's Topic & Related Lexicon.
- **v2.2.0–v2.6.2** — Conversation Widgets, safer Git-synced sessions, Model Explorer, cache reporting, and regular model-catalog updates.

Full history → [CHANGELOG.md](https://github.com/okeylanders/prose-minion-vscode/blob/main/apps/vscode-extension/CHANGELOG.md)

---

## Get started in three steps

1. **Install** from this Marketplace page, then open the Prose Minion panel from the activity bar.
2. **Try Metrics, Word Search, or a Lightbox board** right away — they measure offline, no API key needed.
3. **Add an OpenRouter key** to unlock the Assistant, Category Search, Passage Search, Dictionary, Workshop, Lightbox readings, and Draft Edit.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/setup-three-steps.png" alt="Three setup steps: open settings, paste your OpenRouter key, pick models from the live catalog" width="100%"/>
</p>

Want a guided, no-code walkthrough — project folders, glob patterns, every setting explained? → **[Read the Setup Guide](https://proseminion.app/setup-guide)**

---

## Four tools, one sidebar

| Tool | What it does | OpenRouter API key? |
|---|---|---|
| 🤖 **Assistant** | Dialogue tags, action beats, and cliché/repetition/show-vs-tell passes on a selected excerpt or whole chapter, optionally grounded in a context brief pulled from your story bible | 🔑 required |
| 🔍 **Search** | Find word clusters with Word Search, words by meaning with Category Search, or recurring scenes and gestures with Passage Search | Word Search free · Category and Passage Search 🔑 |
| 📊 **Metrics** | Word count, pacing, dialogue %, lexical density, readability, hapax rate, publishing-standard comparisons by genre and trim size, per-chapter breakdowns | ✅ free, offline |
| 📖 **Dictionary** | Fiction-focused definitions — pronunciation, sense explorer, register, character-voice variants — for any selected word | 🔑 required |

### Beyond the sidebar

| Tool | What it does | OpenRouter API key? |
|---|---|---|
| 💬 **Workshop** | A writers' room in an editor tab: persona hosts and guests, your excerpt and story-bible context, the writing tools, and interactive widgets, in saved conversations you can keep side by side in tabs, with a project memory and suggested edits you apply | 🔑 required |
| 🔦 **Lightbox** | A chapter on one board: measured by code, then read through AI lenses whose quotes are checked against your text | Measuring free · readings 🔑 |
| ✍️ **Draft Edit** | Proofread and Craft Flags from the editor's right-click menu: findings in the Problems panel, and fixes you choose in Refactor Preview | 🔑 required |

Curious what real output looks like on an actual manuscript? → **[Browse the Examples gallery](https://proseminion.app/examples)**

---

## The Assistant

Pin an excerpt, attach a context brief built from your own characters and canon, and run a pass. The analysis respects what you've marked as intentional — and pushes on everything else.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/assistant-workflow.png" alt="Left: an excerpt with a context brief and referenced story-bible files. Right: the resulting dialogue and microbeat analysis." width="100%"/>
</p>

Focused passes, from Dialogue & Beats to Continuity — each one a single, opinionated read of your excerpt:

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/writing-tools-grid.png" alt="The Writing Tools picker: analysis passes across Primary, Dialogue, Craft & Voice, and Technical groups" width="100%"/>
</p>

*This overview image predates Craft Steering; its card is shown below.*

**Craft Steering** appears under **Craft & Voice** in both the sidebar's Writing Tools picker and the Workshop tab's Tools picker. Inspired by Ursula K. Le Guin's *Steering the Craft*, it examines sound, rhythm, and how each sentence leads into the next. Its report identifies what to preserve, audits sound and narrative control, and traces sentence handoffs. Sample revisions show small changes; Creative Variations explore distinct treatments of a selected passage; Bound Creative Variations isolate particular craft choices. Each revision explains its gains and costs, followed by a fidelity check and optional read-aloud practice. Intentional pauses, repetition, fragments, and lyrical swells are assessed for their effect. You can also ask a Workshop persona to run Craft Steering on a passage in the conversation.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/craft-steering.png" alt="Craft Steering in the sidebar's Writing Tools picker under Craft and Voice, and selected in the Workshop's Tools picker with its Run Craft Steering button" width="100%"/>
</p>

### Give the Assistant a whole file

In the sidebar's Assistant, **Choose file** beside **Paste** browses your configured project folders, or any text file in the workspace, and takes the whole file as the excerpt. When pasted text matches a place in your Chapters or Manuscript files, the Assistant adds that file and its lines to the source line. If several places match, **Choose…** lists them. The search runs on your machine.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/assistant-excerpt-file.png" alt="The Assistant’s excerpt box with Choose file beside the paste button. The source line reads chapters/alice-ch1.md, line 9, found, above a pasted sentence from Alice’s Adventures in Wonderland." width="100%"/>
</p>

---

## The Workshop: a writers' room in an editor tab

Choose **Open Workshop**, or select a passage and choose **Send to New Workshop Excerpt**. Pick Jill or a specialist host, invite persona guests, and keep the work in one thread that saves itself to your project. Use **+** beside the sidebar's **Workshop** button to open another room in its own tab. [See Workshop tabs](#work-in-several-workshop-tabs). Attach standing context of up to 100,000 words, run the writing tools in the room, and turn findings into a to-do list everyone can see. The Workshop is in beta.

**Explore one idea at a time.** Gesture Playground, Lexical Gravity, Creative Variations, and Show vs. Tell are widgets with a commit point you control. Show vs. Tell moves a told beat along a five-position continuum from **State it** to **Inhabit**, with a readout of what each position gains and costs, then returns alternatives to keep as prose or as a direction. Nothing is inserted into your manuscript.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-show-vs-tell.png" alt="Top: the Show vs. Tell continuum with Hinge selected and its seven-row tradeoff readout. Bottom: a kept Shown as evidence variant with its direction, gains, costs, and Commit as: prose variant or direction only" width="100%"/>
</p>

**Try another direction.** Rewind to a reply, edit an earlier message and send it again, or branch into a new saved session that opens in its own tab and leaves this one as it is. Rewind asks before it removes anything.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-rewind-branch.png" alt="Top: a Workshop reply with Rewind to here and Branch from here, and a writer message with Edit from here and Branch from here. Bottom: the Rewind to here? dialog, which says two turns will be removed and points to Branch for keeping the conversation" width="100%"/>
</p>

**Take the conversation with you.** **Sessions → Export…** saves a conversation as Markdown, JSON, or styled HTML in `prose-minion/exports/`. Ask about earlier work, and your host or a guest can search and read your other saved sessions: each look-up shows as a **Session Recall** card, and the reply names the session and turns it used.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-export-transcript.png" alt="Left: the Workshop Sessions menu with Export… highlighted. Right: the Export transcript dialog offering Markdown, JSON, and Styled HTML, with the file path under prose-minion/exports" width="100%"/>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-session-recall.png" alt="A writer asks Jill what they decided about a scene in an earlier session. Two Session Recall cards show Jill searching saved sessions for “night market” and reading turns 12-19 of one, and her reply cites that session and turns 14–17" width="100%"/>
</p>

**Cache-aware.** For Claude and supported Qwen routes, the Workshop caches retained conversations. A clock below the composer estimates the cache window, and each reply's **cached** count shows real reuse. Choose a five-minute or one-hour Claude cache in General settings; cache writes cost more than ordinary input.

**Highlight passages in your excerpt's file.** Ask your host or guest to “Highlight the signature lines from the report and leave a note on each.” Workshop asks before it draws anything. **Apply highlights** keeps the set with the reply and marks the passages in the open file and in **Problems**. [See how highlights work](#highlight-a-draft-from-the-workshop).

**Suggested edits you apply.** A persona can suggest an edit to a file in your project: a note, a chapter, or the document your excerpt came from. Each edit arrives as a card under the reply, with every change shown against your text. **Apply** lands it as one change you can undo, **Review in editor…** opens it in VS Code's Refactor Preview first, and **Decline** sets it aside. Nothing changes in a file until you apply a card, and the file is never saved for you.

**A reply says what it offers.** When a reply names small fixes or writes out a rewrite, its footer shows a chip for each: one for the fixes, and one for each version of a rewrite. Press a chip and the reply's author comes back with exactly those edits as cards, or one line saying there is nothing to change. Unasked, a persona keeps its edits to your chapters small; a larger rewrite comes only from a chip you pressed. Turn suggestions off under **Suggested file edits** in conversation settings.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-suggested-edits.png" alt="Top: a Workshop reply from Jill that names three slips in the opening of Alice's Adventures in Wonderland and writes out two versions of its first line; its footer reads As edits, with a 3 fixes chip and a chip for each version, On the bank and In her head. Bottom: after the fixes chip is pressed, a Suggested edit card for the chapter file with three Replace changes shown against the text, the line Nothing changes until you apply it, and Apply, Review in editor, and Decline. The conversation is demo content" width="100%"/>
</p>

**Project Memory.** Give the Workshop a memory of your project: turn it on in conversation settings, on the **Memory** tab. With **Ask first**, a persona can suggest a note under its reply, and it is saved only when you choose **Save**. With **Save and tell me**, personas save what's worth keeping and say so in the thread. You can save any message yourself with **Save to memory…**: the sheet opens at once, and a small helper drafts its title, summary, and kind while you look. Anything you type first is kept.

Each memory is a Markdown file in `prose-minion/memory/`, with a kind: decision, canon, theme, idea, open thread, or preference. Later conversations start with a list of memories sized by your settings; a persona opens a full note when it needs it, and the few you mark **Always load in full** arrive whole. Browse, edit, archive, and delete them from **Sessions → Memory…**. A suggested note that speaks of you near a personal word is held as a card for you to decide, in either mode. Project Memory is off until you turn it on.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-project-memory.png" alt="Top: a writer's message about the White Rabbit's watch with Jill's heart reaction on its corner, and Jill's reply carrying a Suggested for project memory card, kind Canon, with Save, Edit, and Dismiss. Bottom: the Project memories screen, grouped by kind, with six active memories, two marked Loaded in full, each showing who suggested it, who saved it, and the session it came from. The memories are demo content" width="100%"/>
</p>

**Pinned context.** Stop attaching the same files to every conversation. In conversation settings, the **Pinned context** tab keeps a list of the files most conversations need: characters, places, the project brief. Every new conversation in the project starts with them attached, in your order, and marks them with a pin. After that, a conversation's context is its own: removing a file there doesn't unpin it. The list is a file in your project, `prose-minion/pinned-context.json`, of up to 50 files.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-pinned-context.png" alt="Left: the Pinned context tab of Conversation settings, Attached to every new conversation, with 4 files and about 2,814 of 100,000 words, and the files in order, each with arrows, Open, and Unpin. Right: the Workshop's Context panel reading 3 attachments, 3 pinned, with a pin on each file" width="100%"/>
</p>

**Bookmark any message.** The rail has two tabs: **Material** holds the excerpt, the context, and a **Read in** list of what a persona read or ran, and **Notes** holds your to-dos and bookmarks. **Sessions → Bookmarks…** browses every bookmark in this conversation and in your saved sessions: preview one, open its session at the bookmark, or choose **Remember this** to save it as a project memory. Ask a persona what you bookmarked, and it can look.

**React to a reply.** Pick an emoji under a reply, and its author hears of it with your next message. Now and then a persona reacts to one of your messages too, and its reaction sits on the corner of your message. A reaction never starts a model call on its own, and the `Workshop › Reactions: Personas` setting turns personas' reactions off.

**See which model wrote what.** Each reply's header names the model that wrote it, and a divider marks where the model changed mid-conversation. Exports carry the same headers.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-bookmarks-reactions.png" alt="Top: the Bookmarks screen, with two bookmarks from this conversation and three from saved sessions, each with Remember this and Preview, and Show in thread or Open session and Open at bookmark. Bottom left: the rail's Material and Notes tabs, with Notes showing the to-do list and two bookmarks. Bottom right: the reaction palette open under a reply, in Warm, Curious, and Negative groups, beside Jill's heart on the corner of the writer's message. The bookmarks are demo content" width="100%"/>
</p>

**Selected Text on a message.** Ask about a few lines without changing your excerpt. Turn on **Include selected text** beside the composer, and whatever you select in the editor shows above it as a **Selected Text** pill, with its file, lines, and word count. It follows your selection until you send, then goes with that one message. Or right-click a selection and choose **Prose Minion → Add Selection to Workshop Message** to attach it by hand. The persona reads those lines as a selection, apart from the excerpt, and the excerpt never changes. A selection over 5,000 words is cut to its first 5,000, and the pill says so before you send.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-selected-text.png" alt="Top: the Workshop composer with the Include selected text toggle on and a Selected Text pill above it naming a chapter file, lines 14 to 19, and 96 words, which follows the editor's selection. Bottom: a sent message carrying its Selected Text pill, and Jill's reply about those lines. The conversation is demo content" width="100%"/>
</p>

**One read, several files.** Ask a persona to compare chapters, or a chapter against a character sheet, and it reads up to ten files in one go, shown as one card. Every file read is fitted to the room left in the model's context window: a long file stops early and the persona can ask for the rest.

**A side pane that folds away.** Press **Side pane** in the Workshop's header, or the arrow on the rail, and the rail collapses to a strip of icons with its counts, leaving the tab to the conversation. In a narrow window it starts folded and opens over the conversation.

**Re-read from file.** When a new conversation keeps a chapter from the last one, **Re-read from file** picks up the edits you made since, and choosing **Continue** on the carried chapter re-reads it for you.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-reads-rail-reread.png" alt="Top: a writer asks Jill to compare how chapters one, two, and three open; one Project Resources card reads 3 files, and Jill's reply compares them. Bottom left: the Workshop with its side pane folded to a strip of icons, Material and Notes with their counts. Bottom right: the Excerpt panel of a new conversation that kept its chapter, with Re-read from file. The conversation is demo content" width="100%"/>
</p>

### See what fills a persona's context

**Find out where the room went.** Open a persona's **context** row above the Workshop composer and look under **By part**. A bar and a table split the total into the persona's instructions, its tool-use instructions, project memory, to-dos, room notes, your excerpt and attachments, what the persona asked to read, and the conversation itself. A part opens to its pieces, so you can tell a long conversation from one large attachment before you decide what to trim or when to start fresh.

Most parts are estimates, and the table says which. Before a reply has been measured, the panel shows the parts it knows and leaves the shares out.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-context-breakdown.png" alt="The Workshop's Jill context panel, opened: 38.6K of 990K tokens, the model's figures, then By part, a bar in eight colored segments over a table of each part's tokens, share, and whether it is an estimate, with Excerpt and context opened to three pieces and Conversation as the rest. The conversation is demo content" width="100%"/>
</p>

### Earlier turns, and bookmarks that jump to them

**Scroll back past the recent turns.** A long conversation shows its most recent turns. Choose **Show earlier turns** at the top of the thread to load older messages in place, a page at a time, each with its usual actions: copy, bookmark, save to memory, rewind, branch.

**Open an old bookmark and land on it.** A bookmark marked **Earlier in thread** loads the pages it needs and scrolls to its message. One farther back than about 300 turns opens in the read-only reader instead.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-earlier-turns.png" alt="The Workshop with its Notes tab open beside a long thread. The thread begins with a Show earlier turns button reading 212 not shown; the Bookmarks list holds three bookmarks, two tagged Earlier in thread. The conversation is demo content" width="100%"/>
</p>

### Attach a project file with `@`

**Name the file as you type.** Type `@` in the Workshop composer and a few letters of a file's name, then pick from the list of your configured project files with the arrow keys and **Enter**. The file is staged as a pill above the composer and goes with your next message only. **Browse project…** at the foot of the list opens the full picker.

The pill is what gets sent. The `@` text a pick leaves in your message is ordinary text: deleting it keeps the pill, and removing the pill leaves the file out.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-at-mentions.png" alt="Top: the Workshop composer with @chap typed and a Files list above it showing four chapter files, the second highlighted, and Browse project. Bottom: the composer after the pick, with a pill for 02-the-pool-of-tears.md, 2,134 words, marked rides the next message only. The files are demo content" width="100%"/>
</p>

### More control over Project Memory

**Choose how readily personas suggest notes.** On the **Memory** tab of conversation settings, **Suggest notes** is **Sparingly**, **Readily**, or **Aggressively**. **List at the start of each conversation** sets how much of your memory a new conversation starts with: **Standard**, **Larger**, or **Largest**. Past the notes listed with a summary, a new conversation sees additional titles, and a persona can page through the whole catalog when it needs to.

Both choices are saved as soon as you make them. The list size applies from the next conversation.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-memory-controls.png" alt="The Memory tab of Conversation settings: Suggest notes with Sparingly selected beside Readily and Aggressively; meters for 46 memories, 3 loaded in full, titles and summaries, and titles only; and the list size with Standard selected beside Larger and Largest. The figures are demo content" width="100%"/>
</p>

### Ask your persona about Prose Minion, or about a lens

**Ask “Where is that setting?”** A persona can search the help reference bundled with Prose Minion to answer questions about features, commands, and settings from the reference for the version you have installed. It can also list and read your Lexical Gravity lenses, built-in and your own, to explain what a lens does before you install one.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/workshop-persona-help.png" alt="Top: a Prose Minion Help card in the Workshop thread, requested by Jill, and Jill's reply saying where the Suggest notes setting is. Bottom: a Lens Library card for the Photography lens, and Jill's reply explaining what the lens attends to. The conversation is demo content" width="100%"/>
</p>

### Ask a persona to find the passages

Ask your host or guest to trace a motif through the excerpt or your project files. You can narrow the request to particular drafts within a configured group. The persona puts a card under its reply showing the question, where it will look, the model and the estimated price. Choose **Run** to approve that search.

When every planned read finishes and the room is free, the results can go straight back to the persona for a reply. That reply is a separate model request. If you stop early or a read is incomplete, the card shows how much was covered. You can open the report, discard it, or choose **Send partial results** to continue the conversation with what was found.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/af6a1464e276fe5ceb7ebcd68b02b618ae34ffb9/screenshots/readme/workshop-passage-search.png" alt="Jill proposes searching the opening chapters for the Rabbit’s worry. Her demo card shows the price and Run. After two of four reads, the stopped search offers Send partial results to Jill, Open report and Discard." width="100%"/>
</p>

### Close to-dos across conversations

When you finish a revision, tell the Workshop which to-dos it takes care of. A host or guest can mark a to-do **Done** or **Dismissed** in this conversation or a saved one. The receipt under the reply names each item and its session. Use **Undo** on an individual row while that change still applies.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/af6a1464e276fe5ceb7ebcd68b02b618ae34ffb9/screenshots/readme/workshop-todo-receipt.png" alt="Jill marks a reminder about the key Done in this conversation and a second Rabbit entrance Dismissed in the saved Hall of Doors session. Each row has its own Undo button." width="100%"/>
</p>

### Read a chapter against its Git history

Ask “What changed in the ending since the last commit?” In a trusted Git workspace, a persona can look up commits for the excerpt's file or a configured project file. Ask it to compare two commits, or one commit with the file as saved on disk. The comparison aligns paragraphs and marks changed words. Open the diff under **Material → Read in** to inspect the passages yourself.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/af6a1464e276fe5ceb7ebcd68b02b618ae34ffb9/screenshots/readme/workshop-git-history.png" alt="File History compares a commit with the saved chapter. Alice’s “waited” becomes “knelt” and the key changes from “cold” to “warm”. Jill discusses how the edits change the pause at the door." width="100%"/>
</p>

**Recover an interrupted save.** If a named Workshop session shows **Recovery required**, close any other window using that workspace, then choose **Recover…** on its row in **Sessions**. Recovery keeps available unsaved work in a separate local session.

**Synced or shared projects:** update Prose Minion on every machine together. Sessions saved by a newer version may not open in an older one.

### Ask a persona to measure your prose

Ask a host or guest how often you use a word, where your sentences run long, or whether lines end on the same beat. Personas can run prose statistics, style flags, word frequency, word search, and cadence on the excerpt, Selected Text, your configured groups, and files in them. These measures run on your machine, with no separate model call. A card in the thread names the measure, and opening it shows the counts the persona answered from.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/workshop-persona-measures.png" alt="The writer asks how often suddenly appears in the first two chapters. A Prose Measures card for a Word search requested by Jill lists four occurrences in chapter one, each with its line and the words around it. Jill’s reply names the pair that sits three words apart. The chapters are from Alice’s Adventures in Wonderland, the counts are the measure’s own, and the reply is demo content." width="100%"/>
</p>

### Sessions get a name and a summary

**Save session** starts with a name built from the excerpt's file, the host persona, and the day the room started, such as `alice-ch3.md - Jill - Nov 4, 2026`. In an unnamed room, the helper can suggest a few words for the middle and draft **Topics discussed**. It never replaces what you typed. **Changes performed** lists the session's file edits, to-dos, notes, and searches from its own records. Session browser search matches summaries, and personas see them when they look through past sessions.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/workshop-session-summary.png" alt="The Save session sheet: a session name suggested by the helper with Undo beside it, a Topics discussed box drafted by the helper with Draft again, and Changes performed listing two file edits, to-dos, memory notes, and a passage search. The session is demo content." width="100%"/>
</p>

### One screen for to-dos, reactions, and bookmarks

**Sessions → To-dos…** lists every to-do in this conversation and your saved sessions, with **Complete**, **Dismiss**, **Reopen**, and **Undo**. **Sessions → Reactions…** lists every message with a reaction, filtered by reaction and by who reacted. Bookmarks, To-dos, and Reactions share one screen with a tab for each. **Open at message** opens a saved session in the tab that already has it, or in a new tab. Personas can list reacted messages too.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/workshop-saved-screens.png" alt="Top: the To-dos screen with tabs for Bookmarks, To-dos, and Reactions. Two open to-dos from this conversation and two from a saved session each offer Complete and Dismiss. Bottom: the Reactions tab with a row of reaction filters, a By row for Anyone, You, or A persona, and three reacted messages. The to-dos and messages are demo content." width="100%"/>
</p>

### See a request that didn't go through

When a persona's search, suggested edit, memory note, to-do change, link, or highlights can't be used, a warning under the reply says what kind of request it was and why. Press **Dismiss** to remove it, or **Try again** on the latest reply to ask the persona to send the request again. For a passage or category search, the helper can suggest a corrected request. It sees only the request's shape, and Prose Minion checks the correction before the persona sees it. Turn the helper's part off with **Workshop › Tool Call Repair**.

**Open a saved session a persona points to.** A persona can link to a session or a message it found in its search results. The link under the reply opens it in a new tab, or brings forward the tab that already has it.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/workshop-request-warning.png" alt="Top: under Jill’s reply, a warning reads Jill’s passage search couldn’t run: it named a group that isn’t one of your context groups, with Try again and Dismiss. Bottom: Jill answers a question about an earlier decision, and a link under her reply opens the saved session in a new tab at this message. The conversations are demo content." width="100%"/>
</p>

### Find a message, and see what was searched

Press **Ctrl+F** (**⌘F** on macOS) in a Workshop tab to find a message anywhere in the open conversation, including earlier turns. You can also ask a persona to find a message in this conversation, or in this conversation and your saved sessions, then choose a result to go to it. On the **Material** tab, **Searched** under **Read in** lists the passage, category, and session searches personas ran in this conversation. Press a row to go to its card.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/workshop-find-searched.png" alt="Left: the Find in chat bar above the thread with watch typed in it, reading 2 of 5 results, and the word marked in two messages. Right: the Searched list under Read in, with a Passage Search, a session search, and a Category Search, each with what it found, when, and who ran it. The conversation and searches are demo content." width="100%"/>
</p>

### Work in several Workshop tabs

Keep two chapters and two conversations side by side. In the sidebar, **Workshop** opens your main room or brings its tab forward. Once a Workshop tab is open, **+** opens another room with its own excerpt, host, history, and reply in progress. You can send or stop in one room while the other keeps working.

The arrow beside **+** lists your recent saved sessions and any closed rooms that still hold unsaved work. **Reopen Closed Workshop Room…** in the Command Palette lists those rooms too. Opening a saved session that already has a tab brings that tab forward. **Branch from here** opens the saved branch in a new tab, so the original conversation stays where it was. Before you send a selection or a Lightbox tile to the Workshop, focus the tab that should receive it.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/046c584f65b2dfd92da7e289c1ca49ff5fe24605/screenshots/readme/workshop-tabs.png" alt="Top: the sidebar’s Workshop button with + and an arrow beside it. The open menu lists three recent saved sessions, one unsaved room, and Manage. Bottom: two Workshop tabs side by side. Jill discusses chapter one in the first, and Dev discusses chapter two in the second. The tab strip is drawn for the illustration and the conversations are demo content." width="100%"/>
</p>

**Opening a saved session never loses an unsaved room.** An Open from **Sessions**, the session browser, or the Bookmarks, To-dos, or Reactions tab replaces the room only when there is nothing to lose. Otherwise the session opens in the tab that already has it, or in a new tab. A room that ever has to give way is kept under **Unsaved Sessions** first.

**Branch into a new tab from any room.** **Branch from here** works in saved and unsaved rooms, and Rewind's and Edit's confirmations offer **Branch in new tab instead**.

### Pin a model, and see what a reply cost

**Choose the model for this room.** Open the model chip in the Workshop header. Under the selected model, **Speed & price** offers Economy, Standard, or Fast where the model's providers support them, and shows how each compares with Standard. **Reasoning** shows the levels the model accepts. The picker remembers both choices for each model and tool. Choose **Pin** to keep the model, speed, and reasoning with this session when you save, reopen, rewind, or branch. Rooms without a pin keep following your Workshop setting.

**Read the cost on the reply.** A reply's usage line shows the speed tier OpenRouter served, the cost it billed, and how much of the prompt was read fresh or from cache. Hover the line to see each call. The total appears only when OpenRouter reports a cost for every call; on your own OpenAI or Anthropic key it says so. If Economy capacity is busy, a request can retry at Standard, and the reply says so. Below the composer, a clock estimates how long the cache stays warm, beside **Tokens Processed**, the prompt and completion tokens reported across this VS Code window, and your OpenRouter balance.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/046c584f65b2dfd92da7e289c1ca49ff5fe24605/screenshots/readme/workshop-model-controls.png" alt="Top: the model picker with Gemini 4 Neon selected, Speed & price set to Economy beside Standard and Fast, and Reasoning set to Low. Under it, the Workshop header reads Gemini 4 Neon, Economy, Pinned. Bottom: Jill’s reply with its usage line open to a table of two calls, with each call’s tier, fresh and cached tokens, and cost, above the composer’s cache clock, Tokens Processed, and OpenRouter balance. The model card’s prices come from the OpenRouter catalog. The usage and cost figures are demo content." width="100%"/>
</p>

### Highlight a draft from the Workshop

With a file as your excerpt, ask a persona to “highlight where Alice stops to think, and leave a note on each.” A persona can also propose a set when marking passages would help with what you're discussing. Workshop asks before anything is drawn. **Apply highlights** keeps the set with the reply and, when the file is open, marks the passages in your editor. Each mark carries its note, and the **Problems** panel lists them. Highlights never change your text.

**Show** on a saved reply opens the file and redraws its set, and **Clear** removes its marks. Sets from different replies can sit together, and **Prose Minion: Clear All Workshop Highlights** removes them all. When you reopen a saved conversation, Workshop can offer to restore the sets you kept.

**Ask about the marks on a file.** A host or guest can read the current Problems for the excerpt's file or a configured project file. That includes Workshop highlights from another tab, Proofread and Craft Flags marks, and marks from other extensions.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/046c584f65b2dfd92da7e289c1ca49ff5fe24605/screenshots/readme/workshop-highlights.png" alt="Top: a dialog asks Apply Jill’s highlights? for four highlights in chapter one, with Skip and Apply highlights. Bottom: the chapter in the editor with underlined passages and one note open, above Jill’s reply, whose footer names the set with Show and Clear. The editor panel is an illustration drawn with VS Code’s editor component, and the conversation is demo content." width="100%"/>
</p>

### Ask a persona for a Category Search

Ask a host or guest which words carry a category, such as verbs that convey hesitation. The persona proposes a Category Search of the excerpt, your configured groups, or files in them. Its card shows where it will look, the options, the planned calls, and an estimated price. Nothing runs until you choose **Run**. The Category Search model picks candidate terms, and Prose Minion counts them in your text.

A complete search can go straight back to the persona for a reply, which is a separate model request. If you stop the search or a batch fails, choose **Send partial results**, read everything in **Open report**, or **Discard**. Each Workshop room runs one paid search at a time.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/046c584f65b2dfd92da7e289c1ca49ff5fe24605/screenshots/readme/workshop-category-search.png" alt="Top: Jill proposes a Category Search for verbs that convey hesitation in two chapters. Her card shows the options, four calls, an estimated price, Run, and Cancel. Bottom: the stopped search reports nine matching terms from three of four calls and offers Send partial results to Jill, Open report, and Discard. The search is demo content." width="100%"/>
</p>

### Attach a long paste, and react to part of a reply

**Paste without flooding the composer.** Paste 500 characters or more and the text becomes a **Pasted text** pill above the composer, leaving your draft as you typed it. Click the pill to read or edit it, put its text into the message at the cursor, or send it on its own. Click an attachment on a sent message to read the text that went with it.

**React to the part you mean.** A persona can answer distinct points in separate bubbles, each with its own reaction button. Copy, Bookmark, Rewind, and Branch still act on the whole reply. Messages show their time, and your preferred name when you have set one. Transcript exports include visible reactions.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/046c584f65b2dfd92da7e289c1ca49ff5fe24605/screenshots/readme/workshop-message-details.png" alt="Top: the Workshop composer with a Pasted text pill of 742 words above a typed question. Bottom: Jill’s reply in three bubbles. The second carries a heart reaction, and each bubble has its own reaction button. The conversation is demo content." width="100%"/>
</p>

---

## The Lightbox: hold a chapter up to the light

**See the chapter before you ask anything.** Choose **Open File in Lightbox** from the editor's title bar, the Explorer, or the editor's **Prose Minion** menu, or select a passage and choose **Open Selection in Lightbox**. The chapter opens on a board in its own tab, measured by code: a paragraph ribbon of rhythm and dialogue, the numbers, top words, parts of speech, repeated phrases, style flags, and the words used only once. Hover anything to light the paragraphs it touches, and pin it to see every sentence behind the count. Measuring asks no model and needs no key.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/lightbox-board.png" alt="A Lightbox board for the opening of Alice's Adventures in Wonderland, measured before any reading: the paragraph ribbon with the word down lit in six paragraphs, the chapter's numbers, the top-words cloud with down pinned, and the inspector listing the eight sentences containing its nine occurrences. The run line reads 6 calls, est. $0.28, Run AI analyses" width="100%"/>
</p>

**Ask for readings when you want them.** Twenty lenses, in up to seven calls, read the chapter for its headline, motifs, tension, lexical gravity, palette, characters, voice, subtext, genre neighborhood, lineage, sparks, stock and signature phrasing, rhythm and handoffs, the numbers, template and freshness, pressure, artifacts, movements, and craft steering. Last, an **Opinion** weighs the board's own readings. Each call shows an estimated price before you press it. Run them all, finish the calls that haven't run, run a single call, or re-analyze one tile. Every reading cites a quote and a ¶ address that code checks against your chapter, and a claim whose quote isn't found is withheld. Earlier readings stay on the board until a usable replacement lands.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/lightbox-readings.png" alt="Top: the same board after its readings, with the headline A bored girl follows a hurried white rabbit down a hole and keeps on falling, 129 quotes checked and 0 withheld, the ribbon's tension, movements, pressure, and engagement lanes filled, and the Going down motif pinned in the inspector with three quotes, each found verbatim. Bottom: the Lenses rail with each call's Rerun price beside its lenses, and the Characters and Lineage readings. The readings are demo content" width="100%"/>
</p>

**Keep your boards, and bring readings to the Workshop.** In a single-folder workspace, each board saves itself as one file in `prose-minion/boards/`. Name boards, browse every chapter's, and reopen one exactly as it was read; if the chapter has changed since, **Read the current text** starts a new board. With no folder, or several, boards last for the session. **Bring to Workshop** stages a reading's claim and its checked quotes above the Workshop composer, and **Build as a lens** opens a lexical field in Lexical Gravity. Nothing is sent until you send it.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/lightbox-saved-boards.png" alt="Left: the Lightbox's Boards menu, saved, with Rename board, Board another chapter, Open prior board, the recent boards of the chapter, one named First read, and Browse all boards. Right: a pinned reading's Where this reading strains note, its Bring to Workshop action, which stages its claim and quotes above the Workshop composer, and Re-analyze this tile at 1 call, est. $0.02" width="100%"/>
</p>

---

## Draft Edit: proofread in place

**Proofread where you write.** Right-click a Markdown or plain-text file and choose **Prose Minion → Proofread and Flag** or **Proofread and Fix**, for the whole file or a selection. Proofread looks for spelling, homophones, punctuation, capitalization, spacing, agreement, and missing or extra words. It also checks the whole document for names spelled two ways, inconsistent spellings, stray quotation marks, and slips in tense or person against your narration. Each finding appears in the editor and the Problems panel, with a quick fix where one is safe. By default, **Proofread and Fix** opens its fixes in VS Code's Refactor Preview, where you tick the ones to apply. They land as one change you can undo, and the file is never saved for you. Tense, agreement, and other judgment calls are only ever flagged. Name a spelling convention and keep a word list of your own names and invented words in Settings.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/draft-edit-proofread.png" alt="Top: the editor's right-click Prose Minion menu with Proofread and Flag and Proofread and Fix, and a Proofread flag under third row desk whose hover says the compound modifier needs a hyphen and suggests third-row desk, with Quick Fix. Bottom: Refactor Preview comparing a chapter before and after two fixes, an em dash for interrupted speech and a period moved inside a quotation mark, with a tick box beside each fix and Apply and Discard below" width="100%"/>
</p>

**Craft Flags** leaves line notes for clichés, shifts in register, leaned-on gestures, and continuity slips. They are notes, never edits, and a continuity note points to both places. Choose which categories run. Before anything is sent, a confirmation shows the planned requests and their estimated cost.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/draft-edit-craft-flags.png" alt="Top: the Craft Flags confirmation, which says it reads all 1,267 words of the chapter in 4 requests to claude-haiku-5.5 for about a cent, with Run Craft Flags and Cancel. Bottom: a Craft Flags note on a held breath, from the Prose Minion Craft source, which says why it was flagged and then one way it could go" width="100%"/>
</p>

Proofread has its own model, an inexpensive one by default. Craft Flags and the Lightbox follow your Workshop model until you choose one for them, and choosing never changes the Workshop's. Each Draft Edit pass has its own reasoning setting.

Lightbox readings, Proofread, and Craft Flags call your model and may cost money; review estimates and proposed edits before you accept them.

---

## Search your manuscript

Word Search finds every occurrence and flags clusters — free and offline. Category Search finds words by *meaning*: ask for "emotion verbs" and get `flinched`, `froze`, `hated` back with counts. Passage Search reads whole passages for a gesture, habit, or scene you describe and links the matches to your manuscript.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/search-duo.png" alt="Word Search results with per-line context next to a Context Search for emotion verbs" width="100%"/>
</p>

### Find a gesture across a manuscript

“Where does the White Rabbit worry about being late?” In **Search → Passage Search**, choose one scope: **Active File**, **Manuscripts**, **Chapters**, or **Selection**. **Path / Pattern** shows what that scope reads. To search anything else, type project paths or patterns there. Then describe the moment you want to find. Press **Estimate** to see how many model calls the search will make and roughly what they will cost. **Run** starts the search. The **Passage Search Model** picker follows your Category Search model until you choose one.

Each match quotes your manuscript. Select a file and line to read the quote in context. If you want a reading of the pattern across chapters, tick **Organize the results** before estimating. One additional call groups the findings and cites the passages behind them. Select a citation to jump to its passage, or copy or save the full Markdown report.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/847c388b9a695cb5b7349f7549fd5d3d625d3e64/screenshots/readme/passage-search.png" alt="Top left: the Passage Search scope buttons with Manuscripts chosen, a Path / Pattern field, and the Passage Search Model picker. Top right: a question about the White Rabbit with a five-call estimate. Bottom: the result, where two numbered citations lead to quotes in chapters one and two, each linked to its file and line. The search is demo content." width="100%"/>
</p>

---

## Metrics: know your manuscript

All offline, no key, no cost — from a single chapter to the whole draft, with publishing-standard comparisons by genre and trim size.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/metrics-triptych.png" alt="Prose Statistics, Style Flags, and Word Frequency reports side by side" width="100%"/>
</p>

**Cadence** is the fourth Metrics tool. It counts syllables and maps stress for a selection or the active file, also offline and free. Its **Rhythm reading** and **Scansion Report** each make one model call. [See Cadence](#hear-how-a-passage-moves).

### Hear how a passage moves

Open **Metrics → Cadence**, choose **Selection** or **Active File**, and press **Measure**. Prose Minion counts syllables and maps stress on your machine, for free. Each sentence shows its beats, how it ends, and where it pauses. Switch on overlays for sags, consonant pileups, breaths, and twin sentences. Jump from a sentence to the editor, and correct a word's stress once for the whole project.

**Rhythm reading** shows an estimated price, then asks a model whether the rhythm serves the moment. Cadence checks each claim against the measured sentences before it shows it. **Scansion Report** measures the passage before any model call, opens with a **Quick Diagnostic**, and ends with a measured table. It is also under **Craft & Voice → Scansion** in Writing Tools and in the Workshop's **Tools** picker. A rhythm reading and the report each make one model call.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/6e8719d55021e9d03a4208cb56db4b37ed3b7c5e/screenshots/readme/cadence-measure-listen.png" alt="Left: the Cadence tab after measuring seven lines of tea-party.md, with Measure again, Listen (now Rhythm reading), and Scansion Report, a key of overlays, and three sentences with stress marks under each word. Right: a rhythm reading of four claims. One works against the moment and offers one way the sentence could go, with its measured beats. The passage and the reading are demo content." width="100%"/>
</p>

---

## A dictionary that writes fiction

Not a definition lookup — a craft reference: connotation, register, sense explorer, soundplay, and character-voice variations for any word or phrase in your draft. Leave **Topic & Related Lexicon** on to close each entry with topic explanations, related vocabulary, writing examples, and possible reference books.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/dictionary-spread.png" alt="Dictionary lookup input with scene context next to the resulting writer-focused entry" width="100%"/>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/dictionary-topic-lexicon.png" alt="Left: the Dictionary tab looking up 'Fricative' with the Topic and Related Lexicon switch on. Right: the resulting encyclopedia entry, covering phonetics and phonology, related vocabulary, a writing example, and two reference books" width="100%"/>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/dictionary-chromatic-palettes.png" alt="Left: the Dictionary tab's Topic and Related Lexicon and Chromatic Palettes switches, both on. Right: a Madder Dye Vat palette from a real lookup, with Alizarin Crimson, Madder Lake, Turkey Red, Oxblood, and Rose Madder swatches, each named and defined with its hex value" width="100%"/>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/dictionary-lookup-history.png" alt="Top left: the Dictionary tab showing lookup 3 of 12, harbourmaster, restored with its From history line, source, and context. Bottom left: the You've looked up harbourmaster before offer, with Open latest entry and Look up again. Right: the Lookup history popup, 12 of 500 lookups newest first, each with its time, mode, options, model, and context, saved in prose-minion/history/dictionary.json" width="100%"/>
</p>

Search the history by word, context, or file, and tick **Also search definitions** to look inside the saved entries.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/main/screenshots/readme/dictionary-history-search.png" alt="Left: the Dictionary's Lookup history popup searched for rabbit, with 2 of 8 lookups matching by their context and file name. Right: the same popup searched for sweet with Also search definitions ticked, 3 of 8 matching, and under each result the line of its saved definition that matched. The lookups are demo content" width="100%"/>
</p>

---

## Project structure & context

The Assistant's context features shine with a lightly organized project: one chapter per file, plus folders for characters, locations, and story-bible material that Prose Minion turns into clickable resource pills during analysis. The **[Setup Guide](https://proseminion.app/setup-guide)** walks through the whole layout — including glob patterns, demystified — in about five minutes, no coding required.

### Set up context paths from your folders

In **Settings → Context Resource Paths**, choose **Suggest from my folders**. One paid helper-model request uses the file and folder names to suggest patterns. You can also work out the patterns with a Workshop persona. In either review, check the match counts and example files, tick the groups you want, and press **Apply**. Those choices go into your user settings and apply across projects. A group configured by the workspace keeps its own settings.

<p align="center">
  <img src="https://raw.githubusercontent.com/okeylanders/prose-minion-vscode/af6a1464e276fe5ceb7ebcd68b02b618ae34ffb9/screenshots/readme/context-paths-review.png" alt="The Settings review finds three character files and two location files. Only Characters is checked, so Apply will update the character path." width="100%"/>
</p>

---

## Privacy

- API key stored in your OS keychain via VS Code `SecretStorage` — never written to settings files.
- Metrics, Word Search, and the Lightbox's measurements run entirely offline; nothing leaves your machine.
- The AI tools — the Assistant, Category Search, Passage Search, Dictionary, Workshop, Lightbox readings, Proofread, and Craft Flags — call OpenRouter when you run them. Passage Search and a persona's Category Search send text from the scope you approve. When a persona reads a file's Problems, its model receives the marks, their notes, and short quotes of the marked text. **Suggest from my folders** sends file and folder names to the helper model. With Project Memory on, a Workshop conversation sends the saved notes it starts with. Drafting a memory sends the message you are saving.
- Workshop sessions, project memories, the pinned-context list, Lightbox boards, and Dictionary history are files in your project's `prose-minion/` folder.
- A Workshop persona can suggest an edit to a file, but only you apply it, and Prose Minion never saves the file for you.
- There's no Prose Minion server — your writing has nowhere else to go.

---

## Requirements

- VS Code 1.82.0 or higher. Prose Minion's panels are styled with CSS that needs the browser engine VS Code 1.82 ships (Chromium 114), and on older versions they can lose their colors.
- An [OpenRouter](https://openrouter.ai/) account for AI-powered tools (pay-as-you-go; Metrics, Word Search, and the Lightbox's measurements need nothing)

---

## License

**AGPL-3.0 with Commons Clause** — source-available, no resale, no closed-source derivatives. Free for personal and open-source use; see [LICENSE](https://github.com/okeylanders/prose-minion-vscode/blob/main/apps/vscode-extension/LICENSE) for full terms. Commercial licensing: open an issue.

---

## A note from the author

I built Prose Minion for my own novel-writing workflow, pairing it with [Cline](https://cline.bot) as a copy-paste-friendly analytical companion: metrics and word searches from Prose Minion, revision discussion in Cline's chat. I kept going because it turned out other writers wanted the same setup — so here it is, publicly available. Happy writing.

## Acknowledgments

Built with [OpenRouter](https://openrouter.ai/), the [VS Code Extension API](https://code.visualstudio.com/api), and React. Development assisted by [Cline](https://github.com/cline/cline), [Claude Code](https://www.anthropic.com/claude), and OpenAI Codex.

---

## Support development

If Prose Minion earns a place in your workflow, consider [buying me a coffee](https://buymeacoffee.com/okeylanders) — it funds the OpenRouter catalog audits and keeps this maintained.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support%20development-orange?style=for-the-badge&logo=buy-me-a-coffee)](https://buymeacoffee.com/okeylanders)

---

<p align="center">
  <a href="https://proseminion.app">Website</a> •
  <a href="https://proseminion.app/setup-guide">Setup Guide</a> •
  <a href="https://proseminion.app/examples">Examples</a> •
  <a href="https://github.com/okeylanders/prose-minion-vscode/blob/main/apps/vscode-extension/CHANGELOG.md">Changelog</a> •
  <a href="https://github.com/okeylanders/prose-minion-vscode/issues">Report an Issue</a>
</p>
