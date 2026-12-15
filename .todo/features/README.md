# Feature Ideas: Status Index

**As of:** 2026-12-14. 2.19.0, with 2.18 stacked inside, has shipped: `v2.19.0` tags `8918a2b`, and its GitHub release is published. `release/v2.20.0` is cut. Earlier, 2026-12-09: `release/v2.18.0` holds everything planned for 2.18: Persona Measures, Cadence (with Listen and the Scansion Report), all sixteen slices of Everyday Conveniences round three (PR #379), the six lanes of the 2.18 bundle, #55's to-dos paging (#418), #74's fix (#420) and its toast words (#421), and #76's save wording (#422). 2.18.0 is merged into `main` (`2c0f6f3`); Okey tags and publishes it locally. **`release/v2.19.0` was cut from 2.18 on 2026-12-09** (Okey), and a 2.19 orchestrator is starting on its scope (below). 2.17.0 is released, Marketplace included (Okey, 2026-12-07).

Numbers come from Okey's idea inbox. Each row links to a note. The note
holds the problem, Okey's decisions, the open questions and the completion
criteria.

## Picking up an item

1. **Read the note, then the AGENTS.md sections it touches.** Each note
   lists its related files.
2. **The Decisions table is settled.** Those rows are Okey's answers.
   **Open questions are not settled:** ask Okey, or state the lean you
   took in the ADR or PR.
3. **ADR first** where the note says so.
4. **A feature is done when its help section explains it**
   (`packages/core/resources/help/`, mapped in `help/index.json`).
5. **Branch from the open release branch (`release/v2.18.0`), or from
   the epic branch the note names.** PRs target the release branch, and
   merging into it waits for Okey. `main` is what has shipped (AGENTS.md,
   Release branches).
6. **Keep this index current.** When an item starts or ships, update its
   row here and the note's `Status` line.

## ✅ Done

| # | Idea | Shipped | Note |
|---|---|---|---|
| 2 | Emoji reactions, both ways | v2.13.0 | [message reactions](../archive/features/feature-workshop-message-reactions/README.md) |
| 4 | Personas read several files in one request | v2.14.0 | [reads fit the window](feature-workshop-reads-fit-the-window/README.md) (first part; see 4+) |
| 4+ | Reads, the rest: `memory.read` fit and the engine backstop | 2.17.0 (PR #322) | [reads fit the window](feature-workshop-reads-fit-the-window/README.md) |
| 6 | "Selected Text" pill and toggle | v2.14.0 | [send selection with message](../archive/features/feature-workshop-send-selection-with-message/README.md) |
| 7 | Search the Dictionary's history | v2.14.0 | [dictionary history search](../archive/features/feature-dictionary-history-search/README.md) |
| 8 | How readily personas suggest memories | v2.15.0 | [memory suggestion level](feature-workshop-memory-suggestion-level/README.md) |
| 9 | Several Workshop tabs, including unsaved rooms | 2.17.0 | [Epic](../epics/epic-workshop-tabs-2026-11-25/README.md) · [feature note](feature-multiple-workshop-and-lightbox-tabs/README.md) |
| 10 | Collapse the Workshop's side pane | v2.14.0 | [collapsible rail](../archive/features/feature-workshop-collapsible-rail/README.md) |
| 12 | Personas list and read your lenses | v2.15.0 | [persona reads lenses](feature-workshop-persona-reads-lenses/README.md) |
| 13 | Lexical Gravity JSON repair | v2.15.0 | [tech debt](../tech-debt/2026-11-09-lexical-gravity-reads-json-without-repair.md) |
| 14 | `@` in the composer attaches a file | v2.15.0 | [composer @ mentions](feature-workshop-composer-at-mentions/README.md) |
| 15 | Buttons to apply a reply's fixes and rewrites | v2.13.0 | [reply edit actions](../archive/features/feature-workshop-reply-edit-actions/README.md) |
| 16 | Memory privacy fence holds notes | v2.13.0 | [memory fence holds](../archive/features/feature-workshop-memory-fence-holds/README.md) |
| 16a | Personas told what became of their notes and file edits | v2.15.0 | [memory proposal outcomes](feature-workshop-memory-proposal-outcomes/README.md) |
| 20 | Prose Minion help reference for personas | v2.15.0 | [help reference](feature-prose-minion-help-reference/README.md) |
| 21 | Re-read from file in a new room | v2.14.0 | [reread excerpt in new room](../archive/features/feature-workshop-reread-excerpt-in-new-room/README.md) |
| 22 | Long rooms' earlier turns, plus the bookmark jump | v2.15.0 | [thread earlier turns](feature-workshop-thread-earlier-turns/README.md) |
| 23 | Native tool calls translated to XML | v2.14.1 | [native tool call adapter](feature-workshop-native-tool-call-adapter/README.md) |
| 24 | Every memory's title, catalog paging, list size | v2.15.0 | [memory title index](feature-workshop-memory-title-index/README.md) |
| 25 | Context panel breakdown | v2.15.0 | [context breakdown](feature-workshop-context-breakdown/README.md) |
| 26 | Context paths, from Settings or by asking a persona | v2.16.0 | [helper project locations](feature-helper-project-locations/README.md) |
| 27 | Room open builds the catalog once | v2.15.0 | [tech debt](../tech-debt/2026-11-18-room-open-indexes-catalog-per-context-file.md) |
| 28 | Personas read a file's git history | v2.16.0 | [file git history](feature-workshop-file-git-history/README.md) |
| 29 | Passage Search, with group narrowing | v2.16.0 | [passage search](feature-passage-search/README.md) |
| 30 | Personas mark to-dos done, here and in saved sessions | v2.16.0 | [recall to-do closeout](feature-workshop-recall-todo-closeout/README.md) |
| 33 | The default models updated, one table instead of three | 2.17.0 (PR #322) | [tech debt](../tech-debt/2026-11-20-default-models-behind.md) |
| 34 | Click a sent pill to see what was sent | 2.17.0 (PR #322) | [sent attachment viewer](feature-workshop-sent-attachment-viewer/README.md) |
| 36 | A long paste becomes a "Pasted text" pill | 2.17.0 (PR #322) | [long paste pill](feature-workshop-long-paste-pill/README.md) |
| 37 | A session keeps its cache key and cache clock across a reload | 2.17.0 (tabs Sprint 08, PR #310) | [session cache key](feature-workshop-session-cache-key/README.md) |
| 38 (core) | Branch opens the saved branch in a new tab; the source tab stays | 2.17.0 (tabs Sprint 08, PR #310) | [branch in new tab](feature-workshop-branch-in-new-tab/README.md) |
| 39 | Personas highlight the excerpt's file, each with a note | 2.17.0 (PR #322) | [persona highlights](../epics/epic-workshop-persona-highlights/README.md) |
| 39+ | Personas read a file's Problems, highlights and notes (`problems.read`) | 2.17.0 (highlights epic, PR #322) | [runway](../epics/epic-workshop-persona-highlights/file-problems-runway.md) |
| 40 | The writer's name on their own bubbles | 2.17.0 (Room Controls, PR #333) | [writer name on bubbles](feature-workshop-writer-name-on-bubbles/README.md) |
| 41 | A persona's reply as several bubbles, each with its own reactions | 2.17.0 (Room Controls, PR #333) | [split replies](feature-workshop-persona-split-replies/README.md) |
| 42 | Pin a model to a session (model, tier, reasoning), and the header and footer layout | 2.17.0 (Room Controls, PR #333) | [pin model](feature-workshop-pin-model-to-session/README.md) |
| 43 | Reactions in the transcript exports (Markdown, HTML, JSON) | 2.17.0 (Room Controls, PR #333) | [reactions in export](feature-workshop-reactions-in-export/README.md) |
| 44 | A timestamp on each bubble | 2.17.0 (Room Controls, PR #333) | [bubble timestamps](feature-workshop-bubble-timestamps/README.md) |
| 46 | Personas ask for a Category Search | 2.17.0 (Room Controls, PR #333) | [persona category search](feature-workshop-persona-category-search/README.md) |
| 47 | Price, speed and cache per model: Economy · Standard · Fast, reasoning per model, the Google cache clock, each reply's cost | 2.17.0 (Room Controls, PR #333) | [price, speed and cache](feature-model-price-speed-and-cache/README.md) |

Also in 2.17.0, outside the numbered ideas: Passage Search's sidebar laid out like Category Search (PR #323), Craft Flags requesting reasoning whenever the model supports it, and sends bound to their room.

### In `release/v2.18.0`, ships with 2.18.0

| # | Idea | Where | Note |
|---|---|---|---|
| 35 | Personas run the deterministic measures | Persona Measures step 1 [#342](https://github.com/okeylanders/prose-minion-vscode/pull/342), with scansion [#345](https://github.com/okeylanders/prose-minion-vscode/pull/345) and B3c [#349](https://github.com/okeylanders/prose-minion-vscode/pull/349) | [persona measures](feature-workshop-persona-measures/README.md) |
| 31 (part) | Cadence: the sidebar tool, Listen and the Scansion Report | [#355](https://github.com/okeylanders/prose-minion-vscode/pull/355), [#357](https://github.com/okeylanders/prose-minion-vscode/pull/357), [#359](https://github.com/okeylanders/prose-minion-vscode/pull/359), [#360](https://github.com/okeylanders/prose-minion-vscode/pull/360). Not yet: a manual run in the Extension Development Host. The chapter pass (D) isn't started | [read aloud cadence](feature-read-aloud-cadence/README.md) |
| 55 (part) | To-dos and the catalog read search's 200-session window; a persona's to-do read pages through every saved session | Slice 9 [#370](https://github.com/okeylanders/prose-minion-vscode/pull/370); to-dos paging [#418](https://github.com/okeylanders/prose-minion-vscode/pull/418) (merged 2026-12-08, four P3s in [tech debt](../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md)). Search and catalog paging are still open (see Not started) | [session search pages](feature-workshop-session-search-pages/README.md) |
| — | Tech debt: the Assistant tab's context bot reads its source file | Slice 13 [#374](https://github.com/okeylanders/prose-minion-vscode/pull/374) | [context bot source](../tech-debt/2026-12-03-sidebar-context-bot-never-reads-its-source.md) |
| — | Tech debt: Passage Search retries a failed read, and names the files it skipped | [#347](https://github.com/okeylanders/prose-minion-vscode/pull/347) | [reads without retry](../tech-debt/2026-12-01-passage-search-retries/README.md) |
| 71 (part) | H7: a reply of only dropped trailers no longer claims them; the host line names only what landed | [#383](https://github.com/okeylanders/prose-minion-vscode/pull/383), merged 2026-12-04 (`4145778`) | [dropped trailers and helper repairs](feature-helper-repairs-tool-calls/README.md) |
| — | Tech debt: the Lightbox passage tests are bounded by counted work, not a clock, so they no longer fail CI under load | [#386](https://github.com/okeylanders/prose-minion-vscode/pull/386), merged 2026-12-04 (`8ac7a13`); lane D1, slice 1 | [wall-clock test](../archive/tech-debt/2026-11-19-lightbox-passages-wall-clock-test.md) |
| 57 | A "Searched" well beside Read in, for the searches personas ran | Lane C of the 2.18 bundle, [#397](https://github.com/okeylanders/prose-minion-vscode/pull/397), merged 2026-12-04 (`6c58e35`) | [searches well](feature-workshop-searches-well/README.md) |
| — | Tech debt: the full tabs define the button tokens, so the paid-search and context-paths cards' buttons draw in the accent color | Lane D1 of the 2.18 bundle (slice 2), [#398](https://github.com/okeylanders/prose-minion-vscode/pull/398), merged 2026-12-04 (`e57eaa6`) | [card buttons](../archive/tech-debt/2026-12-03-workshop-card-buttons-without-primary-tokens.md) |
| — | Tech debt: the shared stored-file rewrite stages inside its claim, so a stalled writer whose claim was recovered can't bring back a deleted board or memory | Lane D2 of the 2.18 bundle (slices 0–1), [#396](https://github.com/okeylanders/prose-minion-vscode/pull/396), merged 2026-12-04 (`245dbb6`). Lane D2 is complete; its optional slice 2 is deferred to 2.19 (see Tech debt waiting) | [stalled writer fence](../tech-debt/2026-11-19-stored-file-rewrite-stalled-writer-fence.md) |
| 3, 18 | The session's name and summary: a default name (`excerpt - persona - date`, no model); one Workshop-wide helper-drafts setting, renamed with a migration that keeps "off" off; the summary field (topics, provenance) with the search index, the session browser's row and search, and recall's `transcript.catalog` and `transcript.search`; the helper drafts the name and topics in the Save sheet's Summary section, never over the writer's own; Export's name line and the host's Changes performed lines | Lane A2 of the 2.18 bundle: [#406](https://github.com/okeylanders/prose-minion-vscode/pull/406) (slices 0–3), merged 2026-12-04 (`3e35dfc`), and [#414](https://github.com/okeylanders/prose-minion-vscode/pull/414) (slice 4, with #406's 11 P3s settled), merged 2026-12-04 (`d7eabee`). Lane A2 is complete. | [session name](feature-workshop-session-name-draft/README.md) · [session summary](feature-workshop-session-summary/README.md) |
| — | Tech debt, lane D1's last three: Lexical Gravity stops logging a rejected reply's text; a send refused by the session gate gives its draft back; the Metrics tab counts same-named files in different roots apart | Lane D1 of the 2.18 bundle (slices 3–5), [#410](https://github.com/okeylanders/prose-minion-vscode/pull/410), merged 2026-12-04 (`4f3a639`). Lane D1 is complete. | [LG logs](../archive/tech-debt/2026-11-18-lexical-gravity-logs-rejected-reply-text.md) · [gated send](../archive/tech-debt/2026-11-18-workshop-gated-send-loses-draft.md) · [multi-root](../archive/tech-debt/2026-12-01-metrics-tab-merges-same-named-files-across-roots.md) |
| 68, 69 | A To-dos screen in the sessions menu (Complete, Dismiss and Reopen with Undo; Open session and Open at message; the Decisions widget retired; "tasks" are "to-dos"), and the Reactions tab: the three menu items open one screen with Bookmarks, To-dos and Reactions tabs; and `transcript.reactions`, so personas can read the room's reactions | Lane A1 of the 2.18 bundle: [#405](https://github.com/okeylanders/prose-minion-vscode/pull/405) (slices 0–2), merged 2026-12-05 (`611706a`), and [#415](https://github.com/okeylanders/prose-minion-vscode/pull/415) (slice 3), merged 2026-12-05 (`d14bbcb`). Lane A1 is complete. | [to-dos screen](feature-workshop-todos-screen/README.md) · [reactions screen](feature-workshop-reactions-screen/README.md) |
| 71 (rest), 70 | A reply's dropped trailers show as a warning under it, with Dismiss and Try again (a directed run carrying the dropped frame, the reason, host "Did you mean" names and the helper's checked suggestion); a rejected capability call's correction carries a checked corrected call with that operation's own grammar; a persona's go-to link to a saved session draws Open in a new tab, at the message. The `proseMinion.workshop.toolCallRepair` setting | Lane B of the 2.18 bundle (slices 0–4), [#417](https://github.com/okeylanders/prose-minion-vscode/pull/417), merged 2026-12-05 (`4cf5e96`). H7 shipped earlier in #383. Lane B is complete; H5 (the persona asks) is deferred (see Not started) | [dropped trailers and helper repairs](feature-helper-repairs-tool-calls/README.md) · [opens saved session](feature-workshop-persona-opens-saved-session/README.md) |

| 54 | The composer's newline hint shows above Widgets, Tools and Send | Round three, slice 1 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [newline hint](feature-workshop-composer-newline-hint/README.md) |
| 53 | The model picker's run settings stand apart from the list | Round three, slice 2 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [run settings divider](feature-model-picker-run-settings-divider/README.md) |
| 52 | A pick in a pinned room changes that room's model, not the Workshop setting | Round three, slice 3 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [pinned room model pick](feature-workshop-pinned-room-model-pick/README.md) |
| 50 | The Memory modal opens the Memory settings tab (or just closes, when opened from there) | Round three, slice 4 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [memory modal settings link](feature-workshop-memory-modal-settings-link/README.md) |
| 56 | Remove all context files in a room with no messages yet | Round three, slice 5 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [remove all](feature-workshop-context-remove-all/README.md) |
| 38 (rest) | Branch from any room into an unsaved new tab; "Branch in new tab instead" in Rewind's confirm | Round three, slice 6 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [branch in new tab](feature-workshop-branch-in-new-tab/README.md) |
| 58 | Personas highlight any configured file, not only the excerpt's (a `file` field on the highlights trailer) | Round three, slice 7 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [highlights in any file](feature-workshop-highlights-any-file/README.md) |
| 51 | Gesture Playground can skip the Gesture Dictionary (faster) | Round three, slice 8 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [gesture dictionary toggle](feature-gesture-playground-dictionary-toggle/README.md) |
| 32 | Help section: using an OpenAI or Claude account (BYOK) | Round three, slice 10 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [help: OpenRouter BYOK](feature-help-openrouter-byok/README.md) |
| 59 | Find in chat: Ctrl/Cmd+F in a Workshop tab, across the whole room | Round three, slice 11 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [find in chat](feature-workshop-find-in-chat/README.md) |
| 60 | Personas search the open room, with a results card and "take me to your message" | Round three, slice 12 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [persona room search](feature-workshop-persona-room-search/README.md) |
| 64 | The Scansion Report opens on its Quick Diagnostic, ends on Measured, and cites sentences with their file lines | Round three, slice 14 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [diagnostic first and lines](feature-scansion-report-diagnostic-first-and-lines/README.md) |
| 65 | A pasted excerpt finds its file in Chapters and Manuscript (one match applied with ×; several offer a chooser) | Round three, slice 15 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [excerpt finds its file](feature-assistant-excerpt-finds-its-file/README.md) |
| 66 | Choose a whole file as the Assistant's excerpt | Round three, slice 16 ([#379](https://github.com/okeylanders/prose-minion-vscode/pull/379), merged 2026-12-04) | [choose file](feature-assistant-excerpt-choose-file/README.md) |
| 74 | Opening a saved session never loses an unsaved room: the Bookmarks, To-dos and Reactions tabs open like #70's link (another tab, at the message); the session browser's Open uses a new tab when this room has work; any replacement keeps the displaced room under Unsaved Sessions | Its own fix, [#420](https://github.com/okeylanders/prose-minion-vscode/pull/420), merged 2026-12-08 (`06d6c5f`); three P3s in [tech debt](../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md) | [open keeps unsaved room](feature-workshop-open-keeps-unsaved-room/README.md) |
| 76 | An applied or partial file edit's card asks the writer to save ("Applied in the editor. Save the file to keep the change.") instead of "The file is not saved yet", which stayed on screen after a save; the help says the same | Its own fix, [#422](https://github.com/okeylanders/prose-minion-vscode/pull/422), merged 2026-12-08 (`bb75837`); an older edge it found in [tech debt](../tech-debt/2026-12-08-file-edit-card-reason-after-applied.md) | [save reminder](feature-workshop-file-edit-save-reminder/README.md) |
Round three merged into the release through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04, approved by the release reviewer at `2b3b1b8`. Its live-pass checklist (from [#378](https://github.com/okeylanders/prose-minion-vscode/pull/378)) waits for Okey.

Several of these notes still carry their build-time status line (for example
"In the … epic, on `epic/…`"). This table is the truth. They move to
`.todo/archive/` in the next archive pass.

## 🔨 In flight

| What | Status |
|---|---|
| **`release/v2.18.0`**, the next release | Cut from `main` on 2026-12-01. Work merges here, not into `main`. 2.17.0 is released, Marketplace included (Okey, 2026-12-07). |
| **The 2.18 bundle orchestrator** | Started 2026-12-04 (Okey): Opus 5.5 high, `session_01UrwcerfegzHTUfjFVh8pGJ`. Six lanes, each an epic cut from `release/v2.18.0`, reaching it through the release reviewer. **All six lanes are in the release** (lane B's #417 last, 2026-12-05, `4cf5e96`); D2's optional slice moved to 2.19. Next: Okey's live passes. Ground rules: [`v2.18.0-bundle-ground-rules.md`](../releases/v2.18.0-bundle-ground-rules.md). Designs for #69, #70 and #71: Fable, `design/v2.18-bundle`. |
| **`release/v2.19.0`**, the release after | Cut from `release/v2.18.0` at `952b4d0` on 2026-12-09 (Okey), before 2.18 shipped. Ada merges `release/v2.18.0` forward into it whenever something lands there. Review queue: [`v2.19.0-review-queue.md`](../releases/v2.19.0-review-queue.md). |
| **The 2.19 orchestrator** | Started 2026-12-09 (Okey): Opus 5.5, `session_01UrwceuUECA9pfdWfkDKDBK`. Kickoff: [`v2.19.0-bundle-orchestrator-kickoff.md`](../releases/v2.19.0-bundle-orchestrator-kickoff.md); ground rules: [`v2.19.0-bundle-ground-rules.md`](../releases/v2.19.0-bundle-ground-rules.md). Epics cut from `release/v2.19.0` at `fabd223`. Lanes, all started 2026-12-09: **A** `epic/recall-paging` (#55's search and catalog paging merged into the epic, #426; the backfill's ADR, #431, OK'd after revision; #418's P3s in #434; release PR [#443](https://github.com/okeylanders/prose-minion-vscode/pull/443) approved at `d7892a8` after one round of changes, and #426 passed a full review; **merged** into `release/v2.19.0` 2026-12-09, `aabb59b`. Lane A is complete); **B** `epic/workshop-tab-sync` (the About you fix, merged as #427; then #72; then #420's P3s; release PR [#445](https://github.com/okeylanders/prose-minion-vscode/pull/445) approved at `0ed43a8` after one round of changes; **merged** into `release/v2.19.0` 2026-12-09, `7474ad8`; its held-search follow-up [#448](https://github.com/okeylanders/prose-minion-vscode/pull/448) merged as `151496c`. Lane B is complete); **C** `epic/workshop-next-prompt` (#75; all three slices in the epic; release PR [#435](https://github.com/okeylanders/prose-minion-vscode/pull/435) approved and **merged** into `release/v2.19.0` 2026-12-09, `7e9b142`. Lane C is complete); **D** `epic/workshop-drawings` (#45, off by default (D6); its ADR merged, #424; SVG and Mermaid built, Mermaid trimmed to the seven diagram types writers use; release PR [#442](https://github.com/okeylanders/prose-minion-vscode/pull/442) approved and **merged** into `release/v2.19.0` 2026-12-09, `4fdf795`. Lane D is complete); **E** `epic/workshop-image-attachments` (#78, decided and started 2026-12-09: the [design](feature-workshop-image-attachments/design.html) and its six decisions approved by Okey; its ADR (#429), store (#437), wire and model gate (#441), composer (#446) and bubble and viewer (#447) merged into the epic; release PR [#449](https://github.com/okeylanders/prose-minion-vscode/pull/449) approved at `780a8f2` after one round of changes; **merged** into `release/v2.19.0` 2026-12-09, `06bb5dc`. Lane E is complete). Lane D folds in #45's D8 (the flag as a family). **Last, D9** `epic/workshop-optional-instructions-d9` (Next Prompt into the table; release PR [#452](https://github.com/okeylanders/prose-minion-vscode/pull/452) approved at `8b002ba` with nothing open; merged after Okey confirmed the three leans, `b95bac5`). **Every 2.19 item is merged.** |
| **2.19.0 (with 2.18 inside)** | **Merged into `main`** as `7b3859a` (2026-12-14, CI green) after Okey accepted the tested VSIX in the release session (`session_01UrwcerQ5KSNHduyWMy6RU3`): `prose-minion-2.19.0.vsix`, 20,369,008 bytes, SHA-256 `e957aa1b…50e8bb14`, source `c8fa303`; an installed upgrade from 2.17.0 passed ([kickoff and progress](../releases/v2.19.0-release-prep-kickoff.md)). 2.18 wasn't published on its own (Okey, 2026-12-14); `v2.18.0` tags `2c0f6f3` (Okey pushed it). **Shipped:** Okey added release fixes on `main` (Workshop indexing for large libraries, a warning before 2.19 session saves, the upgrade warning and tour controls in narrow tabs; merged as `8918a2b`, CI green), tagged `v2.19.0` on `8918a2b`, and published the [GitHub release](https://github.com/okeylanders/prose-minion-vscode/releases/tag/v2.19.0) (2026-12-14, `prose-minion-2.19.0.vsix`, 20,369,808 bytes). The Marketplace can't be checked from a cloud session. `release/v2.20.0` is cut (see **In 2.20**). |

## 📦 Planned

### In 2.19, with the 2.19 orchestrator (Okey, 2026-12-09)

| # | Idea | Priority | Size and notes | Note |
|---|---|---|---|---|
| — | **High, first:** turning About you off during an import can keep sending the writer bio (tabs review, item 0) | **High** | Small. Was proposed as a 2.17.x patch; now in 2.19 (Okey, 2026-12-09). Item 0 only. **Merged** into `release/v2.19.0` 2026-12-09 ([#427](https://github.com/okeylanders/prose-minion-vscode/pull/427), `8da940f`), approved with no findings. | [tabs epic-review follow-ups](../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md) |
| 55 (rest) | Session recall (search, to-dos, catalog) continues past its limits | **High** | Small to medium; SP1–SP5 decided. The one 200-session window shipped in round three (slice 9). **To-dos paging is in 2.18** ([#418](https://github.com/okeylanders/prose-minion-vscode/pull/418), merged 2026-12-08). What's left: search and catalog paging, for the next round, on the same rule (each page starts at the first session the last one didn't open, with a cursor by last save). | [session search pages](feature-workshop-session-search-pages/README.md) |
| 72 | A Workshop tab reloads when its session file changes on disk (a git sync), instead of forking a "(local recovery)" copy on its next save | Medium | Medium; short ADR (a watcher port, a host-started reload). **Decided, for the next round** (Okey, 2026-12-07, W1–W9 as leaned): a file watcher plus a check at send time, no poll; a clean tab reloads on its own; a dirty one asks. **Merged into `release/v2.19.0`** 2026-12-09 ([#445](https://github.com/okeylanders/prose-minion-vscode/pull/445), `7474ad8`). Its follow-up, a held search result's reload saying why it waits, merged as [#448](https://github.com/okeylanders/prose-minion-vscode/pull/448) (`151496c`). | [tab reloads changed session](feature-workshop-tab-reloads-changed-session/README.md) |
| 75 | Recommended Next Prompt: a persona may end a reply with a suggested next message, shown as ghost text in the empty composer; Tab makes it the draft | Medium | Small to medium; an addendum to ADR 2026-12-04 (the trailer family). **Decided for 2.19** (Okey, 2026-12-08): ghost text that Tab accepts, one suggestion per reply. Leans R1–R7 revised to match: one bounded trailer; the ghost shows while the composer is empty after that persona's reply; Escape dismisses; an on/off setting. **Merged into `release/v2.19.0`** 2026-12-09 ([#435](https://github.com/okeylanders/prose-minion-vscode/pull/435), `7e9b142`); its setting became the optional-instructions table's second entry with D9 ([#452](https://github.com/okeylanders/prose-minion-vscode/pull/452), `b95bac5`). | [recommended next prompt](feature-workshop-recommended-next-prompt/README.md) |
| 45 | Personas draw in their replies (SVG, then Mermaid) | Medium | Medium; short ADR. D1–D3 decided. **D2 amended** (Okey, 2026-12-09, D4): a **Drawings in replies** row under Advanced; when it's off, the prompts carry no drawing instructions, and one line tells the persona the writer can turn it on. **D8** (Okey, 2026-12-09): the flag is the first of a family, so other tool instructions can be made optional later by adding an entry. **D6** (Okey, 2026-12-09): off by default. **Merged into `release/v2.19.0`** 2026-12-09 ([#442](https://github.com/okeylanders/prose-minion-vscode/pull/442), `4fdf795`). | [drawings in replies](feature-workshop-drawings-in-replies/README.md) |
| 78 | Attach images to a Workshop message: paste, drop or pick; a persona on a model that can see images sees it | Medium | Large: a design pass and an ADR (an attachment kind, storage, an engine wire seam, a model gate). New (Okey, 2026-12-09). Builds on the September Multimodal Composer draft, images only. **Decided** (Okey, 2026-12-09): I1–I9 and Q1–Q3 as leaned (small thumbnails, images beside the sessions, scaled to 1,568 px). **Design and its six decisions approved** (Okey, 2026-12-09). **Merged into `release/v2.19.0`** 2026-12-09 ([#449](https://github.com/okeylanders/prose-minion-vscode/pull/449), `06bb5dc`); four tech-debt notes left (assets never swept, the thumbnail tied by name, a file gone before dispatch, the model-picker DOM query). | [image attachments](feature-workshop-image-attachments/README.md) |
| — | **Last in 2.19:** Next Prompt becomes the second entry of #45's optional-instructions table (D9), after lanes A–E merge | Low | Small; a short ADR addendum. Decided (Okey, 2026-12-09). Lanes A–E have all merged; the orchestrator's [D9 kickoff](../epics/epic-workshop-optional-instructions-d9-2026-12-09/kickoff-prompt.md). **Merged into `release/v2.19.0`** 2026-12-09 ([#452](https://github.com/okeylanders/prose-minion-vscode/pull/452), `b95bac5`), with the orchestrator's three leans confirmed by Okey: the key `proseMinion.workshop.instructions.nextPrompt` (no migration; the old key never shipped), off gains the table's one line, the row in Advanced. | [drawings D9](feature-workshop-drawings-in-replies/README.md#d9-next-prompt-becomes-the-tables-second-entry-okey-2026-12-09) |
| — | **Design patches** (Okey, 2026-12-10): a chosen file covers the Assistant's excerpt box; Cadence's file pill and button row; the Save session footer stays in view; obvious loading states; the Open conversation pill clears its well | Medium | Small each; presentation only. Build `session_01UrwcesgbmJRoQcRGPszajW` on `epic/design-patches-2-19`. **Merged** as [#453](https://github.com/okeylanders/prose-minion-vscode/pull/453) (`1e602bb`, 2026-12-10, on Okey's word): items 1–7, including two Okey sent the session directly (the notices box and Conversation settings keep one height). | [kickoff](../releases/v2.19.0-design-patches-kickoff.md) |
| 80 | The Workshop and Lightbox tabs follow the VS Code theme, as the sidebar does | Medium | Medium; an amendment to ADR 2026-10-19 D2, which pinned the full tabs to warm-dark. New (Okey, 2026-12-10). About 356 literal colours in some 33 full-tab stylesheets, so the light-theme pass is most of the work. **Decided** (Okey, 2026-12-10: "one switch, default follow vscode"): one setting, renamed to cover the sidebar and the tabs, and the tabs follow VS Code by default. **Merged** into `release/v2.19.0` as [#459](https://github.com/okeylanders/prose-minion-vscode/pull/459) (`ac08ee9`, 2026-12-10), built by `session_01UrwcesNtf9653bo56Mqv4T` ([kickoff](../releases/v2.19.0-full-tab-theme-kickoff.md), [live pass](../epics/epic-full-tab-theme-2026-12-10/live-pass.md)). The setting is now `proseMinion.ui.theme`; 2.19's What's New must say the rename and that full tabs now follow VS Code. | [full tabs follow theme](feature-full-tab-follow-vscode-theme/README.md) |
| 79 | Personas read the changelog: a writer asks "What's new?" and a persona answers from the shipped `CHANGELOG.md` through `help.search` and `help.read` | Medium | Small; an addendum to ADR 2026-11-17 D21–D25. **In 2.19** (Okey, 2026-12-10: "yes, let's do the changelog in 2.19."); [kickoff](../releases/v2.19.0-help-changelog-kickoff.md). **Merged** into `release/v2.19.0` as [#464](https://github.com/okeylanders/prose-minion-vscode/pull/464) (`793251f`, 2026-12-10), approved with no findings; [epic](../epics/epic-help-changelog-2026-12-10/README.md). Catch: 2.18.0's entry is 7,964 characters, over help's 6,000-character section bound, so added as-is it would make the whole reference fail to load. Leans: a section per release part (`### Added`, …), loaded apart so a changelog fault never breaks how-to help, how-to sections ranked first, and a sync-test gate at release prep. | [help changelog](feature-workshop-help-changelog/README.md) |
| — | Tech debt: the to-do search's legacy overflow (lane D2's optional slice 2: an ADR slice and a background index writer), and the release-review P3s left from #418 (to-dos paging) and #420 (#74; P3-1 is fixed by #421) | Low | Small each. The legacy overflow and #418's P3s are **merged into `release/v2.19.0`** with lane A ([#443](https://github.com/okeylanders/prose-minion-vscode/pull/443), `aabb59b`), and both notes are archived. #420's P3s merged with lane B ([#445](https://github.com/okeylanders/prose-minion-vscode/pull/445), `7474ad8`), and their note is archived too. | [legacy overflow](../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) · [#418 P3s](../archive/tech-debt/2026-12-08-todo-paging-review-p3s.md) · [#420 P3s](../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md) |

### In 2.20 (Okey, 2026-12-11)

`release/v2.20.0` was cut from `main` at `7b3859a` (2.19.0's merge) on 2026-12-14; its first commit, `84fa41a`, points AGENTS.md at it, and `main` with the 2.19.0 release fixes merged in as `edec0cd`. Each item gets an epic branch cut from it; review queue: [`v2.20.0-review-queue.md`](../releases/v2.20.0-review-queue.md); orchestrator kickoff: [`v2.20.0-bundle-orchestrator-kickoff.md`](../releases/v2.20.0-bundle-orchestrator-kickoff.md) (written 2026-12-15, not yet started). Nothing has started.

| # | Idea | Priority | Size and notes | Note |
|---|---|---|---|---|
| 82 | A persona can start Proofread and Craft Flags on a file: it asks on a card, the writer presses Run, the flags land in the editor and Problems, and the persona reads them with `problems.read` | Medium | Medium; a short addendum to ADR 2026-10-21 (Draft Edit) and ADR 2026-11-19 (Persona Tools). New (Okey, 2026-12-10). **Decided** (Okey, 2026-12-10: "yes on #82's leans, all four"): Q1 flag only, Q2 a price on both cards (Proofread gains an estimate), Q3 the whole file by default with the excerpt's lines as the alternative, Q4 a line on the next message. Leans P1–P11: a reply trailer becomes a card with the file, the pass and its price, and Run is the writer's gesture; flag only (Proofread and Fix stays the writer's command); one file by excerpt or group and path; the persona may name a subset of the Craft Flags categories you have on; Run opens the file and starts the run through one port shared with the commands, so the one-door rule holds; the persona hears counts on your next message. **In 2.20** (Okey, 2026-12-11). | [persona Draft Edit runs](feature-workshop-persona-draft-edit-runs/README.md) |
| 83 | A persona's word search gives the stats (totals, the per-file table, gaps, clusters) and the persona chooses which sections come back; Category Search's delivery takes the same flag | Medium | Small to medium; addenda to ADR 2026-11-30 (Persona Measures) and ADR 2026-11-20's Category Search addendum. New (Okey, 2026-12-10). The stats half ships with 2.18.0: `measure.search` runs the sidebar's Word Search engine over up to 100 sources and pages 200 rows; the installed 2.17 build has no `measure.*`, so its persona fell back to `resource.search` (20 matches, no totals). **Filed with leans W1–W9:** one closed list of sections (`summary`, `files`, `context`, `clusters`), each operation its subset; rows written in section order so the counts come first; the file table reads like the sidebar's Summary; the instruction sends "how often" questions to `measure.search`. **Decided as leaned** (Okey, 2026-12-10): `measure.search` defaults to `summary` and `files`; Category Search keeps today's default (`summary` and `context`). **In 2.20** (Okey, 2026-12-11). | [search result sections](feature-workshop-search-result-sections/README.md) |
| 84 | A persona's project search (`resource.search`) pages past its first 20 matches and always says the total | Medium | Small; a short amendment for the resource family. New (Okey, 2026-12-10). **Filed with leans R1–R6:** `<page>` on the shared rule, 20 a page; "Matches 21–40 of 174 in 64 files"; a stable file-then-line order, re-run per page on the live files; bounds unchanged; counting questions go to `measure.search` (#83). **Decided** (Okey, 2026-12-10: "I only meant the research.search"): the persona's `resource.search` only, not the sidebar. **In 2.20** (Okey, 2026-12-11). | [resource search paging](feature-workshop-resource-search-paging/README.md) |
| 77 | A persona can ask `resource.read` for line numbers (`<lineNumbers>on</lineNumbers>`), so it can match a to-do's, a Problem's or the writer's line numbers without counting | Medium | Small to medium; an amendment to ADR 2026-11-14 (File Reads). Okey, 2026-12-08. **Decided, in 2.20** (Okey, 2026-12-11: "add 77 with your leans"), with #84 in the same family. Leans N1–N8: off by default; each line prefixed with its real number and a tab; the prefixes count toward every read bound; fingerprints ignore them; continuations carry the field; the prompt says never to copy a number into a quote. | [read line numbers](feature-workshop-read-line-numbers/README.md) |
| 81 | A datastore for each manuscript file: reports saved to the file they ran on (from the side tab, from chat, and from a new per-file batch run), read back by personas in later chats; personas also read the dictionary history | Medium | Large as a whole; ADR first. **In 2.20** (Okey, 2026-12-11); its batch card reuses #82's run card. Four slices; the first two (the store with automatic saving, then the `reports.*` and dictionary reads) are medium-sized and useful alone. The batch card reuses Passage Search's plan, estimate and run slot. New (Okey, 2026-12-10). **Filed with leans F1–F12:** one host-owned store, one folder per file (the boards' layout); every version kept, marked current or earlier by the text's SHA-256; the side tab saves on its own (a setting, on by default); a chat report on a file saves and still comes back; a batch's results go to the store, with one receipt card in the thread. **Decided as leaned** (Okey, 2026-12-10): slices 1–2 first, then the batch card as slice 3 in one epic; all sixteen Assistant tools; every version kept; persona lookups go into the history; named "saved reports" (`reports.*`). ADR first. | [file datastore](feature-file-datastore/README.md) |
| — | Workshop tabs bugs (Medium): a Branch retry loses its editable starting text (0b); a stale rolling lock leaves the primary room stuck in recovery (1) | Medium | About a day each, with tests. From the tabs epic review (2026-11-26). **In 2.20** (Okey, 2026-12-11: "plus 81 and the bugs"). | [tabs epic-review follow-ups](../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md), items 0b and 1 |
| 85 | A persona creates a new file in a project location (a character note, a theme document), making nested folders as needed | Medium | Medium; an addendum to ADR 2026-11-05 (Persona File Edits). New (Okey, 2026-12-15), **in 2.20**. **Filed with leans C1–C12:** `<create>` as one more file-edit operation; the same `off`/`ask` setting and a **Create** card; the path must be safe, `.md` or `.txt`, and match the group's patterns; missing folders made, never through a file or link; a never-overwrite write; opened after; **Remove** to the trash while unchanged. **Decided as leaned** (Okey, 2026-12-15: "yes to your leans on #85"): the path must match the group's patterns; Remove to the trash while unchanged; all eight groups. | [persona new files](feature-workshop-persona-new-files/README.md) |

### Proposed bundles, waiting on Okey's go-ahead

Each runs on its own epic branch, cut from the open release branch, and reaches it through the release reviewer. They were proposed for 2.18 (Okey, 2026-12-03); they aren't in the 2.19 orchestrator's scope, so they wait for Okey's go-ahead.

| # | Idea | Priority | Size and notes | Note |
|---|---|---|---|---|
| 67 | The Learner widgets: Learner: English and Learner: The Storytelling Craft, one shared shell (Learn, Inspect, Practice, Bring) | Medium | **Proposed as a Claude-side epic** (Okey, 2026-12-03: Fable and Opus, in parallel). Large. Designs pulled from Claude Design into `docs/design/` (Spreads 05 and 06); L1–L5 open. | [learner widgets](feature-learner-widgets/README.md) |
| 49 | The helper reviews project memory: merges, tighter wording, notes to drop | Medium | **Designed and approved, ready to build** (Okey, 2026-12-03) ([design](feature-workshop-memory-maintenance/design.md); Fable, 2026-12-03; Okey confirmed #49). A merge is one new memory (superseded is derived from `supersedes`); Tighten and Retitle can be undone only while the review is open. Medium; one more helper task. MM1–MM4 open, with leans. | [memory maintenance](feature-workshop-memory-maintenance/README.md) |
| 63 | A Memory board tab: sticky notes grouped by memory kind | Medium | **Designed and approved, ready to build** (Okey, 2026-12-03) ([design](feature-memory-board-tab/design.md); Fable, 2026-12-03). On screen they're "memories", and pinned reads "Always load in full". Medium. M1–M4 open; a short Fable design pass first. Pairs with #49. | [memory board](feature-memory-board-tab/README.md) |

### Then (designed, not yet bundled)

| # | Idea | Priority | Size and notes | Note |
|---|---|---|---|---|
| 73 | A persona's to-do read reaches every saved session: each session's search index carries its to-dos, so the read stops opening whole session files under a 64 MiB budget (Okey's read covered 57 of 147 sessions) | Low | Small to medium. Not in the 2.19 scope. **Paging (#55, SP5) is the fix for now** (Okey, 2026-12-07); this index is the later speed-up, with the legacy-identities backfill. T1–T5 leans. The To-dos screen already shows everything. | [persona to-dos reach every session](feature-workshop-persona-todos-reach-every-session/README.md) |
| 61 | A voice model reads the passage aloud: Cadence's Read aloud, a persona's card with Play, optional rhythm guidance | Medium | **Designed and approved, ready to build** (Okey, 2026-12-03) ([design](feature-read-aloud-voice/design.md); Fable, 2026-12-03): Cadence's "Listen" plays no sound, so "Read aloud" beside it misleads (Q1); a 1,500-word bound, lower than V3's lean (Q5). Medium. V1–V5 open; depends on an audio-output model (OpenRouter first, else #5). Revisits #31's R6. | [read aloud voice](feature-read-aloud-voice/README.md) |

## ⏳ Not bundled yet

| # | Idea | Priority | Size and notes | Note |
|---|---|---|---|---|
| 1 | Research agent | Low | Large; ADR first. Would call Passage Search and the measures. | [research agent](feature-workshop-research-agent/README.md) |
| 5 | Anthropic, OpenAI and local providers | High | Epic; ADR first. | [model providers](feature-model-providers/README.md) |
| 6a | Selection inside the excerpt sent as a pointer | Low | Small; deferred by Okey. | [selection in excerpt pointer](feature-workshop-selection-in-excerpt-pointer/README.md) |
| 9 (Lightbox) | Several Lightbox tabs | Medium | Follow-up to the Workshop tabs epic. | [multiple tabs](feature-multiple-workshop-and-lightbox-tabs/README.md) |
| 11 | Basic WYSIWYG Markdown editor | Medium | Large; ADR first. | [markdown writing editor](feature-markdown-writing-editor/README.md) |
| 13+ | Lexical Gravity fix 4 and the helper's repair | — | Deferred pending recurrence. The existing repair passed its 30 regression tests on 2026-11-27. | [tech debt](../tech-debt/2026-11-09-lexical-gravity-reads-json-without-repair.md) |
| 17 | Compaction that keeps the whole history | High | Epic. | [compaction keeps history](feature-workshop-compaction-keeps-history/README.md) |
| 19 | Context strategies (diffs, superseded versions) | Medium | Medium. Pairs with 17. | [context strategies](feature-workshop-context-strategies/README.md) |
| 31 (rest) | Cadence: the chapter pass (D) | Medium | The Cadence sidebar (#355, with #357's layout), Listen (#359) and the Scansion Report (#360) are in `release/v2.18.0`. D leans toward a Lightbox lane (R7). | [read aloud cadence](feature-read-aloud-cadence/README.md) |
| 71 (H5) | A persona asks the helper to repair its own request | Low | Follow-up from #71's slice 3, deferred until after the 2.18 live pass (Okey, 2026-12-04). The name is open. | [persona asks repair](feature-helper-persona-asks-repair/README.md) |
| 62 | Generate a song from an excerpt (for fun) | Low | Medium, later. After #61; likely waits on #5. | [song from excerpt](feature-song-from-excerpt/README.md) |

### Follow-ups split from shipped work (Low)

| Idea | Split from | Note |
|---|---|---|
| Every way to a turn uses the bookmark jump | 22 | [jump to earlier turn everywhere](feature-workshop-jump-to-earlier-turn-everywhere/README.md) |
| Personas search and recommend the writer's lenses | 12 | [persona lens search and recommend](feature-workshop-persona-lens-search-and-recommend/README.md) |
| `@` a persona in the composer | 14 | [composer @ persona](feature-workshop-composer-at-persona/README.md) |
| A Prose Minion guide persona | 20 | [guide persona](feature-prose-minion-guide-persona/README.md) |

### Tech debt waiting

| Item | Priority | Note |
|---|---|---|
| Workshop tabs follow-ups: the writer-bio import (High) is resolved in 2.19 (#427); the two Medium items, a Branch retry losing its starting text and a stale rolling lock sticking the primary room in recovery, are **in 2.20**; six Low wait | Low (what waits) | [tabs epic-review follow-ups](../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md) |
| Room Controls review follow-ups: explain a missing Fresh input, explain the speed used when endpoint discovery fails, keep a literal reply marker in quoted writer text, restore the OpenRouter client's file header | Low | [fresh input](../tech-debt/2026-11-29-workshop-fresh-input-unreported.md) · [speed endpoints](../tech-debt/2026-11-29-workshop-speed-endpoints-unavailable.md) · [split marker](../tech-debt/2026-11-29-workshop-quoted-reply-split-marker.md) · [file header](../tech-debt/2026-11-29-openrouter-client-file-docblock.md) |
| Cadence labels same-named files from different folders alike | Medium | [same-named file labels](../tech-debt/2026-12-03-cadence-same-named-file-labels.md) |
| Cadence and measures, Low follow-ups: stop oversized requests earlier, unlisted hyphenated compounds, how many sentences a summary flags, sidebar focus and status, straight single quotes in report sections, the total input to one counting measure | Low | [byte preflight](../tech-debt/2026-12-01-cadence-aggregate-byte-read-preflight.md) · [hyphenated compounds](../tech-debt/2026-12-01-cadence-hyphenated-compound-pronunciation.md) · [flag density](../tech-debt/2026-12-01-cadence-summary-flag-density.md) · [focus and status](../tech-debt/2026-12-02-cadence-sidebar-focus-and-status.md) · [single quotes](../tech-debt/2026-12-03-cadence-report-straight-single-quotes.md) · [measure input size](../tech-debt/2026-12-01-workshop-counting-measures-total-input-size.md) |
| **Resolved in 2.19** (lane A, [#443](https://github.com/okeylanders/prose-minion-vscode/pull/443), merged 2026-12-09; was deferred to 2.19 by lane D2's assessment, 2026-12-05). The to-do search can decode legacy session files past its 500-file listing (release review R9-1). It needs an ADR slice, a background index writer under the named-session lock, and a rule for the backfill window; today's behavior is safe | Low | [legacy overflow](../archive/tech-debt/2026-12-04-workshop-todo-legacy-overflow-identities.md) |
| The Metrics chapter table doesn't escape `|` in a chapter's label (release review of #410, P3-1) | Low | [chapter label pipes](../tech-debt/2026-12-04-metrics-chapter-label-pipes.md) |
| The To-dos screen reads two refusals as "busy" that a retry can't fix: no workspace or several roots, and a session lock that goes stale between the read and the write (release review of #405, F4) | Low | [unavailable reads as busy](../tech-debt/2026-12-04-todo-screen-unavailable-reads-as-busy.md) |
| Session name and summary, Low follow-ups: a number that looks like a year drops the whole draft; capture the pre-summary fixtures from a released build; bound the catalog's summary lines when the window is unknown; a branch's Changes performed counts the source's records | Low | [year rule](../tech-debt/2026-12-04-session-draft-year-rule-drops-topics.md) · [captured fixtures](../tech-debt/2026-12-04-session-summary-captured-fixtures.md) · [catalog without window](../tech-debt/2026-12-04-recall-catalog-summary-without-window.md) · [changes after branch](../tech-debt/2026-12-04-session-changes-after-branch.md) |
| Lane B's open P3: the repair skeleton's refill matches dropped placeholders to host names by count, not by field (trailers only; Astra's re-review of #417) | Low | [binds names by count](../tech-debt/2026-12-05-repair-skeleton-refill-binds-names-by-count.md) |
| A file-edit card can show a stored reason after its applied or partial line that contradicts it ("so nothing changed"); nothing produces one today (found building #76, PR #422) | Low | [reason after applied](../tech-debt/2026-12-08-file-edit-card-reason-after-applied.md) |
| Earlier turns re-read cost | Low | [re-read cost](../tech-debt/2026-11-18-workshop-earlier-turns-reread-cost.md) |

The full list is in [`.todo/tech-debt/`](../tech-debt/README.md).

## Suggested next rounds

1. **Finish 2.18:** Okey's live passes, then release prep and the publish.
   Ada merges anything that lands in `release/v2.18.0` forward into
   `release/v2.19.0`.
2. **2.19, with its orchestrator:** the About you import fix first (High),
   #55's search and catalog paging (High), the legacy-overflow backfill,
   #418's and #420's P3s, #72 the tab reloads on a sync, #75 Recommended
   Next Prompt, #45 drawings (with its Advanced setting) and #78 images.
3. **Proposed Claude-side bundles, each waiting on Okey's go-ahead:** the
   Learners (#67: Fable's runway and ADR, then Opus builds; L1–L5 open) and
   Memory (#49 + #63, designed and approved, as a pair).
4. **2.20** (Okey, 2026-12-11): #82 a persona starts Proofread and Craft
   Flags, #83 search result sections, #84 `resource.search` paging, #77
   line numbers on `resource.read`, #81 saved reports (ADR first; the
   anchor), and the two Medium tabs bugs (0b, 1).
5. **Then:** #73's indexes as the to-do speed-up, #61 read aloud (designed and approved; V1, the provider
   check, still open).

**Larger, when the time is right:** a context and memory epic (19, 17),
other providers (5), Lightbox tabs (9's other half), the Markdown editor
(11) and the research agent (1).

## Older notes in this folder

These are earlier than the numbered inbox. The status is as each note
gives it. Several look stale; confirm them in code before acting on one,
and archive any that shipped.

| Note | Status the note gives | Priority |
|---|---|---|
| [Context bar: cache vs. fresh tokens](feature-context-cache-token-visibility/README.md) | Proposed | Low |
| [Desktop shell adapter](feature-desktop-shell-adapter/README.md) | Planned | Low |
| [Dictionary chromatic palettes](feature-dictionary-chromatic-palettes/README.md) | In review on an old branch (check) | Medium |
| [Full-tab conversation agent](feature-full-tab-conversation-agent/README.md) | Planned | Medium |
| [Lightbox ribbon structure](feature-lightbox-ribbon-structure/README.md) | Proposed | Medium |
| [A prior conversation is a resource](feature-prior-conversation-as-resource/README.md) | No status line | — |
| [Proofread and the Draft Edit foundation](feature-proofread/README.md) | "In progress" via the Draft Edit epic (check: Proofread and Craft Flags have shipped) | Medium |
| [Provider conversation prompt cache](feature-provider-conversation-prompt-cache/README.md) | Implemented; live acceptance pending | High |
| [Publishing standards: genre data](feature-publishing-standards-genre-expansion/feature-publishing-standards-genre-expansion.md) | Planned | Medium |
| [Request history buttons](feature-request-history-buttons/README.md) | Planned; the Dictionary part is built | Medium |
| [Settings support and community tile](feature-settings-support/README.md) | No status line | — |
| [Sidebar frame reskin](feature-sidebar-frame-minion-reskin/README.md) | Parked | Medium |
| [Story bible](feature-story-bible/README.md) | Queued | Low |
| [Amplified persona expression](feature-workshop-amplified-expression/README.md) | Implemented (check) | High |
| [Apply to draft](feature-workshop-apply-to-draft/README.md) | Superseded in part by Persona File Edits | Medium |
| [Branch board](feature-workshop-branch-board/README.md) | Parked | Medium |
| [Thin the bubble's action row](feature-workshop-bubble-action-row-thinning/README.md) | Idea | Low |
| [Personas propose file edits readily](feature-workshop-file-edit-proposal-readiness/README.md) | Open | Medium |
| [Header model browser](feature-workshop-header-model-browser/README.md) | Parked | Medium |
| [Memories citing several sessions](feature-workshop-memory-multi-session-sources/README.md) | Idea | Low |
| [Participant identity colors](feature-workshop-participant-identity-colors/README.md) | Proposed | Low |
| [Persona schematic](feature-workshop-persona-schematic/README.md) | No status line | — |
| [Project memory](feature-workshop-project-memory/README.md) | "In an epic" (check: Project Memory has shipped) | Medium |
| [Bookmark counts in the session catalog](feature-workshop-recall-bookmark-counts/README.md) | Idea | Low |
| [Relational depth](feature-workshop-relational-depth/README.md) | Implemented on a feature branch (check) | High |
| [Response save names](feature-workshop-response-save-names/README.md) | Planned; ADR deferred | Medium |
| [Retired sidecar divider emphasis](feature-workshop-retired-sidecar-divider-emphasis/README.md) | Planned | Low |
| [Side Quests](feature-workshop-side-quests/README.md) | Planned (check: AGENTS.md describes a Side Quest's End) | Medium |
| [Subagents](feature-workshop-subagents/README.md) | Idea; ADR first | Medium |
| [Task sidecar conversations](feature-workshop-task-sidecar-conversations/README.md) | Proposed; ADR first | Medium |
| [Transcript PDF export](feature-workshop-transcript-pdf-export/README.md) | Parked | Low |
