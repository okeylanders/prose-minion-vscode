# Epic: Everyday Conveniences, Round Three

**Status:** The sixteen feature sprints and Close are merged into the epic. [Release PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) tracks the verdict and merge. [Sprint #380](https://github.com/okeylanders/prose-minion-vscode/pull/380) addresses its first review. The closing sprint contains the [Extension Development Host checklist](live-pass.md) and the release verification handoff. The [runway](runway.md) and the two December 3 addenda record the decisions for all sixteen.
**Priority:** Medium
**Opened:** 2026-12-03 (Okey: "this will probably be what we go with, maybe a few more small ones"; the recall window added the same day)
**Branch:** `epic/everyday-conveniences-round-three`, cut from `release/v2.18.0`. Its one release PR goes into `release/v2.18.0` through the release reviewer ([queue](../../releases/v2.18.0-review-queue.md)).
**ADR:** none of its own. Every item is decided in its note. Each slice amends the ADR its change touches, before its code.
**Sequel to:** [Round Two](../epic-everyday-conveniences-round-two-2026-11-17/README.md) (v2.15.0).

## Goal

Sixteen writer features are planned for 2.18.

| Slice | What the writer gets | Okey's # | Source note |
|---|---|---|---|
| 1 | The composer's newline hint shows above the buttons, and Alt/Option+Enter makes a new line too | 54 | [newline hint](../../features/feature-workshop-composer-newline-hint/README.md) |
| 2 | The model picker's run settings read as their own panel | 53 | [run settings divider](../../features/feature-model-picker-run-settings-divider/README.md) |
| 3 | A pick in a pinned room changes that room's model | 52 | [pinned room model pick](../../features/feature-workshop-pinned-room-model-pick/README.md) |
| 4 | The Memory modal opens the Memory settings tab | 50 | [memory modal settings link](../../features/feature-workshop-memory-modal-settings-link/README.md) |
| 5 | Remove all context files in a room with no messages yet | 56 | [remove all](../../features/feature-workshop-context-remove-all/README.md) |
| 6 | Branch opens an unsaved room in a new tab from any room, and Rewind's confirm offers it | 38 (rest) | [branch in new tab](../../features/feature-workshop-branch-in-new-tab/README.md) |
| 7 | Personas highlight any configured file | 58 | [highlights in any file](../../features/feature-workshop-highlights-any-file/README.md) and its [kickoff](../../features/feature-workshop-highlights-any-file/kickoff-prompt.md) |
| 8 | Gesture Playground can skip the Gesture Dictionary | 51 | [gesture dictionary toggle](../../features/feature-gesture-playground-dictionary-toggle/README.md) and its [design](../../features/feature-gesture-playground-dictionary-toggle/design.md) |
| 9 | Open to-dos and the session catalog read the same 200 sessions as search | 55 (part) | [session search pages](../../features/feature-workshop-session-search-pages/README.md), "One session limit" only |
| 10 | Help explains using an OpenAI or Claude account through OpenRouter's BYOK | 32 | [help: OpenRouter BYOK](../../features/feature-help-openrouter-byok/README.md) |
| 11 | Find in chat | 59 | [Source note](../../features/feature-workshop-find-in-chat/README.md) |
| 12 | Personas search the open room | 60 | [Source note](../../features/feature-workshop-persona-room-search/README.md) |
| 13 | The Assistant context bot reads the excerpt’s source file | tech debt | [Source note](../../tech-debt/2026-12-03-sidebar-context-bot-never-reads-its-source.md) |
| 14 | The Scansion Report opens on its diagnostic and cites file lines | 64 | [Source note](../../features/feature-scansion-report-diagnostic-first-and-lines/README.md) |
| 15 | A pasted Assistant excerpt finds its file | 65 | [Source note](../../features/feature-assistant-excerpt-finds-its-file/README.md) |
| 16 | Choose a whole file as the Assistant excerpt | 66 | [Source note](../../features/feature-assistant-excerpt-choose-file/README.md) |

Paging for saved-session search, to-dos and the catalog remains in #55.

## Slices

Astra keeps this table current on the epic branch. Ada doesn't edit this README on `main` once the epic starts, so the two never conflict.

| # | Item | Okey's # | Branch | PR | Status | Full CI · tests passed |
|---|---|---|---|---|---|---|
| 0 | Runway and ADR amendments |  | `sprint/conveniences-r3-00-runway` | [#361](https://github.com/okeylanders/prose-minion-vscode/pull/361) | Merged | [15,833](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47151751111) |
| 1 | Newline hint | 54 | `sprint/conveniences-r3-01-newline-hint` | [#362](https://github.com/okeylanders/prose-minion-vscode/pull/362) | Merged | [15,838](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47156436588) |
| 2 | Picker settings panel | 53 | `sprint/conveniences-r3-02-picker-settings-panel` | [#363](https://github.com/okeylanders/prose-minion-vscode/pull/363) | Merged | [15,838](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47159822446) |
| 3 | A pick in a pinned room | 52 | `sprint/conveniences-r3-03-pinned-room-pick` | [#364](https://github.com/okeylanders/prose-minion-vscode/pull/364) | Merged | [15,845](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47165008173) |
| 4 | Memory modal settings link | 50 | `sprint/conveniences-r3-04-memory-settings-link` | [#365](https://github.com/okeylanders/prose-minion-vscode/pull/365) | Merged | [15,846](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47168464937) |
| 5 | Remove all | 56 | `sprint/conveniences-r3-05-remove-all` | [#366](https://github.com/okeylanders/prose-minion-vscode/pull/366) | Merged | [15,853](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47174406429) |
| 6 | Branch into an unsaved tab | 38 (rest) | `sprint/conveniences-r3-06-branch-unsaved-tab` | [#367](https://github.com/okeylanders/prose-minion-vscode/pull/367) | Merged | [15,855](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47195943783) |
| 7 | Highlights in any file | 58 | `sprint/conveniences-r3-07-highlights-any-file` | [#368](https://github.com/okeylanders/prose-minion-vscode/pull/368) | Merged | [15,893](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47202089264) |
| 8 | Gesture Dictionary toggle | 51 | `sprint/conveniences-r3-08-gesture-dictionary-toggle` | [#369](https://github.com/okeylanders/prose-minion-vscode/pull/369) | Merged | [15,917](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47205841134) |
| 9 | One recall window | 55 (part) | `sprint/conveniences-r3-09-recall-window` | [#370](https://github.com/okeylanders/prose-minion-vscode/pull/370) | Merged | [15,932](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47209210744) |
| 10 | BYOK help | 32 | `sprint/conveniences-r3-10-byok-help` | [#371](https://github.com/okeylanders/prose-minion-vscode/pull/371) | Merged | [15,935](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47213168883) |
| 11 | Find in chat | 59 | `sprint/conveniences-r3-11-find-in-chat` | [#372](https://github.com/okeylanders/prose-minion-vscode/pull/372) | Merged | [15,960](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47218453595) |
| 12 | Personas search the open room | 60 | `sprint/conveniences-r3-12-persona-room-search` | [#373](https://github.com/okeylanders/prose-minion-vscode/pull/373) | Merged | [16,014](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47223907241) |
| 13 | The Assistant context bot reads the excerpt’s source file | tech debt | `sprint/conveniences-r3-13-context-bot-source` | [#374](https://github.com/okeylanders/prose-minion-vscode/pull/374) | Merged | [16,055](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47228669460) |
| 14 | The Scansion Report opens on its diagnostic and cites file lines | 64 | `sprint/conveniences-r3-14-scansion-order-and-lines` | [#375](https://github.com/okeylanders/prose-minion-vscode/pull/375) | Merged | [16,096](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47231536724) |
| 15 | A pasted Assistant excerpt finds its file | 65 | `sprint/conveniences-r3-15-excerpt-finds-its-file` | [#376](https://github.com/okeylanders/prose-minion-vscode/pull/376) | Merged | [16,112](https://github.com/okeylanders/prose-minion-vscode/actions/runs/47236919317) |
| 16 | Choose a whole file as the Assistant excerpt | 66 | `sprint/conveniences-r3-16-excerpt-choose-file` | [#377](https://github.com/okeylanders/prose-minion-vscode/pull/377) | Merged | [16,127](https://github.com/okeylanders/prose-minion-vscode/pull/377#issuecomment-7397622523) |
| Close | Live-pass checklist, AGENTS.md check, memory bank, release PR |  | `sprint/conveniences-r3-11-close` | [#378](https://github.com/okeylanders/prose-minion-vscode/pull/378) | Complete on merge | [Full CI](https://github.com/okeylanders/prose-minion-vscode/pull/378/checks) |

## Decisions

Every item's decisions are in its note's Decisions table, and they're settled. Two additions, made on 2026-12-03 while writing the kickoff:

| # | Item | Decision | By |
|---|---|---|---|
| P3 | 52 | In a pinned room, the picker's Speed & price and Reasoning rows change the room's pin too, and the saved preference stays as it is. Otherwise they'd look ignored, which is the same bug as the pick. | Ada's lean; Okey confirms in the live pass |
| W1 | 55 (part) | This round moves to-dos and the catalog onto search's 200-session window, read from one shared number. Paging stays #55. | Okey, 2026-12-03 ("Add 3 into 1") |

## Defaults taken

Astra records each default it takes here, with the slice and the reason.

| Slice | Default | Why |
|---|---|---|
| 2 | Keep the panel directly under the independently scrolling model list. | At 500 px and 1100 px a 360 px wheel scroll kept the panel and Done footer visible. Testing sticky placement produced the same result. |
| 3 | Selecting the already-checked model keeps the current room pin. | A second click on the same card must preserve the writer’s room-only speed and reasoning edits. |
| 5 | Bind Remove all to the displayed context revision as well as the room revision. | A file attached while confirmation is pending must survive until the writer confirms the new set. |
| 6 | Use the excerpt name or visible room label when branching from an unnamed room. | The new tab identifies its source even when the writer has never given it a session name. |
| 7 | Report `file-unverified` if the configured pair resolves to a different host file at Apply, and tell the writer nothing was applied. | The pair still exists, but the new file differs from the one the writer approved. |
| 11 | Limit each find query to 200 Unicode code points and return up to 200 matching turns. | A single host read can search the full ledger while bounding the request and the number of turn IDs sent back. |
| 12 | Search the current room in memory-only workspaces. The `all` scope returns current hits and reports when saved history is unavailable. | Writers in a folderless or multi-root window can still ask about messages visible in the open room. |
| 13 | Derive the context prompt’s source label from the verified file’s path relative to its workspace folder. | The label names the document the host actually read, including when the sidebar supplies a stale or different display label. |
| 13 | Limit the optional source document to 1 MiB before applying the configured word limit. | One long run of characters can occupy substantial memory while counting as a single word. A larger source leaves the selected excerpt and other evidence available for the brief. |
| 13 | The Workshop Context wizard uses the same source authorization as Re-read from file. The Assistant sidebar accepts source files in an open workspace folder. | Workshop takes the excerpt from the room and can resolve an exact configured file outside the workspace. If it cannot read the source, the supplied excerpt remains available. |
| 14 | Give a persona’s Scansion `analysis.run` a configured-file `<path>` selector in place of explicit `excerptMode` or `excerptText`. That file starts at line 1, and the existing context modes apply. | The release’s file selector belonged to the separate Cadence measurement. A report needs an admitted original file to cite its lines. |
| 15 | Start at four words. Search up to 100 files, 100 root/pattern lookups, 1 MiB per file and 16 MiB per paste. Count overlapping occurrences and show up to 20 choices. | Short fragments commonly recur. The byte and file limits bound each paste, and the chooser can report every place found while displaying a manageable list. |
| 16 | Use the shared project picker at both widths. The system dialog also accepts UTF-8 text with other extensions. Count words in files up to the existing 1 MiB source-read limit. Larger files get a scene-and-Paste explanation without an estimated count. | The scoped picker fits both sidebar widths. The file reader can explain ordinary oversized chapters without decoding an arbitrarily large file or guessing its word count. |

## Rules

- **The source notes and `.todo/features/README.md` stay as they are on the epic branch.** Status lives in the Slices table above. Ada updates the notes and the index on `main` once the release PR merges.
- **The release reviewer** reviews only the epic's release PR. Sprint PRs into the epic merge on green.
