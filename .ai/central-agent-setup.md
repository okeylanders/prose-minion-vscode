# Agents Guide for Prose Minion VSCode Extension

This document provides guidance for AI agents (like Claude) working with the Prose Minion VSCode extension codebase.

## Project Overview

Prose Minion is a VSCode extension that provides AI-powered prose analysis and writing assistance for creative writers. It uses OpenRouter API to access various LLMs for analyzing dialogue, prose, and providing writing metrics.

## Monorepo Layout (Ports & Adapters)

**As of [ADR 2026-06-16](docs/adr/2026-06-16-monorepo-ports-and-adapters.md), the project is an npm-workspaces monorepo split into a host-agnostic core and a thin VS Code adapter:**

```
prose-minion-vscode/
├── packages/core/          # Host-AGNOSTIC engine. ZERO `vscode` imports.
│   ├── src/                # All domain/application/infrastructure/presentation logic
│   ├── resources/          # system-prompts/ + craft-guides/
│   └── tsconfig.json + tsconfig.webview.json
└── apps/vscode-extension/  # The VS Code ADAPTER + composition root
    └── src/
        ├── extension.ts                      # Composition root: builds services + Platform, injects inward
        ├── application/extensionShutdown.ts  # What deactivation stops, then waits for (PR #183 F-03)
        ├── application/providers/             # ProseToolsViewProvider (webview shell)
        └── platform/vscode/                   # VS Code implementations of the Platform ports
```

**The two rules that define this architecture:**
- **`packages/core` never imports `vscode`.** It depends only on the `Platform` ports (`packages/core/src/platform/`: `LogSink`, `SecretStore`, `SettingsStore`, `FileSystem`, `Workspace`, `ShellService`, `EditorContext`, `DocumentEditor`, `IssueAnnotator`, `FileHistory`, `FileWatcher`). `SettingsStore.levelOf` says which level holds a setting's value, and `FileHistory` reads a file's git log, blob sizes and blobs ([ADR 2026-11-19](docs/adr/2026-11-19-workshop-persona-tools.md) D11, D25). `EditorContext` also reports the current selection, empty included (`currentSelection`, `onDidChangeSelection`), beside the remembered one `getActiveSelection` serves ([ADR 2026-11-14](docs/adr/2026-11-14-everyday-conveniences.md) D10). `FileWatcher` reports changes to a directory's files; a host without one passes `NO_FILE_WATCHER` ([ADR 2026-12-09](docs/adr/2026-12-09-workshop-session-file-sync.md) D1). A non-VS-Code host (e.g. a console app) can reuse core by implementing these ports. **Verify before adding host-coupled code: no `from 'vscode'` in `packages/core/src`.**
- **`apps/vscode-extension` is the only composition root.** `extension.ts` constructs concrete services + the VS Code Platform implementations and threads them inward. The app imports core *only* through the `@prose-minion/core` barrel (enforced via `eslint no-restricted-imports`); core never imports the app.

`extension.ts` builds a typed `CoreServices` bundle alongside `Platform`.
`ProseToolsViewProvider` threads both bundles into `MessageHandler`, which wires
domain handlers and lifecycle callbacks but does not construct infrastructure.
This single-composition-root invariant is guarded by architecture and assembly
tests. See [ADR 2026-06-18: MessageHandler Composition-Root Consolidation](docs/adr/2026-06-18-messagehandler-composition-root-consolidation.md).

## Architecture (`packages/core/src`)

The core follows **Clean Architecture** principles with clear separation of concerns:

```
packages/core/src/
├── platform/           # Ports the host must implement (LogSink, SecretStore, FileSystem, …)
├── application/        # Application layer (orchestration)
│   ├── services/       # Cross-domain application services (e.g. StandardsComparisonService)
│   │   ├── workshop/reads/     # The shared read fit: WorkshopReadWindowFit (half the room left) and WorkshopReadShares (fair shares), for session recall and `resource.read` alike; imports nothing of recall (ADR 2026-11-14 D1)
│   │   ├── workshop/lens/      # The personas' read-only `lens.*` family: codec, renderer, copy, the per-turn capability and the installed-lens port (ADR 2026-11-17 D16–D20)
│   │   ├── workshop/openTabs/  # This window's open Workshop tabs, read from their rooms for `transcript.tabs` and a tab's `transcript.read` (`WorkshopOpenTabs`; ADR 2026-10-05, amendment 2026-12-29)
│   │   ├── workshop/help/      # The personas' read-only `help.*` family: `WorkshopHelpReference` (built in `extension.ts`, in `CoreServices`), codec, renderer, copy, the per-turn capability (ADR 2026-11-17 D21–D25)
│   │   ├── workshop/trailerOutcomes/ # What became of a reply's memory and file-edit trailers: the record's builder, the drop-reason mapping, the `<workshop-trailer-outcomes>` frame (ADR 2026-11-17 D13–D15); the writer's warning, the kept frames, and Try again's aid: names, the helper's skeleton, refill and check (ADR 2026-12-04 D1, D4, D7, D8)
│   │   ├── workshop/memory/ProjectMemoryCatalogFrame.ts # The `<project-memory>` frame: pinned, entries, `<title-only>`, `<unlisted>`, `<more>`; sized by `ProjectMemoryListSize` (ADR 2026-11-17 D8, D9)
│   │   ├── workshop/selection/ # EditorSelectionSnapshots (the editor's selection by host-minted id, newest 8) and the Selected Text attachment's input (ADR 2026-11-14 D11)
│   │   ├── workshop/todos/     # A persona's to-do status trailer settled, the saved-session write port (`WorkshopSavedSessionTodos`, implemented by `WorkshopSavedSessionTodoStore`), receipt rows, the post-commit writes and Undo (ADR 2026-11-19 D1–D10)
│   │   ├── workshop/sessionSync/  # A tab follows its session file on disk: the window's one watch on the sessions folder, debounced and fanned out by file name (`WorkshopSessionFileWatch`), each room's check and run deferral (`WorkshopSessionFileSync`), the closed outcomes (ADR 2026-12-09)
│   │   ├── workshop/savedScreens/ # The saved-item screen (To-dos and Reactions tabs): one pager over the store's paged walk for any tab (`WorkshopSavedScreenPager`, a row port per tab), the To-dos tab's changes and Undo (`WorkshopTodoScreenChanges`), the Reactions tab's rows (`WorkshopReactedMessages`), and the window's open rooms (`WorkshopOpenRoomTodos`) a change or reveal for a session open in another tab goes through (ADR 2026-12-04)
│   │   ├── workshop/history/   # The personas' read-only `history.*` family: codec, files, commits, sides, the prose-aware diff (`WorkshopHistoryDiff`, the only importer of `diff`), its per-window cache, renderer, copy (ADR 2026-11-19 D11–D17)
│   │   ├── workshop/locations/ # The personas' read-only `locations.*` family and the proposal trailer's settlement and records (ADR 2026-11-19 D26–D27)
│   │   ├── contextPaths/       # Context-path suggestions: the names-only scan, pattern safety, the checker, Apply, the settings writer, the Settings suggester (ADR 2026-11-19 D18–D25)
│   │   └── lightbox/LightboxBoardLibrary.ts # When Lightbox boards save, open as snapshots, restore after a reload, list and delete (Slice 5A); names and spark marks in place through LightboxBoardEdits (Slice 5A.1); every chapter's boards, a picked board file opened, and saves through LightboxBoardSaves: one file per board, named by date, rewritten in place (Slice 5A.2)
│   └── handlers/       # Message routing and domain handlers
│       ├── MessageHandler.ts    # Main dispatcher (routes messages)
│       ├── MessageHandlerContracts.ts # CoreServices + typed transport/cache/secrets seams
│       ├── MessageRouter.ts     # Strategy registry (MessageType → handler)
│       └── domain/              # 12 flat domains + the Workshop feature family
│           ├── AnalysisHandler.ts
│           ├── DictionaryHandler.ts
│           ├── DictionaryHistorySearchRoute.ts # The history's definitions search: `SEARCH_DICTIONARY_HISTORY`, answered by request id with ids and snippets (registered by DictionaryHandler)
│           ├── ContextHandler.ts
│           ├── MetricsHandler.ts
│           ├── SearchHandler.ts
│           ├── ConfigurationHandler.ts
│           ├── ContextPathsSuggestionRoute.ts # Settings' "Suggest from my folders": suggest, status and Apply, by request id (registered by ConfigurationHandler)
│           ├── PublishingHandler.ts
│           ├── SourcesHandler.ts
│           ├── UIHandler.ts
│           ├── FileOperationsHandler.ts
│           ├── AccountBalanceHandler.ts   # OpenRouter account-balance slice
│           ├── LightboxHandler.ts         # Lightbox board: source, refusal, LIGHTBOX_* routes (ADR 2026-10-19)
│           ├── LightboxHandoffRoute.ts    # Its handoffs to the Workshop (Build as a lens, Bring to Workshop) and the Workshop tray
│           ├── LightboxReadingHandler.ts  # Lightbox readings: lenses, estimate, runs, context files, spark set-aside
│           ├── LightboxPressRun.ts        # A press's run listener and landing, and group F's digest port by board id (Slice 4D)
│           ├── LightboxPressScope.ts      # What a press asks to read, checked: the scope (a call by group, at most its own lens; Slice 4I), the calls it makes, F's nothing-to-weigh refusal, what an estimate prices
│           ├── LightboxProjectFiles.ts    # The shared project picker's catalog, search and key → workspace file (text only, contained)
│           ├── LightboxContextIntake.ts   # Context files by the system picker or the project picker, under the shelf's rules
│           ├── LightboxPassageHandler.ts  # The inspector's passages: a pinned paragraph's text, a counted item's sentences, by board id and hash (Slice 4E)
│           ├── LightboxBoardsHandler.ts   # The saved boards' routes: shelf, open, delete, rename (5A.1), open a board file through the host's picker (5A.2), and each committed save pushed (Slice 5A)
│           └── workshop/                  # Room owner + 37 composed route owners (`WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES` in `boundaries.test.ts` is the list)
│               ├── WorkshopRoomHandler.ts # Room/run orchestrator + session-state envelope
│               ├── WorkshopSliceComposition.ts # Sibling construction + guarded route assembly
│               ├── WorkshopRouteContracts.ts
│               ├── WorkshopContextHandler.ts
│               ├── WorkshopExcerptScopeHandler.ts
│               ├── WorkshopExcerptContinuation.ts # Continue on a carried file passage: one room operation, read first (PR #260 F-01)
│               ├── WorkshopMessageAttachmentReads.ts # The reads on their way to staging a message attachment; a send waits for them (PR #271 F-01)
│               ├── WorkshopSessionMessageHandler.ts
│               ├── WorkshopSessionExportHandler.ts   # Read-only transcript export
│               ├── WorkshopStandingDirectiveHandler.ts
│               ├── WorkshopSessionDraftHandler.ts # The helper's draft of a session's name and topics: Save, Export and a row's Draft again, by request id (the 29th; ADR 2026-12-04 D7)
│               ├── WorkshopTodoHandler.ts # The writer's to-do actions, and a persona's status changes: the saved-session writes and Undo (ADR 2026-11-19 D5, D8)
│               ├── WorkshopTodoBrowserHandler.ts # The To-dos screen: pages, Complete / Dismiss / Reopen / Undo, the saved-item screen's reveal in another tab; this room's actor in the window's open rooms (the 30th; ADR 2026-12-04)
│               ├── WorkshopReactionBrowserHandler.ts # The Reactions tab: saved sessions' reacted messages a page at a time, and the open room's from its full ledger; reads only (the 31st; ADR 2026-12-04 D10)
│               ├── WorkshopNamedSessionRecoveryRoute.ts # Recover… for a saved session left mid-save, on the coordinator's session-operation queue (registered by WorkshopSessionMessageHandler; ADR 2026-11-19 D6e)
│               ├── WorkshopReactionHandler.ts # Message reactions: the writer's add/remove, Hide on a persona's (ADR 2026-11-07)
│               ├── WorkshopLightboxTileHandler.ts # A Lightbox tile offered, then staged above the composer (seed kind `lightbox-tile`)
│               ├── WorkshopSelectedTextHandler.ts # Selected Text: the seed's offer and accept, the toggle's watch, and the send's room check (seed kind `selected-text`; ADR 2026-11-14 D12, D14)
│               ├── WorkshopPinnedContextHandler.ts # Pinned context: the settings tab's list, pins, unpin, move, Attach missing, Open (ADR 2026-11-04)
│               ├── WorkshopFindInChatHandler.ts # The open room’s Find in Chat read, by request id and room revision
│               ├── WorkshopEarlierTurnsHandler.ts # A long room's earlier turns, a page before a turn, and a bookmark jump's pages (ADR 2026-11-17 D1–D4, D6 amendment)
│               ├── WorkshopLocationsProposalHandler.ts # A persona's context-paths card: Apply and Decline, through C1's write (the 25th; ADR 2026-11-19 D24, D27)
│               ├── WorkshopHighlightHandler.ts # Reply highlight Show, Clear and room-replacement cleanup
│               ├── WorkshopPassageSearchHandler.ts # A persona's passage-search card: price, Run, Stop, Cancel, Send, Discard, Open report (the 26th; ADR 2026-11-20 D20)
│               ├── WorkshopPassageSearchDelivery.ts # The results this window holds for its cards, and their delivery as a directed run (ADR 2026-11-20 D19a, D21)
│               ├── WorkshopTrailerWarningHandler.ts # A dropped trailer's warning: Dismiss, by request id (the 32nd; ADR 2026-12-04 D2)
│               ├── WorkshopTrailerRetryHandler.ts # Try again on it: a host-directed run to the reply's author, by request id (the 33rd; ADR 2026-12-04 D5)
│               ├── WorkshopSavedSessionOpenHandler.ts # A persona's saved-session link opened: this room, the tab that holds it, or a new tab at the message; a read (the 34th; ADR 2026-12-04 D13)
│               ├── WorkshopSavedSessionDestination.ts # Where a saved session opens without replacing this room: this room, its tab, or read then a new tab; the persona link's and the saved-item screens' one copy (#74)
│               ├── WorkshopSessionFileSyncHandler.ts # The tab follows its session file on disk: the window watch for its room, a clean reload told as reloading, state, reloaded; the changed and removed banners, their choices, and the send check (the 35th; ADR 2026-12-09)
│               ├── WorkshopImageAttachmentHandler.ts # Images on a message: Attach image…, the stage, thumbnails, the viewer's image, Open in editor tab, and a removed pill's file (the 36th; ADR 2026-12-09 D3, D10, D11, P10)
│               ├── WorkshopReadAloudHandler.ts # A persona's card that reads a passage aloud: price, Generate, Stop, Cancel, and the kept file's check and Delete (the 37th; ADR 2026-12-29 D9)
│               └── widgets/
│                   ├── WorkshopWidgetHostHandler.ts
│                   ├── creativeVariations/WorkshopCreativeVariationsHandler.ts
│                   ├── gesturePlayground/WorkshopGesturePlaygroundHandler.ts
│                   ├── lexicalGravity/WorkshopLexicalGravityHandler.ts
│                   └── showVsTell/WorkshopShowVsTellHandler.ts
├── domain/            # Domain layer (business logic)
│   └── models/        # Domain models and entities
├── infrastructure/    # Infrastructure layer (external integrations)
│   ├── api/           # OpenRouter API: providers/ orchestration/ parsers/ services/; providers/OpenRouterToolCalls.ts reads a reply's function calls and orchestration/AgentNativeToolCalls.ts offers them to the run's capability (see **Workshop Native Tool Calls**); parsers/ModelJsonRepair.ts reads a model's JSON with a structure-only repair under a content guard, and salvages a reply cut off at its ceiling (Lightbox Slice 4H; feature-agnostic, imports nothing); asked, it reports the root's member keys in the text's order (`rootKeys`, Slice 4K); services/helper/ is the helper agent: one engine whose tasks are policies (`HELPER_TASK_POLICIES`), which proposes and never writes (ADR 2026-11-05); orchestration/ReasoningCatalog.ts says whether a model always reasons, for Draft Edit and the helper alike
│   ├── account/       # OpenRouter account-balance client + service
│   ├── lightbox/      # Lightbox paragraph model, measured set, LightboxService (boards kept in memory); readings: prompts, codec (+ gravity/palette, story and craft blocks), quote verifier, dialogue anchor, spark phrasing, sentence pairs (handoff adjacency), term and field counts, runner, estimate, press snapshot, call-failure categories, stale carry-over (+ craft quotes), spark lane, handoff checks (field and tile); the numbers (standouts, instance filters) and the writer's baseline (Slice 4B); group E's plot codec, gates, tiles, carry and handoff points (Slice 4C; its Sections detector is `utils/chapterSections.ts` since Draft Edit Slice 3c part 4); group F's Opinion: wire, codec, text rules, gates, the board's digest, reply, call and handoff (Slice 4D); the inspector's passages: instance finders by each figure's own rule, the board's text kept beside it, passages cut from it (Slice 4E); group G's craft steering: the measure (counts, splits, short runs, constructions), wire, text rules, codec, tiles with the example's anchor, and Bring's points (Slice 4F); where a steering note's instance stands, dialogue being voice (Slice 4G); each paragraph's instances and dialogue spans, indexed once per text (PR #162); context shelf and opaque file keys; the boards the service keeps (`LightboxRetainedBoards`), a board's assembly and a saved board's rebuilt parts, the source key, and the rule ids a board records (Slice 5A); each block's own fields and a member closed out of its block moved back into it (`LightboxBlockFormat`, Slice 4K); how a run's groups start, settle and stop, keeping each lens's reading until a usable new one replaces it, with its provenance and earlier mark (`LightboxReadingState`, Slice 4J)
│   ├── context/ guides/ secrets/ standards/ storage/ text/   # storage/ holds the saved Lightbox board's codec (format 1, by layer), its files (one folder per source, read whole) and store (Slice 5A; PR #163), its rewrites in place under a claim (Slice 5A.1), and its claims, live or abandoned by age (PR #164); from Slice 5A.2 one file per board: saves in place at the revision a window read, new files (`LightboxBoardNewFile`), every chapter's listing, a picked file read where it lies, and the store's contracts in `LightboxBoardStoreContracts`
├── presentation/      # Presentation layer (UI)
│   └── webview/      # React components + domain hooks for the webview
├── tools/            # Assist + Measure tools (assist/ measure/ shared/ utility/)
├── utils/            # Shared helpers
└── shared/           # Shared types and utilities
    ├── utils/        # Pure rules both sides run: foldedTextSearch.ts (case and accents folded; plain substring search, never a pattern from a query)
    └── types/        # Shared type definitions
        └── messages/   # Message contracts (domain-organized)
            ├── index.ts          # Barrel export
            ├── base.ts           # MessageType enum, common types
            ├── analysis.ts       # Dialogue & prose analysis
            ├── dictionary.ts     # Dictionary operations
            ├── context.ts        # Context generation
            ├── metrics.ts        # Prose stats, style flags, word frequency
            ├── search.ts         # Word search
            ├── configuration.ts  # Settings, models, tokens
            ├── publishing.ts     # Publishing standards
            ├── accountBalance.ts # OpenRouter account balance
            ├── contextPathSuggestions.ts # Settings' context-path suggestion, status and Apply, and the proposal view both ways in share
            ├── configuredResources.ts # The configured-resource catalog shapes the shared project picker browses (Workshop and Lightbox)
            ├── lightboxBarrel.ts # The Lightbox domain's own barrel (every lightbox*.ts below) and its parts of the routing unions; index.ts re-exports it (Slice 5A.1)
            ├── lightbox.ts       # Lightbox board, source, refusal, tile kinds
            ├── lightboxReadings.ts # Lightbox reading tiles, groups, lenses and the estimate's shapes
            ├── lightboxProvenance.ts # Per lens, the run, model and time of the reading on screen, and an earlier reading's mark (Slice 4J)
            ├── lightboxRuns.ts   # Lightbox run messages: scope (all, rest, one call by group, one lens), phases, progress, set lenses, estimate answer, run, cancel, group result
            ├── lightboxGravity.ts  # Lexical gravity and palette tiles (fields, collisions, set-asides, clusters, swatches)
            ├── lightboxStoryTiles.ts # Lineage, subtext and spark tiles; spark set-aside request
            ├── lightboxCraftTiles.ts # Group D tiles: tier mix, signature, familiar phrase, air-lock, echo, endings, handoff, number usage
            ├── lightboxNumbers.ts  # The measured numbers: rows, standouts, the writer's baseline summary, sentence summary
            ├── lightboxPlotTiles.ts # Group E tiles: template (freshness, engagement by movement tile id), template beat, pressure thread, artifact, synopsis, movement
            ├── lightboxSections.ts # The measured Sections lane: signal, sections, and where each signal fired (the Lightbox's names for `shared/types/chapterSections.ts`)
            ├── lightboxOpinion.ts  # Group F's Opinion tile: observations and their cites, three views, what was withheld, the digest it read
            ├── lightboxSteering.ts # Group G's craft steering: the measure per figure, the reading and instance-note tiles, stance, nudge, the one example
            ├── lightboxContextFiles.ts # Lightbox context files and their messages
            ├── lightboxEstimate.ts # Fit and per-call/run estimates
            ├── lightboxHandoff.ts  # LIGHTBOX_HAND_OFF (a field or a tile, by id), its result, and the Workshop tray
            ├── lightboxProjectFiles.ts # The project picker's catalog (rows with opaque file keys) and search, correlated by request id; a source or context by catalog key
            ├── lightboxPassages.ts # The inspector's passages (Slice 4E): a paragraph's text or a term's sentences, by request id, board id and hash; refusals
            ├── lightboxBoards.ts  # Saved boards (Slice 5A): the shelf (availability, summaries, snapshot state; 5A.1: names and models; 5A.2: every chapter's rows, each with its source and name), open, delete, rename, open a board file (5A.2), by request id
            ├── sources.ts        # File/glob operations
            ├── ui.ts            # Tab changes, selections, guides
            ├── results.ts       # Result messages
            ├── recovery.ts      # Rejected-model-response recovery contracts (Conversation Widgets, the Lightbox)
            └── workshop/        # Workshop contracts behind one subdomain barrel
                ├── index.ts
                ├── session.ts
                ├── context.ts
                ├── participants.ts
                ├── bookmarks.ts
                ├── bookmarkBrowser.ts
                ├── reactions.ts
                ├── reportBatch.ts          # Workshop report requests, prices, progress and receipts
                ├── readAloud.ts        # A persona's read-aloud request, the kept reading and their card (ADR 2026-12-29 D10)
                ├── reportBrowser.ts        # The Reports tab: every saved report a page of files at a time, open, delete, open file (ADR 2026-12-15 addendum)
                ├── searched.ts
                ├── projectMemory.ts
                ├── memoryDraft.ts
                ├── projectMemoryManager.ts
                ├── fileEdits.ts
                ├── findInChat.ts        # Find in Chat requests, matching turn IDs and counts
                ├── editOffers.ts
                ├── trailerWarning.ts    # A dropped trailer's warning: the view's codes and counts, Dismiss (ADR 2026-12-04 D1, D2)
                ├── savedSessionOpen.ts  # A persona's saved-session link: the press, what it came to, a destination tab's landing (ADR 2026-12-04 D13)
                ├── pinnedContext.ts
                ├── widgets.ts
                ├── standingDirectives.ts
                ├── creativeVariations.ts
                ├── gesturePlayground.ts
                ├── lexicalGravity.ts
                ├── showVsTell.ts
                ├── seedDelivery.ts
                ├── lightboxTiles.ts
                ├── selectedText.ts
                ├── pastedText.ts
                ├── images.ts            # An image attachment's meta: the stored file's address, format and size (ADR 2026-12-09)
                ├── todoBrowser.ts
                ├── reactionBrowser.ts
                ├── todoStatus.ts
                ├── locationsProposal.ts
                ├── highlights.ts
                ├── passageSearch.ts
                ├── categorySearch.ts
                ├── draftEditRun.ts
                ├── sessionDescription.ts # A session's summary: topics with provenance, derived changes (ADR 2026-12-04)
                ├── sessionDraft.ts      # The helper's draft of a session's name and topics, by request id (ADR 2026-12-04 D7)
                ├── sessionFileSync.ts   # A tab following its session file on disk: reloading, reloaded, the changed and removed banners, a banner's choice and its answer (ADR 2026-12-09 D8)
                ├── sessionRecovery.ts
                └── settings.ts
```

### Presentation Hooks (Webview)

The presentation layer now mirrors backend domain organization via custom React hooks. App.tsx is a thin orchestrator that composes hooks, routes messages, and persists state.

Structure:

```
packages/core/src/presentation/webview/
├── hooks/
│   ├── useVSCodeApi.ts         # acquireVsCodeApi() wrapper (singleton via ref)
│   ├── usePersistence.ts       # Compose domain persisted state into vscode.setState
│   ├── useMessageRouter.ts     # Strategy: MessageType → handler; stable listener
│   ├── useAppMessageRouter.ts  # Pure buildAppMessageRoutes() map (extracted from App.tsx)
│   ├── fulltab/
│   │   ├── useFullTabChrome.ts # Generic full-tab chrome state + buildFullTabChromeRoutes (Workshop, Lightbox)
│   │   └── useFullTabRailCollapse.ts # Whether a tab's rail is collapsed to its strip: the stored choice when wide, an overlay when narrow (opt-in; the Workshop's)
│   └── domain/
│       ├── useAccountBalance.ts        # OpenRouter account balance (ephemeral; empty persistedState)
│       ├── useThemeSettings.ts         # The palette every surface reads, `proseMinion.ui.theme` (follow-vscode default; #80)
│       ├── useAnalysis.ts              # Analysis results, guides, status ticker
│       ├── useContext.ts               # Context text, requested resources, loading/status
│       ├── useContextPathsSettings.ts  # Context paths configuration
│       ├── useContextPathsSuggestion.ts # "Suggest from my folders": the pending suggestion, status and Apply by request id; persists nothing
│       ├── useDictionary.ts            # Word/context state and tool name
│       ├── useDictionaryHistory.ts     # Lookup history: host summaries, ‹ › cursor, draft slot (ADR 2026-10-14)
│       ├── useDictionaryHistorySearch.ts # "Also search definitions": one debounced request by id, only the pending answer taken; persists nothing
│       ├── useMetrics.ts               # Per-subtool cache; source mode/path helpers
│       ├── useModelsSettings.ts        # Model selection settings, and which scopes follow another until picked (the Lightbox's; Slice 4L)
│       ├── usePublishingSettings.ts    # Publishing presets and trim size
│       ├── useSearch.ts                # Search results and targets
│       ├── useSelection.ts             # Selected text + source metadata
│       ├── useSettings.ts              # Overlay state, API key management
│       ├── useTokensSettings.ts        # Max tokens configuration
│       ├── useTokenTracking.ts         # Token usage tracking
│       ├── useWordFrequencySettings.ts # Word frequency tool settings
│       ├── useWordSearchSettings.ts    # Word search tool settings
│       ├── useLightbox.ts              # Lightbox board, refusal, estimate, run and context; persists UI prefs only (filter, pin, lenses)
│       ├── lightbox/
│       │   ├── lightboxItems.ts        # Hoverable/pinnable item refs → paragraphs (pure); a paragraph may carry the term it was reached from (`via`)
│       │   ├── lightboxTerms.ts        # Counted terms as items: top word, part of speech, phrase, hapax word, style flag (pure; Slice 4E)
│       │   ├── lightboxPassages.ts     # The inspector's wells as drawn: what a pin asks for, waiting, changed text, bounds, refusals (pure; Slice 4E)
│       │   ├── lightboxReadings.ts     # Lens views (re-analyzing over an earlier reading, earlier and why, the call note it points to; Slice 4J), tallies, withheld-quote wording, group merges (pure)
│       │   ├── lightboxCallNotes.ts    # A call that failed, was stopped or was cut off, said once: its note, and each widget's short line (pure; Slice 4J, decision 52)
│       │   ├── lightboxRunLine.ts      # The run line's press (Run AI analyses, Finish, Re-analyze), its cost and reason (pure)
│       │   ├── lightboxCallControls.ts # Each call's own run: a widget's Analyze / Re-analyze / Analyzing…, a call's Run / Rerun in the Lenses panel, their prices, names and reasons (pure; Slice 4I)
│       │   ├── lightboxRuns.ts         # Each board's run and progress, by token; Stop from the board's own run (pure)
│       │   ├── lightboxGravity.ts      # Orbit placements, pull/drift/degree wording (pure)
│       │   ├── lightboxHandoff.ts      # "Build as a lens" view and request; handoff state matching (pure)
│       │   ├── lightboxBring.ts        # "Bring to Workshop" view and request; Bound from the Workshop tray (pure)
│       │   ├── lightboxSparks.ts       # The spark lane: shown and set aside (pure)
│       │   ├── lightboxCraft.ts        # Group D as drawn: tier shares, endings tally and lane, sentence columns, number bars (pure)
│       │   ├── lightboxPlot.ts         # Group E as drawn: Sections note and bands, movement/pressure/engagement lanes, thread tracks, inspector details (pure)
│       │   ├── lightboxOpinion.ts      # The Opinion as drawn: view tabs, Why rows, observations and what changed, Bring block, inspector details (pure)
│       │   ├── lightboxSteering.ts     # Craft steering as drawn: figure sections and construction shares, the `steering` item ref, inspector details (pure)
│       │   ├── lightboxBoardsView.ts   # The saved boards in words: the Boards menu (trigger, save status, recent), the browser's rows (name, chapter, when, lenses, stale, cost, models), search, by date or chapter, the notice above the board (pure; Slices 5A–5A.2)
│       │   └── controllers/            # useLightboxFocus (ribbon focus), useLightboxInspector (pinned item), useLightboxEscape, useLightboxOpinionView (the view chosen per board), useLightboxBoardsSurface (which saved-board surface is open, and the browser's search; Slice 5A.2)
│       ├── useLightboxHandoff.ts       # Handoffs as the webview asks for them, the Workshop tray, Open Workshop
│       ├── useLightboxProjectFiles.ts  # The project picker: which one is open (source, context), its catalog, search, and choices by key
│       ├── useLightboxBoards.ts        # The saved boards: the shelf of the board on screen by request id, Open, Delete, Rename (5A.1), Open a board file and refresh (5A.2), and the outcome an open, delete or rename left to say (PR #167); persists nothing (Slice 5A)
│       ├── useLightboxPassages.ts      # The inspector's passages: one request per pin, board and text; takes only the pending answer; persists nothing (Slice 4E)
│       └── workshop/
│           ├── useWorkshopRoom.ts      # Room/thread/context/stream state
│           ├── useWorkshopSessions.ts  # Named-session lifecycle
│           ├── useWorkshopWidgetHost.ts
│           ├── useWorkshopStandingDirectives.ts
│           ├── useWorkshopSeedReceiver.ts  # This mount's seed receiver id, announced once listening (PR #150 F-08)
│           ├── useWorkshopSeedClaim.ts     # Hold, claim and answer a handed-over seed, per kind
│           ├── useWorkshopLightboxTiles.ts # A Lightbox tile: claim, accept after the grant, answer
│           ├── useWorkshopSelectedText.ts  # Selected Text: the seed's claim and accept, the "Include selected text" toggle (persisted), the live pill's metadata
│           ├── useWorkshopEditOffers.ts    # A reply's edit-offer chips: the press (ids only), its correlated answer, the one announcement (ADR 2026-11-10 U2–U6)
│           ├── useWorkshopSearched.ts      # The rail's Searched well: the snapshot's host-derived rows, whole; persists nothing (ADR 2026-11-03 D11)
│           ├── useWorkshopEarlierTurns.ts  # A long room's earlier turns: one contiguous run, re-read after each state, and a bookmark's jump (`loadThrough`, `cancelJump`); persists nothing (ADR 2026-11-17 D5, D6 amendment)
│           ├── earlierTurns/workshopEarlierTurnsRun.ts # The run's pure steps: merge, re-read, jump step and announcements
│           ├── useWorkshopTodoReceipt.ts   # A to-do receipt's Undo: ids only, the answer by request id; persists nothing (ADR 2026-11-19 D8)
│           ├── useWorkshopNamedSessionRecovery.ts # Recover…: confirm, request by id, the outcome (ADR 2026-11-19 D6e)
│           ├── useWorkshopLocationsProposal.ts # A context-paths card's Apply and Decline by request id; persists nothing (ADR 2026-11-19 D27)
│           ├── useWorkshopSavedSessionOpen.ts # A saved-session link's press by request id (ids only), its answer, and this tab's landing once its session is on screen; persists nothing (ADR 2026-12-04 D13)
│           ├── useWorkshopSessionFileSync.ts # A tab following its session file on disk: a reload's landing, the changed and removed banners, a choice by request id; persists nothing (ADR 2026-12-09)
│           ├── useWorkshopImages.ts    # Images on the next message: a paste's, drop's or pick's files checked, bounded, prepared and staged in one message; the line, the thumbnails by reference; persists nothing (ADR 2026-12-09 D3, D10)
│           ├── useWorkshopImageViewer.ts # The image viewer: the images it steps through, the one on screen by request id, Open in editor tab; persists nothing (ADR 2026-12-09 D11)
│           ├── controllers/            # Transient modal/surface state machines
│           │   ├── useWorkshopRailTabs.ts  # The rail's tabs and unseen-arrival badges; `railHidden` when the rail is collapsed
│           │   ├── useWorkshopComposerMentions.ts # `@` in the composer: the file list's state, keys and picks; stages through injected callbacks (round two, item G)
│           │   ├── creativeVariations/useCreativeVariationsAuthoring.ts
│           │   └── showVsTell/         # useShowVsTellAuthoring, Intake, CommitFlow, InvalidationWatch
│           └── widgets/                # Named feature transport/correlation hooks
│               ├── creativeVariations/useCreativeVariations.ts
│               ├── showVsTell/useShowVsTell.ts
│               ├── useGesturePlayground.ts
│               └── useLexicalGravity.ts
```

Patterns and conventions:
- Strategy routing: `useMessageRouter({ [MessageType.X]: handler })` with a ref to maintain a stable event listener.
- Persistence: Each hook exposes `persistedState`; App composes them into `usePersistence` to sync `vscode.setState`.
- Full-tab shell: editor-tab roots (`WorkshopApp`, `LightboxApp`) render through
  `components/fulltab/FullTabShell` (brand, header actions, banners, rail, main,
  optional aside) and take generic chrome state and routes from
  `useFullTabChrome`. Shared frame styles live in `styles/fulltab/`, scoped to
  `[data-pm-frame="fulltab"]` and imported first from `index.tsx`; a tab's own
  styles stay under its `[data-pm-surface="…"]`. A shared rule that draws in both
  frames (`.settings-button`, the context-paths sheet) reads tokens both
  roots define: the frame declares the sidebar's `--pm-primary`,
  `--pm-primary-text` and `--pm-primary-hover`, mapped to its accent with the
  frame's dark ink as the label (white on coral is under 4.5:1).
  `sharedRuleTokens.test.ts` fails on a fallback-less token one root lacks
  and on a label under 4.5:1, resting or hovered (2.18 tech-debt sweep,
  slice 2; PR #398 review P2). Surfaces are an exhaustive
  `Record<WebviewSurface, …>` map in `index.tsx` and `webviewHtml.ts`. A tab
  with an aside (the Lightbox inspector) gets `.pm-ws-with-aside` on the frame
  root: at 1240px and below the tab scrolls as one page with the aside under
  the rail, and at 760px everything stacks. See
  [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md) D1–D2.
  - **One palette setting for every surface** (#80; ADR 2026-10-19 D2
    addendum of 2026-12-10). `proseMinion.ui.theme` (`follow-vscode`, the
    default, or `warm-dark`) sets the sidebar and every full tab together.
    - `useFullTabChrome` owns it for a tab (`themeSettings`): it asks for
      `SETTINGS_DATA` on mount, takes the theme from every push, and stamps
      `data-pm-theme` on `#root` beside the host's `data-pm-frame`, never on
      a component, so the shell's and the Workshop's parity snapshots don't
      move.
    - The settings watcher pushes `SETTINGS_DATA` when the key changes
      (`THEME_KEYS`), so an open tab switches with no reload.
    - Each tab passes the sidebar's `ThemeToggle` among its header actions;
      the shell names no toggle. Every toggle writes the same key.
    - **Warm-dark never moves.** `fulltab/tokens.css` pins its stops under
      `[data-pm-frame="fulltab"]`; the follow block re-anchors on
      `--vscode-editor-background` and mixes surfaces from `--pm-anchor` and
      `--pm-warm`, in step with the sidebar's. A new value a follow theme
      must change is a token with warm-dark's exact value in the base block,
      never a literal in a tab's sheet. `warm-dark-parity.js`
      (`docs/pr-reviews/evidence/full-tab-theme/`) compares every element's
      computed colours before and after.
    - **Washes and lines at an alpha read a triplet**
      (`rgba(var(--pm-amber-rgb), 0.4)`), so warm-dark computes the same
      `rgba` and a light theme darkens them with their colour. Ink on a fill
      that never follows (the coral, the periwinkle, an amber chip) is
      `--pm-ink`, never `--pm-bg`.
    - **Light themes get darker shades** of the status, identity, read and
      Opinion colours, under `body.vscode-light` /
      `body.vscode-high-contrast-light` and `[data-pm-theme="follow"]`.
      `followModeContrast.test.ts` holds text at 4.5:1 and identity at 3:1
      on the light and dark anchors' surfaces, and the primary button.
    - **Fixed on purpose:** the coral accent, the persona schematic's dark
      blueprint (`schematic.css`), drawings' paper card, and the HTML
      transcript export, whose mirrored warm-dark token block must keep
      every declaration the frame's base block holds.
  - **A rail may collapse, by opt-in** (Everyday Conveniences item D, PR #261).
    `FullTabShell`'s `railCollapse` is optional and only the Workshop passes
    it. Without it the shell's markup is as it was, and
    `FullTabShell.test.tsx` pins that. A tab with an aside never collapses:
    the shell ignores `railCollapse` beside one.
  - **Its state is `useFullTabRailCollapse`, never `useFullTabChrome`,** whose
    persistence the Lightbox shares. The stored choice
    (`fullTabRailCollapsed`, per window) applies above 900px. At 900px and
    below the rail starts collapsed and opens as an overlay, which never
    writes the stored choice.
  - **The strip is the tab's** (`components/workshop/WorkshopRailStrip`),
    handed to the shell as `railCollapse.strip`. The shell and
    `FullTabRail` name no tab.
  - **The rail's content stays mounted while collapsed,** hidden, so an
    inline edit or draft a panel holds survives.
  - **A tab that opts in tells its badge logic the rail is hidden**
    (`useWorkshopRailTabs`' `railHidden`), so what arrives while collapsed
    is badged on the strip.
- Shared project picker: "Choose from project" is one component,
  `components/fulltab/ProjectResourcePickerModal`, with
  `ProjectResourceAttachFooter` for attach mode. The Workshop's
  `WorkshopContextSelectorModal` and the Lightbox's `LightboxProjectPicker`
  are thin wrappers that give it copy, footers and callbacks.
  - It posts nothing and names no route. Each tab keeps its own routes and
    names files by catalog key (`ConfiguredResourceRef`, `{ group, path }`),
    never a path or URI.
  - Its rules, and the modal chrome's (`WorkshopModalShell`), are the
    frame's, in `styles/fulltab/modal.css`.
  - The Workshop's behavior is pinned by `WorkshopContextSelectorParity` and
    `WorkshopApp.contextSelectorParity`, recorded against the original modal.
    A change to the shared picker that alters the Workshop fails them; update
    them only with a deliberate Workshop change.
- Shared saved-item menu and browser (Lightbox Slice 5A.2): the Workshop's
  sessions menu and session browser are the full tabs'
  `components/fulltab/SavedItemsMenu` (`Item`, `Recent`, `Heading`, `Rule`,
  `Empty`) and `SavedItemBrowserModal` with `SavedItemRow`, and date buckets
  in `utils/savedItemGroups`. `WorkshopSessionsMenu` /
  `WorkshopSessionBrowserModal` and the Lightbox's `LightboxBoardsMenu` /
  `LightboxBoardBrowserModal` compose them with their own items, rows,
  groupings and copy.
  - They post nothing; each tab keeps its own routes.
  - Their rules are the frame's, in `styles/fulltab/savedItems.css` and
    `savedBrowser.css`, moved verbatim from the Workshop's sheet.
  - The opt-ins `renameRule`, `sendOnlyEdits` and `returnFocus` are the
    Lightbox's; without them the Workshop's markup and behavior are as they
    were (its tests run unchanged). A change to the shared components must
    keep the Workshop's markup identical unless the Workshop changes
    deliberately.
  - `boundaries.test.ts` pins its imports.
  - The Lightbox's routes add two rules the Workshop's do not have (PR #154).
    Each catalog and search request carries a webview-minted `requestId`
    the host echoes, and `useLightboxProjectFiles` takes only the answer it
    still waits for. Catalog rows and context-shelf files carry `fileKey`
    (`LightboxFileKey`, a session-keyed HMAC of the absolute path), and
    "attached" compares keys, never display paths.
- Workshop ownership: `useWorkshopRoom` and `useWorkshopSessions` replace the
  retired `useWorkshop` facade. Generic widget mechanics use explicit closed
  registries; Gesture Playground, Creative Variations, Lexical Gravity, and Show
  vs. Tell keep feature-specific contracts, handlers, codecs, prompts, and
  presentation hooks in named slices. Show vs. Tell's five-position → Controller
  mapping lives only in `shared/constants/narrativeHandlingVocabulary.ts`.
- Message enums: Use `STATUS` for status messages, `MODEL_DATA`/`REQUEST_MODEL_DATA` for model options, and `SET_MODEL_SELECTION` for user selection. Avoid ad-hoc enums like `STATUS_MESSAGE`, `MODEL_OPTIONS_DATA`, or `SET_MODEL`.
- UI settings: Toggle UI prefs (e.g., token widget) via `UPDATE_SETTING` with nested keys like `ui.showTokenWidget`.
- Metrics: Provide `setPathText` and `clearSubtoolResult` so subtools can refresh independently.
- **useEffect extraction**: Extract inline useEffect logic to named methods wrapped in `useCallback` for testability, reusability, and clarity. Use semantic naming: `request*` (data fetching), `sync*` (synchronization), `clear*When*` (conditional state updates), `initialize*` (initialization), `validate*` (validation). See [Architecture Debt: useEffect Extraction Pattern](.todo/archive/tech-debt/2025-11-05-useeffect-extraction-pattern.md).

References:
- ADR: [docs/adr/2025-10-27-presentation-layer-domain-hooks.md](docs/adr/2025-10-27-presentation-layer-domain-hooks.md)
- Epic: [.todo/archive/epics/epic-presentation-refactor-2025-10-27/epic-presentation-refactor.md](.todo/archive/epics/epic-presentation-refactor-2025-10-27/epic-presentation-refactor.md)

### Core Architecture Patterns

The codebase implements several key patterns that should be understood and followed when making changes:

#### 1. Message Envelope Pattern
**Location**: All message passing between extension and webview
**Purpose**: Standardized communication with source tracking, echo prevention, and audit trails

```typescript
// All messages use this envelope structure
interface MessageEnvelope {
  type: MessageType;
  source: string;          // e.g., 'webview.domain.component' or 'extension.handler.analysis'
  payload: T;              // Typed data specific to message type
  timestamp: number;       // For debugging and audit trails
}
```

**Benefits**:
- ✅ Prevents configuration race conditions via echo detection
- ✅ Enables debugging and tracing of message flows
- ✅ Symmetric pattern used on both frontend and backend
- ✅ Source tracking enables domain-specific error handling

**References**: [ADR 2025-10-28](docs/adr/2025-10-28-message-envelope-architecture.md)

#### 2. Strategy Pattern for Message Routing
**Location**: `MessageHandler.ts` (backend), `useMessageRouter.ts` (frontend)
**Purpose**: Eliminates switch statements, enables extension without modification (Open/Closed Principle)

```typescript
// Backend (MessageHandler.ts)
private routeMessage(message: MessageEnvelope): void {
  const handler = this.messageRouter.get(message.type);
  if (handler) {
    handler(message);
  }
}

// Frontend (useMessageRouter.ts)
useMessageRouter({
  [MessageType.ANALYSIS_RESULT]: analysis.handleResult,
  [MessageType.METRICS_RESULT]: metrics.handleResult,
  // ... register handlers declaratively
});
```

**Benefits**:
- ✅ No switch statements to maintain
- ✅ Handlers registered at initialization
- ✅ Easy to add new message types without modifying router
- ✅ Clear, declarative handler registry

#### 3. Domain Mirroring (Frontend ↔ Backend)
**Purpose**: Symmetric organization reduces cognitive load and ensures consistency

**Mapping**:
| Frontend Hook | Backend Handler | Domain |
|--------------|----------------|---------|
| useAnalysis | AnalysisHandler | Prose/dialogue analysis |
| useMetrics | MetricsHandler | Word frequency, stats, style flags |
| useDictionary | DictionaryHandler | Word lookups |
| useDictionaryHistory | DictionaryHandler (+ `DictionaryHistoryStore`) | Dictionary lookup history |
| useDictionaryHistorySearch | DictionaryHistorySearchRoute (in DictionaryHandler; + `DictionaryHistoryStore.searchDefinitions`) | The history's definitions search |
| useCadence | CadenceRoute (in MetricsHandler) | Source preview, measured sentences, copy, reveal and project pronunciations |
| useScansionReport | AnalysisHandler (`CADENCE_SCANSION_REPORT`; + `CadenceSnapshots.lookup`, `ScansionReports`) | The Cadence tab’s Scansion Report, using the frozen passage and its recorded first file line |
| useCadenceListen | CadenceListenRoute (in CadenceRoute, registered by MetricsHandler) | Rhythm reading ("Listen" until 2.22): price and run a reading of a measured passage, stop it and link claims to sentences |
| useReadAloud | ReadAloudRoute (in CadenceRoute; + `ReadAloudService`, `ReadAloudAudioStore`) | Read aloud: price and generate a measured passage's audio, stop, check and delete it |
| useReadAloudVoices | ReadAloudVoiceRoute (in ReadAloudRoute; + `ReadAloudChoices`) | The voice model and voice: lists, prices, favourites and paid samples |
| usePassageSearch | PassageSearchRoute (in SearchHandler; + `PassageSearchEngine` and `PassageSearchReportExport`) | Passage Search: a search that reads |
| useContext | ContextHandler | Context generation |
| useSearch | SearchHandler | Word search |
| useSettings | ConfigurationHandler | Settings, models, API keys |
| useModelRunPreferences | ModelRunPreferencesRoute (in ConfigurationHandler) | Per-scope, per-model speed tier and reasoning effort in the model picker |
| usePublishing | PublishingHandler | Publishing standards |
| useSelection | UIHandler | Selection/paste operations |
| useAccountBalance | AccountBalanceHandler | OpenRouter account balance |
| useLightbox | LightboxHandler, LightboxReadingHandler (+ `LightboxService`, `LightboxReadingRunner`) | Lightbox counted board and readings |
| useLightboxHandoff | LightboxHandoffRoute (in LightboxHandler) | Lightbox handoffs to the Workshop and its tray |
| useLightboxProjectFiles | LightboxHandler (catalog, search, source) and LightboxReadingHandler (context), through `LightboxProjectFiles` | The Lightbox's project picker |
| useLightboxPassages | LightboxPassageHandler (+ `LightboxService.passageSource`) | The inspector's passages: a paragraph's text, a counted item's sentences |
| useWorkshopLightboxTiles | WorkshopLightboxTileHandler | A Lightbox tile staged in the Workshop |
| useWorkshopSelectedText | WorkshopSelectedTextHandler (+ `EditorSelectionSnapshots`) | The editor's selection as a message's Selected Text pill |
| useWorkshopEarlierTurns | WorkshopEarlierTurnsHandler (+ `WorkshopSessionService.readEarlierTurns`) | A long room's earlier turns and a bookmark's jump |
| useWorkshopFind | WorkshopFindInChatHandler (+ `findWorkshopChatTurns`) | Find bar queries, matching message IDs and navigation in the open room |
| useWorkshopTodoReceipt | WorkshopTodoHandler (+ `WorkshopSavedSessionTodos`) | A persona's to-do receipt and its Undo |
| useWorkshopTodoBrowser | WorkshopTodoBrowserHandler (+ `WorkshopSavedScreenPager`, `WorkshopTodoScreenChanges`, `WorkshopOpenRoomTodos`) | The To-dos screen: every to-do across the open room and saved sessions |
| useWorkshopReactionBrowser | WorkshopReactionBrowserHandler (+ `WorkshopSavedScreenPager`, `workshopReactedMessages`) | The Reactions tab: every reacted message across the open room and saved sessions |
| useWorkshopSavedScreenReveal | WorkshopTodoBrowserHandler (`WORKSHOP_SAVED_SCREEN_REVEAL_AT`; + `WorkshopOpenRoomTodos`, `openWorkshopSavedSessionElsewhere`) | A saved session opened from this tab without replacing its room: its message, or part, in the tab that has it, else a new tab (#74) |
| useWorkshopNamedSessionRecovery | WorkshopNamedSessionRecoveryRoute (+ `WorkshopNamedSessionRecovery`) | Recover… for a saved session left mid-save |
| useContextPathsSuggestion | ContextPathsSuggestionRoute (in ConfigurationHandler; + `ContextPathSuggestionService`) | Settings' context-path suggestion |
| useWorkshopLocationsProposal | WorkshopLocationsProposalHandler (+ `applyContextPathProposal`) | A persona's context-paths card |
| useWorkshopSavedSessionOpen | WorkshopSavedSessionOpenHandler (+ recall's `savedSession` and `openTabDestination`, the panel's `openSavedWorkshopSession`) | A persona's saved-session or open-tab link opened in a tab, and a destination's landing |
| useWorkshopSessionFileSync | WorkshopSessionFileSyncHandler (+ `WorkshopSessionFileWatch`, `WorkshopSessionFileSync`) | A tab following its session file on disk: reload, banners and their choices |
| useWorkshopImages | WorkshopImageAttachmentHandler (+ `WorkshopImageAssetStore`, `WorkshopImageStagedFiles`) | Images on the next message: Attach image…, a paste or a drop, the stage, thumbnails |
| useWorkshopImageViewer | WorkshopImageAttachmentHandler (+ `WorkshopImageAssetStore.read`, `locate`) | The image viewer: a staged or sent image, and Open in editor tab |
| useWorkshopReadAloud | WorkshopReadAloudHandler (+ `ReadAloudService`, `ReadAloudVoiceRoute`) | A persona's card that reads a passage aloud |
| useWorkshopPassageSearch | WorkshopPassageSearchHandler (+ `WorkshopPassageSearchResults`, `PassageSearchEngine`) | A persona's Passage Search or Category Search card, with a shared run slot and held results |

**Benefits**:
- ✅ Same domain boundaries on both sides
- ✅ Easier to trace message flows
- ✅ Consistent naming conventions
- ✅ Reduced context switching when working across layers

#### 4. Tripartite Hook Interface Pattern
**Location**: All domain hooks in `packages/core/src/presentation/webview/hooks/domain/`
**Purpose**: Clear separation of concerns within each hook

```typescript
// Each domain hook exports three interfaces:
export interface DomainState {
  // Read-only state (what the UI displays)
  result: string;
  isLoading: boolean;
}

export interface DomainActions {
  // Write operations (what the UI can trigger)
  handleMessage: (msg: Message) => void;
  performAction: () => void;
}

export interface DomainPersistence {
  // What gets saved to vscode.setState
  lastResult: string;
  userPreferences: Record<string, any>;
}

// Composed return type
export type UseDomainReturn = DomainState & DomainActions & {
  persistedState: DomainPersistence
};
```

**Benefits**:
- ✅ Clear contracts for hook consumers
- ✅ Type-safe composition in App.tsx
- ✅ Explicit persistence declarations
- ✅ Consistent pattern across all domain hooks

**Presentation controllers** are UI state machines under a domain's
`controllers/` directory. They still honor the tripartite interface, including
an explicit empty `Persistence` contract when the host owns durable truth.
Unlike transport-owning domain hooks, controllers receive host effects as
injected callbacks or narrow ports; they must not reference `useVSCodeApi`,
`MessageType`, or `postMessage` directly.

#### 5. Composed Persistence Pattern
**Location**: `App.tsx` + `usePersistence.ts`
**Purpose**: Automatic, type-safe state synchronization across sessions

```typescript
// Each domain hook declares what to persist
const analysis = useAnalysis();
const metrics = useMetrics();

// App.tsx composes all persistence
usePersistence({
  activeTab,
  ...analysis.persistedState,
  ...metrics.persistedState,
  // ... all domain state
});
```

**Benefits**:
- ✅ Declarative - hooks own their persistence contract
- ✅ Automatic - syncs on every state change
- ✅ Type-safe - TypeScript validates shape
- ✅ Centralized - one place to manage all persistence

#### 6. Infrastructure Hooks Pattern
**Location**: `packages/core/src/presentation/webview/hooks/`
**Purpose**: Abstract framework concerns from domain logic

**Infrastructure Hooks**:
- `useVSCodeApi`: Singleton wrapper around acquireVsCodeApi()
- `usePersistence`: vscode.setState() management
- `useMessageRouter`: Event listener with stable reference via useRef

**Benefits**:
- ✅ Domain hooks depend on stable abstractions
- ✅ Framework independence (could swap React)
- ✅ Testability - can mock infrastructure
- ✅ Referential stability via useRef/useMemo

**References**: [Presentation Layer Review](.memory-bank/20251102-1845-presentation-layer-architectural-review.md)

### Key Components

1. **Extension Entry Point** ([extension.ts](apps/vscode-extension/src/extension.ts)) — *the composition root*
   - Initializes the extension
   - Constructs concrete services as `CoreServices` + the VS Code `Platform` implementations
   - Injects them inward; registers commands and providers

2. **Webview Provider** ([ProseToolsViewProvider.ts](apps/vscode-extension/src/application/providers/ProseToolsViewProvider.ts))
   - Manages the webview lifecycle (a thin shell — passes injected services through to `MessageHandler`)
   - Handles communication between extension and React UI
   - Routes messages to appropriate tools

3. **Analysis Tools** (packages/core/src/tools/)
   - **Assist Tools**: AI-powered analysis tools
     - `dialogueMicrobeatAssistant`: Analyzes dialogue and suggests tags/action beats
     - `proseAssistant`: General prose analysis and improvement suggestions
   - **Measure Tools**: Statistical analysis tools
     - `passageProseStats`: Word count, sentence analysis, pacing metrics; its vocabulary tokenizer is exported (`proseStatsWords`), so the Lightbox's hapax list is exactly the stats row's count
     - `styleFlags`: Identifies style patterns and issues; its adverb, passive-voice, filler and weak-verb detectors are exported, with offsets, so the Lightbox's numbers and its sentence wells count by the same rules
     - `beingVerbs`: The forms of "be", whole and contracted (the Lightbox's being-verbs figure; epic decision 26): I'm, 're, 's where the word-frequency tagger reads a verb, or reads a possessive the next word makes *is* (an adjective, -ing word, adverb, preposition or determiner: "Tobin's late"), and it is not *has* (been, got, gotten or had follow), isn't, aren't, wasn't, weren't, ain't, 'tis, 'twas and 'twere; never a possessive 's before a noun, name or pronoun, let's, 'd, 'll or 've. Every reader (rate, numbers row, writer's average, steering totals, quote check) calls `findBeingVerbs`, so they agree; "he's gone" counts as *is*, the stated limit
     - `wordFrequency`: Word usage patterns, Top 100, stopwords, hapax (list), POS via wink (its tagged occurrences carry each token's offset and length), bigrams/trigrams, length histogram, optional lemmas; `tagTextTokens` gives each token's tag and offset (the Lightbox's craft steering sorts instances by construction with it)

4. **OpenRouter Integration** ([OpenRouterClient.ts](packages/core/src/infrastructure/api/providers/OpenRouterClient.ts))
   - HTTP client for OpenRouter API
   - Reads the API key host-side from SecretStorage (via the `SecretStore` port)
   - Supports multiple AI models (Claude, GPT-4, Gemini)
   - Instantiated per model scope (assistant, dictionary, context, category, widget, lightbox, helper, among others) by the one `AIResourceManager` the composition root builds; `ModelScopeSelections` resolves each scope's model

5. **Prompt System** ([prompts.ts](packages/core/src/tools/shared/prompts.ts))
   - Loads system prompts from `packages/core/resources/system-prompts/`
   - Each tool has its own prompt directory with numbered markdown files
   - Prompts define the AI's behavior and instructions

6. **Craft Guides** ([guides.ts](packages/core/src/tools/shared/guides.ts))
   - Optional writing craft guides from `packages/core/resources/craft-guides/`
   - Provides examples and best practices to the AI
   - Can be toggled via settings

## Working with This Codebase

### Common Tasks

#### Adding a New Analysis Tool

1. **Define message types**: Add to appropriate domain file in `packages/core/src/shared/types/messages/` (or create a new one)
   - Add message interface extending `BaseMessage`
   - Add to `MessageType` enum in `base.ts`
   - Export from `index.ts` barrel export

2. **Add domain handler** (if new domain):
   - Create new handler in `packages/core/src/application/handlers/domain/`
   - Inject dependencies via constructor (service, helper methods)
   - Type `postMessage` as `MessageTransport` — never `any`
   - Require `outputChannel: LogSink` (every sibling does; don't make it optional)
   - Implement handler methods for the domain

3. **Create service** (if needed):
   - Create new service in `packages/core/src/infrastructure/api/services/` under appropriate subdirectory:
     - `analysis/` - Analysis tools (AssistantToolService, ContextAssistantService)
     - `dictionary/` - Dictionary services (DictionaryService)
     - `measurement/` - Metrics services (ProseStatsService, StyleFlagsService, WordFrequencyService)
     - `search/` - Search services (WordSearchService)
     - `resources/` - Resource management (AIResourceManager, StandardsService)
   - Follow Single Responsibility Principle (one clear purpose)
   - Keep services focused (< 500 lines)
   - Inject dependencies via constructor
   - If extending existing functionality, add method to existing service instead

4. **Wire it up at the composition root**:
   - Construct any new service(s) in `apps/vscode-extension/src/extension.ts` and add them to `CoreServices` — do **not** `new` infrastructure inside `MessageHandler` (see [ADR 2026-06-18](docs/adr/2026-06-18-messagehandler-composition-root-consolidation.md))
   - In `MessageHandler`, instantiate the domain handler with its injected services and call its `registerRoutes()`
   - Bind any handler-method callbacks (status emitters, listeners) post-construction, per the `setStatusEmitter` pattern

5. **Create system prompts** in `packages/core/resources/system-prompts/[tool-name]/`

6. **Add UI components** in `packages/core/src/presentation/webview/components/`

7. **Create corresponding domain hook** in `packages/core/src/presentation/webview/hooks/domain/`
   - Follow Tripartite Hook Interface pattern (State, Actions, Persistence)
   - Mirror backend domain handler organization
   - Export all interfaces explicitly

#### Adding New Settings

**IMPORTANT**: All settings must use the **Domain Hooks pattern** for consistency and persistence.

**Process** (following [ADR-2025-11-03](docs/adr/2025-11-03-unified-settings-architecture.md)):

1. **Add to package.json** `contributes.configuration`
2. **Backend**: Add to `ConfigurationHandler` getter method (e.g., `getWordSearchSettings()`)
3. **Frontend**: Add to corresponding domain hook (e.g., `useWordSearch`)
4. **Register in MessageHandler** config watcher using semantic method
5. **Wire into App.tsx**: Message routing + persistence composition
6. **Test bidirectional sync**: Settings Overlay ↔ VSCode settings panel ↔ Webview state

**Reference Implementation**: See `usePublishingSettings.ts` for clean example.

**A model setting** (a new scope, as the Lightbox's `lightboxModel` in Lightbox Slice 4L) follows the same steps through the model path: `ModelScope` (`shared/types/messages/configuration.ts`), its key in `MODEL_SCOPE_SETTING_KEYS` and its default or followed scope in `ModelScopeSelections`, its bundle in `AIResourceManager` (never a handler; retiring a bundle detaches its transport, so an engine a run still holds starts no new call after a key change: PR #169 F-01), `MODEL_KEYS` in `MessageHandler`'s watcher, and a row in the Settings overlay. Model ids reach the webview through `MODEL_DATA` (`selections`, and `following` for a scope that follows another until picked), not `SETTINGS_DATA`; `useModelsSettings` holds them.

#### Modifying AI Behavior

1. Edit system prompts in `packages/core/resources/system-prompts/`
2. Each tool loads prompts from numbered markdown files (00-, 01-, etc.)
3. Shared prompts apply to all tools
4. Craft guides provide additional context (optional)

### Code Style and Patterns

- **Dependency Injection**: Services are injected through constructors
- **Interface Segregation**: Domain layer defines interfaces, infrastructure implements
- **Message Passing**: Extension and webview communicate via typed messages using Message Envelope pattern
- **TypeScript**: Strict typing throughout the codebase
- **Error Handling**: Try/catch with fallbacks for missing resources

### Type Organization & Import Conventions

**Sprint 02 (Foundation Cleanup) established clear type organization and semantic import patterns.**

#### Message Type Organization

Message contracts live in `packages/core/src/shared/types/messages/` organized by domain:

```plaintext
packages/core/src/shared/types/messages/
├── index.ts              # Barrel export (import from here)
├── base.ts              # MessageType enum, MessageEnvelope, common base types
├── error.ts             # Error suite (ErrorSource, ErrorPayload, ErrorMessage)
├── status.ts            # Status messages (StatusPayload, StatusMessage)
├── tokenUsage.ts        # TokenUsage interface (first-class app behavior)
├── analysis.ts          # Dialogue & prose analysis messages
├── dictionary.ts        # Dictionary lookup messages
├── context.ts           # Context generation messages
├── metrics.ts           # Prose stats, style flags, word frequency
├── search.ts            # Word search messages
├── configuration.ts     # Settings, models, tokens messages
├── publishing.ts        # Publishing standards messages
├── sources.ts           # File/glob operation messages
├── ui.ts                # Tab changes, selections, guide messages
├── results.ts           # Save/copy result messages
└── streaming.ts         # Streaming response messages
```

**Type Location Guidelines:**

| Type Category | Location | Example |
|--------------|----------|---------|
| **Cross-cutting concerns** | Dedicated files (error, status, tokenUsage) | `ErrorPayload`, `StatusMessage`, `TokenUsage` |
| **Domain-specific messages** | Domain file (analysis, dictionary, etc.) | `AnalyzeDialoguePayload` in `analysis.ts` |
| **First-class app behaviors** | Own file at messages root | `TokenUsage` in `tokenUsage.ts` |
| **Base/shared types** | `base.ts` only | `MessageEnvelope`, `MessageType` enum |

**Import from barrel export:**
```typescript
// ✅ Correct: Import from barrel export
import { MessageType, ErrorPayload, TokenUsage } from '@messages';
import { AnalyzeDialoguePayload } from '@messages';

// ❌ Incorrect: Don't import from specific files
import { MessageType } from '@messages/base';
import { ErrorPayload } from '@messages/error';
```

#### Semantic Import Aliases

**Zero relative imports policy**: All imports use semantic aliases (no `../../../`).

**Extension (Backend) Aliases:**
```typescript
import { AnalysisHandler } from '@handlers/domain/AnalysisHandler';
import { DictionaryService } from '@services/dictionary/DictionaryService';
import { PublishingStandardsRepository } from '@standards';
import { SecretStorageService } from '@secrets';
import { AnalysisResult } from '@/domain/models/AnalysisResult';
import { DialogueMicrobeatAssistant } from '@/tools/assist/dialogueMicrobeatAssistant';
```

**Webview (Frontend) Aliases:**
```typescript
import { AnalysisTab } from '@components/AnalysisTab';
import { useAnalysis } from '@hooks/domain/useAnalysis';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { formatSearchResultAsMarkdown } from '@formatters/wordSearchFormatter';
import { TextUtils } from '@utils/textUtils';
```

**Shared Aliases (Both):**
```typescript
import { MessageType, ErrorPayload } from '@messages';
import { CustomTypes } from '@shared/types/customTypes';
```

**Universal Fallback:**
```typescript
// Use @/* for anything without a specific alias
import { SomeUtility } from '@/utils/someUtility';
import { ApplicationService } from '@/application/services/ApplicationService';
```

**Alias Reference Table:**

All aliases now re-root into `packages/core/src`. The single source of truth for the path table is **`tsconfig.base.json`** ([ADR 2026-06-16](docs/adr/2026-06-16-monorepo-ports-and-adapters.md)); per-TS-5.x rules, `paths` resolve relative to that file regardless of which leaf config extends it.

| Alias | Resolves To | Used In |
|-------|-------------|---------|
| `@prose-minion/core` | `packages/core/src/index.ts` | The app's ONLY entry into core (barrel) |
| `@messages` | `packages/core/src/shared/types/messages/index.ts` | Both (barrel import) |
| `@messages/*` | `packages/core/src/shared/types/messages/*` | Both (specific files) |
| `@shared/*` | `packages/core/src/shared/*` | Both |
| `@handlers/*` | `packages/core/src/application/handlers/*` | Core (backend) |
| `@services/*` | `packages/core/src/infrastructure/api/services/*` | Core (backend) |
| `@providers/*` | `packages/core/src/infrastructure/api/providers/*` | Both |
| `@orchestration/*` | `packages/core/src/infrastructure/api/orchestration/*` | Core (backend) |
| `@parsers/*` | `packages/core/src/infrastructure/api/parsers/*` | Core (backend) |
| `@standards` | `packages/core/src/infrastructure/standards` | Core (backend) |
| `@secrets` | `packages/core/src/infrastructure/secrets` | Core (backend) |
| `@components/*` | `packages/core/src/presentation/webview/components/*` | Webview |
| `@hooks/*` | `packages/core/src/presentation/webview/hooks/*` | Webview |
| `@utils/*` | `packages/core/src/presentation/webview/utils/*` | Webview |
| `@formatters` | `packages/core/src/presentation/webview/utils/formatters` | Webview |
| `@formatters/*` | `packages/core/src/presentation/webview/utils/formatters/*` | Webview |
| `@/*` | `packages/core/src/*` | Both (universal fallback) |

**Configuration Files:**

- `tsconfig.base.json` - **Single source of truth** for the alias `paths` table (shared by all packages)
- `packages/core/tsconfig.json` - Core (backend) type resolution
- `packages/core/tsconfig.webview.json` - Webview type resolution (DOM/JSX libs)
- `apps/vscode-extension/tsconfig.json` - Adapter type resolution
- `tsconfig.test.json` / `jest.config.js` - Test resolution (single-root jest across the workspace)

**Best Practices:**

- ✅ Always use semantic aliases (never `../../../`)
- ✅ Import from barrel exports when available (`@messages` not `@messages/base`)
- ✅ Prefer specific aliases over `@/*` when available
- ✅ Keep cross-cutting concerns in dedicated files (error, status, tokenUsage)
- ❌ Don't add types to `base.ts` unless truly shared across all domains
- ❌ Don't import directly from domain files when barrel export exists

### Alpha Development Guidelines

**This is alpha software with no released versions. Backward compatibility is NOT required.**

- **No Backward Compatibility Required**: All changes are breaking changes until v1.0 release. Don't maintain deprecated code paths, interfaces, or legacy routes.
- **Remove Dead Code Aggressively**: When refactoring, fully remove old implementations rather than marking them "deprecated" or adding compatibility shims.
- **Clean Architecture Over Compatibility**: Favor simplicity, clarity, and maintainability over hypothetical future needs.
- **Breaking Changes Are Free**: Feel empowered to make large architectural improvements without worrying about existing deployments.
- **Incremental Cleanup**: If a feature has both old and new paths during development, remove the old path in the same PR or immediately after verification.

**Examples**:

- ✅ Remove old message types entirely when introducing new ones
- ✅ Delete unused interfaces and handlers immediately
- ❌ Don't keep "legacy routes" with comments like "keep for backward compatibility"
- ❌ Don't add boolean flags like `asOldBehavior` to maintain dual behavior

### Important Files to Know

- [apps/vscode-extension/package.json](apps/vscode-extension/package.json) - Extension manifest and configuration (`contributes.*`)
- [extension.ts](apps/vscode-extension/src/extension.ts) - Composition root: activation, service construction, DI
- [MessageHandler.ts](packages/core/src/application/handlers/MessageHandler.ts) - Main message dispatcher (routes to domain handlers)
- [packages/core/src/application/handlers/domain/](packages/core/src/application/handlers/domain/) - 12 flat domain handlers plus the `handlers/domain/workshop/` feature family
- [packages/core/src/platform/](packages/core/src/platform/) - The host ports a non-VS-Code app must implement
- [packages/core/src/shared/types/messages/](packages/core/src/shared/types/messages/) - Message contracts by domain; Workshop is split under `shared/types/messages/workshop/` while consumers keep importing from the `@messages` barrel
- [OpenRouterModels.ts](packages/core/src/infrastructure/api/providers/OpenRouterModels.ts) - Available AI models
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) - Detailed architecture documentation

### Resource Files

The `resources/` directory contains:
- **system-prompts/**: AI instructions for each tool
- **craft-guides/**: Writing craft examples and best practices
  - `scene-example-guides/`: Specific scene examples
  - `descriptors-and-placeholders/`: Emotion and expression snippets

## Development Workflow

### Key Directories

| Directory | Purpose |
|-----------|---------|
| `docs/adr/` | Architecture Decision Records (ADRs) - document decisions before coding |
| `.todo/epics/` | Active feature work with sprint breakdowns |
| `.todo/features/` | Active standalone feature ideas; one folder per feature so screenshots/docs can live nearby |
| `.todo/tech-debt/` | Tracked technical debt for future resolution |
| `.todo/archive/` | Completed or superseded epics, features, specs, and tech debt |
| `.memory-bank/` | Session continuity snapshots (format: `YYYYMMDD-HHMM-title.md`) |

### Development Flow

```
1. ADR → 2. Epic → 3. Sprint → 4. Implement → 5. PR → 6. Archive
```

**ADR-First**: For architectural changes, create ADR in `docs/adr/YYYY-MM-DD-title.md` BEFORE coding. Iterate until architecture is sound.

**Branching**: `sprint/<epic-slug>-<NN>-<sprint-slug>` (e.g., `sprint/epic-message-envelope-01-structure`)

**Release branches** (Okey, 2026-12-01): a release starts as a branch, never ends as one.

- **The next release's branch** (`release/vX.Y.0`) is cut from `main` when the previous release ships. Today that is `release/v2.22.0`, cut on 2026-12-28 with 2.21.1 merged into `main`.
- **Epics and features merge into it, not into `main`.**
  - New epic branches are cut from it, and their PRs target it.
  - Merging into it is Okey's decision. He can delegate it. For a PR whose head branch is listed in the release's review queue (`.todo/releases/v2.22.0-review-queue.md`), its author merges with a merge commit once the release reviewer session's PR comment reads `Release review: APPROVED` for the PR's current head.
- **`main` is what has shipped.**
  - The release branch merges into `main` when the version is published.
  - Then the next release's branch is cut.
- **A patch** (`release/vX.Y.Z`) is cut from `main`, merges into `main`, then `main` merges into the open release branch.
- **Planning notes** (`.todo/`) still commit to `main`, which is then merged into the open release branch, so that branch always holds them.

### `.todo` Work Tracking

Use `.todo` as the source of truth for active planned work. Pick the smallest
honest container:

- **Epic**: `.todo/epics/epic-short-name-YYYY-MM-DD/` for multi-sprint or
  architecture-heavy work.
- **Feature**: `.todo/features/feature-short-name/` for standalone product or UX
  work. Features are folders by default so they can accumulate screenshots,
  mockups, notes, fixtures, and supporting docs.
- **Tech debt**: `.todo/tech-debt/YYYY-MM-DD-short-name.md` for focused cleanup
  or maintenance concerns. Use a folder only when the item needs supporting
  artifacts.

Every new item should state status, priority, problem/motivation, related files,
and completion criteria. If you discover out-of-scope work while implementing,
capture it in `.todo` and continue unless it blocks the current task.

Archive completed or superseded work under `.todo/archive/` only after any live
follow-ups have been split into new `.todo` entries. For large folders, add an
`ARCHIVE.md` or top-level README note with the archive date, release/PR, summary,
and links to follow-up items.

### Architecture Debt

When you discover issues out of scope for current work:

1. Create `.todo/tech-debt/YYYY-MM-DD-issue-name.md`
2. Assign priority (High/Medium/Low)
3. Reference in sprint completion notes
4. Continue sprint - don't let debt tracking block progress

### Memory Bank

Use `.memory-bank/YYYYMMDD-HHMM-short-title.md` for session continuity and
completion records. Create or update a memory-bank entry when:

- A release is prepared or completed.
- An epic, major feature, or large archive pass completes.
- An architecture change lands.
- A debugging session uncovers context that would be expensive to reconstruct.
- Work pauses with important state, decisions, or verification results.

Memory-bank entries should record facts, decisions, verification run, known
follow-up work, and links to `.todo`, ADRs, PR reviews, or release docs. Do not
hide active work in memory-bank; active tasks belong in `.todo`.

## Testing and Development

### Automated Testing Framework

The project uses **Jest** with **ts-jest** for automated testing. Tests follow an **Infrastructure-First Lightweight Testing** approach focusing on protecting core architectural patterns and business logic.

**Test Organization** (single-root jest; `testMatch` is `**/__tests__/**/*.test.ts(x)`):
```
packages/core/src/__tests__/   # All tests in a separate dir mirroring the source tree
├── setup.ts           # VSCode API mocks and global test setup
├── architecture/      # Boundary/contract guards (e.g. boundaries.test.ts, showVsTellWitnesses.test.ts)
├── application/
│   ├── handlers/      # MessageRouter + domain handler tests
│   └── services/      # Application service tests
├── presentation/
│   └── webview/{hooks,components}/  # Hook contract + pure-function tests (e.g. balanceFormat)
├── infrastructure/
│   ├── account/       # Account-balance service + client tests
│   ├── api/services/  # Business logic tests (word search, etc.)
│   ├── standards/     # Publishing standards tests
│   ├── storage/ text/ # pathContainment, TextSourceResolver
└── tools/measure/     # Measurement tool tests (prose stats, word frequency, etc.)
```

**Running Tests**:
```bash
# Run all tests
npm test

# Run with coverage report
npm run test:coverage

# Run tests in watch mode (re-runs on changes)
npm run test:watch

# Run only infrastructure tests
npm run test:tier1
```

**Test Inventory** measured for Workshop Room Controls on 2026-11-29

- 1,068 suites / 15,213 tests / 60 snapshots on the tree merged into the epic at `02e94fad`. [Full CI run](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46276142067)
- Coverage report saved to `coverage/` (gitignored)
- Includes `__tests__/architecture/` guards that fail the build on boundary/contract drift

**What's Tested**:
- ✅ **Tier 1 - Infrastructure Patterns**: MessageRouter (Strategy pattern), domain hooks (Tripartite Interface), message routing
- ✅ **Tier 2 - Domain Handlers**: Route registration for all 12 flat domain handlers and Workshop's 37 composed route owners (the list is `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES`)
- ✅ **Tier 3 - Business Logic**: Word clustering algorithm, publishing standards lookup, prose statistics calculations

**What's NOT Tested** (intentionally deferred):
- ❌ Interactive Extension Development Host behavior and visual inspection
- ❌ Live, billable provider calls (provider clients are tested with mocked transport)
- ❌ End-to-end VS Code activation through `@vscode/test-electron`

**Testing Philosophy**:
- **Infrastructure-First**: Protect architectural patterns that every feature depends on
- **Confidence-driven**: Protect contracts, state transitions, failure modes, and
  architecture boundaries rather than optimizing for a coverage percentage
- **Proportionate**: Match verification depth to the behavior and blast radius

**References**:
- [ADR-2025-11-15: Lightweight Testing Framework](docs/adr/2025-11-15-lightweight-testing-framework.md)
- [Epic: Infrastructure Testing](.todo/archive/epics/epic-infrastructure-testing-2025-11-15/)

---

### Running the Extension

```bash
npm install
npm run watch
```

Then press F5 in VSCode to launch the Extension Development Host.

### Building for Production

```bash
npm run build
npm run package  # Creates .vsix file
```

### Release Preparation

After updating the root and workspace manifests and lockfile for a release,
regenerate the bundled Workshop help from the VS Code extension manifest.
Run these commands from the repository root before packaging the VSIX.

```bash
node apps/vscode-extension/scripts/generate-help-tables.js
npm test -- --runInBand helpReferenceSync.test.ts
```

Commit the regenerated help with the version bump. The test checks that
`Reference version` in `packages/core/resources/help/overview.md` matches
the extension manifest and that the generated command and settings tables
match the manifest.

## Integration Points

### OpenRouter API

- **API key stored in VSCode SecretStorage** - OS-level encryption via platform keychains (macOS Keychain, Windows Credential Manager, Linux libsecret); automatic migration from legacy settings-based storage
- Scoped models per role: `assistantModel`, `dictionaryModel`, `contextModel`, `categoryModel`, `widgetModel`, `proofreadModel`, `lightboxModel`, `craftModel`, `helperModel` and `passageSearchModel`. The Lightbox's and Craft Flags' are empty by default and each follows `assistantModel` (the Workshop's) until the writer picks one; the helper agent's follows `proofreadModel`; Passage Search's follows `categoryModel` ([ADR 2026-11-20](docs/adr/2026-11-20-passage-search.md) D14); none ever writes another ([ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md) D6 addendum, 2026-10-24; [ADR 2026-10-21](docs/adr/2026-10-21-draft-edit-engine-and-document-write-back.md), Slice 3c; [ADR 2026-11-05](docs/adr/2026-11-05-helper-agent.md) D3)
- Unified `maxTokens` across tools (default 10000) with truncation notices when responses hit the cap
- Cost tracking available through OpenRouter dashboard
- Managed via Settings overlay UI (gear icon) with Save/Clear buttons

### VSCode Extension API

- Uses webview API for React UI
- Context menu integration for "Analyze with Prose Minion"
- Real-time selection updates (optional)
- Configuration API for user settings (keep UI dropdowns and settings synchronized)

## Future Enhancements

Potential areas for expansion:
- MCP (Model Context Protocol) integration for direct tool communication
- Additional analysis tools (character voice, setting description, etc.)
- Batch processing for multiple files
- Custom prompt templates per project
- Integration with writing project management tools

## Best Practices for AI Agents

### Essential Principles

1. **Respect Layer Boundaries**: Presentation → Domain Hooks → Infrastructure → Framework. Never reverse dependencies.

2. **Follow Established Patterns**: Use patterns documented in "Core Architecture Patterns" section (Message Envelope, Strategy routing, Tripartite Interface, Domain Mirroring).

3. **Preserve Type Safety**: Export explicit interfaces; use typed messages from `@messages`; avoid `any` without documented rationale.

4. **ADR-First for Architecture Changes**: Create ADR before coding. Iterate until sound.

5. **Track Debt Immediately**: Document in `.todo/tech-debt/` with priority. Don't let tracking block progress.

6. **Alpha Freedom**: No backward compatibility until v1.0. Remove dead code aggressively. Breaking changes are free.

### Workshop Session Codec Evolution

Workshop session JSON is a Marketplace-published writer-data contract even
while Workshop features are under active development. Follow [ADR
2026-07-30](docs/adr/2026-07-30-workshop-session-codec-evolution.md):

- During an unfinished epic, put narrowly named, deterministic repairs for
  local development checkpoints in `WorkshopSessionCheckpointNormalization`.
  Log and regression-test every normalization; do not call it a version
  migration.
- When a Marketplace release changes persisted session semantics or makes a
  formerly valid shape newly required, increment `schemaVersion` and add an
  explicit adjacent released-codec migration. Test with an authentic fixture
  from the preceding Marketplace version and write only the current version.
- Do not create placeholder migrations or copy intermediate development
  normalizations into a release migration unless the prior released format
  genuinely requires that transformation.
- Keep the top-level session codec as the public version boundary. When a
  second widget makes the widget-config codec genuinely plural, extract each
  widget's persisted draft/config validation, cloning, and checkpoint
  normalization into a widget-local codec. Widget pills remain session-owned;
  they do not need independent schema versions unless they become separately
  stored or decoded outside a Workshop session.

- Gesture Playground keeps `dictionaryMarkdown` required in every saved
  draft. An alternatives-only result writes the empty string and
  `includeDictionaryInCommit: false`. This is a forward-only expansion
  of v2. Older builds can refuse that session. Keep authentic older
  dictionary-bearing sessions readable.

- Room Controls keeps `schemaVersion: 2`. The turn fields `serviceTiers`
  (requested and served tiers, including fallback), `inferenceCalls`
  (per-call usage), and `replyPartStarts` (UTF-16 offsets into the stored
  reply) are optional, exact, forward-only additions. Read older turns with
  those fields absent. Test each addition against authentic pre-field named
  and rolling sessions. The v2.16.0 reader can refuse a newer save that
  contains these fields. [Released-reader results](.todo/epics/epic-workshop-room-controls-2026-11-29/release-compatibility.md)

### Workshop room model controls

- Every model picker uses `ModelBrowserOptions` for the selected model’s
  settings panel below the independently scrolling list. Its heading names
  the model. Keep the group’s accessible name `Options for {model}` and
  the radio group names `Speed and price` and `Reasoning`.

- Settings and unpinned room pickers store speed tier and reasoning effort in
  `proseMinion.modelRunPreferences`, keyed by scope and model id.
  A room without a pin follows the Workshop scope. Pinning copies the
  effective model id, tier and effort into the session's `pinnedModel`.
  In a pinned room, picking a model copies its saved Workshop speed and
  reasoning, with Standard and the model’s default reasoning as fallbacks.
  Speed & price and Reasoning edits in that picker update the corresponding
  pin field. Keep the Workshop model setting and its saved preferences intact.
  Bind each edit to the initiating room revision and pin, and recheck both
  under the session operation gate before applying it.
  Rewind retains the room's current pin and Branch copies it. A model-only
  pin uses Standard and the model's default reasoning. An unavailable pin
  requires the writer to unpin before sending. [Room controls ADR](docs/adr/2026-11-29-workshop-room-controls.md)
- Capture the initiating room's model and saved choices before the first
  await and before stopping the run it replaces. `workshopPersonaAdmission`
  resolves endpoint capabilities against that snapshot. Recheck cancellation
  and pinned-model availability before dispatch. Pass the admitted model
  through `AgentRunOptions.model` and the tier, reasoning and thinking
  allowance through run completion options for every round. Keep the engine feature-neutral.
- `inferenceCalls` records each physical call once. Preserve provider-reported
  zeroes and any usage observed before interruption or cancellation. A turn's
  bill follows the cost rules below (**Costs and your own provider key**).
  Composer prices and the cache clock are estimates.

### Thinking allowance

Follow [ADR 2026-07-10](docs/adr/2026-07-10-agent-run-engine-and-resource-catalogs.md)'s
addenda of 2026-12-22 (T1–T12) when touching a call's `maxTokens`, its
reasoning, or a price shown before a run:

- **`maxTokens` is the reply's ceiling.** OpenRouter counts thinking against
  the same `max_tokens`, so the engine sends `maxTokens + thinkingAllowance`.
  The engine adds and trims; it names no feature, model or setting.
- **The allowance travels with its `reasoning`** (`RunCompletionChoice`). Every
  scope gets both from `completionPreferences`, a persona run from
  `workshopPersonaAdmission`. A caller that copies one field by field copies
  both. A caller that sends its own `reasoning` gets no allowance unless it
  passes one from `ReasoningRequest.ts`, the only reader of the table.
- **Effort is the lever; a budget is not a cap.** The Claude 5.5 models ignore
  `reasoning.max_tokens`. `reasoningRequest(level, reply, facts)` sends an
  effort where the catalog lists one, and a budget only otherwise.
- **Facts come from `getCachedReasoningFacts`,** never a field read of the
  catalog row. An absent `default_enabled` is "not said", never "off": Haiku
  5.5 thinks without being asked. A model the catalog can't describe gets
  `high`'s room and no guessed effort; an effort the writer picked is still sent.
- **A run waits for the catalog** (8 seconds at most) before it chooses,
  capturing the saved choice first. A Stop ends the wait with nothing sent
  (`untilAborted`).
- **An allowance never refuses a request.** Fit is tested on the reply alone,
  and each call trims the allowance to the window and the output limit. A
  run's `timeoutMs` is its reply's time: the engine adds the allowance's.
- **An approval carries the request it priced** (`ask`, or a frozen completion
  choice). Never resolve facts again at dispatch.
- **Prices count `typicalThinkingTokens`,** a quarter of the allowance, inside
  the plan's key, and every price that asks for a go-ahead says
  `THINKING_PRICE_NOTE`. Never price an allowance whole or call it a cap.
- **A reply with no words at the ceiling is the host's line**
  (`noReplyAtCeilingNotice`, `host-fallback`), so it is never saved as a report.
- **Nothing is built on a `host-fallback` reply** (addendum 2026-12-22b, T9 and
  T10). Decide from `replySource`, never by matching text.
  - Retained history holds `AGENT_RUN_NO_REPLY_NOTE` in the reply's place, one
    fixed constant, written by the engine for every host-written fallback.
  - A Workshop turn it ends with carries `noMessage`: the host wrote its words.
    Other participants, export and recall never read them as that
    participant's (`workshopNoMessageRoomLine`).
  - A writer's tool run makes no synthesis call, discards its conversation and
    leaves an earlier report's sidecar alone. It is the one commit turn with
    no retained-history mark; `workshopRetainedHistoryKeyForCommitTurn` says why.
  - A directed run that is rolled back when not adopted holds its exchange with
    `deferRetention`, so nothing of it stays in history.
  - A persona's `analysis.run` or dictionary call is `failed`. The Dictionary
    records nothing, and a fast block's words never name Max Tokens.
- **A `402` is never retried without the allowance** (T11): the retry can come
  back all thinking and still be billed. The message names Reasoning
  (`AgentRunUnavailableError.reservedThinking`).
- **Max Tokens is named only where it can help.** A caller whose ceiling is the
  writer's setting passes `maxTokensIsSetting`; the refusal, the empty reply's
  line and the cut-off notice leave it out otherwise. Never pass it with a
  fixed ceiling.
- **Thinking room is trimmed to a speed's own limit only for Economy and Fast**
  (T12). `getModelRunTokenLimits` is the smallest endpoint's, so on Standard one
  tiny provider would leave no room. A limit under the reply itself is ignored.
- **Logs** carry token counts only.

### Costs and your own provider key

Follow [ADR 2026-11-29](docs/adr/2026-11-29-workshop-room-controls.md)'s
addendum of 2026-12-16 (D6a–D6e; #88, lane B of 2.21) when touching what a
call cost, who billed it, or any surface that shows a spent amount:

- **One reader.** `readInferenceUsage` (`providers/OpenRouterInferenceUsage.ts`)
  reads `usage` and the response's `provider` strictly; absent means unknown.
  `upstreamCostUsd` is read **only beside `is_byok: true`**: on a call OpenRouter
  billed itself the response repeats `cost` there. A stream folds its frames
  through `mergeInferenceUsage`. `cacheWriteTtl` is the request's own cache
  mark, kept only beside a reported cache write.
- **The record.** `inferenceCalls` rows gain `byok`, `upstreamCostUsd`,
  `cacheWriteTokens`, `servedProvider` and `cacheWriteTtl`: optional, exact,
  forward-only, no `schemaVersion` bump. `workshop-session-v2-before-byok-cost{,-rolling}.json`
  must keep reading. `billedCostUsd` stays OpenRouter's own charge (its fee, on
  a BYOK call).
- **One summary, one helper, one table of words.** Rows become an
  `InferenceCharges` summary only through `summarizeInferenceCharges`
  (`shared/utils/inferenceCharges.ts`), bounded and additive
  (`addInferenceCharges`), one key per serving provider (at most 4 named,
  then one neutral key that names no provider), each call's counts checked
  before it joins a group; a run's results through `executionCharges`
  (`orchestration/ExecutionCharges.ts`). Every spent amount is shown through
  `describeInferenceCharges` (`shared/utils/inferenceCost.ts`), whose words live
  only in `shared/constants/inferenceCostWords.ts`, and every exact figure
  through `formatUsd`. A pre-run estimate is not a bill and keeps
  `formatApproximateUsd`.
- **Never "$0.00" for a BYOK call.** Its provider part is reported ("$0.04,
  billed to your OpenAI key"), estimated from its tokens at the catalog's rates
  (`catalogInferenceRates`, `OpenRouterModels.getCachedTokenRates`: prompt,
  completion, cache read, cache write by lifetime; output is `completion_tokens`
  as the provider bills it, never plus reasoning), marked "≈ … estimated", or unavailable when a rate,
  count or lifetime is missing. Never a guess, and an unknown part is never
  folded into zero. Only a call with affirmative Standard evidence (served
  Standard, or no served tier after an explicit Standard request) is priced at
  the catalog's rates. Automatic with no tier returned, Economy, Fast, or a
  `:nitro` or `:floor` route is unavailable (`atCatalogRates` in
  `inferenceCharges.ts`).
- **A total only when every part has a figure** (D6d). A mixed turn names each
  payer; OpenRouter's BYOK fee shows when above zero. A call not marked BYOK
  reads exactly as D6 read it, and so does a record with no BYOK call: the
  batch receipt's "$0.0031 reported · 1 unknown", the Draft Edit card's and
  the notifications' OpenRouter figure. Charges' words replace them only
  beside `charges.byok`.
- **Estimates are never stored** (B6). A Workshop turn's words are the host's
  `costView`, derived in `workshopTurnForWebview` and refused by the session
  codec; the window's last request is `lastRequestCost`. A Try again chain
  merges its calls' views in the webview with no rates.
- **A stored scalar cost gains `charges`, never a second meaning** (D6e):
  saved reports, the batch receipt, Lightbox board groups and Draft Edit
  records. A record without it keeps today's words. Each is held by a fixture
  from before the field (`saved-report-v1-before-charges.json`,
  `workshop-session-v2-before-{batch,draft-edit}-charges{,-rolling}.json`,
  `board-v1.json`), and a webview's words (`cost` on a receipt, a Draft Edit
  result, a saved-report row, a Reports tab row or a board row) are derived on
  the host and refused by every codec. A saved report's cost line, in the
  sidebar list, the Reports tab and its sheet, is drawn only by
  `savedReportCostWords` (`utils/savedReportWords.ts`). A Lightbox `sumUsage`
  leaves a cost unknown when a call reported none, never zero.
- **Logs** carry flags and counts (BYOK or not, estimates unavailable), never
  an amount beside a turn id, report or text.

### Workshop tab ownership

Follow [ADR 2026-11-25](docs/adr/2026-11-25-workshop-tabs.md) for a change that reads a room, starts work in it, or writes a checkpoint.

- The extension binds each panel's message handler, reply target, session services and cancellation to its room. Resolve the destination of an editor or Lightbox command before the first asynchronous step. Later focus changes apply to future gestures.
- Capture the initiating room revision for a mutation that awaits a file picker, catalog read or network operation. A session replacement within the same tab can displace an earlier result.
- **An install records the writer profile its prompts hold** (ADR 2026-11-25 D2a). `installRoom` reads the profile before its import's await and, as it binds, calls `adoptInstalledPrompts`, which rebuilds when About you moved meanwhile. A rollback after an install calls `forgetInstalledPrompts`, so the next send rebuilds. An apply during the await rebuilds only the conversations being replaced, so a new path that installs persona prompts outside a run records them the same way.
- **A tab follows its session file on disk** ([ADR 2026-12-09](docs/adr/2026-12-09-workshop-session-file-sync.md); #72). One window watch (`WorkshopSessionFileWatch`, built in `extension.ts`, in `CoreServices`) watches `prose-minion/sessions/*.json` through the `FileWatcher` port, debounced per file name, and tells only the room that follows that exact file: its named session's file, else its rolling slot. Index files, lock and staging paths never reach a room.
  - **A change is a hint.** The room's `syncFollowedSessionFile` reads its file again on the session-operation queue after its own writes drain, and compares what the tab last read or wrote: the rolling revision, or the accepted checkpoint by `hasSameWorkshopCheckpoint`. The tab's own writes are never a change. Removed is a file the tab knew, now gone under the lock or claim; expected absence (a fresh Branch's slot) is no change.
  - **Clean is "every committed revision written to the followed file"** (`followsItsFile`), never `localWorkPending`, which stays set on any autosaved unnamed room. A clean room reloads through the replacement transaction (`promoteNamedSession`, or activation's rule for a slot: a slot's own work its named file lacks is kept as a recovery session first) and rescans no context file, so a reload never writes back the file it read. A run in progress is never interrupted: the change is checked when the run settles. A reply, the Context wizard (`activeRunLabel()`) or a running paid search defers the check; each settles into it. A paid search, running or holding a result not yet sent, holds the reload in the coordinator (`addReloadHold`), on every path that would replace a clean room (watch, load and send checks), so a git pull never costs a paid search. A held check reads `held` and the banner's `waiting` line names Send or Discard, with no choice; a banner's Reload waits too (PR #445 P2-1 and its follow-up).
  - **A dirty tab's work is kept before it is asked** (D5). The check keeps the room in its episode's recovery session (`WorkshopNamedSessionRecoveryCopy.keep`, D6c) and raises `changed`: Reload or Save mine as a copy. A removed file raises `removed`: Save again or Close (D7). The banner is the coordinator's (`sessionFileBanner`), cleared by any room replacement; the handler posts it and the webview shows it only for the room revision it names.
  - **Nothing writes the synced file.** Save mine as a copy goes on as the recovery session; a rolling slot's synced version is first kept whole in a fresh slot (`keepClosedRoom`). Save again publishes at the session's own recorded name under its lock (`recreateNamed`, never `saveNamed`'s slug-and-retry), or the slot expecting absence. Close never writes the gone file back; an unnamed room is kept as an Unsaved Session first.
  - **A choice carries ids only** (`WORKSHOP_SESSION_FILE_SYNC_CHOICE`, behind the gate, answered by request id): `done`, `stale`, `room-changed`, `run-active`, `busy` or `failed`. A stale choice checks again and posts what is on disk now.
  - **A choice acts only on the disk its banner described** (PR #444 P2-2): the banner records the followed file's revision (`evidence`, host-only) and each choice reads it again first. Save again runs under a lock of the session id as well as the name's (`.<id hash>.recreate.lock`, P2-3). Close keeps an unnamed room and then counts every revision written, keeping the slot's last-known revision, so nothing writes the gone file back (P2-4).
  - **A send or guest invite checks the file first** (`sessionFileAllowsRun`, D6); a reload or a banner refuses it and gives the draft back. A change confirmed but not settled (`failed`) refuses it in its own retryable words, claiming no copy was saved; a check that could not run lets it go (PR #444 P2-1). A directed run's press is not checked: it dispatches with nothing awaited after its room check, and its refused save starts a check instead (`addSessionFileSuspectListener`). Never add an await between a directed run's check and its dispatch.
  - **No session check waits on the live write queue** (PR #438 P2-1): the session-operation queue already waits for the writes queued before it, and a write queued after waits for the check.
  - **A new writer of session files** is covered for free: its writes reach the tab that follows the file. A new file beside the sessions must fail both session-name rules, or a tab will read it as its own.
- A rolling checkpoint belongs to a durable room slot. The legacy slot uses `current.json`. The named session id keeps its identity across tabs, renames and restore. A named open reveals the tab that owns it.
- Disk writes to any rolling slot, legacy or UUID, check the expected bytes or absence under a slot-specific on-disk claim. A conflict forks the latest losing edit to a separate named recovery. The registry keeps dirty rooms discoverable when a close fails and retains folderless/multi-root rooms for same-host reopen.
- An Open from inside a tab never destroys a room with work (#74; ADR 2026-11-25 D6). **Work is interaction** (D6d, 2.21): a turn past the start marker, a provider conversation, to-dos, a live guest, an excerpt, a shelved excerpt, a context file the writer added, a staged message attachment or a pending Branch edit (`workshopRoomWork` over `workshopRoomWorkFacts` in the webview, `workshopRoomHoldsWork` on the host; `WorkshopUntouchedRoom.test.ts` holds them together, and holds that `workshopRoomHoldsWork` implies the close and list rule `hasWorkshopRoomWork`). An unsent composer draft is not work.
- **What the host seeds is not work.** The pinned-context room seed adds each file with `seeded: true` (optional, exact, forward-only on a context attachment), and `isWorkshopWriterContextAttachment` (`shared/utils/workshopRoomWork.ts`) is the one predicate every work rule reads. Never infer it from today's pinned list. The mark stays through a re-read and a moved file, and nothing changes it mid-room; only a file the writer adds is unmarked. At a room start, New's top-up marks each carried pinned file it re-reads (`WorkshopContextFileRefreshInput.seeded`, set only by the seed). A checkpoint from before 2.21 has no mark, so its pinned files count until its first New or full reset: the stated limit. An untouched secondary tab therefore reads `empty` at close, and the registry's trim removes its slot and index through `deleteUnsavedRoom(…, 'empty')`; it never lists under Unsaved Sessions.
- The in-tab Open replaces the room only when there is nothing to lose: an empty room, or a named session whose autosave shows Saved. Otherwise it goes to the tab that has the session, or a new one, through `openWorkshopSavedSessionElsewhere`. A new door that opens a saved session from a tab goes through that function. As a safety net, `promoteNamedSession` keeps a displaced room with another identity and anything Unsaved Sessions would list (`hasWorkshopRoomWork`, the close rule, wider than the Open rule; D6d) in a fresh UUID rolling slot (`WorkshopSessionStore.keepClosedRoom`, the claimed rolling write), so it lists under Unsaved Sessions. A failed write stops the Open.
- The Lightbox tray and its Open action follow the selected Workshop owner. Reconcile a lost acknowledgement only through the destination captured before the source reread and its original room generation or delivery receipt.
- The window token counter and last completed request price are global. The reply’s own usage comes through its run completion callback.
- On shutdown, stop every room's producers and await every outstanding flush. Closing or cancelling one room must leave the other rooms running.
- A persona's saved-session link opens through the provider's reveal-or-open (`openRecentSession`), never a second path: the owner tab is shown, a retained room reopened, or a new tab opened. Its landing (`WORKSHOP_LAND_ON_TURN`) goes to the tab that holds the session, after its webview announces itself, and names the session so a tab that moved on drops it (ADR 2026-12-04 D13).

### Workshop Rewind and Branch

Follow [ADR 2026-09-30](docs/adr/2026-09-30-workshop-rewind-and-branch.md) when
touching retained histories or whole-room operations:

- **Marks.** Every settled commit records a retained-history mark. Discarding
  or replacing a conversation prunes its marks. Marks are host-private: the
  webview receives only `turnRewindability` and never re-derives it. A new
  commit path must record a mark after settlement; an architecture guard pins
  the chain.
- **One transform.** `rewindWorkshopSession` is the only code that cuts a room.
  It slices histories only at marks, never parses provider message formats,
  and never lowers an id counter.
- **Operations.** The coordinator's `rewindTo` and `branchFrom` back the
  `WORKSHOP_REWIND_SESSION` and `WORKSHOP_BRANCH_SESSION` routes. Handlers map
  a bubble to its cut and reach the cut vocabulary only through the
  coordinator, never through session collaborators.
- **Room replacement.** New, Open and Rewind share the coordinator's
  room-replacement transaction. A new whole-room operation joins it rather
  than hand-rolling rollback.
- **Branch.** From any room, Branch reserves a fresh tab in the source editor
  group before the first await. It opens the live cut as an unsaved room with
  its own session identity and rolling slot, retaining the model pin and cache
  key. Only an explicit Save creates a named session. A writer cut restores
  its draft or widget in the destination. The source
  keeps its named claim, file, held results and composer. Folderless and
  multi-root branches use the ordinary in-memory tab rules. Rewind's
  **Branch in new tab instead** uses the same operation.
- **A Branch keeps its pending edit until the editor acknowledges it** ([Tabs D8](docs/adr/2026-11-25-workshop-tabs.md#d8-keep-the-edit-with-the-branch-until-the-editor-accepts-it)).
  The registry accepts the cut before creating its panel. The coordinator
  carries `branchEdit` on that slot's rolling checkpoint. Seed Delivery's
  `branch-edit` grant is one attempt. The composer or widget answers once
  its editable state is installed. Hold Send and widget commit until the
  coordinator settles the edit on its queue. A retry keeps the edit id but
  refreshes the grant. Keep the field out of named saves and copies.
- **The composer's restore keeps newer typing.** The message a Rewind or
  Branch gives back to the composer goes ahead of anything the writer has
  typed since, a blank line between; it never replaces it (PR #264 P2-1;
  see **Workshop Selected Text**).

### Workshop Searched Well

Follow [ADR 2026-11-03](docs/adr/2026-11-03-workshop-wayfinding.md) D11
(feature #57, S1–S4) when touching the rail's Searched well, or adding a
search kind a persona can run:

- **Derived host-side from the whole ledger, never stored.**
  `workshopSearchedRows` (`session/WorkshopSearchedRows.ts`, pure) builds the
  snapshot's optional `searched: { rows, omitted }` beside the bookmarks'
  summaries, each row with `inWindow`. No session field, so an older session
  lists its searches (`workshop-session-v2-before-searched-well.json`).
- **Only searches that ran.** A Passage or Category Search counts once a
  reply holds its delivery receipt (D19a's one proof); a cancelled, un-run,
  or held-but-unsent card does not. A session search counts when its card's
  `metadata.outcome` is `searched`. Never `resource.search` or
  `resource.catalog`; measures only by a later decision.
- **Time order, one line.** Ordered by when it ran (the receipt's time, or
  the session-search card's). The host cuts the ask at
  `WORKSHOP_SEARCHED_LIMITS.askCharacters` with "…" and keeps the newest
  `rows`, counting the rest; the full text stays on the card.
- **A session search says where it looked** (`scope`: saved, current,
  all). The card's `sessionCount` is saved sessions only, so a search of
  this conversation names none; a continuation page (`metadata.page` > 1)
  is never a row (PR #397 F1, F3).
- **The webview derives nothing** (`useWorkshopSearched`, empty
  persistence). A row opens on the bookmarks' path (`openHostTurn`): the
  wrapped turn jump in the window, the earlier-turns jump outside it,
  announced as a search (`labels: 'search'`), with the bookmark row's busy
  state and Escape (`loadingTurnId`, `onCancelLoad`).
- **It badges Material** (`useWorkshopRailTabs`' `searchedTurnIds`), and
  only a new room re-baselines it.
- **A new kind** joins `WORKSHOP_SEARCHED_KINDS`, `WorkshopSearchedFound`, the
  projection, the panel's labels and icons, and the help paragraph.
- **Nothing is logged;** a row carries counts, ids and the persona, and its
  ask only to the webview.

### Workshop Earlier Turns

Follow [ADR 2026-11-17](docs/adr/2026-11-17-everyday-conveniences-round-two.md)
D1–D7 and the D6 amendment of 2026-11-18 (round two, item A; PRs #268,
#273, #281) when touching what a long room shows outside the snapshot
window, or how a bookmark reaches a turn there:

- **The window stays the window.** `WORKSHOP_SNAPSHOT_TURN_WINDOW` (200) and
  `inWindow` are unchanged; the hidden-turns notice and "Show earlier
  turns" sit above the first bubble.
- **A page is the turns before a turn.** `WORKSHOP_REQUEST_EARLIER_TURNS`
  names `beforeTurnId` (the oldest turn held, never a position), a
  webview-minted `requestId` and `roomRevision`; the answer echoes all
  three. Refusals are host words (`WORKSHOP_EARLIER_TURNS_REFUSALS`).
- **One projection.** `workshopThreadTurnParts` (`session/WorkshopThreadTurnParts.ts`)
  builds the snapshot window's parts and a page's alike: turns, Rewind
  verdicts, reaction and widget-config summaries. The handler passes each
  turn through `workshopTurnForWebview` with `postSessionState`'s edit-offer
  view. An earlier bubble is a full bubble; the webview merges verdicts and
  derives nothing.
- **Bounds.** `PROMPT_BUDGETS.workshopThread`: `pageTurns` (100) and
  `pageBytes` (1 MiB, each turn as sent), whichever comes first; a page
  always holds at least one turn.
- **A read, room-bound.** `WorkshopEarlierTurnsHandler` (the 24th composed
  route owner) registers directly, never behind the mutation gate, writes
  nothing, waits out queued room replacements, and compares
  `roomRevision` before it reads the ledger.
- **Find in chat.** While a Workshop tab has focus, Ctrl+F (⌘F on macOS)
  opens that tab's find bar. The room-bound read waits for queued
  replacements and searches the entire ledger through the transcript's
  writer and persona message projection. Folded substring matches include
  split replies. Card bodies, attachments and host-only frames are excluded.
  The host returns ordered turn IDs and occurrence counts. Limit the query
  and returned turns through `PROMPT_BUDGETS`.
- Find navigation uses the wrapped jump, including its cancellation and
  bounded earlier-page walk. A farther match opens the read-only reader.
  Query, request, result position and painted marks belong to the view.
  Log only counts and closed outcomes.
- **One contiguous run, never persisted** (`useWorkshopEarlierTurns`, empty
  persistence). It ends directly before the window's first turn.
  - After each session state in the same room, the run is re-read page by
    page from the window back, one request in flight; a newer state
    restarts the walk and drops the earlier walk's answer; a held turn an
    answer covering its place did not return is removed (Q7, open).
  - A new room (New, Open, Rewind, restore) drops every held turn
    and the pending request before anything new is asked.
  - Only the pending answer is taken.
- **A bookmark jump** (D6 amendment; Okey's 3-page cap). A bookmark outside
  the window goes to `loadThrough`, never the preview.
  - A turn the run holds lands at once. Otherwise the hook walks ordinary
    page requests naming `targetTurnId`. The host refuses a target the room
    no longer holds, one not before the turn named, a malformed one, and
    one more than `jumpPages × pageTurns` (`WORKSHOP_JUMP_TURNS`, 300)
    back, before reading a page. The webview stops after
    `PROMPT_BUDGETS.workshopThread.jumpPages` (3) pages, since a
    byte-bounded page can hold fewer turns.
  - One outcome: `landed` scrolls to and focuses the bubble; `refused` opens
    the reader. One announcement, never one per page.
  - **Any other move to a turn cancels it first** (PR #281 P2):
    `jumpToTurn` and `jumpAfterClosing` call `cancelEarlierJump` before they
    scroll; only the jump's own landing uses the unwrapped scroll. A new
    navigation path goes through the wrapped ones. Escape on the row
    (`cancelJump`) stops it; pages already shown stay.
  - A re-read in flight finishes first; a new room abandons the jump with
    nothing settled.
  - A to-do's source, a Read in card and "Show where it was read" still open
    the preview ([follow-up](.todo/features/feature-workshop-jump-to-earlier-turn-everywhere/README.md)).
  - A saved-session link's landing in its destination tab takes the same
    jump as the To-dos screen's reveal (`jumpToTodoSource`): a turn outside
    the window walks the earlier pages; a gone turn scrolls to the end with
    a toast (ADR 2026-12-04 D13).
- **Logs** carry ids, outcomes and counts (turns, bytes), never a label or
  a turn's text.

### Workshop Context Breakdown

Follow [ADR 2026-11-18](docs/adr/2026-11-18-workshop-context-breakdown.md)
when touching what a participant's Context panel says each part of its
context holds, or when adding a frame the host writes into a message:

- **The host measures what it writes.** Each persona run gets one
  `WorkshopContextTallyRecorder` (`services/analysis/WorkshopContextTally.ts`),
  shared by the room handler's frames (`WorkshopTurnFrameTally`), the fresh
  host's envelope (`WorkshopPersonaUserMessage`), the guest join and the
  capability's contract and turn reminder. **A new frame is added to the
  recorder where it is placed**, under a piece in the closed
  `WORKSHOP_CONTEXT_TALLY_PIECES` table; otherwise it counts as Conversation.
  The writer's own words are never tallied. A tool sidecar's run gets none.
- **The engine has a seam, never a branch.** `AgentRunOptions.contextTally`
  is asked once, at the turn's commit (held retention included), and
  `ConversationManager.appendContextTally` stores `{ messageIndex, pieces }`
  beside the manifest: one entry per message, opaque bounded keys.
- **Cuts by the mark's `messageCount`,** in `rewindWorkshopSession` only; marks
  gain no field. `contextTally` on an archive entry is optional and additive
  (no `schemaVersion` bump); a malformed one is dropped on import, never
  degrading the conversation. `__tests__/fixtures/workshop-session-v2-before-context-tally.json`
  must keep reading.
- **The system prompt is measured per section** from
  `workshopPersonaSystemPromptPaths`, in `WorkshopPersonaSystemPrompt.ts`, the
  one assembly. Sections are kept only when they rebuild the prompt exactly,
  and looked up by the held message's digest (`WorkshopSystemPromptMeasures`).
  A tool-use section is listed in `WORKSHOP_TOOL_USE_PROMPT_PATHS`; any other
  is Persona and behavior.
- **Conversation is the rest,** computed in the webview
  (`utils/workshop/contextBreakdownView.ts`), never negative. A history from
  before the tally shows the tallied parts as "not measured", never zero.
- **Display-safe:** parts, host names, counts and tokens only
  (`ContextBreakdown`); no prompt text, path or conversation id.

### Workshop Seed Delivery

Follow [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md) D11
(PR #150 F-03 and F-08) when handing anything from another tab into the
Workshop:

- **Claim before open.** The panel provider offers a seed through the
  panel's own MessageHandler (`WorkshopSeedDelivery`, one per
  `WorkshopSeedKind`); the webview holds it and claims it, and opens or
  stages it only on a grant. A grant is the commit point and cannot be
  revoked: a newer seed waits behind it. The 20-second deadline covers
  unclaimed offers only.
- **Receivers.** Each Workshop mount announces a receiver id once listening
  (`useWorkshopSeedReceiver`), and every claim and answer names it. A seed is
  sent only after an announcement; a new receiver on the same panel settles
  what the old one held as `reset` and resends what it never claimed. Late
  replies from an old receiver are ignored.
- **Acting on a grant.** A follow-up that changes session state (a tile's
  `WORKSHOP_ACCEPT_LIGHTBOX_TILE`, a selection's
  `WORKSHOP_ACCEPT_SELECTED_TEXT`) names its receiver, and the provider
  forwards it only while its own kind's `WorkshopSeedDelivery.isGranted`
  holds for that delivery and receiver (`WorkshopPanelProvider.acceptsSeed`;
  PR #151 F-06).
- **Visibility** is checked at dispatch, not at the grant.
- **A new kind** joins `WorkshopSeedKind`, gets a delivery in the provider's
  `Record`, a receiver hook composing `useWorkshopSeedClaim`, and an entry in
  `dispatchWorkshopSeedClaimResult`'s receivers; one kind's claim result
  never reaches another's receiver.
- **The Lightbox sends ids only.** Its host resolves the item, re-checks its
  quotes and builds the payload; the Workshop checks it again on arrival.
  "Sent" or "staged" waits for the Workshop's own answer, or for its session
  holding the tile when that answer was lost.
- **The editor sends an id only.** Add Selection to Workshop Message
  captures a snapshot at the gesture and offers its id; the Workshop's host
  reads the text by that id on accept. See **Workshop Selected Text**.
- **Attachment kinds.** A staged attachment that is not a file declares its
  frame kind in `shared/constants/workshopThreadArtifactKinds.ts`; the frame
  builder, the session codec and the session's commit check all read that
  registry, and the body is neutralized like any other. A committed artifact
  has one owner, a widget commit or a message attachment, and each owner's
  kind is checked (PR #151 F-05).
- **Attachment identity.** A tile is its board and tile ids. A selection is
  its snapshot id (`selected-text:<snapshotId>`). An image is its stored
  file's digest (`image.asset`; ADR 2026-12-09 D1). Staging,
  Rewind's restage and hydration all ask `WorkshopMessageAttachmentIdentity`
  whether two attachments are one source, so no whole-room operation puts a
  tile or a selection above the composer twice (PR #151 F-01).

### Workshop Selected Text

Follow [ADR 2026-11-14](docs/adr/2026-11-14-everyday-conveniences.md) D9–D17
(PR #264) when touching the Selected Text pill, the "Include selected text"
toggle, or how the editor's selection reaches a message:

- **One pill, two ways in; neither touches the excerpt.** The command Add
  Selection to Workshop Message stages the pill by hand, as a seed. The
  composer's toggle shows the current selection as the same pill, live, and
  attaches it at the send. The room's excerpt never changes.
- **Text never travels webview → host.** `EditorSelectionSnapshots`
  (`application/services/workshop/selection/`) holds the selection under a
  host-minted id.
  - It is built only in `extension.ts`, one per window, and placed in
    `CoreServices`.
  - It keeps the newest 8. The same document, lines and text as the newest
    snapshot return that snapshot, so one selection has one id.
  - The webview gets metadata only (id, display name, lines, word count,
    cut or not, a one-line preview) and sends back only the id.
- **The cache is the window's; the send is bound to its room.** Replacing
  the room empties nothing. A send naming a snapshot also names
  `roomRevision`, and `WorkshopSelectedTextHandler.stageForSend` compares it
  with the live room's inside the send's own mutation, before it looks the
  snapshot up (PR #259).
  - Another room (New, Open or Rewind landed in between), an
    unknown id, or a message already full refuses the **whole** send, and
    the draft goes back to the composer (`postComposerDraftRestored`).
  - The live selection is never sent unseen. Never send the message without
    the selection instead.
  - A snapshot already staged by hand rides the send as it is.
- **A live pill belongs to the room it was drawn in** (D14; PR #264 P2-2).
  - `useWorkshopSelectedText` stores each `WORKSHOP_SELECTED_TEXT_CURRENT`
    with the room revision on screen when it arrived.
  - The send posts **that** revision (`sendSelection`), never the one on
    screen at send time.
  - When `roomRevision` changes, the hook drops the pill and, with the
    toggle on, posts the watch again. The host's answer is the fresh draw,
    stamped with the new room.
  - A selection stamped with another room is never returned as a pill, even
    for the one render before it is dropped.
- **A restored draft never replaces newer typing** (PR #264 P2-1). The
  composer clears on send and stays editable, so the writer may have typed
  by the time the host gives a text back.
  - `WORKSHOP_COMPOSER_DRAFT_RESTORED` is the shared restore: a refused
    send, a rolled-back send, and Rewind's and Branch's composer restore.
    `useWorkshopRoom.handleComposerDraftRestored` seeds it with `keepDraft`.
  - A correlated send (`submissionId`) is answered by
    `WORKSHOP_SEND_ACKNOWLEDGED`, and `accepted: false` re-seeds its draft
    with `keepDraft`, the same rule. A send without an id gets the shared
    restore instead. Every refusal gives the text back, the session gate's
    included (`onBlocked`, before the handler runs; 2.18 tech-debt sweep,
    slice 4).
  - `workshopComposerDraftAfterSeed` (`WorkshopComposer.tsx`): an empty
    composer takes the text exactly; otherwise it goes ahead of what was
    typed since, with a blank line between.
  - A starter chip still replaces the draft (no `keepDraft`).
  - A new way for the host to hand text back goes through this message,
    never a seed that overwrites.
- **Named apart.** The attachment kind, the seed kind and the meta field are
  `selected-text` / `selectedText`. `editor-selection` stays the excerpt's
  source kind only (D13). Never reuse one for the other.
- **The frame's lines come from the turn's attachment reference**
  (`workshopThreadArtifactKinds.ts`: the kind's preamble is a function of
  the attachment's `selectedText`), never from the editor at send time.
- **Session codec.** `selectedText` is an optional key on a pending
  attachment and on a turn's attachment reference, exact inside.
  - No `schemaVersion` bump and no normalization (ADR 2026-07-30).
  - Forward only: an older build's strict reader rejects a session that
    holds the key.
  - `__tests__/fixtures/workshop-session-v2-before-selected-text.json` is
    the authentic session from before the slice; it must keep reading.
- **The watch is held only while the panel watches and is visible.**
  `WORKSHOP_SELECTED_TEXT_WATCH { on }` subscribes; the handler listens to
  the snapshot service only while watching and visible (`setVisible`, from
  the panel's view state), and pushes `WORKSHOP_SELECTED_TEXT_CURRENT` once
  on subscribe and on becoming visible again. The live pill is not session
  state: a selection change never dirties or saves the session.
- **The toggle is a UI preference** (`includeSelectedText` in
  `useWorkshopSelectedText`'s `persistedState`), off by default, per window.
- **Bounds** are `PROMPT_BUDGETS.workshopSelectedText` (`words`,
  `characters`, `previewCharacters`, `snapshots`, `pushIntervalMs`). A
  selection over the bound is cut at capture and the pill says so before
  the send. A whole-file selection is never refused.
- **Export and recall show the label only** ("Selected Text"): never the
  text, the path or the lines (D16). A test pins the projection.
- **Logs** carry the kind, ids and counts (words, cut or not), never the
  text, a path or lines.

### Workshop Image Attachments

Follow [ADR 2026-12-09](docs/adr/2026-12-09-workshop-image-attachments.md)
(#78, lane E of 2.19) when touching an image on a Workshop message, the
image files beside the sessions, or the `image` attachment kind:

- **`image` is an attachment kind** in `workshopThreadArtifactKinds`, read
  from the attachment's `image` key. Its label is the constant `Image`;
  `words` is 0 and `content` is empty: it has no text body and no file
  provenance. **No file name is kept anywhere** (P2).
- **Identity is the asset** (`sameWorkshopMessageAttachmentSource`): the
  same picture staged twice is one pill, and a Rewind never restages it
  beside itself.
- **Bounds are `PROMPT_BUDGETS.workshopImages`.** An image takes one of a
  message's 7 slots, and at most `perMessage` (4) are images; Rewind's
  restage holds both.
- **The meta is a reference, never bytes** (`WorkshopImageAttachmentMeta`:
  asset, format, width, height, bytes, optional `scaledFrom`). It rides a
  pending attachment, a turn's reference and the thread artifact, all read by
  `assertOptionalWorkshopImageMeta` (`WorkshopImageAttachment.ts`): optional,
  exact, forward-only, no `schemaVersion` bump. The codec checks shape, never
  a bound a release may change. An image artifact's meta equals its
  reference's, its `content` is empty, and only an image artifact carries
  one. `workshop-session-v2-before-image-attachments{,-rolling}.json` must
  keep reading.
- **The frame holds a marker, not a body:** `<workshop-image ref="ta-N"/>`,
  written only by `buildWorkshopThreadArtifactFrame`. `workshop-image` is in
  `RESERVED_PERSONA_FRAME`, so no writer, file or model text can write or
  close one. The marker names the artifact, never the file.
  - **A room catch-up embeds as the renderer wrote it** (PR #449 P2-3).
    `buildWorkshopRoomCatchUp` returns a `WorkshopRoomCatchUpFrame` (a
    branded string): every quoted turn neutralized where it was written, every
    artifact frame the host's. The host's and the guest's builders take only
    that type and add no second pass, which would encode the host's own
    marker; a raw string does not compile there.
- **The files** (`WorkshopImageAssetStore`, built once in `extension.ts`, in
  `CoreServices.workshopImageAssets`) live in `prose-minion/sessions/assets/`,
  content-addressed: `<sha256>.<ext>` and `<sha256>.thumb.webp`. Its folder
  comes from `WorkshopSessionStore.imageAssetsFolder()`, so the session store
  stays the only module that builds the sessions folder's path; the asset
  store imports no session module (`boundaries.test.ts`).
  - A write stages privately and requests a rename with `overwrite: false`. A file already
    under the name is verified and reused (`created: false`).
  - **Every read re-proves the reference:** a name built only from a 64-hex
    asset and a format in the table, a regular file (never a link) directly
    in the folder, its size checked before it is read, its bytes hashing to
    its name. Otherwise `missing` or `damaged`, never bytes.
  - **A sent image is never deleted** (P10). Only a pill removed before it
    was ever sent, whose stage created the file and which nothing else in the
    window holds, takes its file with it.
  - **Without exactly one workspace folder there is no folder** (P11).
  - **The folder is the project's own** (PR #449 P3-6): the folder answer
    carries its workspace `root`, and every read, write and removal first
    checks that no symbolic link stands between the root and
    `sessions/assets`.
  - **Asset files are not session files:** no named-session lock, and a
    watcher or listing of sessions passes over `assets/`.
- **The host trusts nothing it is handed** (`shared/utils/workshopImageHeader.ts`,
  pure): leading bytes prove the format; the header's size equals the claim;
  the long edge is within `longEdge` (a GIF aside, held to `gifPixels`
  instead); a thumbnail is WebP within its bounds.
- **Pixels are bounded from the header, before anything decodes**
  (`workshopImagePixelFault`, PR #449 P3-3): `decodePixels` for a picture the
  canvas will decode, `gifPixels` for a GIF, which is sent as given. The
  webview checks a file's and a picked file's bytes, and the pixel port checks
  again before `createImageBitmap`; refused as `too-many-pixels` or
  `gif-too-many-pixels`.
- **The engine has a seam, never a branch** (D7).
  `AgentRunOptions.userContent` (`AgentUserContentResolver`: `parts` and
  `extraTokens`) goes to the client with the round's options; the engine adds
  `extraTokens` to the preflight, the capability read window,
  `estimateConversationInputTokens` and `measureConversationWindow`, and
  names no feature (`boundaries.test.ts`). `OpenRouterUserContentBlocks` is the
  one place a part becomes a block (`image_url` with a `data:` URL); a cache
  mark moves to the message's last text block. **Base64 exists only in the
  outgoing request:** `OpenRouterMessage.content`, the archive and the session
  file stay strings.
- **The Workshop's resolver** (`images/WorkshopImageContentParts.ts`) splits a
  message at each host-written marker and resolves it against the room's own
  images: the ledger's (`readRoomImageArtifacts`) and those staged for this
  send, whose artifacts are recorded only when the run completes. It sends the picture only when the run's
  model sees images and the file reads, else one host line (D8, words in
  `shared/constants/workshopImageWords.ts`): never written into history, and
  a missing file never refuses a later send (P4). One read per picture per run.
- **Every persona run carries it through the admitted choice.**
  `workshopPersonaAdmission` puts `userContent` on the choice every persona
  run spreads (host, guest, tool synthesis, the directed runs);
  `boundaries.test.ts` pins the call sites. A tool sidecar gets none (I8).
- **The model gate** (D9, `images/WorkshopImageSendGate.ts`). The catalog's
  `getCachedSeesImages` (`architecture.input_modalities`) answers true, false
  or unknown, and **unknown means no**. A send carrying an image is refused
  before the first await unless the answer is true, and again before
  dispatch; a message to an analysis tool is refused while it carries one
  (P12); a staged image whose file no longer reads refuses its own send.
  Nothing is consumed. A correlated send's refusal rides
  `WORKSHOP_SEND_ACKNOWLEDGED`'s optional `refusal { code, message }` with no
  error line; an uncorrelated one keeps the error line and the draft restore.
- **The estimate is an estimate:** `ceil(width × height / 750)` per image
  sent, at most `tokensPerImage`, recorded in the tally as `room.images`
  ("Images"). It counts in the Context panel's held-request estimate too.
- **One request carries at most `requestBytes` of images** (P15, measured):
  the newest first, by base64 size, over the room's sent and staged images;
  an older one past it is sent as a host line. A run's set is read once, at
  its first use, so every round agrees. A file whose size is not its
  reference's `bytes` goes as D8's missing line, so the budget counted what
  is sent (PR #449 P3-6).
  - **A send's staged images are the ones it captured** (PR #449 P3-5):
    `stagedRoomImages` from the attachments the send collected, taken in the
    same synchronous stretch, never a live read at dispatch; a pill removed
    meanwhile still goes as its picture.
- **Three ways in, one stage** (D3, slice 3). Attach image… (the `+` menu's
  second item), a paste of image files with no non-empty `text/plain` (P6),
  or a drop anywhere on the composer hand files to `useWorkshopImages`.
  - **The webview checks first:** the size against `intakeBytes` before it
    reads, then the format the leading bytes prove
    (`utils/workshop/workshopImageIntake.ts`), then the room's bounds
    (`shared/utils/workshopImageAdmission.ts`, the host's own rule), so no
    pixel work or bytes go to an image the room cannot take.
  - **The pixel work is the webview's canvas** (D4, P7),
    `utils/workshop/workshopImagePixels.ts`, behind a port tests replace.
    Jest covers the arithmetic; the slice 3 evidence harness runs the real
    canvas in the built bundle.
  - **One `WORKSHOP_STAGE_IMAGE` a gesture,** bytes as typed arrays, with
    the webview's own refusal counts. The host's one `WORKSHOP_IMAGE_RESULT`
    counts both; the words come from `workshopImageIntakeWords`, never the
    answer.
  - **A picked file is read on the host** (`WORKSHOP_PICK_IMAGE`; the
    store's `readPicked`, bounded, its format proved) and its bytes go to the
    asking webview (`WORKSHOP_PREPARE_IMAGE`). A window with no project
    folder, or several, refuses before the picker opens (P11).
- **`WorkshopImageAttachmentHandler`** (the 36th composed route owner)
  registers the picker and thumbnails directly, as reads, and the stage
  behind the mutation gate. It is built only where the window keeps image
  files (`CoreServices.workshopImageAssets`).
  - **The stage verifies everything again** (`checkWorkshopStoredImage`, the
    thumbnail check; a GIF is never scaled), writes, and stages only while
    the room is the one that asked, no reply runs, and the bounds still
    hold, read with nothing awaited before the pill lands. Otherwise the
    image is dropped and a file its stage created goes with it.
  - **It joins the message-attachment reads** (the context handler's
    `trackMessageAttachmentRead`), so a send that arrives during a stage
    waits, and one whose image was not staged is refused whole, draft back.
  - **Thumbnails** (`WORKSHOP_REQUEST_IMAGE_THUMBNAILS`) are named by
    attachment id or by turn and artifact, resolved against this room only,
    answered as `data:image/webp` URLs or `missing`. The webview holds them
    in memory, never in `setState`.
- **A removed pill's file** (P10). `WorkshopImageStagedFiles` (one per
  window, built in `extension.ts`, in `CoreServices`) records each open
  room's holdings and every image sent; the room handler marks a send's
  images sent at dispatch, before any reply.
  - **A created file belongs to the stage that created it** (PR #449 P2-1):
    the stage takes a claim (`noteCreated`), the handler keeps it by pending
    attachment id and room revision, and only that pill's removal presents
    it. A stage that found the file already there takes none.
  - **A claim ends when its pill leaves the room any other way:** a room
    replaced (its revision moved) or closed (`dispose`) keeps its unsent pill
    in a saved session, so its file is no one's to delete.
  - Only a claimed file, never sent and held by no open room, is removed,
    after the context handler's removal (`messageAttachmentRemoved`); a stage
    refused for any reason, slots included, takes its new file with it.
- **The webview is told which models see images** (D9, P1):
  `ModelOption.seesImages` (`ConfigurationHandler`, from
  `OpenRouterModels.seesImagesOf`) badges the model browser's cards, and
  `WorkshopEffectiveModel.seesImages` drives the composer's line before a
  send (Send off but focusable, `aria-disabled`) and the quiet note when the
  conversation holds images its model can't see (`sentImages` on the session
  state). Each is absent when the catalog can't tell, and decides nothing:
  the host's gate does.
- **One line under the pills** (design C9–C12,
  `components/workshop/WorkshopComposerImages.tsx`): an intake refusal or a
  send's `refusal`, its lead bold (`workshopImageLineParts`), with a ×; it
  clears on the next attach, remove or send.
- **The sent bubble and the viewer** (D11, slice 4). `WorkshopTurnImages`
  draws a message's images above its bubble, 96 px thumbnails that open the
  viewer, and they leave the chip row; a thumbnail answered `missing` keeps
  its place as a dashed tile. A message of images alone keeps today's
  "Shared N attachments". The bubble asks for its own thumbnails
  (`ensureThumbnails`), so an earlier page's turns get them; thumbnails are
  keyed by `workshopImageRefKey` (an attachment id, or turn/artifact).
  - **The viewer** (`WorkshopImageViewer`, `useWorkshopImageViewer`) is
    the text sheet's chrome on `WorkshopModalShell`, the image fitted, no
    zoom (P3): Previous and Next and the arrow keys, the facts in its foot,
    **Open in editor tab**, and C24's words for a missing file
    (`workshopImageMissingWords`). A staged pill's thumbnail opens it too.
  - **Its routes are reads** on `WorkshopImageAttachmentHandler`:
    `WORKSHOP_REQUEST_IMAGE` answers one image as a `data:` URL of its own
    type or `missing`, only the pending answer taken;
    `WORKSHOP_OPEN_IMAGE_FILE` opens the stored file through the shell once
    the store's `locate` re-proves it. Its path never reaches a log or the
    webview.
- **Export, recall and the transcript show the label only** (D12): the
  projection writes `Image: PNG, 1200×800` as the attachment's label, which
  the Markdown, JSON and HTML exports and recall render. Find in chat reads
  no image.
- **Help:** `help/workshop.md#images-on-a-message`. The lane adds no command
  or setting, so `help/index.json` gains nothing.
- **A writer's image draws only through lane D's `HostSuppliedImage`,**
  from `writerImageSource` in `hostImageSource.ts` (kind `writer`): a raster
  `data:` URL the host answered with, never SVG, never a remote address.
  `hostSuppliedImages.test.ts` lists the modules that build one.
- **Logs** carry formats, byte sizes, dimensions and outcomes; never a name,
  a path, an asset's hash or pixels.

### Workshop Transcript Export

Follow [ADR 2026-10-05](docs/adr/2026-10-05-workshop-transcript-export.md) when
touching what the thread shows or how it is styled:

- **One projection.** `projectWorkshopTranscript` alone decides what a
  transcript contains; Markdown, JSON, and HTML only render it. A new turn
  shape or bubble element gets an explicit include/omit decision there, with a
  test. Host-private bodies (attachment text, widget payloads, capability
  evidence, context details) never enter it.
- **Full ledger, read-only.** Export reads `readRoomLedger()`, never the
  snapshot window, and never writes session state. It waits out room
  replacement instead of joining the mutation gate.
- **Not the session codec.** The JSON export has its own `formatVersion`;
  session-codec migrations do not apply to it.
- **Mirrored styles.** The HTML export copies thread CSS rules verbatim and a
  test pins them to their sources. Restyling the thread means regenerating the
  mirror; export-only rules live in the page layer.

### Workshop Session Names and Summaries

Follow [ADR 2026-12-04](docs/adr/2026-12-04-workshop-session-summary.md)
and the [helper ADR's amendment of 2026-12-04](docs/adr/2026-11-05-helper-agent.md#amendment-2026-12-04-the-session-draft-task-and-one-workshop-wide-setting)
(#3, #18) when touching a session's default or drafted name:

- **One name rule, built by code.** `workshopSessionName`
  (`shared/utils/workshopSessionName.ts`) joins the excerpt's file name,
  a middle and the room's start date with ` - `: `alice-ch3.md - Jill -
  Nov 4, 2026`. The webview's default, the host's unsaved-room title and
  the drafted name all go through it, so every name reads alike.
  - **The date is the room's start in the room's own zone**
    (`roomStart` on the session state, from the time service), in the fixed
    form `Nov 4, 2026`, never the system locale. An unknown zone reads as
    UTC, never the reader's own.
  - **No placeholder part.** `workshopSessionExcerptName` names the
    excerpt's file only in excerpt scope with a source file; an open
    conversation or pasted excerpt is `Jill - Nov 4, 2026`.
- **The summary is `description`, on the envelope beside `title`** (D1).
  `summary` is already the file's metadata block and the row type. It holds
  `topics` (text within `PROMPT_BUDGETS.workshopSessionDescription`,
  author, turn count, time), optional and exact, forward-only, with no
  `schemaVersion` bump; `workshop-session-v2-before-description*.json`
  must keep reading. The coordinator holds it in `LiveSessionIdentity`:
  Rewind keeps it, New and Branch drop it, a rollback restores it.
- **The host decides provenance** (D2). A save or a row's edit sends text
  only: the text held keeps its author, other text is the writer's, empty
  clears. A machine writes only an empty or machine-written field
  (`workshopDescriptionAfterMachineDraft`), the helper and compaction alike.
- **Changes performed are derived, never stored** (D3).
  `workshopSessionChanges` (`shared/utils/`) counts the records; its lines
  are the sheet's, the editor's and the row's words. No model words them.
- **The index carries both as optional keys,** rebuilt by the next write,
  never migrated (D4). A row from an older index keeps its preview.
- **A row's edit is `WORKSHOP_SET_SESSION_DESCRIPTION`,** a session
  mutation answered as action `describe` (D5). The open room's own named
  session updates its live identity, so the next autosave keeps the edit;
  any other goes through `describeNamed`, under the named-session lock.
- **The browser's search reads the topics;** a row found by them alone
  carries `matchedIn: 'summary'`. The shared row's `extra` and `utilities`
  slots draw the summary and its editor; `SavedItemsMenu.Recent`'s
  optional `hint` is the only shared change, and without it the markup is
  as it was.
- **Recall reads the topics as a finding aid** (D6): a `Summary:` line in
  `transcript.catalog`, a session-label hit in `transcript.search`, and
  `<match>`. Never the author, and never in the room's own frames.
- **The helper drafts; code names** (D7; helper ADR amendment D7).
  `WorkshopSessionDraftHandler` (the 29th composed route owner, direct,
  never behind the gate) answers `WORKSHOP_SESSION_DRAFT_REQUEST` by request
  id. The webview sends ids only (`roomRevision`, or a saved row's
  `sessionId`); the host samples the ledger through the transcript
  projection (`sessionDraft/WorkshopSessionDraftInput`), calls the
  `session-draft` task, and builds the name with `workshopSessionName`.
  - **What a drafted name says is never judged.** Its word count and any
    date are the prompt's asks, not gates. A name that can't be used
    (missing, empty, over its bound, more than one line) is left out alone:
    the topics still land and the default name stays.
  - `workshopSessionDraftStatus` checks for a public writer message or
    direct Tools run and a public persona reply, synthesis or tool report.
    The live description carries this result from the full ledger. A refusal
    explains what is missing and keeps **Suggest a draft** available. Prefer
    a synthesis to a report label. Keep report bodies, private instrument
    turns and capability evidence out of the sample.
  - **On opening** (`trigger: 'open'`) only an unnamed room with an
    exchange drafts, and only while `proseMinion.workshop.helperDrafts` is
    on; a press (Draft again, Suggest a draft, Try again) is its own
    consent. One draft serves the room as it stands (revision and ledger
    length), so Export after Save makes no second call. A draft with no
    name is not reused, so the next opening asks again.
  - **The open room keeps the topics** through the coordinator's
    `acceptMachineTopics` (the machine rule); a saved row's draft is only
    offered (`offerSavedTopics`), so a save of exactly that text keeps the
    helper's provenance. A refused room, a cancel or disposal lands nothing.
  - **The sheets hold their own state** (`utils/workshop/workshopSessionDraftSheet`,
    pure; `controllers/useWorkshopSessionSheetDraft`). A draft lands in an
    untouched name field (touched: any key but Tab, Enter or Escape, a
    paste, a cut, a pointer press) and in an empty or machine-written topics
    box; beside the writer's text it is offered, never written over.
    `useWorkshopSessionDraft` is the transport: one request at a time, only
    the pending answer, tagged with its owner (`save`, `export`,
    `row:<id>`); it persists nothing.
  - **The open room's summary view** rides the session state
    (`description`: topics and changes from the full ledger), never the
    snapshot.

### Workshop Session Recall

Follow [ADR 2026-10-05](docs/adr/2026-10-05-workshop-session-transcript-recall.md)
when touching the `transcript.*` family or what a persona may read from saved
sessions:

- **One projection.** Recall shows a saved turn only through
  `projectWorkshopTranscriptTurn`, the same rule export uses. It never defines
  its own idea of what a persona may see, and never reads `preview`, context
  bodies, attachment text, widget payloads, or conversation archives.
- **Read-only ports.** `recall/` reaches session files only through the
  service's ports (`availability()`, `list()` without a query, `readNamed()`)
  and the coordinator's `recallScope()`. It imports the store and coordinator
  as types only, never the room-frame renderers, and never writes or flushes.
- **Exhaustive families.** A new operation joins
  `WORKSHOP_CAPABILITY_OPERATIONS`; the compiler then requires a case in
  `workshopCapabilityFamily()` and every family switch. A switch that can
  return `undefined` carries an explicit `never` default.
- **One saved-session window.** Search, open to-dos and the catalog admit
  the newest matching sessions through `PROMPT_BUDGETS.workshopTranscriptRecall.sessionWindow`
  (200). The to-do call's optional `recent` runs from 1 to that limit.
  `bookmarkSessions` keeps its own bound. To-do reads stay within
  `readSourceBytes` and report the actual number of sessions scanned if
  they stop short. To-do pages resume after the last covered save time and
  session id. Keep the original walk start and recent boundary. An unfinished
  session resumes at its matching-item offset, or restarts with a disclosure
  if re-saved. Repeat the filters in the host-written continuation and fit it
  whole. The catalog fits complete newest-first rows to half the
  available input tokens, including the omission notice in the estimate.
  With no window estimate, the session count still bounds the list.
  Count known matching sessions omitted by either limit and report a
  truncated source listing separately.
- **Search and the catalog page too** (ADR 2026-10-05, amendment
  2026-12-09; #55). One walk and one cursor for all three reads:
  `WorkshopRecallSessionCursor` (`walkRecallSessions`, the keyset token,
  the next call). A page is the next run of sessions after the cursor, to
  the window or the byte budget, so a page that stopped at the budget
  never skips to the next window.
  - **Search** opens a page with the loader's `prefix` read, so what it
    covered is a run its cursor can resume after. Hits stay ranked within
    the page; lineage de-duplication is the page's.
  - **The catalog's** operation fits rows to the room, then writes the
    cursor after the last row that fit (`walk.keys`).
  - **One next call at a time.** `<cursor>` goes with saved-only search;
    `current` and `all` refuse it (`conflicting-scope`). An `all` search's
    last room page hands older saved sessions to the saved-only call
    (`olderSaved`).
  - **Signed with the operation** (`WorkshopRecallPagedCursors`): a search
    or catalog cursor elsewhere, or beside an edited filter, is
    `invalid-continuation`. To-dos' tokens are unchanged.
  - **The checksum is unkeyed** (#418 P3-1): it catches edits and copy
    mistakes, not forgery. A forged cursor reads nothing a fresh call
    couldn't; don't treat it as a secret.
  - **A continued page names the open room it leaves out**
    (`openRoomLeftOutOfWalk`, #418 P3-3): when the room is a saved session
    the walk would still have covered, or the one a to-do cursor still owes
    items from, the page says it is never listed.
  - **A page's numbers count the listing it reads** (PR #443 review P3-2): a
    session saved or deleted between pages can shift them; the cursor still
    skips and repeats nothing, and the grammar says so.
  - **A catalog page that fits no row is refused** and writes no cursor.
- **Session indexes name their source** (ADR 2026-10-05, amendment
  2026-12-09; the legacy-overflow backfill). A `<name>.summary.json` records
  `source: { bytes, sha256 }` of the session file it was built from: saves
  write it from the bytes they committed, the backfill from the bytes it read.
  - **Five states.** Missing, unreadable and stale read as no index;
    unverified (no `source`, an older build's) is trusted as before; fresh
    is trusted. The store's `readSearchIndex` refuses one whose length
    differs, so every reader gets that check; only the backfill checks the
    digest (PR #443 review P3-4).
  - **An index never alone makes "missing".** An exact read of a known id
    decodes the files an unverified index ruled out before it answers
    missing. Existence probes (`ignoreUnreadable`: a fresh id, a room's
    classification) keep the index's word.
  - **The residue is a same-length replacement:** the size check can't see
    it. It's caught by any reader that decodes the file, by the backfill's
    once-per-window verification pass (it hashes files that look fresh by
    size; it runs only when a listing asks, so an all-fresh folder is never
    verified), and by the negative-verdict rule. Until then a same-length
    swap that also changes the id can hide a duplicate: the stated limit.
- **The backfill writes indexes only, and takes no lock**
  (`WorkshopSessionIndexBackfill`, `infrastructure/storage/`; built once per
  window in `extension.ts`, drained by `shutDownExtension`). Recall never
  reaches it.
  - **No `WorkshopNamedSessionLock`:** a named autosave never meets it, so
    it never takes the recovery-copy fork. Freshness comes from `source` and
    a re-stat before each write. Never add a lock to it.
  - **Asked by listings** that meet a missing, unreadable, stale or
    unverified index (`noteIndexNeeded`), debounced; one run at a time,
    `filesPerRun` and `bytesPerRun` a run, newest file name first, then
    upgrades, then verification.
  - **Every case ends:** an unindexable session file is terminal for its
    revision (name, size, mtime) and counted in `status()`, which the to-do
    corpus reads to label coverage. So is one whose read, stat or index
    write throws; a thrown write also ends the run, and a run never rejects
    (PR #443 review P2-1). `status().pending` is what the last run left,
    never an ask, so "couldn't be read to index" can show (P2-2).
  - **The to-do corpus decodes nothing past the 500-file listing.** An
    unindexed file there is `unindexedBeyondListing`, and the page says a
    copy among them can't be detected yet. Writes never relied on recall's
    listing.
  - **Lane B's watcher ignores it** (ADR 2026-12-09 session file sync D9):
    `*.summary.json` fails `isNamedSessionFileName`, so no index write
    reloads a tab.
- **The engine's window seam.** `AgentCapability.fulfill(request, window?)`
  is the one change outside the Workshop: the engine measures the free
  context window with the preflight's estimator. Recall and `resource.read`
  each fit a read to half of it, through `reads/WorkshopReadWindowFit`
  (ADR 2026-11-14 D1, D2). Other capabilities ignore the window. With no
  window (an unknown context length), a turn's reads share one read's worth,
  each family its own.
- **Hints decode as written.** Every continuation and hint a renderer emits
  must decode, exactly as written, through the codec, alone and followed
  together. The grammar prompt teaches each form, and a sync test pins its
  numbers to `PROMPT_BUDGETS` and its forms to the renderers' output.
- **Boundary lists.** A new `recall/` module joins `WORKSHOP_RECALL_MODULES`
  and the capability boundary in `boundaries.test.ts`, and stays under 500
  lines. No handler constructs the recall service; one instance owns the cache.
  - The fit and the fair shares live in `reads/` (`WORKSHOP_READS_MODULES`),
    not `recall/`. Recall may import `reads/`; `reads/` imports nothing of
    recall. See **Workshop File Reads**.
- **Search the open room.** Search defaults to saved sessions. `current`
  reads only the open conversation. `all` puts its hits before the bounded
  saved results. Current-only calls refuse saved filters. Current and all
  scopes page by the shared capability paging rule. Return only text the
  asking participant can see, using Find in chat’s projection and the
  full ledger. The types-only search port is implemented outside recall
  and built in `extension.ts`. Every result with a live hit receives
  `WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD`.
- **Go to message.** A reply may cite one `current@{liveSessionId}/{turnId}`
  copied from a search result delivered to that participant. The one-pass
  reply-control extractor strips the trailer. Settlement checks the room,
  result provenance, target and audience before the turn commits. The
  resulting optional exact reference supports the chip after reload. A
  fresh reply may scroll once if the writer has stayed in place since
  sending. Opening a saved room or receiving an earlier page cannot replay
  it. Both results and chips use the wrapped turn jump.
- **A saved session's link** ([ADR 2026-12-04](docs/adr/2026-12-04-workshop-trailer-repair.md)
  D12, D13; #70). The same trailer takes `{sessionId}/{turnId}` or
  `{sessionId}` (`parseWorkshopSavedTurnRef`), copied from a recall result.
  - Recall prints `message {sessionId}/{turnId}` on saved hit rows and
    saved bookmarks, whole and only when it reads back
    (`workshopRecallMessageRefPart`); the prompt teaches both kinds and its
    sync test decodes every taught form.
  - Kept only when a recall result delivered it to that participant
    (`recall/WorkshopDeliveredSavedRefs`: search `savedHits`, the catalog's
    `sessionIds`, bookmark rows and reads, reaction rows' saved refs, read
    and to-do sessions), in turn
    and from the ledger. Only a delivered ref is read, through recall's exact
    `savedSession` (busy and recovery-required told apart), before the reply
    commits; settlement records `goToSavedSession` (ids only, optional and
    exact) and the go-to side's `saved` mark, or one closed reason
    (`ambiguous-session` is the new one).
  - The writer opens it: `WORKSHOP_OPEN_SAVED_SESSION` (ids only) to
    `WorkshopSavedSessionOpenHandler`, a direct read. In order: this room
    (`this-room`, the wrapped jump); a tab that holds the session, with no
    read first (O3); otherwise the read, so a gone, busy, mid-save or
    shared-id session opens no tab; then the panel's
    `openSavedWorkshopSession` port (the provider's reveal-or-open). The
    destination tab holds its landing until its webview listens
    (`WorkshopTurnLandingHold`); the webview acts only while the room on
    screen is that session (`useWorkshopSavedSessionOpen`).
- **Bookmarks and the open room** ([ADR 2026-11-05](docs/adr/2026-11-05-workshop-bookmark-recall.md)).
  `transcript.bookmarks` reads open-room bookmarks through
  `WorkshopLiveRoomBookmarks`, a types-only port
  in `recall/`, implemented by `WorkshopLiveRoomBookmarkReader` over the full
  ledger and built only in `extension.ts`. Recall never imports the session
  service or the reader. The port returns only bookmarks on turns the reader
  could see (`isWorkshopTurnVisibleToParticipant`, the room's own rule).
  Nothing about bookmarks enters a frame, catch-up or per-turn prompt of its
  own accord; a requested result is ordinary evidence, and one holding an
  open-room row the room could not see is stamped
  `WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD`, which the audience policy reads
  and never publishes. Refs name their source (`{sessionId}/{bookmarkId}`,
  `current@{liveSessionId}/{bookmarkId}`); a replaced room's ref is
  `stale-bookmark-ref`, never retargeted. A read's `bookmarked: "…"` mark is
  the read window's, never the shared projection's.
- **The Bookmarks screen** ([ADR 2026-11-05](docs/adr/2026-11-05-workshop-bookmark-recall.md) D8)
  reads only through the recall service's writer-facing seams
  (`bookmarkPage`, `liveRoomBookmarks`, `savedTurn`), which
  `WorkshopBookmarkBrowserHandler` reaches through `CoreServices`; no
  handler constructs the service. Saved sessions come a page at a time
  through the store's read-only `listPage` (uncapped by the browser's 200,
  bounded by `WORKSHOP_BOOKMARK_BROWSER_LIMITS`), never
  `WORKSHOP_LIST_SESSIONS`. The live port's `readWriterBookmarks` (every
  bookmark, for the writer) serves only the screen; a persona reads the
  open room only through `readLiveRoomBookmarks`.
- **Reactions** ([ADR 2026-12-04](docs/adr/2026-12-04-workshop-saved-item-screens.md) D11, D12).
  `transcript.reactions` lists reacted messages, one per message or part, from
  the open room (first) and the newest `reactionSessions` saved sessions.
  - Rows are `workshopRecallReactedMessages` (`recall/WorkshopRecallReactions`):
    reaction ids from the store and reactors by kind and persona id, never a
    glyph. Saved documents carry them (`WorkshopRecallDocument.reactions`).
  - The open room comes only through the types-only port
    `WorkshopLiveRoomReactions`, implemented by `WorkshopLiveRoomReactionReader`
    over the full ledger and built only in `extension.ts`; it returns only
    turns the reader could see.
  - `<reaction>` (ids or names, distinct, at most `reactionFilters`) and
    `<by>` act on one reaction together.
  - **A list continues from a position, never a page** (`<start>`, PR #411
    review). It shows at most `reactionRows` from there, fewer when the
    window is tight. The next call starts at the first message it left out,
    so a cut list skips and repeats nothing. A list whose first message
    does not fit is refused in words, never answered with a call to the
    same position. It decodes as written (`transcriptRecallPromptSync.test.ts`).
  - Publishable like bookmark lists. A result is stamped
    `open-room-private-turn` when any matching message, shown or not, is an
    open-room turn the room could not see, since the total and positions
    count it. Its card kind `transcript_reactions` is forward-only.
  - The codec is its own module (`recall/WorkshopTranscriptReactionsXmlCodec`);
    the recall codec only routes to it.
- **Open tabs** ([ADR 2026-10-05](docs/adr/2026-10-05-workshop-session-transcript-recall.md), amendment 2026-12-29 T1–T8; #90).
  `transcript.tabs` lists this window's Workshop tabs; `transcript.read` takes a tab's id (`tab@{session id}`) in `<session>`, beside saved ids.
  - **From the room, never its file.** `WorkshopOpenTabs` (`openTabs/`, built once in `extension.ts` over the panel provider's `openTabs()`) reads another room's ledger through recall's types-only port `WorkshopRecallOpenTabs`, one view a room (`forRoom`). The port returns copies and has no method that changes a room; recall never imports the implementation.
  - **The saved projection, unchanged:** the same entries, private marks and header rules as a saved session. A tab's document is built from `workshopRecallEntries`.
  - **An id lives as long as the conversation in its tab.** It resolves by the session the tab holds, or by the room and open-room instance it was given out for, which Save (a new session id) and Rewind keep. New, Open and a close end it. No match, or two, is `not-open`, in words; never another tab.
  - **The list is private** (`transcript.tabs` is not publishable); a tab read is shared as a saved read is.
  - **`<last>`** reads the last N messages of every session named, events among them uncounted, and goes beside no turn selection. Continuations use `<turns>`.
  - **What is not listed is said:** tabs still opening, and `notLoaded`, the restored tabs VS Code has not handed over.
  - **A room whose workspace changed** neither asks nor is read; no single folder is no bar.
  - **Links.** A tab read prints each message's ref, `message tab@…/{turn id}`, and records the turn ids. A delivered ref is kept only while the tab is open and shows the message (`openTabLink`, in the reply's commit): a saved tab's as `goToSavedSession`, an unsaved one's as `goToOpenTab` (ids only, optional and exact). The press is `WORKSHOP_OPEN_SAVED_SESSION`'s; the host shows the tab that still answers to it (`openTabDestination`, `revealWorkshopRoom(roomId, turnId)`), else `tab-closed`.
  - **Logs** carry ids and counts, never a tab's name.
- **Memories from bookmarks** ([ADR 2026-11-05](docs/adr/2026-11-05-workshop-bookmark-recall.md) D9, D10).
  - **A saved session's turn** is saved by `WorkshopSavedTurnMemoryHandler` (`WORKSHOP_SAVE_SAVED_TURN_TO_MEMORY`). It checks the turn only through recall's `savedTurn`, refuses `ambiguous-session`, and writes only through `WorkshopProjectMemoryHandler.saveWriterMemory`, Project Memory's own write path.
  - **A live turn outside the window** saves through `WORKSHOP_SAVE_TURN_TO_MEMORY` with `roomRevision`.
  - **A proposal's `<cites-turn>`** is checked at save by `workshopProposalProvenance`. It keeps an id only when the open room's ledger holds the turn and the proposer could see it (`isWorkshopTurnVisibleToParticipant`), and drops anything else by id. Kept turns join `sourceTurns` within 32, and `sourceSession` stays the live room.
  - **Saved-session citations are refused** until memories have multi-session sources.

### Workshop File Reads

Follow [ADR 2026-11-14](docs/adr/2026-11-14-everyday-conveniences.md) D1–D8
(PR #263) when touching `resource.read`, how a read is fitted, or what its
card records:

- **One fitting module.** `reads/WorkshopReadWindowFit` (the largest read
  whose evidence costs at most half the room left) and
  `reads/WorkshopReadShares` (fair shares, water-filling) serve recall and
  file reads alike.
  - `reads/` imports only what `WORKSHOP_READS_ALLOWED_IMPORTS` lists
    (`boundaries.test.ts`). A new dependency is added there on purpose.
  - It imports nothing of recall, memory, session, store or renderer
    modules.
- **The bounds** are `PROMPT_BUDGETS.workshopResource`:
  - `readBytes`: a read of one file, with its `readDefaultLines` window;
  - `readPaths`: files one read names;
  - `readBytesMulti`: a read naming two or more, shared fairly;
  - `readMinimumBytes`: the least a file is given.
- **Window known:** no per-turn byte total. The fit and the call ceiling
  are the bounds.
- **Window unknown:** the turn's file reads together share one
  `readBytesMulti`, and a limited or refused read says why.
- **The minimum.** A read whose limit holds less than `readMinimumBytes`
  for each readable file (or the whole of a smaller one) is refused, with
  the room it had. It is never cut below the minimum.
- **A line is never cut.** A line longer than its file's share is that
  file's own outcome, `line-too-long`: no text, no manifest row, no line
  range and no fingerprint for that file (D2a, PR #259 F-01).
- **Every hint makes progress.** A continuation names a later `startLine`,
  or the same `startLine` with fewer files. It never repeats its own
  request (`WorkshopResourceReadLongLines.test.ts` follows every hint to
  the end).
- **Hints decode as written.** Each continuation is a complete one-path
  call on one line, and `resourceReadPromptSync.test.ts` decodes every
  taught form and every hint through the codec.
- **The grammar** (`WorkshopResourceXmlCodec`):
  - `<path>` repeats, 1 to `readPaths`; `<group>` is required once;
  - a `<path>` in another group carries its own `group` attribute;
  - `startLine` / `endLine` only beside exactly one `<path>`
    (`ambiguous-lines`);
  - duplicates are refused (`duplicate-path`), by group and case-folded
    path. This is deliberately stricter than `resolveConfiguredResource`,
    which prefers an exact match: a case-distinct configured pair is read
    in two calls.
- **Numbered reads** (ADR 2026-11-14, #77). Only `resource.read` takes
  `<lineNumbers>on</lineNumbers>` or `true` (case insensitive). Only this
  field accepts a native boolean. Include padded real file numbers and
  tabs in window need, shares, minimum, whole-line packing, fit, solo
  retries and admitted turn bytes. Recompute width per file at the last
  delivered line. Keep the flag on every hint. Keep fingerprints, manifest
  rows, Read in and exact quotes free of prefixes. Pin the instruction
  and continuations in `resourceReadPromptSync.test.ts`.
- **One call, one card, a row per file.** A read is one call against the
  turn's ceiling and one capability card whose metadata lists each file.
  - Manifest rows come from `WorkshopResourceCapability.deliveredSources`,
    one per file that delivered a line, each with its own line range and
    fingerprint.
  - A fingerprint never enters the card's metadata.
- **A file's share inside a multi-file read is not capped at the one-file
  `readBytes`** (D5 as written; confirmed in PR #263's review).
  - A line a one-path read can never deliver can land beside a small file.
  - The window fit still bounds the whole read.
  - `WorkshopResourceReadMultiFileShareNotCappedAtReadBytes.test.ts` holds
    the choice. Change it only with the ADR.
- **The instruction is code,** not a prompt file:
  `WorkshopResourceInstruction.ts`, with every number from
  `PROMPT_BUDGETS`. It is entered once and frozen for a conversation, so an
  older conversation keeps one path a call, which stays valid.
- **The family's module list is closed.** `boundaries.test.ts` names every
  `WorkshopResource*.ts` module; a new one joins the list and the
  capability boundary, imports nothing of recall or memory, and stays under
  500 lines.
- **`resource.catalog` is the group inventory** (ADR 2026-11-20 S46,
  `WorkshopResourceCatalog`). It lists from the authoritative listing a
  passage search reads (`listGroupFiles`), never the browse catalog, which
  keeps a file in its first group only: a named group's files in natural
  order, or each group in turn with a file under every group it is in.
  Search, read and the instruction's group counts stay on the browse
  catalog.
  - **Paged by the shared rule** (`workshopCapabilityPage`,
    `workshopCapabilityPageOf`), `catalogItems` a page; the next page's
    whole call is written exactly when a later page exists, and every
    continuation decodes as written (`resourceCatalogPromptSync.test.ts`).
  - **`<match>`, only beside `<group>`** (`match-needs-group`), repeats and
    joins, read by `ContextGroupNarrowing` (`unsafe-match`,
    `too-many-patterns`): it lists exactly the files that narrowed search
    reads, with each pattern's count. A continuation writes the patterns
    in one `<match>`; `matchCharacters` holds the longest list the rule
    allows, so it always decodes.
  - A listing or walk that did not complete is a failed result, never a
    shorter catalog. A page past the end, an empty listing's too, is
    answered in words.
  - A file's workspace folder is named whenever several folders are open
    (the resolver's `openWorkspaceFolders`, the workspace's own names),
    whatever the page found.
- **A pair resolves to the file the inventory lists for it** (S50, as
  amended after PR #298). Every reader of `{ group, path }`
  (`resource.read`, `history.*`, the Read in reader) resolves through
  `resolveConfiguredResource` (`application/services/ConfiguredResourceLookup.ts`):
  1. **the group's authoritative listing first:** the one exact path, else
     the one case-folded match; several exact matches (two workspace
     folders) or several case-folded ones are `ambiguous`, never the first;
  2. **then that file's browse entry by host identity,** which loads as
     before; no such entry (the browse listing merged or dropped it) is
     `ambiguous`, never another file.

  **A listing that cannot be read is `unverified`** (re-review of PR #298):
  the pair is refused, with no text and no browse lookup, because the
  browse listing alone can name a different file. Each reader says it in
  its own words: `resource.read`'s `unverified` file outcome (failed, "Try
  again."), history's `file-list-unreadable`, the Read in reader's
  `unverified` refusal. A path in no configured group is in no listing. A
  new reader of a pair resolves through it and handles `unverified`.
  - **The listing port is required everywhere**
    (`ConfiguredResourceGroupFiles`): every reader and the intake service's
    `configuredGroupFiles` take one, with no default, so a host that
    forgets it fails to compile. `extension.ts` passes the resolver to
    every construction; tests pass `__tests__/mocks/configuredGroupFiles`'
    listings or the real resolver.
  - A read lists each group it names once (`configuredGroupFilesOnce`).
  - A result names the file by its browse entry, so a card records the
    group the browse listing keeps it in.
- **One file is read once per read** (S53). A later pair resolving to a
  file an earlier pair named is its own `same-file` outcome, decided before
  anything of it loads: no text, no manifest row, no line range, no
  fingerprint, no share, so no continuation names it.
  - Stated limits (S52): the instruction's per-group counts and a
    group-scoped `resource.search` still read the browse listing, so a file
    in two groups counts once there.
- **Live project search** (ADR 2026-11-14, #84). Each `resource.search`
  page scans the current browse catalog in order, one name hit before
  each file's matching lines. Keep only the requested page's snippets.
  Report lower bounds with reasons for skipped or cut input. Only
  `workshopCapabilityPageOf`'s next page gets a complete escaped call.
  Log page, counts and outcomes, use counts-only provider diagnostics,
  and direct occurrence counts to `measure.search`. Keep the XML and
  native fields and `resourceReadPromptSync.test.ts` together.
- **Logs.** Create one fresh counts-only provider per read or availability
  check. Keep paths out of logs, including single-file requests. A catalog logs its
  group, page and pattern and file counts, never a pattern.

### Workshop Composer `@` Mentions

Follow Everyday Conveniences round two, item G
([the feature note](.todo/features/feature-workshop-composer-at-mentions/README.md),
decisions A1 and A2) when touching what typing `@` in the composer does:

- **No route of its own.** Opening the list posts
  `WORKSHOP_REQUEST_CONTEXT_CATALOG`; a pick posts
  `WORKSHOP_ATTACH_MESSAGE_RESOURCES` with the file's catalog key; Browse
  project… opens the shared picker in its message mode. The shared picker
  and its parity tests are untouched.
- **The pill is the truth (A1).** The token a pick writes is prose in a
  plain textarea. Nothing reads a token back out of a draft: deleting one
  leaves its pill, and removing a pill leaves the text. A file already
  staged takes its token and stages nothing (compared by catalog key).
- **A file token's first word holds a `.` or a `/` (A2),** so it can never
  read as a persona token (`@Jill`, later). `workshopMentionTokens` is the
  one place a token is made: the shortest run of the path's last segments
  that is unique in the catalog and keeps the rule. A test holds every token
  the list can insert to it.
- **Sectioned.** The list renders sections (`Files` today) so People can
  join without a redesign. Do not add People here.
- **Where the rules live.**
  - Pure rules: `utils/workshop/workshopComposerMentions.ts` (trigger
    detection, folded matching through `foldedTextSearch`, tokens, the
    draft after a pick). No pattern is built from what the writer typed.
  - State: the controller `useWorkshopComposerMentions`. It posts nothing.
  - The list: `components/workshop/WorkshopComposerMentionList`, a listbox
    the textarea controls (`aria-controls`, `aria-activedescendant`); it
    never takes focus.
- **Keys.** Shift+Enter and Alt/Option+Enter insert a newline, including
  while the list is open. The composer hint above the controls names the
  platform shortcut and describes the textarea. While an option is active,
  plain Enter and Tab pick it. With no
  match nothing is active, so Enter sends as it always has. Escape closes
  the list for that `@` and keeps the draft. Nothing acts during IME
  composition, the send included.
- **A send waits for a pick's file, on the host** (PR #271 F-01). A pick
  only posts the attach request, and Enter is a send key again at once.
  The composer holds nothing back: ordered sends are not ordered
  completions, so the host orders them.
  - `WorkshopMessageAttachmentReads` tracks every read that will stage a
    message attachment (`@`, the project picker, the system picker),
    before anything awaits.
  - `WORKSHOP_SEND_MESSAGE` waits for the reads in flight when it arrives
    (`pickedAttachmentsStaged`), before it stages or collects anything, at
    most `WORKSHOP_MESSAGE_ATTACHMENT_READ_WAIT_MS`.
  - A file that was not staged, a read past the wait, or a room replaced
    meanwhile refuses the **whole** send and gives the draft back
    (`postComposerDraftRestored`). A message never goes without a file the
    writer picked unless the writer sends again. A file already staged is
    no refusal.
  - A read stages only into the room it began in (`roomRevision`, checked
    after each read); otherwise the file is dropped, and the log names no file.
  - A new way to stage a message attachment after an await tracks its read
    there.
- **Nothing is persisted, and nothing of the `@` list is logged.**

### Workshop Memory Index and Suggestion Level

- `WorkshopApp` owns the Memory settings action in the Project memories header.
  From Sessions, it opens Conversation settings on the Memory tab and focuses
  that tab. From settings, close only the memory manager so the open drafts
  and the opener’s focus survive.

Follow [ADR 2026-11-17](docs/adr/2026-11-17-everyday-conveniences-round-two.md)
D8–D12 (round two, items B and C) when touching the `<project-memory>`
frame, `memory.catalog`, or how readily personas suggest notes:

- **One proposals file per level** (item B). `proseMinion.workshop.memory.suggestions`
  is `WORKSHOP_MEMORY_SUGGESTION_LEVELS` (`sparingly`, default; `readily`;
  `aggressively`; `shared/constants/workshopMemorySuggestions.ts`).
  - `workshop-personas/project-memory-proposals.md` **is Sparingly and is
    never edited**; `memory-suggestions/readily.md` and `aggressively.md`
    differ from it in the one brake paragraph only. Never split a level
    into paragraph files: the loader joins files with a rule (`---`), which
    would change the default prompt's bytes.
  - `workshopPersonaSystemPromptPaths` picks exactly one, only where it
    picks the proposals file (memory open). Off adds none at any level.
  - `memorySuggestionLevelPromptSync.test.ts` holds the files identical
    outside the paragraph, keeps "One reply suggests at most 10 notes." and
    "Each one stands alone: …" word for word, and pins Sparingly's text.
  - A mid-room change goes through the system-message rebuild, from the
    next turn.
  - The tab's row saves at once (not a draft); its line reads its number
    from `PROMPT_BUDGETS.workshopProjectMemory.autoSavesPerRoom`.
- **Three tiers, then two counts** (item C, `ProjectMemoryCatalogFrame`).
  Pinned bodies, entries, then every other note in effect as `<title-only>`
  (id, kind, title; newest first; within `titleTokens`, no entry cap).
  `<unlisted count>` counts notes in effect no tier shows; `<more count>`
  counts superseded and archived notes only. Each count is written only
  above zero, so a list that does not overflow renders as it did before.
  `title-only` and `unlisted` are in `RESERVED_PERSONA_FRAME`.
- **The size is one closed table, in tokens.** `proseMinion.workshop.memory.listSize`
  (`standard`, `larger`, `largest`) indexes
  `WORKSHOP_PROJECT_MEMORY_LIST_SIZES`, whose numbers live in
  `PROMPT_BUDGETS.workshopProjectMemory.listSizes`.
  - `ProjectMemoryListSize` is the one reader. The library's frame, the
    manager's estimate and the tab's meters all read it; the tab's view
    reads the budgets the host's estimate carries, never a constant.
  - Read where a frame is built: a change applies from the next
    conversation, and nothing is rebuilt mid-room.
  - `pinnedTokens`, the update note's bound and the catalog page (40) are
    the same at every size. The entry caps past Standard are Q1, open.
- **`<page>` has no ceiling** (D10). `workshopCapabilityPage`
  (`WorkshopCapabilityPaging.ts`, neutral: nothing of `memory/`, `recall/`
  or `lens/`) is the one parser for `memory.catalog` and `lens.catalog`:
  `^[1-9][0-9]{0,8}$`, `PROMPT_BUDGETS.workshopCapabilityPaging.pageDigits`.
  - The next call is written, whole, exactly when a later page exists. A
    page past the end answers in words, never a refusal.
  - A new page size must keep the "last page fits in nine digits" test; a
    storage cap is never the fix.
- **The prompt names no token number.** `projectMemoryPromptSync.test.ts`
  holds the element names, `catalogEntries` and every taught form and
  hint to the codec.

### Workshop Highlights

- A host or guest can propose one set in one file per reply. An optional
  `file: { group, path }` names a configured project file. Without it, the
  target is the pinned excerpt's file. A pasted excerpt or Selected Text
  pill alone supplies no file target.
- Resolve every explicit pair through `resolveConfiguredResource` (see
  **Workshop File Reads**). It checks the group's listing for an exact match
  first, then a unique case-folded match. Keep the host file identity with
  the offer. At Apply, resolve the pair again and require the same file,
  reply and room revision. If it names the excerpt's own file, the excerpt
  authorization and version guard also apply.
- Count `no-target`, `file-not-found`, `file-ambiguous` and
  `file-unverified` through **Workshop Trailer Outcomes**. An unreadable
  listing refuses the set before any file text is read. Logs carry counts
  and reasons only. Paths, titles, quotes and notes stay out.
- Apply keeps the set on the reply. Show opens its source as needed and
  anchors the quotes against live text. Clear removes that set's marks
  while keeping the saved set available to Show again.

### Workshop Trailer Outcomes

Go-to controls join the reply’s trailer outcomes. Count each eligible or dropped frame once and report closed reasons. Keep the query, snippet and reply text out of those diagnostics.

Follow [ADR 2026-11-17](docs/adr/2026-11-17-everyday-conveniences-round-two.md)
D13–D15 and the D15 addendum (round two, item D; PR #276) when touching
how a reply's memory-note or file-edit trailers settle, or what a persona
is told of them:

- **Every frame is counted once.** `trailerOutcomes` on a host or guest
  reply turn holds, per kind, `cards` (and `refused` for file edits) and
  canonical `dropped` entries; their sum is the frames the extractor found.
  A conservation test holds it.
  - Workshop Persona Tools adds two kinds
    ([ADR 2026-11-19](docs/adr/2026-11-19-workshop-persona-tools.md) D7,
    D27): `todos` (`changes`) and `locations` (`cards`, and patterns kept,
    unmatched, incomplete and refused). See **Workshop To-do Status** and
    **Context Path Suggestions and the `locations.*` Family**.
- **Settlement returns typed verdicts.** `settleWorkshopMemoryEdit`,
  `settleWorkshopMemoryProposals` and `resolveWorkshopReplyFileEdits` return
  closed reasons; the log line and the record are written from the same
  value. Nothing parses a log string.
  - A new early return, rejection or anchor fault does not compile until
    `trailerOutcomes/WorkshopTrailerDropReasons.ts` maps it (a `never`
    default) and `shared/constants/workshopTrailerOutcomeWords.ts` gives it
    one fixed phrase.
- **One builder, both commit paths.** `completeWorkshopRun` and
  `completeWorkshopEditOfferRun` call `WorkshopTrailerOutcomesRecord`'s
  builder in the reply's own commit; the field is never updated after, and
  never records the writer's answers. The builder never clips a count.
- **Derived from the ledger, no delivery record.**
  `workshopTrailerOutcomeFrames` adds `<workshop-trailer-outcomes>` when
  the participant's latest reply holds the field.
  - It rides the writer's next message to that participant **and** the
    host's tool-run synthesis request (`RunWorkshopToolSidePass`; Okey,
    2026-11-17). Never a tool sidecar's message or a pressed edit offer's
    request.
  - The reader is the participant, not its provider conversation: a fresh
    conversation's first message carries the line (PR #276 F-01). The
    words there are default 46, open.
  - A Rewind needs nothing of its own. Earlier messages stay byte for byte.
- **Host-only and exact.** `workshopTurnForWebview` strips the field. Its
  codec (`WorkshopTrailerOutcomeRecords.ts`) checks each side's reasons
  against that side's list, optional and additive, forward only.
  `workshop-trailer-outcomes` is in `RESERVED_PERSONA_FRAME`.
- **Counts and closed reasons only:** never a title, quote, path, note id
  or model text, in the record, the frame or a log.
- **The host line names only what landed** (feature #71, H7). A reply of
  trailers alone gets the host's line (`workshopTrailersOnlyReplyLine`),
  and `completeWorkshopRun` chooses its kinds from each settlement (a card,
  a kept memory edit, a to-do change landed or saving), never from the
  frames found. Nothing landed reads "Replied without a message."; a kept
  reaction beside dropped frames is a reaction-only reply. Whether the host
  writes a line at all still reads the frames found. Retained history keeps
  the reply's intent (`retainedWithoutTrailers`), and the persona hears of
  the drop through `<workshop-trailer-outcomes>`.
- **The writer sees a drop, as a warning under the reply** (feature #71
  slice 1; [ADR 2026-12-04](docs/adr/2026-12-04-workshop-trailer-repair.md)
  D1–D3). Follow #71's design for what it shows.
  - **A view, derived, never stored.** `workshopTurnForWebview` adds
    `trailerWarning` from `trailerOutcomes` (`WorkshopTrailerWarningView.ts`):
    kinds, reasons and counts only, so no frame's text can reach it. Every
    side warns, every reason; highlights only for a rejected set the writer
    didn't decline (`skipped`). Reactions and edit offers have no side and
    stay silent.
  - **The writer's words are their own table** (`workshopTrailerWarningWords.ts`):
    the persona's phrases speak to the persona, so each reason has a second
    phrase, a `Record` over the same reasons. No phrase names anyone by
    pronoun or holds a model's name for anything (the design's Q1).
  - **Try again's state is the view's** (`retry`): `author-left`,
    `not-latest` (a message or tool run after the reply; dividers don't
    count), `offered` when a row can be retried, else `turned-off` (every
    row dropped as `off`) or `not-retryable` (highlights alone).
  - **Dismiss is the writer's answer** (`WorkshopTrailerWarningHandler`,
    `WORKSHOP_DISMISS_TRAILER_WARNING`, ids only, behind the gate, answered
    by request id). It sets `trailerWarningDismissed` on the turn
    (optional, exact, forward-only; fixture
    `workshop-session-v2-before-trailer-repair.json`), which never leaves
    the host and is never told to the persona.
  - **A misspelled tag is its kind's `malformed`**
    (`findWorkshopReplyTrailerFramesFolded`): a name that folds to a
    trailer's (case, `-`, `_`, a leading `prose-minion`) counts only in a
    closed frame at the tail, and is never decoded. One in the middle of
    prose, or never closed, stays the writer's text, and the frames are
    found again without it, so it never swallows a real trailer after it.
    Inside a frame opened by an exact tag, a folded name is that frame's
    text; only a misspelled closer of the frame's own kind closes it (PR
    #417 P3-1).
- **A frame the response limit cut is `cut-off`, never `malformed`**
  ([ADR 2026-11-05](docs/adr/2026-11-05-workshop-persona-file-edits.md),
  amendment 2026-12-17b). Every side's closed list holds `cut-off`.
  - **The run decides, never the text:** `workshopReplyCutOff` reads only
    the finish reason (`length`; a provider interruption is not a cut) and
    becomes the extractor's `cutOff`. Every reader that records a drop
    passes it: completion, and the file edits staged before it
    (`resolveWorkshopReplyEdits`, from the room handler and the tool side
    pass).
  - **The engine's suffix is set aside first, for every reader**
    (`AGENT_RUN_TRUNCATED_SUFFIX`, `shared/constants/agentRunTruncation`),
    so no unclosed frame swallows the notice and a closed frame before it
    stays at the tail. Completion and retention put it back after the reply
    (`truncationNotice`, `withWorkshopTruncationNotice`). The writer's
    warning and the persona's phrase name the response limit and
    `proseMinion.maxTokens`.
  - **Only the frame the ceiling cut:** `markWorkshopReplyCutOffFrame` marks
    the last frame when it is unclosed, not nested or misspelled, and runs
    to the end, its one inexact marker (if any) its own tag cut before `>`
    at the very end (`inexactMarkerAt`). A frame malformed before the cut
    stays malformed. A cut inside a new frame's tag name is set aside by
    every reader that sees the engine's notice, and, told the cut, is that
    kind's cut frame when it names one (`workshopReplyCutTagFragment`).
  - Try again stays offered: a retry sends the request alone, so it may fit;
    the words ask for the setting first. The repair helper never sees a
    `cut-off` request (`NOT_FORM`).
- **Try again is the third directed run** (feature #71 slice 2;
  [ADR 2026-12-04](docs/adr/2026-12-04-workshop-trailer-repair.md) D4–D8).
  - **The kept frames** (`droppedTrailerFrames`, D4): the dropped frames'
    text, bounded by `PROMPT_BUDGETS.workshopTrailerRepair`, written in the
    reply's own commit (`WorkshopDroppedTrailerFrames`), host-only like
    `trailerOutcomes`. A one-card kind keeps every frame except the one
    that landed. Memory notes, file edits and to-do changes keep every
    frame when none of their kind landed. When some file edits landed,
    keep only the frames the file-edit reader rejects on their own.
    Highlights keep none.
  - **The press carries ids only** (`WORKSHOP_TRAILER_RETRY`,
    `WorkshopTrailerRetryHandler`, behind the gate, answered by request id).
    The view's checks run before anything is awaited and again after the
    host's aid; one attempt per press, no automatic retry.
  - **The run** (`WorkshopTrailerRetryRun`) rides `runDirected` to the
    reply's author: the writer turn holds the host's line and
    `trailerRetryRequest`, the answer `trailerRetryAnswer` (with
    `trailersOnly`), both optional and exact (fixture
    `workshop-session-v2-before-trailer-repair.json`). It streams, settles
    through `completeWorkshopRun`, and rolls back when not adopted, so a
    stopped retry leaves no turns. Its `<workshop-trailer-retry>` frame
    (`utils/workshopTrailerRetryFrame.ts`) is evidence; it carries no
    outcomes line, reaction invite or edit-offer reminder.
  - **The drawing is the webview's, the ledger stays true** (D6,
    `utils/workshop/workshopTrailerRetryDrawing.ts`): a trailer-only answer
    and its ask don't draw as turns; the answer's cards draw in the source
    bubble, whose usage counts it and whose Rewind cuts after it. A chain
    folds to its root. An answer with prose draws a request line and its own
    bubble.
  - **"Did you mean…" is host code's** (`WorkshopTrailerNearNames`, D7):
    Passage and Category Search frames only, a bounded case-folded edit
    distance against the context groups or the named group's listing.
  - **The helper's correction is evidence, checked, never run** (D8,
    `WorkshopTrailerFrameHelperService`; `proseMinion.workshop.toolCallRepair`,
    `auto` | `off`). The helper sees the request's skeleton only
    (`WorkshopRepairSkeleton`: values as `⟦n⟧` placeholders but for a
    slot's value that passes that slot's check: a configured group, a closed
    word, a count, the operation's own name, one of the host's names; never
    by the slot's name alone, PR #417 Astra P2), and the request's own
    section of its prompt file (`WorkshopRepairGrammar`, cut by its form;
    P2-3). The answer is refilled, keeping every value the persona wrote
    (a host name may stand in for a value that failed its check, P3-4),
    then accepted only if the same extractor and the room's own settlement
    give one card and no drop (`WorkshopTrailerSuggestionCheck`, Passage and
    Category Search). The host never sends or stages it; the persona resends
    it. A new kind joins `WORKSHOP_CHECKED_SUGGESTION_TAGS`,
    `workshopTrailerRepairSlots` and the grammar file table together.
  - **Logs** carry ids, kinds, counts and closed outcomes; never a frame,
    a name, a correction or "What changed".

### Workshop Recommended Next Prompt

Follow [ADR 2026-12-04](docs/adr/2026-12-04-workshop-trailer-repair.md)'s
addendum of 2026-12-09 (N1–N12; #75) when touching a persona's suggested
next message, its trailer, or the composer's ghost:

- **One trailer, one a reply.** `<prose-minion-next-prompt>` holds plain
  text, judged in `extractWorkshopReplyControls`' one pass
  (`utils/workshopReplyNextPrompt.ts`): `\r\n` read as `\n`, trimmed, then
  held to `PROMPT_BUDGETS.workshopNextPrompt`. Empty, over-bound and second
  frames are dropped and counted, never cut.
- **Host and guest replies only** (a Try again's answer included). A
  pressed edit offer's answer, a search-results delivery and a tool sidecar
  drop it as `wrong-run`; completion decides from the run, never the frame.
- **The setting is an optional instruction set** (ADR 2026-12-09 D9,
  ADR 2026-12-04 N13): the `nextPrompt` entry of
  `WORKSHOP_OPTIONAL_INSTRUCTIONS`, `proseMinion.workshop.instructions.nextPrompt`,
  on by default, its row under Conversation settings → Advanced. The table
  adds `next-prompt.md` while on and `next-prompt-off.md`'s one line while
  off, and rebuilds the system message on a change.
  - **The table's state gates the rest:** completion drops a stray frame as
    `off`, and the room view (`nextPromptOpen`, from
    `optionalInstructions().nextPrompt`) leaves `nextPrompt` out of
    `workshopTurnForWebview`. Nothing else reads a setting for it;
    `nextPromptPromptSync.test.ts` greps for a seam of its own.
- **The field** `nextPrompt: { text }` is optional, exact and forward-only,
  on host and guest replies, written in the reply's own commit
  (`recordNextPrompt`); `workshop-session-v2-before-next-prompt.json` must
  keep reading.
- **Outcomes are a side like any other:** `trailerOutcomes.nextPrompt`,
  its reasons in `WORKSHOP_NEXT_PROMPT_DROP_REASONS`, each with a persona
  phrase and a writer phrase, so the warning, the kept frames and Try
  again cover it. `wrong-run` never warns the writer: a fixed-format answer
  keeps no frames to ask for again. The persona is never told whether the
  writer used it.
- **Untrusted text.** The webview gets it neutralized (control characters
  out, reserved markers encoded) and clipped again; the tag is reserved.
- **Export and recall omit it** (`projectWorkshopTranscriptTurn`, pinned
  by a test). **Logs** carry the turn id, counts and reasons, never the text.
- **The ghost is derived, never an event** (N7). `workshopComposerGhostSource`
  (`utils/workshop/workshopComposerGhost.ts`, pure) reads the latest turn
  (dividers and session lines aside) and the chat target; the composer adds
  an empty draft and a dismissal by turn id (component state, never
  persisted). The placeholder and hint live in that util, so a pill above
  the composer changes nothing in them.
- **Keys keep their old rules first** (N9): IME, then the `@` list, then the
  ghost. No ghost while a send awaits its acknowledgement
  (`submissionPending`). Plain Tab on a showing ghost makes it the draft,
  caret at its end; Escape dismisses it for that reply and stops there (the
  find bar keeps its own); Shift+Tab, Tab with a draft and Enter
  in an empty composer are untouched. Accepting writes the draft directly,
  never through `seedComposerDraft`.

### Workshop help reference

Follow [ADR 2026-11-17](docs/adr/2026-11-17-everyday-conveniences-round-two.md)
D21–D25 (round two, item H; PRs #279, #280) when touching
`packages/core/resources/help/` or the `help.*` family.

**A new feature is complete when its section in `packages/core/resources/help/`
explains how to use it.** Add or update the hand-written section and map its
commands and settings to that section in `help/index.json`. Preserve section
ids so a persona can read a section it found earlier. When the manifest
changes, run `node apps/vscode-extension/scripts/generate-help-tables.js`.
`helpReferenceSync.test.ts` checks the tables, ownership, tabs and version.

- **Two reads, personas only, private.** `help.search` and `help.read` live
  in `application/services/workshop/help/` (`WORKSHOP_HELP_MODULES`),
  composed in `WorkshopPersonaCapability` for host and guest. No help
  operation is publishable. The family imports nothing of `memory/` or
  `recall/`; it shares `WorkshopTextSearch`'s term rules.
- **One reader.** `WorkshopHelpReference` is built in `extension.ts`, joins
  `CoreServices`, and reads through the `FileSystem` port. No handler
  constructs it.
- **A section is a `##` heading.** Its id is `file#heading-slug`, unique,
  within `sectionIdCharacters`, and decodes through the codec as written;
  a section is at most `sectionCharacters` (`PROMPT_BUDGETS.workshopHelp`).
- **Search pages nothing and promises no complete list.** Up to
  `searchHits`, no continuation; a section's own heading finds it.
- **Terms past the query limit are named and ignored.** A search past
  `WORKSHOP_QUERY_TERMS` (8) lists the ignored words, bounded and
  neutralized, and asks for fewer. The phrase help ranks by leaves them
  out (`keptTermsQuery`), so a word named as not searched moves nothing
  (PR #280 F-1). The shared parser is unchanged: recall keeps its phrase.
  Metadata counts them (`ignoredTerms`); logs never carry a word.
- **A read is fitted by whole sections,** in the order asked, to half the
  room left. A limited read's call names strictly fewer ids, copied from
  its own request.
- **The version is a caveat, not a refusal.** `WorkshopHelpReference` loads
  whatever version `overview.md` names. Every result's first line is
  `workshopHelpHeader` (`WorkshopHelpCopy`): the reference's version and,
  on a mismatch, "The installed version is X; these versions differ, so
  features or controls may not match." (direction-neutral). The mismatch is
  logged once, versions only. The sync test stays the hard gate.
  - A refusal outside the reader (malformed, over the limit, cancelled)
    names the version a load read (`referenceVersion()`, never a read of
    its own), through `workshopHelpRefusalHeader`; before any load it names
    only "Prose Minion version X." (PR #280 F-2).
- **Only success is cached.** A failed load clears itself, so the next call
  reads again; concurrent callers share the load in flight. A run of
  failures logs once. An unreadable reference answers in host words and
  tells the persona to say it cannot check.
- **The grammar** is `workshop-personas/help-capability.md`, in every
  persona's chain. `helpCapabilityPromptSync.test.ts` holds its numbers,
  areas and every taught form and hint to the codec.
- **Logs** carry the operation, counts and the host's section ids, never
  the query.
- **The changelog is a help area** ([addendum 2026-12-10](docs/adr/2026-11-17-everyday-conveniences-round-two.md),
  #79), so a persona can answer "What's new?" and "When did X arrive?".
  - **Read where it ships.** `extension.ts` passes
    `extensionPath/CHANGELOG.md` as the reader's optional second path; core
    names no host, and a host that passes none has no changelog area.
    Nothing is copied into `resources/help`.
  - **Loaded apart from the reference**, each cached on success only. A
    changelog that fails to read or parse is left out and logged once
    (`changelog unavailable`, no path); every result says "The changelog
    could not be read." and every how-to section still answers. Never let a
    changelog fault fail the reference.
  - **One section per `###` part of each `## [x.y.z]` release**
    (`WorkshopHelpChangelog.ts`): id `changelog#2-18-0-added`, heading
    `2.18.0: Added`, body opening with the release line and date.
    `[Unreleased]` and other `##` headings are not read. A part over
    `sectionCharacters`, a bad id, two parts of one name, notes before the
    first part or a version written twice (the first kept) refuse that
    release alone, counted in the load's log.
  - **The area is `WORKSHOP_HELP_CHANGELOG_AREA`,** beside
    `WORKSHOP_HELP_AREAS`, which stays the closed list of files.
  - **Reference sections rank first on an equal match,** the search's last
    tie-break, so release notes never crowd out how-to answers.
  - **"What's new" is in the header.** Every result's second line names the
    newest release's ids (`workshopHelpChangelogLine`), with the version
    caveat when it isn't the installed version; no reserved alias.
    `help-capability.md` teaches the route, and its sync test holds every
    taught changelog id to the shipped file and the codec.
  - **The release-prep gate:** `helpReferenceSync.test.ts` fails unless the
    changelog's newest release is the manifest version and every part of
    every release fits, with none refused. The `vsce-release` skill says so.

### Workshop persona measures

`measure.stats`, `measure.flags`, `measure.frequency` and `measure.search` share one
persona-only grammar. Both the native translator and the tool-use examples go through
`WorkshopMeasureXmlCodec`. A file key must belong to its configured group. The host
supplies the pinned excerpt and the Selected Text actually attached to the triggering
writer message. Code adding a source or field must extend both the XML/native tests
and the grammar sync test. [Family ADR, D1–D3](docs/adr/2026-11-30-workshop-persona-measures.md)

For `measure.search`, validate repeated `section` fields and native `sections` against
`WORKSHOP_RESULT_SECTIONS`. Omission selects summary and files. Canonicalize the
order and reject duplicates. Project rows by section before paging and use
`wordSearchSummaryRows` for the sidebar and Workshop table. Freeze the sections,
rows and omission guidance in the participant's turn. Fit the guidance and cursor
alongside the evidence. Only an admitted page grants its next cursor.

Keep the per-turn code under `application/services/workshop/measure/`. List new
modules in `WORKSHOP_MEASURE_MODULES` in `boundaries.test.ts`. `extension.ts`
builds the window's `ProjectWorkshopMeasures` once and passes the same read-only
port to each room's persona factory. Use the existing participant commit to publish
admitted results, and tally the delivered frame under Requested content. Logs carry
operation, section names, closed outcome and numerical counters. [Family ADR, D4](docs/adr/2026-11-30-workshop-persona-measures.md)

### Assistant Excerpt Source

The sidebar's editor selection carries an optional `AssistantExcerptSource` from `shared/types/messages/`. Its `uri` identifies the file, `displayPath` labels it for the writer, and `startLine` and `endLine` are one-based when known. `GENERATE_CONTEXT` and all three analysis requests use the same `excerptSource` field. Clearing the source with × preserves the excerpt. A native paste takes the editor source only when the entire resulting excerpt matches the selection. Scansion reads the first file line from `excerptSource.startLine` for its original sentence rows unless `lineLayoutVerified` is false. Each whitespace-folded search match verifies relative editor lines per occurrence. Edited excerpts and legacy unverified search results keep the file and range but omit sentence lines.

An unmatched native paste and the Paste button’s clipboard fallback ask the host to locate the complete resulting excerpt. The selection hook correlates the reply by request ID. A newer paste or × invalidates it and sends its request ID to cancel active host work. Editor selection wins. The host lists `chapters` and `manuscript` once each and matches runs of whitespace while preserving case, accents and original file offsets. Repeated occurrences count separately. Discovery caps each provider lookup to the remaining file allowance plus one sentinel, shares its metadata and 100-query budgets across both groups, and forwards cancellation to VS Code. At most 100 files, 1 MiB per file and 16 MiB per request are admitted for an excerpt of at least four words. Only one place in a complete scan is applied automatically. Multiple places and a single place in a partial scan offer up to 20 choices and None. Found sources use the same file and inclusive line fields as editor selections. Logs record counts and closed outcomes.

**Choose file** uses the shared project picker and a host-owned workspace file dialog. A configured choice sends only the file key. The host checks it against the current catalog. Both paths require a workspace text file and share the bounded, strict UTF-8 read. Success replaces the text and records inclusive lines from 1. A refusal, dismissal or stale answer preserves the previous excerpt and source. The 100,000-character limit applies to the complete file.

**A run reads a chosen file again first** ([ADR 2026-12-15](docs/adr/2026-12-15-saved-reports.md) D4b). Every analysis and Generate context in the Assistant goes through `useSelection`'s `runOnExcerpt`, never straight to `postMessage` with the held text. For an unedited whole file (`excerptIsWholeFile`) it asks the host to `reload` on Choose file's route and sends the run from that answer, with its text and source. Any other excerpt runs as it stands.
- An analysis and a context brief each wait for their own read. Whatever moves the excerpt on (an edit, another source, ×, Paste, a pick) calls `dropRuns`, and so does a picked file's arrival. Stop ends the wait too. Nothing is sent. A new way to change the excerpt calls it too.
- The host reads only a URI that is exactly what it would issue for the path (`AssistantExcerptFiles.reload`), by Choose file's checked read. A refusal says why and sends nothing.
- `DocumentEditor.hasUnsavedChanges` lets both doors say that unsaved editor changes are left out.

Before reading the source document, `ContextAssistantService` admits local file URIs within a workspace folder. It checks the 1 MiB source ceiling before reading through the `FileSystem` port and checks the returned bytes before decoding. Local file reads are bounded even if the file grows. The existing word limit still applies through `boundSourceContent`. The prompt identifies the file by its workspace-relative display path. A refused or unreadable source gets a fixed explanation and the excerpt remains available. [Assistant source decision](docs/adr/2025-11-11-prose-analysis-service-refactor.md)

### Saved reports

Follow [ADR 2026-12-15](docs/adr/2026-12-15-saved-reports.md) D1–D5.
`extension.ts` builds one `SavedReportStore` and `SavedReports` per window.
The sidebar and every room use the same service. Deactivation drains its
queued work even when the Workshop checkpoint fails.

- With `proseMinion.reports.saveAutomatically` on, verify the exact file or
  selection before dispatch. A label or a prepended excerpt’s
  `workshopSource` cannot establish provenance. Keep absolute paths on
  the host. Hash the exact text sent, including line endings. Check the
  saved span again when reading.
- `WorkshopAnalysisPath` admits one configured file for any catalog tool.
  The XML and native forms share the same exclusive path or excerpt choice.
  Keep Scansion’s own stricter bounds.
- Save once at the Assistant’s successful completion or after Workshop
  adopts its report. Ignore a cancelled, refused or replaced result. Keep
  Copy, dated Save, and the in-thread report independent of storage.
- Use one immutable file per version in `prose-minion/reports/files/`.
  Use [the shared publication operation](docs/adr/2026-12-15-exclusive-file-publication.md)
  for the volume probe, a new version and restoration of a deletion claim.
  The adapter pins the source and checks its identity, directory and bytes
  before calling `FileSystem.publishExclusive` synchronously. The caller
  still owns the private stage. Never retry with a provider rename.
  A published name takes the folder's ordinary file mode, like the
  session files: `stageMode.ts` creates the stage `0o666`, narrows it to
  `0o600` before any byte and restores the kernel's mode through the
  held descriptor just before the link. Never read the umask with
  `process.umask()`; it races other threads. Stage and probe folders
  stay `0700` ([amendment of 2026-12-16](docs/adr/2026-12-15-exclusive-file-publication.md#amendment-2026-12-16-published-names-get-the-default-mode)).
  A corrupt or newer version stays in place. With
  zero or multiple workspace folders, Remote, WSL, a linked ancestor,
  or an unsupported provider or volume, show Session only. Use the
  window store’s decision for all producers, reads and batch planning.
  Keep actual save failures visible. Preserve unsaved selection evidence,
  compare against the saved span and use canonical directory spelling.
  Keep temporary and recovery directories out of Git per the overview.
  Log ids, counts and closed outcomes only.
- `SavedReportsHandler` belongs to the sidebar. Bind the excerpt source
  first and use the active editor only when no excerpt source is set.
  Correlate each page and reply to that binding. Check the observed row
  revision before opening or deleting. Invalidate stale actions on source
  or workspace changes. The shared `SavedItemBrowserModal` shows summaries.
  Only an explicit Open brings one report’s inert Markdown into the view.
  - References live in memory, so the sidebar's `source` request also
    carries its remembered `excerptUri`. It is a claim, read only when the
    reference is unknown, and passes `browserSource`'s checks (D5a). No
    other request, and no answer, carries a URI.
  - While automatic saving is off the sidebar says so, with **Open
    setting** (`savesAutomatically`, the `saving` push; D4a). A finished
    analysis that is not saved logs one closed reason (`NotSaved`).
- **An unsaved report says why, beside its result** (D4b). `capture` returns
  the reason in place of a capture (`ReportNotSaved`), `completed` turns it
  into an outcome, and `reportNotSavedReason` decides what the writer hears:
  nothing for text with no file (`no-source`), a host line in a report's
  place, or `saving-off`, which the sidebar and the Reports tab say once
  (`savingOff`, the `saving` push). The words are `shared/constants/reportNotSavedWords.ts`, one phrase a
  reason, for both surfaces. Never write them again elsewhere.
  - The sidebar takes `ANALYSIS_REPORT_NOT_SAVED` by request id, only for the
    result on screen, and keeps it with that result.
  - The Workshop saves through `saveWorkshopReport` alone, for a persona's
    run and the writer's own Tools run, and only once the room adopted the
    report. The reason is `reportNotSaved` on the report's turn (optional,
    exact, forward-only; a reason's key is a saved format), omitted from
    export and recall and never told to a persona.

### Private saved records in Workshop

Follow [ADR 2026-12-15](docs/adr/2026-12-15-saved-reports.md) D6–D8.

- Host and guest personas use `reports.catalog`, `reports.read`,
  `dictionary.history` and `dictionary.entry`. Keep these reads off
  sidecars, publication, manifests and Read in. The caller receives a
  private card. Keep names, paths, queries and content out of logs.
- Share a fresh configured listing per group within one operation. Verify
  the group, path and current workspace again before delivery. A report
  id alone grants no file access.
- Use the window’s one `DictionaryHistoryStore` with `inspect` for
  discovery. Match the recorded file label exactly, with a folder prefix
  only if it appears in history. Keep virtual ledgers in the window and
  guard their provider identity. Preserve bad files unchanged. On adoption of a successful
  paid standard or full entry, record once with `origin: 'workshop'`.
  Old rows have no origin field. Reading, replaying, cancelling and
  rejecting leave the ledger unchanged.
- Bound the entire evidence frame with `PROMPT_BUDGETS.workshopSaved`.
  Keep items whole and measure the next call and notices. Preserve filters
  on paging. Charge unknown-window allowance only after settlement.
- A rejected request names its field to the persona and on the card only when
  the operation's grammar has it (`isWorkshopSavedField`); any other name is
  the caller's text. The repair helper is asked as for other families, and
  never adds a value the persona left out, so a `reports.catalog` request
  with no group is told where the group goes
  (`WORKSHOP_REPORTS_GROUP_REQUIRED`).

### Workshop report batches

Follow [ADR 2026-12-15](docs/adr/2026-12-15-saved-reports.md) D9–D13.

- Resolve one host or guest request with Passage Search scopes and a
  verified whole-file pin. Settlement checks names only.
- WorkshopReportBatchHandler owns consent, progress, Stop and the receipt.
  Share WorkshopPaidRunSlot with Draft Edit and paid searches. Replan
  before dispatch. A changed approval requires a new press.
- Freeze each actual Assistant request once per plan. Include the route
  limits and tier in the pricing comparison. Dispatch one call at a time
  with no retry or follow-up. Explicit Run authorizes each eligible save.
- Persist only the request, receipt and delivery state on the original
  turn. Check exact counts, preserve accepted saves and keep the discovery
  hint with its requesting persona. Never replay a consumed hint.

### Writing tools registry

`WRITING_TOOL_DEFINITIONS` (`shared/constants/writingTools.ts`) is the one place a writing tool is added ([ADR 2026-07-03 addendum of 2026-12-19](docs/adr/2026-07-03-assistant-editor-tab.md#addendum-2026-12-19-one-writing-tool-registry-w1w8), W1–W8). It is declared `satisfies Record<WritingToolsFocus, …>`, in catalog order. Each entry holds the label, group, the Workshop palette's `description`, the sidebar's `sidebarDescription`, help's `helpPhrase`, the `statusLabel` and the saved-file `filePrefix`. `isWritingToolsFocus`, `WORKSHOP_TOOL_CATALOG`, `isWorkshopToolId`, the sidebar's All tools rows, the "Streaming …" label, `WORKSHOP_RESULT_TOOL_NAMES` and `ASSISTANT_RESULT_FILE_PREFIXES` derive from it. A new tool also needs its `WritingToolsFocus` member, `focus/<id>.md`, an icon in `workshopToolIcons.ts`, the three prompt `Record`s in `writingToolsAssistant.ts`, its id in `analysis-capability.md`, "{label} for {helpPhrase}" in help's Workshop tool list (`help/workshop.md`, which personas read) and a help section. The compiler, `writingToolRegistrySync.test.ts` and `writingToolHelpSync.test.ts` point to each. Ids, labels, status labels, result names and file prefixes are saved or shown formats: never change one in place. Write each description from what the tool's prompt does. `writingToolRegistryPin.test.tsx` pins every derived value. Restraint & Resonance and Verbs & Vitality (#89) each keep their report's section titles in two places, the focus file's template and the fallback's "Sections, in order" line, and name the tools they defer to by label; `writingToolReportSync.test.ts` holds both to one list and to the catalog. Restraint & Resonance only keeps, cuts, plains or moves text, and Verbs & Vitality states no counts: keep those rules in all four of a tool's prompt texts (role, instruction, focus file and fallback), which the same test checks. A single inflated sentence against a plain baseline is Style's from both, and one both too loud and parked goes to whichever report's fix it needs (design D7); the same test holds that in both copies of both prompts.

### Scansion writing tool

A `scansion` writing-tool run measures before it sends. `AssistantToolService.analyzeWritingTools` asks the window's `ScansionReports` (built in `extension.ts`, shared with room facades) to measure the passage with `CadenceService`. A refusal is the result, in host words, with no model call. The model opens with Quick Diagnostic. After its prose and any Workshop resource provenance, the host appends the light-check note when needed, **Measured revisions**, and **Measured**. A stopped or cut-off report still ends with the original passage’s measurements. The light check permits file-line citations.

The Cadence tab sends `CADENCE_SCANSION_REPORT` with a measurement id and context brief. `AnalysisHandler` reads the frozen passage and its first line from `CadenceSnapshots`. A persona’s Scansion `analysis.run` can select one configured file with `<path group="…">…</path>` in place of the excerpt fields. That file starts on line 1. An inherited selection uses its recorded first line. A sentence takes the file line at its starting offset. Revision rows and passages without known file lines omit the line field and column. Bounds are `PROMPT_BUDGETS.cadence.scansion`. A test holds the prompt's field list to the rows the request carries. Logs carry counts only. [Scansion ADR](docs/adr/2026-12-03-scansion-report.md)

### Read aloud

Follow [ADR 2026-12-29](docs/adr/2026-12-29-read-aloud.md) when touching a voice model, its price, kept audio or a player. `boundaries.test.ts` holds that only `extension.ts` builds the window-owned pieces (`SpeechCatalog`, `OpenRouterSpeechClient`, `ReadAloudService`, `ReadAloudAudioStore`, `ReadAloudChoices`).

- **One press, one call, no retry.** A second try could be a second charge. `run` prices again first, from a fresh read of the model's routes. A different `planKey` sends nothing. A new entry point goes through `plan` and `run`.
- **The plain endpoint only.** Never `output_delivery` or a job: both keep the audio at OpenRouter for a day. `provider.only` names routes at the price shown, and `zdr` is sent wherever such a route is listed. If none of those is up, refuse; never fall back to a route that may keep the text.
- **One key, one account** (PR #528). The plan holds the fingerprint of the key it was priced on. The key that is sent is compared with it, never trusted from a change event, which can come late. The service hands the client that key, and `speak` sends before it awaits.
- **A price dies with the choice it was for** (PR #533, #534, #536). Choosing a model, voice, thoughts or rhythm, a change in Settings, and a saved or deleted report each withdraw the offer before anything is awaited, in the view and on the host. A sample press names its `offerId`.
- **One approval, one comparison** (`readAloudApproval.ts`). `ReadAloudApproval` holds everything the writer was shown, and the plan's key is its name. The reading, the sample (`sameForAnyVoice`), the word picking (`HelperApproval`, the whole call) and the voice call after it are sent from it and compared with it, with nothing awaited before the send. A new input to what is sent or paid is a field there, never a second list. The pick and the voice must be on one account before a price can be pressed (`keyChanging`). After a pick only the key is read again. The voice's request is built from the approval.
- **A kept sound is found by its words and its thoughts** (`readingIdentity`). The same words set in italics are said another way.
- **A known charge is never dropped** because the other call's is unknown.
- **A damaged zero-retention list is no list.** Never read a missing or malformed answer as "no such route". An empty `provider.only` is never sent.
- **`speechPriceUnit` infers the unit** the catalog doesn't name. An unknown shape has no price, never a wrong one. Its test writes out every model of `openrouter-speech-2026-12-28.json`. No price is built in.
- **`spokenText` says what is sent.** It drops syntax, unwraps brackets, spells out characters written by name (`&mdash;`), and never rewords. Each stretch maps back to the passage. The shared Markdown readers protect more than syntax on purpose, so `asProse` first keeps what only looks like syntax: a scene break on the first line, `[Alice]: I shall be late.`, a year that opens a paragraph. Never loosen the shared readers for it. What still isn't said is counted (`leftOut`) and shown beside the price. Cut a passage only after it: a sample's sentence is cut from the spoken text, so front matter is never read.
- **Audio lives in the extension's storage** (`FolderStorage`, which names files and never paths), never in the project. Its record holds a fingerprint of the text, never the text. MP3 or WAV: desktop VS Code can't play Opus. The host reads the length from the file.
- **The real charge comes later** (D11), by the call's generation id, for stopped and failed calls too. It replaces the unknown one and is counted once (`charged`). It can come after a newer call settled, so the view matches it by run id. Its words are #88's, through `readAloudCost`. An upstream charge of 0 on the writer's own key is no figure.
- **The voice model is a setting, the voices are this machine's** (D8). `ReadAloudChoices` keeps `proseMinion.readAloud.model`, and per model the last voice, favourites and recent ones in global state. It is no chat scope: `ModelScope` and `ModelBrowserModal` know nothing of it. `ReadAloudVoiceRoute` keeps only a listed model or voice. A voice has no settings event, so `onVoiceChosen` tells every other view, which withdraws its price.
- **A sample is a paid call like any other:** `plan` with `sample`, then `run`, at the price its button showed. It holds off every other paid call and Measure, each saying why, is kept apart (`keptSamples`), and plays only from a press. In a Workshop room it takes the paid slot (`voice-sample`).
- **A voice has the name its id plainly holds** (`speechVoiceName`), and a language filter only when the ids carry one. Draw the list a page at a time: a model can have 500 voices.
- **Retention is three words, never two.** `none`, `flagged` (kept only if a safety check flags it) and `may`. A new provider's rule goes in `SpeechCatalog`. The price says the last two (`READ_ALOUD_KEEPS`), and the approval holds which.
- **Direction: code writes everything the voice is told** (D5a, D5b). `readAloudDirection.ts` is pure and composes thoughts, rhythm and a report's comments, as marks in the sent copy or a note in `instructions`. Nothing a model wrote reaches the voice but a report the writer already has, and only on the third choice. Marks never reach the document, the record or a log.
  - **Nothing to say means unchanged.** With both off, no thoughts in the passage, or a model with no carrier, the plan's key and the request are byte for byte the plain ones. A test holds it.
  - **Thoughts are a rule, not a guess:** an italic run that begins where a sentence can, ends like one and isn't inside double quotes (`findThoughts`). Never drop the beginning: "The key was *hers.*" is a stressed word. No model, no call.
  - **`TAKES_MARKS` is closed.** A model joins it after a test call shows it acts on marks. Notes follow the catalog's `instructions`.
  - **Two calls, one approval.** A model only numbers the words to weight (`reading-weight`). The plan prices the pick and the voice, and both must be paid by one account. A failed pick reads with the pauses alone. Picks are kept for the window by what was asked.
  - **A report must be of exactly this text** (`SavedReports.newestOn`, by hash), and only its sections 1 to 7 go out (`scansionCommentary`). None is ever run for it. Without one the third choice reads as the second, and the setting stays.
- **Length counts sentences as well as words** (`secondsPerSentence`). Clipped dialogue runs far slower than narration, and the price, "about" and the ended-early check all read it.
- **`media-src` is the webview's own source and nothing more,** and only a surface with a player gets the audio folder in `localResourceRoots` and `uiActions.audio`. Tests pin both.
- **What a press did shows under that press.** In a 300 px sidebar the panel is taller than what can be seen, so opening it brings it into view, and progress, a failure or a stop is said right under Generate audio and kept in view. The Workshop card does the same. Try a change to either in a real window, narrow.
- **One player sounds at a time** (D7). Anything that plays calls `announcePlaying` and `yieldToOthers` (`utils/audioPlayback`), a voice sample too.
- **`ReadAloudPlayer` never starts by itself** and names nothing about reading aloud. VS Code refuses a `play()` no press asked for.
- **One player sounds at a time in a window.** A new `<audio>` announces itself and yields through `utils/audioPlayback.ts`. `useAudioPlayback` tells the host, and `ReadAloudPlayback` pauses the other views.
- **Rhythm reading and Read aloud hold each other off,** and both hold off Measure and pronunciation edits. A closed view lets its paid call finish: the audio is found again by its text when the passage is measured.
- **One price, two surfaces.** `priceReadAloud` prices a passage for the Cadence tool and a persona's card alike, and `readAloudWords.ts` holds what both say. `ReadAloudVoiceRoute` serves both: the tool names a measurement, a card names its turn.
- **A persona's card** (D9, D10; `WorkshopReadAloudHandler`, the 37th composed route owner). A reply asks with one `<prose-minion-read-aloud>`: the excerpt, or a passage quoted from it, or a configured file, whole or by lines. Any other field, such as a voice, a model or a price, is malformed.
  - **Read again every time.** Settlement keeps the place, counts and a fingerprint (`WorkshopReadAloudPassage`). Every price and every press reads the passage again, and one that reads differently is never sent.
  - **A press names the price it was shown.** The host prices again with the choices as they stand and sends only on the same `planKey`. A choice, a Settings change or a report change clears every offer.
  - **Two optional, exact turn fields** (`WorkshopReadAloudRecords`): `readAloudRequest` and `readAloudAudio`. Never the passage's words, the sound, its address or a path on disk. A configured file is named by its group and project path. Fixtures: `workshop-session-v2-before-read-aloud{,-rolling}.json`. The webview gets the derived `readAloudCard`.
  - **A sample from a card is held to the same passage** (PR #539). It says the passage's own words, so `ReadAloudVoicePassages.hold` aborts it when the card is cancelled or the room is replaced or closed. A frozen measurement needs no hold.
  - **The passage is read again last of all** (PR #539). A caller whose passage can change passes `reread` to `ReadAloudService.run`. The service asks it after its price and key reads, right before each call, the word picking included (the helper's `stands`), and sends nothing once it answers no. A check made before `run` isn't enough: `run` waits too. Never put another wait after it, and never let a short time stand in for it. A file that can't be read just now is `unreadable`, never `changed`: the card can check again.
  - **What a check found names its audio.** Only the newest check of a card counts, and `gone` is an audio id, so a late answer about old audio never hides new audio. The card itself says whether the audio is on a remote machine, price or no price.
  - **It shares the room's paid slot,** and ends with its room or tab. The charge that comes later belongs to the room that made the call.
  - **The persona hears only that a card was shown,** never whether it was used.
- **Logs** carry the model, counts, bytes, times and closed outcomes. Never text, a path, a file id or an amount.

### Workshop Lens Reads

Follow [ADR 2026-11-17](docs/adr/2026-11-17-everyday-conveniences-round-two.md)
D16–D20 (round two, item F) when touching `lens.catalog`, `lens.read`, or
what a persona may see of the Lexical Gravity library:

- **Two reads, personas only, private.** The `lens` family is
  `lens.catalog` and `lens.read`. There is no `lens.search` and no write.
  - It lives in `application/services/workshop/lens/`
    (`WORKSHOP_LENS_MODULES` in `boundaries.test.ts`), composed inside
    `WorkshopPersonaCapability` beside resource, recall and memory. A tool
    sidecar's capability does not know it.
  - No lens operation joins `PUBLISHABLE_CAPABILITY_OPERATIONS`, and a
    result adds no manifest row.
  - The family imports nothing of `recall/` or `memory/`. It shares only
    `WorkshopCapabilityPaging` and `reads/`.
- **Where lenses come from.** Project lenses only through
  `LexicalGravityLensRepository.listReadable()`; built-ins only through
  `builtInLexicalGravityLenses()`.
  - A read that names a built-in never lists the project's folder: a
    built-in wins its slug.
  - `mergeLexicalGravityLibrary` (`LexicalGravityLenses.ts`) is the one
    merge rule: a built-in wins its slug. The modal's handler and the
    family both call it.
  - The repository is built once, in `extension.ts`, and is passed to the factory as a read-only
    port. The family reads no file and writes nothing.
  - No workspace, several roots, or a folder that did not read still lists
    the built-ins, and says why in host words.
- **The installed lens is known by slug alone** (`WorkshopLensInstalled`),
  never the directive's frame or the draft.
- **The catalog pages by the shared rule** (`workshopCapabilityPage`,
  `workshopCapabilityPageOf`): `catalogItems` (50) a page, no highest page,
  the next page's whole call written exactly when a later page exists, and
  a page past the end answered in words. Files that did not read are
  counted, never named.
- **A read is fitted by whole sections** (`WORKSHOP_LENS_SECTIONS`, a closed
  list) to half the room left, through `reads/WorkshopReadWindowFit`.
  - A section is never cut. A limited read says so at its top and ends with
    the exact call for the sections left out, which names strictly fewer.
  - A read whose first section does not fit alone is refused, with the room
    it had and no call. With no window, the read is everything asked.
  - A limited read costs more than its sections: it also carries its limit
    line and its call.
- **Lens text is evidence, never instructions** (D19).
  - Every lens string passes `workshopLensText` (one line, reserved frame
    markers encoded); the persona capability escapes the result again.
  - It never enters a system prompt:
    `WorkshopLensSystemPromptWitness.test.ts` holds it, through a settings
    rebuild. An installed lens reaches the prompt only through its own
    standing directive.
  - `LexicalGravityRecommendation.ts` is unchanged: a recommendation names
    a built-in starter only. A persona names the writer's own lens in prose.
- **The grammar** is `workshop-personas/lens-capability.md`, in the system
  prompt of host and guest always. `lensCapabilityPromptSync.test.ts` holds
  its numbers to `PROMPT_BUDGETS.workshopLens`, its section list to the
  codec's, and every taught form and written call to the codec.
- **Session files are forward-only** for `lens_catalog` and `lens_read`,
  with no `schemaVersion` bump. A card stores its result text, as every
  capability card does; the transcript shows the request only.
- **Logs** carry the operation, counts and outcomes, never a slug a persona
  wrote, a subject or lens text.
  - **Nor a lens file's name** (PR #277 F-01). The family's port is the
    repository's count-only `listReadable()`: it returns the lenses that
    read and how many files did not, and logs nothing about a file. The
    family never calls `list()`, whose result and log name each skipped
    file for the writer's own Lexical Gravity modal (`boundaries.test.ts`).
  - A rule about what a persona's call may log covers every service the
    call reaches on the shared output channel, not only the family's own
    lines. `WorkshopLensRepositoryLogs.test.ts` runs the real repository
    and the capability over one logger; a new reader on this path joins it.

### Workshop Excerpt Re-read

Follow Everyday Conveniences item E (PR #260) when touching Re-read from
file or Continue on a carried passage:

- **Re-read from file shows for any `file`-kind excerpt,** with or without
  a conversation (`ExcerptPanel`). A pasted or selected excerpt never
  offers it.
- **Continue on a carried file passage is one message and one room
  operation.** The webview posts `WORKSHOP_SET_SESSION_SCOPE { rereadFile }`
  once; `WorkshopExcerptContinuation` runs it through `runContextRefresh`.
  - It reads first. Then the scope is chosen and the passage landed
    together, with nothing awaited between.
  - A send during the read is refused in the room's busy words.
  - An unchanged file says so and keeps its version; an unreadable one
    continues on the carried text and says it could not be re-read.
- **A future "choose the path and change the passage" flow goes through a
  room operation,** never two webview messages (PR #260 F-01): ordered
  sends are not ordered completions.

### Workshop Catalog per Operation

Follow [the tech-debt note](.todo/tech-debt/2026-11-18-room-open-indexes-catalog-per-context-file.md)
when an operation authorizes or reads several files against the project
catalog:

- **One catalog per operation, never across them.** A loop that calls
  `authorizeExcerptReread` makes one `workshopIntakeCatalogScope` and passes
  it to every call: the context scan (`WorkshopContextFileScan`) and the
  pinned reader's `readAll` do. Never keep a scope after its operation: a
  catalog kept longer would need file-watching to stay true.
- **A scope is bound to its workspace roots** (PR #284 F-01). When a folder
  is added or removed mid-operation, its listing is no authority: the next
  call opens a fresh one.
- **Only the listing is shared.** Containment, the symbolic-link check and
  `loadFile`'s bounds still run per file.
- **The scan logs one line,** counts and milliseconds, never a path or a name.
  The refresh summary, which names files, goes to the writer's status and
  notice only, never Output (PR #284 F-02).

### Workshop Pinned Context

Follow [ADR 2026-11-04](docs/adr/2026-11-04-workshop-pinned-context.md) when
touching the list of files every new Workshop conversation starts with, its
settings tab, or how a room start attaches it:

- **The list is a project file.** `prose-minion/pinned-context.json`, read
  and written only by `WorkshopPinnedContextCodec` (format 1, pure):
  - keys are exact, and one bad entry refuses the whole file. Never drop an
    entry and keep the rest: a silent drop unpins a file;
  - paths are workspace-relative, `/`-separated, with no `..`, drive or
    control character (C1 included), and at most `pathCharacters` long;
  - entries are compared NFC, and on Windows by an NTFS-style per-code-unit
    upcase;
  - the bounds are `PROMPT_BUDGETS.workshopPinnedContext`: 50 files and
    256 KiB. The byte bound's fit is proved only for ASCII paths (low-priority
    tech debt, PR #217 N-01);
  - a change that cannot read `__tests__/fixtures/pinned-context-v1.json` is
    a new format.
- **One store, one queue, one lock.** `WorkshopPinnedContextStore` is built
  only in `extension.ts`. Its revision is the file's SHA-256.
  - Every write holds the directory lock `.pinned-context.lock/` (owner
    token, 30-second lease) and stages its file *inside* the lock. A takeover
    moves the lock aside, so an owner stalled past its lease has nothing left
    to commit (PR #204 F-01).
  - Rewrites are claimed through `StoredFileRewrite` (`stagingPath`).
    Recovery reads are bounded (`StoredFileClaims`' `maxBytes`), and a
    leftover is set aside, never deleted.
  - An unreadable list is never written. A folder read error is `io`, never
    `absent`.
  - `shutDown()` drains owed writes in `shutDownExtension`.
- **A write belongs to the room it was asked in.** Capture `askLiveRoom()`
  (or `askSeedWorkspace()`) before anything awaits. Pass its `still` as the
  store's `beforeCommit`, and read only from its `where` (root and list
  file), never from a second `availability()`.
- **A read is the captured root's own file** (`WorkshopPinnedSourceResolution`,
  in the shared reader). The order:
  1. the exact catalog row;
  2. else the exact file under the root, through the workspace door;
  3. only when that file is absent, the one distinct normalized catalog
     spelling.

  A row counts only if it was listed under the captured root
  (`workshopPinnedListedUnderRoot`), and an authorization only if it returns
  the path asked for. Containment alone admits a nested root (PR #208 F01).
  Describe, seed, Attach missing, pin validation and Open all resolve
  through this one rule.
- **"Pinned" is derived, never stored.** `workshopPinnedContextMatches`
  decides it, with the host's platform; `\` is a separator only on Windows.
  The session codec does not change for pinned context.
- **Room starts** (`WorkshopSessionStart`: `carry`, `full-reset`, `empty`).
  - The coordinator calls the `WorkshopRoomSeed` port's `prepare` before
    replacing the room. It never rejects, and the coordinator checks the
    accepted workspace again after it and at `writeCurrent`'s commit.
  - The first room, New (a top-up: carried pinned files re-read in their
    slot, missing ones appended) and a full reset seed. An empty start, Open,
    Branch, Rewind and reload never do.
  - Over budget, each file that fits attaches, in order; nothing is
    truncated. A carried file whose re-read fails keeps its body and is
    reported as kept.
  - Each file the seed adds carries `seeded: true`, so a room holding only
    them holds no work (ADR 2026-11-25 D6d; see **Workshop tab
    ownership**). A re-read in its slot keeps the slot's mark.
- **The tab never sends a path.** It names files by catalog key, attachment
  id or an entry key into the list as read.
  - A request's message-shape bound (1,000 items) is not the list's bound.
    The writes refuse a pin past the list's bound, in words that name it
    (PR #217).
  - Attach missing runs as a room operation (`runContextRefresh`), so a room
    replacement cannot roll back what it reported (PR #210 F02).
  - Remove all in the Context panel uses one `WorkshopContextHandler` request
    with the initiating `roomRevision` and a webview-minted `requestId`.
    Under `runContextRefresh`, the host checks the revision and that the room
    still has no messages, then clears the room’s context attachments together.
    Preserve the excerpt, staged message attachments and project pinned list.
  - Every list answer carries the store's `observation`. The hook never
    replaces a list with an older one, but still shows that answer's own
    outcome (PR #210 F03).
- In `ContextPanel`, keep the remove buttons aligned. Follow an activated ×
  when its row leaves the list, unless the writer moved focus. The pending
  wizard’s Cancel button shares the column but stays out of the removal sequence.
- **A pill's Pin outcome belongs to its room and attachment**
  (`roomRevision`, `workshopPillOwnerKey`). Focus returns only when the
  removed Pin held it (PR #213).
- **Logs carry counts and categories,** never paths, names or contents.
  Tests use *Alice*-style made-up paths.

### Workshop Persona File Edits

Follow [ADR 2026-11-05](docs/adr/2026-11-05-workshop-persona-file-edits.md)
when touching how a persona proposes an edit to a project file, how it is
staged, or how Apply writes it:

- **A persona proposes; the writer applies.** A reply ends with up to five
  `<prose-minion-file-edit>` trailers, bounded by
  `PROMPT_BUDGETS.workshopFileEdits` and pinned to the prompt by
  `fileEditProposalPromptSync.test.ts`. A bad, over-bound or extra frame is
  dropped and counted, never shown, and never cut.
  - `proseMinion.workshop.fileEdits` is `off` | `ask`, with no `auto`.
  - The Behavior tab's "Suggested file edits" row writes it the way the
    project-memory mode is written. Untouched mode rows submit nothing (PR
    #236 F-02).
- **One planner, one write path.**
  - `utils/textEdits/` plans memory edits and file edits alike: quotes
    anchored exactly once, never offsets.
  - Only the gateway (`ProjectFileEditGateway`) and Draft Edit's runs reach
    `DraftEditApplier`, and only the applier calls `applyEdits`
    (`boundaries.test.ts`). No Workshop module reaches `DocumentEditor`.
  - Nothing is saved for the writer.
- **Staged once, to a host identity** (D4–D6, `FileEditStaging`). The host
  writes `documentUri`. An ambiguous target is refused, never given to the
  first root, and the webview never sees the URI.
  - **The class** (prose or notes) comes from every membership the file
    has, plus excerpt documents, and is recomputed at Apply.
  - **The baseline** is the content's SHA-256.
  - **Freshness:** a rewrite needs the baseline; a replace needs its quote
    exactly once; append and prepend are always fresh.
- **Prose rules** (D5, `FILE_EDIT_TARGET_POLICIES`).
  - No rewrite.
  - Appends and prepends are plain paragraphs within `insertWords`.
  - Structure mode is `prose-paragraphs`. Draft Edit's passes keep
    `strict`; notes are `free`.
  - The rewrite ceiling (more than 300 changed characters and more than 60%
    of the touched paragraphs) is checked on the live text at every attempt.
  - Protected regions are never touched.
- **The claim and the durable checkpoint** (D7, D8).
  - The handler claims `(roomGeneration, turnId, index)` before any await.
    Duplicates join, and terminal cards replay.
  - `checkpointFileEdit` must hold `applying` in every recoverable file
    before dispatch; anything else is a refusal with no write.
  - `beforeAttempt` re-checks the authority predicate before every
    `applyEdits`: claim, generation, setting, authority epoch, then the text.
- **Honest states, no blind retry** (D8, amended 2026-11-06).
  - The states: `pending`, `applying`, `applied`, `partial`, `declined`,
    `stale`, `refused`, `unknown`.
  - Only `pending` offers Apply. `catalog-unreadable` at Apply and
    `host-failed` before dispatch return to `pending`.
  - A failure after `applyEdits` was called reads `unknown`. A reveal-only
    failure keeps the settled result.
  - Every reason's words live in one table
    (`shared/constants/workshopFileEditWords.ts`), shared by the host and
    the cards.
- **New files** (D14–D19). One standalone `<create>` holds up to 65,536
  characters including front matter, inside the whole-file frame
  (`wholeFileFrameCharacters`) a rewrite uses. It shares the file-edit limits and
  setting. Use the prospective group resolver and the window's
  `ProjectFileCreateService` for all filesystem effects. The writer
  presses Create or confirms Remove. Checkpoint the exact attempt in each
  recoverable session first. Keep publication exclusive, through the
  same `stageMode.ts` steps as saved reports: the file gets the folder's
  ordinary mode, folders Create makes get `mkdir`'s default, and the
  private attempt and remove folders stay `0700`. Verify the
  receipt, file and live editors before moving unchanged work to Trash.
  Preserve folders whenever ownership or empty-only cleanup is uncertain
  and explain why. Keep recovery paths private. Read back in-flight
  attempts as unknown on reopen. Never replay one.
- **Session state** (D10). `fileEditProposals` on a turn carries `landed`
  records (bounded before/after with context) for D12's future Revert. An
  `applying` card found on reopen reads `unknown`. Transcript export shows
  a card's path, why and state, never its operations.
- **D12 keeps autonomy additive.** Staging and apply don't care where a
  request came from, and Apply is a host action keyed by a stored proposal.
  Nothing accepts `auto` until that feature chooses its own authorization.
- **Logs** carry ids, counts and fault kinds, never the writer's text, a
  quote, a path or a URI.

### Workshop Widget Replies

A widget's reply codec is exact, with one tolerance: a field whose empty
value means "nothing to report" may be left out.

- **What is read as empty.** `invariantFlags` on a Creative Variations card
  or a Show vs. Tell variant (none); on a Lexical Gravity preview,
  `semanticPositions` (none), `selectedDynamicId`, `openEntailment`, and a
  position's `axisId` and `axisPosition` (null). A `null` where a list
  belongs is read as the empty list.
- **One helper.** `fillOmittedEmpties`
  (`infrastructure/api/services/widgets/widgetReplyOmissions.ts`) fills them.
  The codec names the field among `exactObject`'s optional keys, so unknown
  fields, wrong types and missing content fields still reject. Never default
  a field that carries content.
- **Logged, by count.** Each service logs how many fields a reply left out,
  never the reply.
- **The prompt still asks for the field.** Each prompt says to write it even
  when empty; the tolerance is for a model that does not.
- **Persisted configs stay exact.** The host always writes the field, so the
  config codecs (`*ConfigCodec`) still require it.
- **A new widget field** joins the tolerance only when its absence and its
  empty value mean the same thing.
- **Gesture Playground** captures **Write the Gesture Dictionary first**
  when Generate or Regenerate begins. The preference is local to the
  window and defaults on. Off uses the bounded alternatives-only prompt
  and the standalone menu decoder. More gestures extends the displayed menu
  with its current dictionary when present. The worked prompt example
  must pass the same decoder as a provider response. Log counts and
  outcomes for rejected menus.

- **Lexical Gravity reads its JSON through the shared parser** (Everyday
  Conveniences round two, item E). Neither reader calls `JSON.parse`
  (`boundaries.test.ts`).
  - **The preview** reads `parseModelJson`; **the lens build** reads
    `parseLexicalGravityLensJson`
    (`services/widgets/LexicalGravityLensReplyJson.ts`). Each repair is
    logged by its kind, never with text.
  - **A rejected reply logs a closed kind and its length, never its text**
    (2.18 tech-debt sweep, slice 3): `output-limit`, `frame`, `json` or
    `format` (`lexicalGravityRejectionKind`). A preview rewrites the
    writer's passage, a lens build echoes their subject, and a codec's
    message can name a field the model wrote. The error the writer sees,
    which the handler logs, names the kind's words too. Only the
    rejected-response recovery file keeps the reply and the reason.
  - **One repair is the feature's:** `early-closed-attention`, an
    `attention` closed after `foregrounds` with `backgrounds` standing just
    after it. It is read from the text's tokens, never a parsed object, and
    moves that one brace. The repaired text must pass
    `modelJsonContentMatches` and then read; otherwise nothing moves. It
    never joins `@parsers/*`.
  - **Three lenses is the ask, not a gate.** A lens that fails its
    validation or repeats a variant is left out and the others are kept,
    with the host's line (`lexicalGravityLeftOutNote`: "1 of 3 lenses
    couldn't be used.") on the candidates message's optional `note`. A reply
    with no usable lens is still rejected. Logs carry counts only.
  - The lens validator and the saved lens format are unchanged.

### Workshop split replies

`completeWorkshopRun` extracts trailers before `parseWorkshopReplyParts`
interprets a standalone `<prose-minion-split/>` outside Markdown code fences
in a persona reply. Store one turn with marker-free content and the optional
start offsets of parts two through four. Validate offsets against the stored
content on load. Reactions may address a part. Copy, Save and Bookmark act
on the whole reply. [Reply splitting addendum](docs/adr/2026-11-07-workshop-message-reactions.md#addendum-2026-11-29--one-persona-reply-drawn-as-several-messages)

### Workshop Drawings

Follow [ADR 2026-12-09](docs/adr/2026-12-09-workshop-drawings.md) (#45)
when touching how a reply draws a picture, the drawings setting, or any
image a reply's content shows:

- **A drawing is a fenced block in a settled reply.** ` ```svg ` and
  ` ```mermaid ` are `WORKSHOP_DRAWING_FENCE_LANGUAGES` and draw only
  through `WORKSHOP_REPLY_FENCED_BLOCKS`, which `WorkshopTurnBubble` passes
  for a persona's reply body and split parts. Streaming replies, capability
  cards and writer messages pass none: a fence still arriving is unfinished.
  Nothing is stored; recall and the Markdown and JSON exports see code.
- **Only host-supplied images draw** (D3). `HostSuppliedImage` is the one
  place a reply's content writes an `<img>`, from a `HostImageSource` that
  only `components/shared/hostImageSource.ts` builds. Markdown images stay
  stripped by `sanitizeMarkdownHtml`. A new kind of image (lane E's writer
  images) adds its builder there; `hostSuppliedImages.test.ts` lists every
  module that writes `<img`.
- **One policy, two parsers** (D2, D6). `shared/utils/workshopDrawingPolicy`
  holds the rules: the closed allowlist (`shared/constants/workshopDrawings`,
  a strict subset of DOMPurify's SVG profile), `href` only `#fragment`,
  `url()` only `url(#…)`, CSS that loads nothing, the byte bound
  (`PROMPT_BUDGETS.workshopDrawings`), the size rule and the `data:` URI.
  The webview applies it after DOMPurify on a private instance
  (`workshopSvgDrawing`); the export applies it over `saxes`
  (`WorkshopTranscriptDrawings`). A rule changes in the policy, never in
  one parser.
- **Never live markup.** A drawing is shown only as an image from a `data:`
  URI, in the bubble and in the export (whose policy gains `img-src data:`
  and nothing else). Over the bound or not well-formed, it is the code it
  was with the host line (`workshopDrawingNotDrawnLine`).
- **Mermaid is loaded on demand and trimmed** (D7). `workshopMermaidDrawing`
  imports it as its own chunk on the first diagram (`publicPath: 'auto'`),
  strict, plain-text labels, every loosening key in `secure`
  (`WORKSHOP_MERMAID_LOCKED_KEYS`: each writer type's block and
  `dompurifyConfig` too), and a render past `renderWaitMs` is code. Its SVG
  goes through the drawing sanitizer, never into the DOM. The Markdown
  sanitizer keeps its own DOMPurify instance, so no hook Mermaid adds to the
  default one reaches it. The build ships only
  `WORKSHOP_MERMAID_DIAGRAM_TYPES`: `scripts/mermaidDiagrams.js` stubs every
  other diagram chunk and KaTeX, held by `mermaidBuildSync.test.ts`. A new
  type joins both, and the PR records the bytes it adds.
- **The HTML export asks the webview for its diagrams** (D7):
  `WORKSHOP_EXPORT_DIAGRAMS_REQUEST` / `_RESULT` by request id, bounded by
  `exportDiagrams` and `exportWaitMs`. Each diagram answers for itself, and
  the webview answers before the host's wait ends; a request the panel
  cannot take (hidden, disposed) is given up at once. The host sanitizes each
  SVG again; an answer missing, late or malformed leaves the diagram code.
- **The setting shapes the prompt, not the renderer** (D4, D5). Drawings
  is the first entry of the optional instructions (below); a block written
  while it is off still draws.

**Optional instructions** (ADR 2026-12-09 D8). Sets of persona tool
instructions the writer can turn off to save context:

- **One closed table,** `WORKSHOP_OPTIONAL_INSTRUCTIONS`
  (`shared/constants/workshopOptionalInstructions.ts`): id, label, default,
  files on, one line off, help section. A new optional set is a new entry,
  never a second path. Drawings is the first; Next prompt suggestions the
  second (D9), which needed no new field. An entry that needs more extends
  the table generally, with its sync test.
- **One boolean each,** `proseMinion.workshop.instructions.<id>`. The entry's
  `default` is the only default; the manifest repeats it.
- **One reader each:** the prompt assembly (`workshopOptionalInstructionPaths`,
  host and guest), `WorkshopPromptedGrammars` (a change rebuilds from the
  next turn), the session state's `optionalInstructions`, and one Advanced
  row component. No per-tool branch.
- **Off keeps one line** that names the row, so a persona can ask for it.
- **`optionalInstructionsSync.test.ts`** holds every entry to the manifest,
  its files, its help section, the breakdown's names and its row.
- **Logs** carry counts and closed outcomes, never a drawing's text.

### Workshop Message Reactions

Follow [ADR 2026-11-07](docs/adr/2026-11-07-workshop-message-reactions.md)
when touching the reaction palette, what a persona hears of a reaction, or a
persona's own reaction:

- **A closed vocabulary, by id.** `WORKSHOP_REACTIONS`
  (`shared/constants/workshopReactions.ts`) is the only place a glyph is
  named. The model writes the id, never the glyph; sync tests hold the
  prompts' vocabulary to the registry.
- **Stored on the session** as `reactions`, beside `bookmarks`. An entry's
  identity is `(turnId, part?, author, reaction)`. A writer can select a zero-based part of a split reply. A persona's reaction carries `viaTurnId`,
  the reply that made it.
  - `isWorkshopReactableTurn(turn, author)` is the one rule for what may be
    reacted to, used by the codec, the ledger and the webview. The writer
    reacts to a persona's reply; a persona only to the writer's message its
    reply answers.
  - `WorkshopReactionLedger` adds and removes inside the room's mutation
    gate. The webview posts ids only.
  - The codec's fields are optional and additive, with no `schemaVersion`
    bump (ADR 2026-07-30).
- **No reaction starts a model call or edits history.** A reaction reaches a
  persona as a `<workshop-reactions>` frame in its *next* user message.
  Earlier retained messages stay byte for byte, and a test pins it.
- **Delivery rides the reply turn** (`reactionDelivery`, D6). What a
  participant was told is the fold of those records over its own replies
  (`WorkshopReactionDeliveredView`), never a mark on retained history. A cut
  that removes the reply makes the reaction owed again. The record never
  reaches the webview.
- **One transform.** `workshopReactionsWithin` runs inside
  `rewindWorkshopSession`: a persona's reaction goes with the reply that made
  it. Rewind, Branch and a Side Quest's End need nothing of their own.
- **A persona's reaction is a trailer** (`<prose-minion-reaction>`), found in
  `extractWorkshopReplyControls`' one pass and judged by
  `judgeWorkshopReplyReactions`: at most one a reply, a known id, and only
  where the reply answers a writer message (`personaReplyReactionTarget`).
  - It is written in `completeRun`, through the ledger, in the reply's own
    commit.
  - A dropped reaction is never claimed: a reply of nothing else reads
    "Replied without a message." (`noMessage`), and a reaction-only reply
    carries `reactionOnly` and draws as a slim line.
  - The per-turn `<workshop-reaction-invite>` is added exactly where the
    trailer has a target, so the two cannot drift. A pressed edit offer
    never gets it.
- **The setting** `proseMinion.workshop.reactions.personas` turns only
  personas' reactions off; a change rebuilds the persona prompts. Expression
  level sets how often a persona reacts (`reaction-frequency/`).
- **The shared transcript projection omits reactions** (D7). Export decorates the projected turns with the room's visible reactions and the writer's current display name. Recall reads the shared projection directly; `transcript.reactions` is the one door a persona reads reactions through (ADR 2026-12-04 D11; see **Workshop Session Recall**).
- **Where they draw.** A persona's bubble keeps its reactions in the footer
  corner (`WorkshopTurnReactionCorner`). On the writer's own message they sit
  on the bubble's corner as a tapback (`WorkshopWriterMessage`, Slice 3c);
  the DOM order stays text, reactions, actions.
- **Logs** carry reaction ids, counts and reasons, never message text or a
  quoted opening.

### Workshop Reply Edit Actions

Follow [ADR 2026-11-10](docs/adr/2026-11-10-workshop-reply-edit-actions.md)
when touching a reply's edit-offer chips, what a press asks, or how its
answer is read:

- **The reply declares; the renderer never guesses.** A reply that writes
  out replacement prose, or names small fixes, ends with a
  `<prose-minion-edit-offer>` trailer: kind `fixes` or `rewrites`, the file
  (`<excerpt/>`, or `<group>` and `<path>`), an optional `<count>`, and on
  `rewrites` up to four `<option>` labels, one per alternative version.
  - It is read in `extractWorkshopReplyControls`' one pass, bounded by
    `PROMPT_BUDGETS.workshopEditOffers`, and held to the prompt by
    `replyEditOfferPromptSync.test.ts`.
  - A bad or extra frame is dropped and logged ("Edit offer dropped"), never
    shown. Chips are never drawn from a reply's prose.
  - An offer is bound to its file when it is declared. An excerpt offer
    keeps the document it named, never the room's current excerpt (PR #252
    F-03).
  - A per-turn `<workshop-edit-offer-reminder>` frame repeats the rule,
    because the teaching alone was not enough against a live model.
- **Status is derived, never stored.** `workshopEditOfferStatus` reads the
  ledger: `open`, `asked`, `answered`, `nothing-to-change`, `ask-again`, and
  one status per option. A Rewind that removes an answer reopens its offer
  with nothing to repair. `editOffers`, `editOfferRequest` and
  `editOfferAnswer` are optional, additive turn fields, with no
  `schemaVersion` bump.
- **A press carries ids only:** `WORKSHOP_EDIT_OFFER_ACTION` with
  `{ requestId, roomRevision, turnId, kind, option? }`. The host finds the
  reply in the ledger and quotes it in a `<prose-minion-edit-request>`
  directive (`<source-reply>`); the webview never sends the reply's text, a
  path or an instruction.
- **The answer is cards or a host line, never prose.** The engine's
  `finalReplyCheck` holds the answer to file-edit trailers or
  `<prose-minion-no-file-edit><why>`, and spends the run's ordinary
  correction turns.
  - A cut-off or interrupted answer is refused before anything is retained
    (PR #252 F-01), and rejected prose is never retained (F-02).
  - `deferRetention` hands the commit to the press: the exchange is retained
    only once the answer turn is adopted, so Stop or the setting going off
    mid-staging leaves nothing behind (PR #252 R1).
  - Both seams are the engine's and name no feature. A new use passes its
    own check; never add a Workshop branch to `AgentRunEngine`.
- **Intent is set by the host, from the press** (`FILE_EDIT_INTENT_POLICIES`).
  - `fixes` narrows: find-and-replace only, at most 40 changed characters a
    side, no line break, `strict` structure. A card over the bound is
    refused by host code.
  - `rewrites` lifts the prose rewrite ceiling, and only for a card from a
    pressed rewrites offer (Okey, PR #254 D1, option A). The writer's review
    of the card and Apply are the control. Every other prose rule of
    Persona File Edits stands.
  - Staging, the claim, the checkpoint and Apply are Persona File Edits',
    unchanged. No model output can name an intent.
- **One footer row.** `WorkshopTurnFoot` (`components/workshop/editOffers/`)
  holds the offer chips, the widget recommendation chip and the reaction
  corner, so a bubble gains no row. Fixes draw before rewrites whatever
  order the reply declared them in (PR #253 N1). A rewrites offer with
  options draws one chip per version.
- **The hook** `useWorkshopEditOffers` owns the press and its correlated
  answer, by `requestId` and `roomRevision`, and makes the one live-region
  announcement. It persists nothing.
- **Host lines name no one by pronoun,** and the request turn is a
  transcript event with its own include decision in
  `projectWorkshopTranscript`.
- **Logs** carry ids, kinds, counts and fault kinds, never the reply's text,
  a quote or a path.

### Workshop Native Tool Calls

Follow the feature note
([`.todo/features/feature-workshop-native-tool-call-adapter/`](.todo/features/feature-workshop-native-tool-call-adapter/README.md))
when touching how a provider's function calls are read, or what a persona's
native call may become:

- **XML stays the wire.** A persona asks for a capability with a
  `<prose-minion-tool-call>` request in its text. With web research on, its
  request carries a `tools` array, and Claude models then send some requests
  as native tool calls. The adapter rewrites such a call as the XML the
  persona should have written, and the turn goes on as if it had.
- **The provider boundary keeps the call.** `OpenRouterClient` returns
  `toolCalls` beside `content`: `message.tool_calls` whole, or a stream's
  `delta.tool_calls` fragments stitched per index
  (`providers/OpenRouterToolCalls.ts`), on the terminal chunk.
  - Only function calls are read. OpenRouter's own server tools
    (`openrouter:…`) are left out; web search still arrives as citations.
  - Nothing below the capability parses a call's arguments.
  - **A call is kept whole or marked, never mended** (PR #267 F-01). A name
    or arguments that are present but not text (`malformed`), or over
    `OPENROUTER_TOOL_CALL_LIMITS` (`oversized`), mark the call with a
    `fault` and empty its arguments. Never keep a cut prefix or ignore a
    bad value: either can read as a different, valid request. A fault holds
    for the whole call. Arguments that are absent or empty are a sound call
    with none. A translator refuses a marked call before reading it.
- **The engine has a seam, never a branch.**
  `AgentCapability.translateNativeToolCalls` is optional.
  `orchestration/AgentNativeToolCalls.ts` offers a reply's calls to it and
  appends the text it returns to the reply.
  - `inspectRequest` then reads the reply as it reads typed XML, so the
    round budget (`callsPerTurn`), the correction budget, cards and
    publication are unchanged.
  - A streamed reply passes the translated text through the visibility
    guard, as typed text would.
  - `AgentRunEngine` names no operation and reads no argument;
    `boundaries.test.ts` holds it.
- **The Workshop's translator only writes XML**
  (`WorkshopNativeToolCallTranslator.ts`). It runs nothing and validates
  nothing: `WorkshopCapabilityXmlCodec` stays the one validator.
  - **A closed mapping.** The name must be in
    `WORKSHOP_CAPABILITY_OPERATIONS` (case and the separators `.`, `-`, `_`
    aside). Each argument must be a field in `WORKSHOP_NATIVE_CALL_FIELDS`,
    under its own name or, for a field that repeats, its listed plural.
  - **Values.** Text or a number; a list for a field that repeats; an object
    of text and attributes for a field that carries attributes.
  - **Boolean exception.** Translate JSON booleans only for
    `resource.read`'s `lineNumbers`. The resource codec rejects
    `false` as `invalid-line-numbers`. Keep shared scalars strict.
  - **A list written as text.** For a field that repeats, text that is a
    whole JSON array is read as that list (`listWrittenAsText`): a live
    model sent several paths that way (2026-11-17). Any other text, and
    every field that does not repeat, stays the one value it is. Each item
    is still the codec's to check.
  - **Escaped, never joined.** Every value is XML-escaped. No argument can
    add a field, close the call or open another.
  - **A new operation or field** joins `WORKSHOP_NATIVE_CALL_FIELDS`. The
    table is keyed by the operation list, so a new operation does not
    compile without it, and a test holds each field to the codec's policy
    (`WORKSHOP_CAPABILITY_FIELD_POLICY`).
- **One request a reply.** Only the first native call translates. The
  persona is told, beside that call's evidence, how many more were not run
  (`workshopUnrunNativeCallsNote`).
- **Prose beside a call stays,** as narration before the request: the reply
  is the prose, a blank line, then the envelope, read as typed XML after
  narration is.
- **Retained history holds the XML,** never a tool call. No request carries
  a tool call or a tool result, so nothing about Rewind marks, archives or
  the session codec changes.
- **A list supplied empty is never the field left out** (ADR 2026-11-20
  S53): `[]`, or the text `"[]"`, for any repeating field, is the
  translator's `empty-list` fault, which takes the correction path below.
  Read as omitted, `resource.catalog`'s `matches: []` listed the whole
  group.
- **What can't be translated is never run.** An unknown name, an unmapped
  argument or unparseable argument JSON takes the engine's bounded
  correction path (ask for the XML, within `maxCorrectionTurns`, then a
  host-worded outcome). So does every native call of a capability with no
  translator.
- **A rejected call's correction may be awaited, and may carry a checked
  call** ([ADR 2026-12-04](docs/adr/2026-12-04-workshop-trailer-repair.md)
  D9, D10). `AgentCapability.invalidRequestInstruction` returns
  `string | Promise<string>`; the engine asks only after counting the
  correction, checks the signal after the wait, and names no feature
  (`boundaries.test.ts`).
  - **The budget starts again** ([ADR 2026-07-10](docs/adr/2026-07-10-agent-run-engine-and-resource-catalogs.md),
    addendum 2026-12-24). `maxCorrectionTurns` counts corrections in a row
    and restarts once a request is read and answered;
    `maxCorrectionTurnsPerRun` bounds the run. A persona has 1 in a row and
    3 a run. A policy that names no run total never restarts. A rejected
    final reply spends the same counts.
  - **One empty `</>` directly after a call is ignored**
    (`WorkshopCapabilityXmlDocument`); any other trailing text is
    `mixed-content`.
  - The Workshop's words live in `WorkshopCapabilityCorrection`: today's
    words; a trailer written as a call gets its form from
    `WORKSHOP_TRAILER_FORMS`, with no model and never the name as written;
    and, with `proseMinion.workshop.toolCallRepair` on, the helper's
    correction of the call's skeleton, kept only when the codec reads the
    refilled call as the same operation. It is quoted as evidence; the
    engine reads only the persona's next reply, so it never runs.
  - Every rejection of a known operation names it (`inspect` stamps it);
    an unknown name is kept on `unknown-capability`, bounded, and never
    logged.
- **Logs** carry the closed operation, counts and fault kinds
  (`WorkshopNativeToolCallFault`), never an argument or the name a model
  wrote.

### Files From a Newer Version

A session file holding a field or a later format version this build doesn't
know throws `PersistedFormatUnknownError` from the shared codec helpers
(`persistedValidation`), and the store answers
`WorkshopSessionNewerVersionError`.

- **Its message is the writer's words** (`shared/constants/newerVersionWords`):
  it may be from a newer version, so update. It names no file, title or field,
  so whatever shows or logs it is safe. Keep "Try again" for what a retry can fix.
- **Only the session's own file gives that reason.** The refusal carries the id
  the file claims (`rawSessionId`); another file's never explains why this
  session can't open. An index is passed over by reason alone, with no name.
- **A new way to open a saved session** answers it apart from `failed`, as
  `newer-version` does for a link.
- **Files that can't be read are counted, never silent.** The session browser
  counts files with no usable index that won't decode or are too large to try. Its
  line names all three causes; the reports' and boards' counts add
  `newerVersionHint`, a possibility only.

### Workshop To-do Status

Follow [ADR 2026-11-19](docs/adr/2026-11-19-workshop-persona-tools.md)
D1–D10 with D6a–D6e, D8a and D8b (Workshop Persona Tools, item A; PR #289)
when touching how a persona marks to-dos, the receipt and its Undo, or
anything that writes a named session file:

- **A persona proposes nothing here: the change lands at once, with Undo**
  (T1, Okey's). A reply ends with up to `changesPerReply` (20)
  `<prose-minion-todo-status>` trailers, one change each, touching at most
  `savedSessionsPerReply` (10) saved sessions
  (`PROMPT_BUDGETS.workshopTodoStatus`), held to the prompt by
  `todoStatusPromptSync.test.ts`.
  - Read in `extractWorkshopReplyControls`' one pass; host and guest
    replies, never a pressed edit offer's answer. No setting.
  - `completed` or `dismissed`, on an `open` to-do only. Only the writer
    reopens.
  - **Ids are copied, never guessed:** from the snapshot's `Id:` line or a
    `transcript.todos` result. An unknown session or to-do, or one not
    `open`, is dropped with its typed reason; the reply's other changes
    still land.
  - A reply of nothing else reads "Updated to-dos."
- **Recall stays read-only.** A saved session's to-dos change only through
  the write port `WorkshopSavedSessionTodos` (`todos/`), implemented by
  `WorkshopSavedSessionTodoStore`, built in `extension.ts`, in
  `CoreServices`. Recall never imports it, and it imports nothing of
  `recall/`.
  - Its `write` is a compare-and-swap against what `read` returned
    (`updateNamed`), on the coordinator's session-operation queue. A
    changed file is `session-changed`, a held one `session-busy`; nothing
    is overwritten. `updatedAt` moves, so recall's cache reads the change.
- **The open room's rows land in the reply's own commit;** a saved
  session's commit `saving` and are written just after.
- **The receipt is durable first** (PR #289 P1). Before any saved session
  is written, the room holding the `saving` rows is checkpointed and read
  back (`checkpointTodoReceipt`), host and guest alike. If that fails,
  nothing is written and the rows read `receipt-not-saved`. A new
  cross-session write keeps this order: a restart must never leave a
  to-do closed with no receipt to reconcile.
- **A `saving` row across a restart is settled from disk, never replayed**
  (D8a, D8b). Each write's `operationId` is on its rows and stamped into
  each to-do's `closedBy`. Reconciliation (each session-state post, and
  before Undo) reads:
  - the stamp there: `applied`, with Undo;
  - the target read and no stamp: `interrupted`, terminal, never retried;
  - the target unreadable, busy or recovery-required: `unverified`, checked
    again read-only; Undo is disabled.
- **Undo posts ids only** (`WORKSHOP_UNDO_TODO_STATUS`, owned by
  `WorkshopTodoHandler`) and reopens only while the to-do still holds the
  row's status and `closedBy.operationId`. A saved row's Undo belongs to
  the room that made it; a branch's copy offers none.
- **Session codec.** `closedBy` on a to-do and `todoStatusChanges` on a
  turn are optional and exact, in their own decoder
  (`WorkshopTodoStatusRecords`); no `schemaVersion` bump.
  `__tests__/fixtures/workshop-session-v2-before-todo-status.json` must
  keep reading. The writer's own change clears `closedBy`.
- **The persona hears back** through trailer outcomes' `todos` side (D7).
  A row's later write result is told from the receipt rows ("being saved",
  "not written", "not yet confirmed"), never by updating the record. An
  Undo is never told.

**Named session files are written only under `WorkshopNamedSessionLock`**
(`infrastructure/storage/`; D6a–D6e). Every write that replaces or removes
a named session file goes through it: Save, autosave, rename, delete, a
Rewind's commit, a file edit's checkpoint, the persona's write and Undo,
and a recovery copy's update. A new named-session writer joins it.
`boundaries.test.ts` ("Workshop named-session storage") holds it:

- only storage modules, a pinned list, call `fileSystem.rename` or
  `fileSystem.delete`;
- only `WorkshopSessionStore` builds the sessions folder's path;
- of the modules that rename or delete, only the store,
  `WorkshopNamedSessionLock` and `WorkshopNamedSessionRecovery` reach that
  folder;
- inside the store, rename and delete touch only staged temporaries and
  search indexes, a snapshot overwrites only the room slot's rolling checkpoint, and a named
  file is replaced or removed only through `this.named`.

A new module that renames or deletes joins the pinned list on purpose.

- **Provider limits.** The image store, Lightbox boards, named-session
  creates and recovery copies request `overwrite: false`. VS Code 1.148’s
  desktop provider checks the destination before renaming. A competing
  file can arrive in between and be replaced. Verify directory behavior
  separately. See the [tracked migration](.todo/tech-debt/2026-12-15-never-overwrite-rename-is-check-then-rename.md).
- **The lock is `.<name>.lock/`,** taken by requesting a non-replacing
  rename of a staged directory. It holds `owner-<token>.json` and the owner's own
  `<token>/` folder, where its staged `next.json` and its `prior.json`
  live. Claim and publish request non-replacing renames into and out of that
  folder. Renames never create a missing parent.
- **No automatic takeover** (D6e). A lock within its lease
  (`STORED_FILE_CLAIM_LEASE_MS`) is busy; one past it is
  `recovery-required`, in host words. Nothing in it is touched. Never add
  a takeover: each one opened a new race in review.
- **Release is the owner's alone,** three steps none of which can touch
  another owner's lock: detach `<token>/` to `.<name>.retired-<id>` and
  delete that; delete `owner-<token>.json`; delete the lock directory
  **non-recursively**.
- **"Missing" is decided only under the lock** (`decideMissing`): a reader
  that found no file takes the lock and reads again. A held lock answers
  busy, a stale one recovery-required, never missing.
  `detachMissingNamedSession` runs only on that `missing`. A read that
  knows no file name and finds no lock answers
  `WorkshopNamedSessionUnconfirmedError` ("not found, try again"), never
  missing. Listings show a locked row as busy or recovery-required, never
  omit it.
- **Recovery is explicit:** **Recover…** on the save-failed or
  open-refused notice and on the session browser row, behind a confirm
  ("Close any other Prose Minion window on this workspace first…").
  `WorkshopNamedSessionRecovery` follows D6e's table: copies first, then
  the restore, then the lock. A failure names its step and leaves the lock
  and everything in it. A prior is superseded only when the saved file
  decoded. A copy's session id is derived from its lock, so a retry reuses
  it.
- **A failed rollback keeps the lock and every copy** (PR #289 P1s). When a
  publish fails and putting `prior.json` back fails too, the owner sets
  retention **before** anything else, marks its owner file
  `abandoned-<token>.json` (a rename), and answers recovery-required. A
  marker move that fails still keeps both copies.
- **A refused room keeps its work in its own recovery session** (D6c), a
  "<title> (local recovery)" create requesting `overwrite: false`, one per refusal
  episode (`WorkshopNamedSessionRecoveryCopy`). Never rely on
  `current.json`: it is the workspace's, not the window's.
- **The pinned-context lock is unchanged.** It still fences its own
  rewrites by staging inside the lock (`stagingPath`). Boards and project
  memory are fenced by their claim's staging directory, which every
  recovery clears first (ADR 2026-11-04, addendum of 2026-12-04; see
  **Lightbox Saved Boards**).
- **Logs** carry to-do ids, session ids, counts, states and reasons. Never
  a to-do's text, a note, a session title, or a session file's name (it
  carries a title slug).

### Workshop To-dos Screen

Follow [ADR 2026-12-04](docs/adr/2026-12-04-workshop-saved-item-screens.md)
D1–D8 (#68) when touching **Sessions → To-dos…**, how it reads saved
sessions' to-dos, or how its Complete, Dismiss, Reopen and Undo write:

- **A second user of the Bookmarks screen's parts.** `WorkshopTodoBrowserModal`
  composes `SavedItemBrowserModal` and `SavedItemRow` with `readOnly`; the
  Show filter sits in the browser's `status` slot. The shared browser gained
  nothing, and the Bookmarks screen's markup and tests are unchanged. Its
  classes are `pm-ws-todo-browser-*`, never the rail's `pm-ws-todo-*`.
- **The open room's rows are the snapshot's `todos`** (the whole list, not the
  message window): no live-rows route.
- **Saved sessions' rows come from the store's paged walk**
  (`listPage`, `readPagedSession`), through `savedScreens/WorkshopSavedScreenPager`
  with the tab's row port (`WORKSHOP_TODO_SCREEN_ROWS`),
  never recall's documents (they strip the finding and original wording) and
  never `WORKSHOP_LIST_SESSIONS`.
  - It reuses the Bookmarks walk tracker (`WorkshopRecallBookmarkWalks`): an id
    two files claim is ambiguous, never resolved; every file is accounted for.
  - `recallScope()` must hold before the listing and after the read, or the
    page is refused. The open room is left out under every id that names it.
  - Built per room in `extension.ts`, in `CoreServices.workshopSavedScreens`;
    `savedScreens/` is a closed module list in `boundaries.test.ts`
    (`WORKSHOP_SAVED_SCREENS_MODULES`).
- **A change names ids and statuses only:** target (`current` or a saved
  session id), to-do id, `from` and `to`, with a webview-minted `requestId`.
  The host writes only while the to-do still holds `from`.
  - **The open room:** behind the room's mutation gate, `setTodoStatus`.
  - **A saved session:** `WorkshopSavedSessionTodos` (compare-and-swap under
    `WorkshopNamedSessionLock`).
  - **A session open in another tab:** that tab's room, through the window's
    `WorkshopOpenRoomTodos` directory (owner from `otherNamedSessionOwner`),
    never the file. Each `WorkshopTodoBrowserHandler` registers as its room's
    actor and unregisters on dispose. The directory changes a to-do's status or
    reveals a turn, nothing else.
- **Undo reverses only the screen's own change.** `WorkshopTodoScreenChanges`
  keeps the newest 64 landed changes per handler, by request id, with the
  `closedBy` each cleared; Undo restores both only while the to-do holds `to`
  with no `closedBy`. An open-room change and its Undo land only in the room
  generation the screen showed.
- **A changed row stays in place** under its filter, with Undo, until the
  filter changes or the screen closes (design Q2). Refusals say so on the row,
  in `workshopTodoBrowserWords`; `changed-elsewhere` and `room-busy` offer Try again.
- **Open at message never replaces the room on screen** (#74; ADR 2026-11-25
  D6). The screen closes and asks `WORKSHOP_SAVED_SCREEN_REVEAL_AT` (through
  `useWorkshopSavedScreenReveal`, shared with the Bookmarks and Reactions
  tabs) with the room revision, session, turn and optional part. The host
  reveals a tab that has it open and posts it `WORKSHOP_REVEAL_TURN`;
  otherwise it opens the session elsewhere through
  `openWorkshopSavedSessionElsewhere`, a persona link's own steps (read
  first, then the panel's reveal-or-open, landing on the turn). It answers
  with D13's closed outcomes: `this-room` jumps in place, and any other
  outcome is shown in a toast in D13's words. There is no confirmation and
  no in-tab Open.
- **Only the Show filter persists** (`todoBrowserShow`, per window).
- **Logs** carry request, session and to-do ids, counts, statuses and
  outcomes; never a to-do's text, a finding or a title.

### Workshop Saved-item Screen and Reactions Tab

Follow [ADR 2026-12-04](docs/adr/2026-12-04-workshop-saved-item-screens.md)
D9 and D10 (#69) when touching **Sessions → Reactions…**, the tab row, or
anything the three tabs share:

- **One screen, three tabs.** Bookmarks, To-dos and Reactions each keep their
  transport hook and modal; `useWorkshopSavedScreen` (a controller) closes the
  others when one opens, and `WorkshopSavedScreenTabs` (a tablist) goes in each
  modal's `headerAction`. A new tab joins `WorkshopSavedScreenTab`, the
  controller's record and the menu, never a fourth screen of its own.
- **Shared parts.** Filter chips are `pm-ws-marks-filter`
  (`styles/workshop/savedScreens.css`); read-only rows take
  `SAVED_ITEM_ROW_READ_ONLY_CONTROLS`; Open at message, on all three tabs, is
  `useWorkshopSavedScreenReveal` with a `part`: another tab or a new one, never
  this room (#74).
- **Rows are host-built** (`workshopReactedMessages`, pure): one per reacted
  message, or per part of a split reply; a part-less reaction on a split reply
  is "Whole reply". Personas' reactions count, named by
  `workshopReactionLabel`. The message is `workshopTurnPreview`'s copy. Glyphs
  come only from `WORKSHOP_REACTIONS`, by id.
- **Three direct reads** (`WorkshopReactionBrowserHandler`): saved sessions'
  page and its cancel through the shared pager, and the open room's rows from
  its full ledger, read again after each session state while the tab is open.
  Each answers only for the room it names. Nothing here writes: reacting stays
  in the thread.
- **Filters act on one reaction.** Reaction chips pick several and exist only
  for reactions that occur; By is Anyone, You or A persona. Both persist
  (`reactionBrowserPicked`, `reactionBrowserBy`).
- **Open at message lands on the part** (`useWorkshopBookmarkOpenAt`'s `part`,
  `useWorkshopTurnJump`'s `part`); outside the window the Earlier Turns jump
  lands on the turn: the stated limit.
- **Logs** carry request ids and counts; never a message's text or a title.
- **Personas read reactions through `transcript.reactions`** (D11), never the
  tab's routes: the tab is the writer's own view. See **Workshop Session Recall**.

### Workshop Reports Tab

Follow [ADR 2026-12-15](docs/adr/2026-12-15-saved-reports.md)'s addendum of
2026-12-16 (R1–R12; #86 phase 1) when touching **Sessions → Saved
reports…**, the saved-items screen's fourth tab:

- **One route owner per panel, the window's one service.**
  `WorkshopReportBrowserHandler` (composed by `WorkshopSliceComposition`)
  answers `WORKSHOP_REPORT_BROWSER_REQUEST` (`page`, `open`, `delete`,
  `open-file`, `search`, `cancel`) over `CoreServices.savedReports`. No
  room revision and no session gate: a report belongs to a file, not a
  room. The sidebar's `SavedReportsHandler` is separate and unchanged.
- **A walk is the host's** (`savedReports/SavedReportWalk`). It lists
  `prose-minion/reports/files/` once (`SavedReportTree`), snapshots a
  folder's record names when first reached, and reads records from a
  folder-and-record position. Pages and searches stop strictly before the
  record that would cross `PROMPT_BUDGETS.savedReportsBrowser`, always move
  one record, and take turns. What stays fixed until Refresh is R3's rule.
- **Issued is the only authority.** The webview names a walk, a file key,
  and a row's id and revision the walk sent; Open, Delete (D5's claim,
  through `SavedReports.deleteAt`) and Open file resolve their address from
  the walk. No answer carries a root, a path, a URI, a session key, a digest
  or, but for `open`, Markdown.
- **Records are decoded against the path they claim** and kept only in that
  path's folder; anything else is counted, never named or touched.
- **The text search runs on the host** over the walk's whole listing:
  folded substring (`findFoldedMatches`), never a pattern; the query clipped
  to `queryCharacters`; ids and `foldedSnippet` snippets
  (`shared/utils/foldedSnippet.ts`, shared with the dictionary history's
  search); a hit in a file no page has read brings its row; `continueFrom`
  resumes. The webview takes only the newest answer. The name filter covers
  only the rows the webview holds.
- **Shared parts, opt-in.** `SavedItemRow`'s `noRename` and
  `SavedItemBrowserModal`'s `renderGroupLabel`; without them the other tabs'
  markup is unchanged. The tab's rules live in `savedScreens.css`.
  Its rows' last line wraps, so the cost is never cut; the shared row still
  cuts with an ellipsis everywhere else (`costLinesLayout.test.ts`).
- **The cost line is `savedReportCostWords`** (`utils/savedReportWords.ts`),
  shared with the Assistant's browser: one call site for cost words.
- **Logs** carry the action, counts and closed outcomes; never a query, a
  snippet, a path, a label or report text.

### Workshop File History

Follow [ADR 2026-11-19](docs/adr/2026-11-19-workshop-persona-tools.md)
D11–D17 and D13a (Workshop Persona Tools, item B; PR #287) when touching
`history.log`, `history.diff`, the `FileHistory` port or its Git adapter:

- **Two read-only calls, personas only.** The `history` family
  (`application/services/workshop/history/`, `WORKSHOP_HISTORY_MODULES`)
  is composed in `WorkshopPersonaCapability` for host and guest, never a
  tool sidecar. It imports nothing of `recall/`, `memory/` or `lens/`.
  `history.diff` is publishable and adds a manifest row of kind `history`
  ("File history"); `history.log` is private discovery. No setting (G1).
- **Which file:** `<group>excerpt</group>` (the excerpt's file, authorized
  as Re-read from file authorizes it) or a configured file by group and
  path (`resolveConfiguredResource`, S50). Never a free path; a host path never
  reaches a result, card or log.
- **No process is spawned.** `Platform.fileHistory` (`log`, `show`,
  `size`) is implemented by `VsCodeFileHistory` over the built-in Git
  extension's API (`vscode.git`, `getAPI(1)`), with its few types copied
  into `gitExtensionApi.ts`. No `extensionDependencies`: each call checks,
  and no repository, no Git, Git disabled, not ready or not tracked is
  said in host words. Another host runs git itself, with fixed arguments
  and no shell, after its own trust check.
- **The log names the file literally** (PR #287 P1): `:(literal)` and the
  repository-relative path, so a name holding `*`, `?`, `[` or a leading
  `:` names only itself.
- **A backslash name is refused on POSIX** (PR #287 re-review P1). The Git
  extension's `buffer` rewrites `\` to `/` while `log` and
  `getObjectDetails` do not, so such a name is `unaddressable` before any
  of the three is called. Every call names the same file, or none runs.
- **Commit ids come only from the file's own log** (D14). The codec checks
  form (7–40 hex); the host then requires the id to prefix exactly one
  commit of this file's log (to `logScanCommits`). Git is given the full
  hash from the log (the branded `FileHistoryCommitId`), never a model's
  text. Continuations carry the full id.
- **Raw bytes, strict UTF-8** (PR #287 P2). `show` returns bytes; every
  side, the saved file's included, is decoded as strict UTF-8 with a
  byte-order mark stripped. Invalid bytes refuse the diff in words; never
  mix in VS Code's encoding detection.
- **Sized before fetched** (PR #287 P2). Each side's raw size is asked
  first (`size` for a blob, `stat` for the saved file); a side past
  `diffSourceBytes` refuses before the other is read, and the size is
  checked again after the read. The preflight cannot cap memory if a
  repository's `textconv` expands a blob; the post-read check still
  refuses it.
- **The diff is core's, and jsdiff is confined to `WorkshopHistoryDiff`**
  (G2; `boundaries.test.ts`). Paragraphs first (`splitBlankLineParagraphs`,
  then `diffArrays`), then words inside a changed paragraph
  (`diffWordsWithSpace`). The alignment runs no diff driver or external
  tool; only fetching a blob goes through Git, where a repository's
  `textconv` may run (above).
- **The paragraph alignment has its own ceilings** (D13a): at most
  `alignParagraphs` paragraphs a side, checked before aligning, and
  `paragraphEditLength` for the array diff, apart from the word stage's
  `maxEditLength`. Past either, the diff is **refused** in words, with no
  partial or line-level fallback. The change list (and a refusal) is
  cached per window (`WorkshopHistoryDiffCache`, built in `extension.ts`),
  so a continuation never realigns.
- **Fitted by whole changes** to half the room left
  (`reads/WorkshopReadWindowFit`), else `diffBytes`. A change is never cut.
  A continuation names a later `<startChange>`, and `<current>` (the saved
  text's fingerprint) when `<to>` is `current`; a changed file answers
  "ask again from change 1", never a misnumbered part.
- **Hints decode as written.** `historyCapabilityPromptSync.test.ts`
  follows every log and diff hint through the codec.
- **Workspace trust is the boundary** (D16). The extension declares no
  support for untrusted workspaces, and a test pins it, with the reason.
- **Renames are not followed:** the stated limit (Q3).
- **Logs** carry the operation, counts and closed outcomes. Never a commit
  id, a subject, an author, a path or diff text (G3); the adapter logs
  nothing and never returns git's message.

### Context Path Suggestions and the `locations.*` Family

Follow [ADR 2026-11-19](docs/adr/2026-11-19-workshop-persona-tools.md)
D18–D28 with D22a (Workshop Persona Tools, item C; PRs #288, #290; amends
[ADR 2026-11-05](docs/adr/2026-11-05-helper-agent.md) D6) when touching
"Suggest from my folders", the persona's `locations.*` calls, the proposal
card, or anything that writes `proseMinion.contextPaths.*`:

- **One proposal, one checker, one write, two ways in.** Settings' button
  (the helper drafts) and a persona (her proposal trailer) both produce a
  `ContextPathProposal`, checked by `ContextPathProposalChecker` and
  applied by `applyContextPathProposal`, all in
  `application/services/contextPaths/`, built once in `extension.ts`, in
  `CoreServices`. No handler constructs them.
- **Nothing changes without the writer's Apply.** The helper's
  `project-locations` task proposes and never writes (ADR 2026-11-05 D2);
  the `locations.*` calls write nothing; `ContextPathSettingsWriter` is the
  feature's only code that writes a setting, and only Apply calls it.
- **The scan reads names only** (`ProjectFolderScan`, through
  `FileSystem.readDirectory`): never a file's contents. It skips hidden
  names, `node_modules`, `dist`, `out`, `build`, VCS folders,
  `prose-minion/` and links, and is bounded by `scanEntries`, `scanDepth`
  and `scanFolders`.
- **A partial scan is said honestly** (PR #288 P2s). A scan that found no
  eligible folder but stopped at a bound or could not read a folder is
  `scan-incomplete`, never "no folders"; a partial scan's view says it is
  partial.
- **Patterns are judged by the real resolver,** through
  `ContextResourceResolver.matchPatterns`: the catalog's normalization,
  roots, exclusions, `.md`/`.txt` rule and symlink refusal, counts-only in
  its log. Unsafe forms (a comma, a leading `/` or `\`, a drive, `~`,
  `workspace:`, `..`, a backslash, a control character, over
  `patternCharacters`) are refused **before** anything normalizes them.
- **`incomplete` is never `unmatched`** (D22a). Only a completed
  zero-match search drops a pattern. A group with any `incomplete` pattern
  is shown as not checked completely, not offered, refused if sent, and
  left unchanged at Apply. The same holds for the current patterns' count
  and for `locations.check`.
- **Overlap comes from effective patterns** (PR #288 P2): the kept
  patterns' files for a group Apply can write, the current files for every
  other. Never the catalog, which keeps a file in its first group only.
- **Apply re-reads before each write** (PR #288 P1). Per ticked group, in
  order: offered, not set by the workspace, value unchanged since the
  view, and its kept patterns checked again (`incomplete`,
  `matches-changed` if any kept pattern now matches nothing). Then one
  more synchronous read of the value **and** its level immediately before
  that group's write; drift leaves the group. A failed write stops the
  rest and says which landed. Writes go to the user level only (L1).
- **`SettingsStore.levelOf`** says which level holds a value. A group set
  for the workspace or a workspace folder is shown, not offered (D25);
  every host implements `levelOf`.
- **The webview sends ids and ticked groups, never a pattern**
  (`CONTEXT_PATHS_APPLY`, `WORKSHOP_APPLY_LOCATIONS_PROPOSAL`), each with a
  webview-minted `requestId`.
- **The persona path** (C2). `locations.current`, `locations.folders`
  (paged by `workshopCapabilityPage`, one scan per turn) and
  `locations.check` live in `application/services/workshop/locations/`
  (`WORKSHOP_LOCATIONS_MODULES`), composed for host and guest, never a tool
  sidecar. None is publishable; none adds a manifest row. There is no
  `locations.suggest` (L3). Grammar: `locations-capability.md`, held by
  `locationsCapabilityPromptSync.test.ts`.
- **The proposal trailer** (`<prose-minion-locations-proposal>`, one a
  reply) is checked before the reply commits; its card commits with the
  reply (`locationsProposal`, optional and exact; fixture
  `workshop-session-v2-before-locations-proposal.json`). A frame with
  nothing kept gives no card. Apply and Decline go through
  `WorkshopLocationsProposalHandler`, behind the room's mutation gate with
  the room revision checked; both are the writer's answers and are never
  told. Trailer outcomes' `locations` side counts patterns kept,
  unmatched, incomplete and refused.
- **One row component.** The Settings sheet and the card draw groups with
  `ContextPathGroupRow`.
- **Logs** carry counts and outcomes only. Never a folder or file name, a
  path or a pattern.

### Workshop Passage Search Requests

Follow [ADR 2026-11-20](docs/adr/2026-11-20-passage-search.md) D16–D21 with
D19a (Passage Search Slice 4) when touching a persona's passage-search
request, its card, or how its results reach the persona. The
[Category Search addendum](docs/adr/2026-11-20-passage-search.md#addendum-2026-11-29--persona-category-search-requests)
extends this same card to a persona's Category Search request.

- Category Search accepts summary, files and context from `WORKSHOP_RESULT_SECTIONS`.
  The trailer and saved request keep an optional canonical list. Omission means
  summary and context. Bind the effective choice to the estimate and the Rewind
  card identity. Show it on the card and fit the same prefix of whole terms across
  all chosen sections. Always include coverage. Keep the writer’s report complete
  and receipts and exports limited to counts.

- `WorkshopPaidSearchPlan` adapts each search kind to Estimate and Run.
  Category Search owns its category, scope options, candidate batches and
  occurrence evidence. Passage Search owns its question and passage evidence.
  The writer authorizes either search on the card. The sidebar retains its
  independent run and cancellation.

- **A persona asks; the writer runs.** A reply ends with at most one
  `<prose-minion-passage-search>`: `<question>` once, then 1 to `scopes` of
  `<group>`, `<path group="…">` and `<excerpt/>`
  (`PROMPT_BUDGETS.workshopPassageSearch`), held to the prompt by
  `passageSearchRequestPromptSync.test.ts`. No setting. Nothing is sent to
  a model until Run.
  - **The codec has no free path and no free pattern.** No Workshop module
    builds a `pattern` scope (`workshopPassageSearchBoundaries.test.ts`);
    `WorkshopPassageSearchEngineRequest` is the one place a card becomes
    the engine's request: groups (narrowed or not), files by catalog key,
    the excerpt by value.
- **A group may be narrowed** (S42–S45): `<group match="a, b">chapters</group>`,
  its character references decoded first (`utils/xmlCharacterReferences`,
  as the capability codec's parser decodes text, so `&amp;` and
  `&#0000000065;` read the same in a trailer and in `resource.catalog`'s
  `<match>`; leading zeros are bounded by the value, never refused, and a
  reference's text by 64 digits; S53; a path's `group` attribute too), then a comma-separated list read as a context-path
  setting is read, 1 to
  `PROMPT_BUDGETS.contextPaths.matchPatterns`, the attribute at most
  `matchCharacters`. Only `<group>` takes `match`; a group named twice,
  narrowed or not, is a repeat.
  - **One rule reads every narrowing:** `application/services/ContextGroupNarrowing`
    (the list's form is `utils/contextGroupMatchList`, so the trailer codec
    in `utils/` imports nothing of `application/`). Settlement, the engine
    and `resource.catalog` all read through it; never split, check or
    intersect a narrowing anywhere else.
  - **A narrowed group never reaches a file outside its group:** the
    group's own `listGroupFiles` listing intersected with what the patterns
    find (`matchPatterns`), by host file identity (`ContextPatternMatchFile.identity`).
    An incomplete walk is never zero files.
  - The engine refuses an unsafe narrowing itself (`unsafe-pattern`),
    whoever sends one, and applies settlement's rule at every plan: a
    pattern that now finds no file of its group refuses the plan
    (`match-found-nothing`, S53), so a card's Estimate and Run never search
    a quietly narrower set.
- **Settled before the reply commits** (`WorkshopReplyPassageSearch`):
  form, then each group, each narrowing's safety (`unsafe-match`, before
  anything is listed), the excerpt, and each file against one
  `listGroupFiles` listing and one `matchPatterns` walk for every
  narrowing: an incomplete walk is `catalog-unreadable`, and a pattern that
  finds no file of its group is `match-found-nothing`. It reads no file and
  prices nothing. A drop is typed, mapped in `WorkshopTrailerDropReasons`
  and counted on trailer outcomes' `passageSearch` side.
- **Three optional, exact Passage Search turn fields** (`WorkshopPassageSearchRecords`; no
  `schemaVersion` bump; fixture `workshop-session-v2-before-passage-search.json`):
  `passageSearchRequest` on the reply, `passageSearchResults` on a
  delivery's writer-role turn, `passageSearchDelivery` on the persona's
  adopted reply to the results. A card's group scope holds an optional,
  exact `match` (the patterns as split, each trimmed and safe); a card from
  before Slice 5 holds none and keeps reading
  (`workshop-session-v2-before-group-match.json`).
- **The card and the directive name a narrowed group with its patterns**
  (`shared/utils/workshopPassageSearchPlaces`): the card's "Where:" line
  and the directive's "Searched:" line, neutralized there. Transcript,
  export and logs stay counts only.
- **Status is derived, never stored** (`workshopPassageSearchStatus`).
  For Passage Search, `delivered` reads a `passageSearchDelivery` naming the card: a
  request turn with no receipt after it is never delivered. `running` and
  `ready` belong to the initiating room's handler. The webview gets the host's `view`
  (`workshopTurnForWebview`); the receipt never leaves the host.
- **The engine's result is read in one module,**
  `handlers/domain/workshop/WorkshopPassageSearchResultView`: it hands the
  result to the sidebar's display-safe projection (`passageSearchResultView`)
  and takes a card's and a receipt's counts from that view. A call
  stopped in flight (`cancelled`) is kept apart from one never made
  (`unsent`) on the card, in the directive and on the receipt: it may
  still have been charged. The receipt's `cancelled` is optional. The shared
  report (`shared/utils/passageSearchReport.ts`, the sidebar slice's) and
  the directive both render the view, with the same host words
  (`passageSearchWords`). A change to the result is a change there.
- **The price is never skipped.** `ESTIMATE` is a read. `RUN` plans again
  and runs only when the `planKey` equals the one sent; otherwise it
  answers `price-changed` and sends nothing. Passage Search and Category Search share one active run per room through
  `WorkshopPassageSearchRunSlot`. Both use the same `WorkshopPassageSearchResults`
  holder with four places across the two kinds.
- A ready, undelivered Passage Search card can price and run its missing
  reads in that same slot and result place. Confirm the plan key at Run.
  Apply the usual fully-read send rule to the merged result. The bounded
  list of incomplete files uses the same words in the card, report and
  directive (`passageSearchWords`). Neutralize labels in persona evidence.
  The optional exact receipt field records reason counts only.
- **A search and its held result belong to one open room** (PR #296 F3).
  The coordinator announces every room replacement in the step that swaps
  the aggregate (`WorkshopOpenRoomInstance`, `onRoomReplaced`).
  - The running search's calls are aborted then (New, Open, Rewind,
    a reload), whether or not anything is drawn or a call answers.
  - Every replacement but a Rewind opens another instance (New, Open,
    a reopen or reload of the same named session, activation, a
    rollback) and drops every held result. A session id cannot tell these
    apart: reopening a named session keeps it. Branch opens a separate tab,
    so the source keeps its searches and held results.
  - A Rewind keeps the instance, and keeps each result whose card the cut
    left unanswered with its original kind, scopes and question or category options, so a
    Rewind that cut only the delivery's reply reads `ready` and Send needs
    no second search (D19). A revision or instance that moved with no word
    drops everything (`WorkshopPassageSearchResults.sync`).
- **Delivery is a directed run that is not an edit offer**
  (`WorkshopDirectedRun` is a union of three: an edit offer's press, `WorkshopResultsDeliveryRun` and Try again's `WorkshopTrailerRetryRun`). It
  streams, completes through `completeWorkshopRun`, carries no reaction
  invite or reminder, and its request turn is never a reaction target.
  - **Not adopted means rolled back, where the run is given up:**
    `completeWorkshopRun`'s `notAdopted: 'rollback'` calls
    `rollbackMessageRun` in place of `abandonRun` on each non-adoption
    branch; a thrown failure takes the room handler's failed-directed-run
    catch. Neither touches the held result, so the card stays `ready` and
    Send retries without searching again.
  - **The host sends only a search that read everything it planned**
    (`isWorkshopPassageSearchFullyRead`, `WorkshopPassageSearchCoverage`:
    `complete` or `instance-limit`, every planned file searched in full, no
    read failed, cut, stopped in flight, unsent or too large to send) into an idle room with no
    session save or replacement pending (the mutation routes' own guard; PR
    #296). Any other waits on the card for **Send partial results**, and the
    card's `partial` reads the same predicate. A new way for a read to go
    unsearched joins that predicate only.
  - **An acknowledged Stop is never followed by the host's send** (PR #296
    combined re-review). The engine ends a run `stopped` whenever its signal
    was aborted by the end of the organizing pass, whatever the pass's
    preparation came to (a key change still takes precedence). The handler
    also records the Stop against its operation (`WorkshopPassageSearchRunSlot.stop`,
    `stopAcknowledged`), and never sends that operation's result itself,
    whatever the result says.
  - **Every send checks first,** nothing awaited before the dispatch
    (`WorkshopPassageSearchResults.deliver`).
  - **At most `heldResults` (4) results per open room.** One not yet delivered
    is never evicted; a Run is refused before anything is planned while
    every place holds one (`results-full`), until Send or Discard frees a
    place (PR #296 F5).
  - **A delivery's provisional request turn leaves with the panel too:**
    disposal rolls it back while it is still the active run, as preemption
    does (PR #296 F2).
  - **One search a window, by operation** (`WorkshopPassageSearchRunSlot`;
    PR #296 re-review). A replacement frees the slot as it lands; every
    exit releases only its own operation. Closing the panel closes the slot
    and the holder: after any await, nothing is held, sent or posted.
- **The directive** (`WorkshopPassageSearchDirective`) is evidence, never
  instructions, every model- or writer-written string neutralized, fitted
  by whole instances to half the room left through
  `reads/WorkshopReadWindowFit` (`resultsTokens` with no window). The room
  handler measures the window (`AssistantToolService.measureWorkshopReplyWindow`,
  `orchestration/ConversationWindowMeasure`) and calls the run's `frame`
  with it: `AgentRunEngine` names no feature. It is tallied as
  `room.passage-search`.
  - **Never over its bound** (PR #296 F4): the whole frame by instances,
    else a summary that fits, else no frame. With none, the room handler
    records and sends nothing, and the card stays `ready`
    (`results-too-large`). The summary always carries the shared coverage
    lines (`passageSearchCoverageLines`) and is sized with them in; it is
    never sent without them (re-review P3).
  - **The analysis is read through the shared view and words only**
    (`passageSearchAnalysisNote`, `passageSearchMissingLines`): the
    directive writes no analysis count of its own.
- **"Found in" counts files with an instance;** files searched and files
  planned are kept apart (`searched`, `filesPlanned`), as the shared report
  keeps them (PR #296). The counts and the receipt also carry #295's
  `calls.tooLarge`, `calls.dispatched` and `requests`, each optional on the
  receipt; the card says a too-large read in the shared words
  (`passageSearchTooLargeLine`).
- **Transcript and export** show one event line for the card and one for
  the results turn, counts only.
- **Logs** carry turn ids, counts, closed outcomes and reason kinds: never
  the question, a quote, a note, a label or a path.

### Lightbox Source Ownership

Follow PR #148 F-01 and PR #152 F-01 (ADR
[2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md) D1, D12) when
adding a way to put a source on the Lightbox board:

- **One owner.** The shared `LightboxService` owns the writer's source intent.
  Each source request takes a ticket from `beginSourceRequest()`, and only the
  newest ticket may adopt a board or publish a refusal.
- **Before the first await.** Take the ticket when the writer's choice is
  concrete and before anything is awaited, including host work upstream of
  the handler:
  - Open File in Lightbox takes it before `openTextDocument`.
  - The system picker (`LIGHTBOX_PICK_SOURCE_FILE`, the project picker's
    "Explore project folders…") takes it when the picker returns a file, not
    when it opens.
  - Choose from project (`LIGHTBOX_CHOOSE_PROJECT_SOURCE`) takes it when the
    picked row's message arrives, before the catalog is opened. A payload
    naming no catalog file takes none.
- **Host-only tickets.** A host seed passes its ticket as an argument
  (`LightboxPanelProvider.seedSource` → `MessageHandler.seedLightboxSource` →
  `LightboxHandler.seedSource`), never as a message field. The
  `LIGHTBOX_SET_SOURCE` route always mints its own.
- **Refusals.** A refusal made without awaiting takes no ticket and changes
  nothing. One made after the ticket was taken still counts as the newest
  choice, but sends nothing: the board and standing refusal stay, and the next
  choice takes a newer ticket.
- **Overtaken seeds open nothing.** `seedSource` returns false, and reveals no
  tab, for a ticket a newer choice has overtaken. A current one lands in
  whichever tab is open, reopening a closed one.
- **Witnesses.** Order a new entry point against the others with held
  promises through `lightboxHandlerHarness`, as
  `openFileInLightboxOwnership.integration.test.ts` does.

### Lightbox Reading Groups

Follow [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md)
D3, D4 and D7 (Slices 4B, 4C, 4D and 4F) when adding a lens or a reading tile kind:

- **Everything a kind joins.** A lens belongs to one group
  (`LIGHTBOX_LENSES`), with that group's numbered prompt files, its worked
  example (a request byte-identical to the builder's, decoding through the
  production codec and verifier) and a codec block. A new kind joins
  `LightboxReadingTile`, `LIGHTBOX_TILE_REGISTER`, `LIGHTBOX_TILE_RENDERERS`,
  `LightboxTileGates` (one gate, fresh and carried), the carry in
  `LightboxStaleReadings`, the carry parity sweep and every-kind test, and
  Bring's points. Its bounds live in `PROMPT_BUDGETS.lightbox`, pinned to
  the prompt text by `lightboxPromptBudgetsSync.test.ts`.
- **Asks, not gates (Slice 4H; epic decision 37; ADR D6/D7 addendum of
  2026-10-23).** Every length and count a prompt states is an ask: read a
  field with `LightboxReadingFields.text(value, path, ask)` and a list with
  `listAt(value, path, minimum, noun)`, never a maximum. Withhold only a
  real fault (a missing field, a wrong type, a value outside its
  vocabulary, fewer items than a stated minimum, a quote the verifier
  cannot find) or a structural rule (one entry per ribbon column,
  movements tiling the chapter, one example per note); check a structural
  count exactly with `boundedArrayAt`, and say why beside it. **Every rule
  reads the field whole** (PR #165 F-01): a quote, a term, a key, an
  example and every field a text rule checks are read with `text`, never
  clipped. One safety ceiling (`safetyMultiple` times the ask, never in a
  prompt) clips only free prose no rule reads (a claim, gist, note,
  friction), read with `prose`, with an ellipsis, and counts it; never
  check a clipped value against the chapter. A rule on a whole field
  reads it in time linear in its length (PR #165 F-05): no
  variable-length lookbehind (`lightboxHasBareDigit` replaced one) and no
  unanchored `[…]+$` on model text; read from the end instead. A surface with bounds of
  its own clips there with `clipLightboxText`, after its anchors are
  checked whole: Bring holds a tile to `WORKSHOP_LIGHTBOX_TILE_LIMITS`,
  which stay as they are.
- **Fields the format does not define are ignored** (Slice 4K; epic
  decision 50; ADR D6/D7 second addendum of 2026-10-24). Read every object
  of a model's reply with `LightboxReadingFields.replyObject(value, path,
  required, optional?)`: a field it does not list is left out of what it
  returns, counted for the reply's log line ("Group E ignored 1 field the
  format does not define") and never named, and it withholds nothing; a
  required field that is missing still withholds, by the format's name.
  A block's own fields are `LIGHTBOX_BLOCK_FIELDS`, which its decoder
  reads it through. The tolerance is the model replies' only: saved boards
  (`LightboxBoardSchema`'s `unknown-field`) and the Workshop's codecs
  (`exactObject`) stay strict, and `boundaries.test.ts` pins which modules
  read through `replyObject`.
- **A frame's JSON goes through the shared parser** (Slice 4H; decisions
  39 and 40). `LightboxReadingFrame` keeps the Lightbox's sentinels, a
  fence around the frame and the missing closing sentinel; the JSON itself
  is `parseModelJson` (structure-only repairs under a content guard) or,
  at the output ceiling, `salvageModelJson` (the finished blocks read, the
  cut one withheld with `LIGHTBOX_CUT_OFF_REASON`). Never add a JSON repair
  to a Lightbox module, and never let `@parsers/*` import a feature:
  `boundaries.test.ts` fails on either. Log each repair by its kind, never
  with text. The one schema-aware repair, a member closed out of its block
  (`misnested-member`, Slice 4K), is the Lightbox's (`LightboxBlockFormat`):
  it reads where each root member stood from the parser's `rootKeys`, never
  the parsed object's key order, moves a member only into the block just
  before it that defines it and lacks it, never past a gap or with a root
  key written twice (in a salvage, the cut member's key counts, and a cut
  inside a root key moves nothing: PR #168 F-01), and checks the root
  before and after with `modelJsonContentMatches`; a guard that cannot be
  checked moves nothing (N-01). A block the reply was cut inside is
  withheld as cut, even beside an earlier copy of it.
- **Lenses read together.** When one lens's reading names another's items
  (engagement names movements), the two are read in one call:
  `LIGHTBOX_READ_TOGETHER` in `shared/constants/lightbox.ts`, through
  `lightboxRereadLenses`, which the planner, the estimate's re-read prices
  and the webview's re-read line all use. With the partner lens off, the
  task asks for nothing that needs it.
- **Cross-group figures are host joins.** A figure joining two groups' tiles
  (the freshness basis) is one shared pure function over the board
  (`shared/constants/lightboxPlot.ts`), used by the webview and by Bring
  alike. It is shown only while both halves are current, and it never enters
  a model's task.
- **References by tile id.** A reading that refers to another tile
  (engagement on a movement) stores the host's tile id, never the reading's
  label or a position, so a re-read or a carry cannot attach it to the wrong
  item.
- **Sets gate as sets.** Items that only mean something together (movements
  tiling the chapter) pass one set gate, fresh and carried alike, and a
  failure withholds the whole set as one claim naming the rule it broke.
- **Measured lanes are recomputed, never carried.** The Sections lane
  (`detectChapterSections`, `utils/chapterSections.ts`, shared with Draft
  Edit since its Slice 3c part 4) is measured with every board and is never
  stale. The blank-line paragraph rule it reads is
  `splitBlankLineParagraphs`; `splitLightboxParagraphs` numbers its
  paragraphs and keeps the rule id.
- **A group that reads the board (group F, the Opinion, Slice 4D).**
  `lightboxGroupReadsBoard` marks it.
  - **When it runs.** It runs after a press's chapter groups settle, only
    while the run owns its board.
  - **What it reads.** It reads `LightboxOpinionDigest`, built through the
    press owner's port by board id, never the chapter. The digest is bounded
    by `opinionDigestTokens` and priced at that bound, "up to". Its key
    covers the board's measurement context.
  - **What it can cite.** It cites board items by host key: tile ids and
    measured refs, from `lightboxOpinionItems`. That one shared function
    renders the digest, gates the reply and decides the Opinion's standing.
  - **Standing is derived, never stored.** A cited item gone, not current
    or saying something else (its basis) makes it stale. A new kind that
    can be cited joins `lightboxOpinionItems`, with its own lines in host
    words.
  - **The text rules.** The one evaluative tile's rules are
    `LightboxOpinionPhrasing`, a conservative word check with its limits
    stated. Keep it stricter than it needs to be, not looser.
- **Craft steering (group G, Slice 4F; ADR D7 second addendum).** The
  second fenced exception to "describe, never grade".
  - **Ownership.** Steering owns being verbs, adverbs and intensifiers
    (`LIGHTBOX_STEERING_STATS`); the numbers lens reads only
    `LIGHTBOX_NUMBERS_READ_STATS`, and its codec and gate refuse the rest.
    A new figure belongs to exactly one of the two lists.
  - **Measured first, by the numbers' own detectors.** Totals and rates
    come from `LIGHTBOX_NUMBER_PATTERNS`, so they equal the numbers rows;
    constructions come from the word-frequency tagger. Every quote is
    checked with `lightboxPatternInstanceFilter`, the same detector, fresh,
    on carry and at Bring.
  - **Measured in work that grows with the text (PR #160 F-01).** The
    measure runs with every board, lens on or off, so no step rescans a
    paragraph per instance: tokens are indexed once, neighbours come from
    one sweep per rule, and span membership is a binary search. A test
    counts the tagger's token reads, and one holds a 49,998-word paragraph
    to a coarse bound. A reading's quote check, a note's voice and its
    example's anchor share one index (`LightboxSpanIndex`, PR #162 F-01):
    each paragraph is run through each figure's detector and the dialogue
    matcher once per text (keyed by the verifier's paragraphs array and
    each paragraph's string), and every check is a binary search. A new
    check of a steering quote asks that index, never the detector or
    `findDialogueSpans` per note; a test counts both through fresh
    assembly, carry and Bring.
  - **The fence.** `LightboxSteeringPhrasing` holds every claim, why, nudge
    and example: no listed word (cut, delete, remove, fix, wrong, bad,
    should, must), no quotation mark, no figure, and no clause opened with
    an order in a why or nudge. A nudge exists only for a note that leans
    or compensates.
  - **The one example is never a quote.** Its `before` is anchored by code
    inside the note's checked quote, holding the instance, and the pair as
    the chapter has it is held to the example's bounds again (PR #160
    F-02), fresh, on carry and at Bring; it is never evidence, never
    searched by the verifier, never in the Opinion's digest, and drawn and
    brought under "One way it could go", whole or not at all. A fault
    withholds the example alone, with the host's reason.
  - **Dialogue is voice (epic decision 26, Slice 4G; ADR D7 third
    addendum).** A note whose instance stands in dialogue keeps its stance
    but carries no nudge or example, for all three figures: a host rule in
    `LightboxSteeringVoice`, applied fresh, on carry and at Bring. The codec
    reads a leaning note with a null nudge, and the gate withholds one in
    narration. Dialogue is the steering measure's split (`findDialogueSpans`,
    double quotation marks only). An example anchors only on an instance in
    narration, on a span that takes in no speech at all: a mixed note keeps
    its nudge, but an example crossing into a character's words is
    withheld alone (PR #162 F-02). Every note in dialogue, Earns included,
    carries the host's voice line, which the digest, the board, the
    inspector and Bring read as the mark of the character's voice (PR #162
    N-01).
  - **Host titles carry no digit** ("Being verbs · note II"), so nothing the
    Opinion is shown offers a figure it might state.
  - **Sentences are the shared rule's.** The short-run signal reads
    `proseSentenceSpans` and never splits text itself.
- **One ribbon grid, on the Chromium 114 floor.** Every ribbon label block
  and track is a direct child of `.pm-lb-ribbon-grid` (one label track,
  one column track), never a row with its own label width, so a column
  index is one horizontal place in every lane (PR #156 F-03). The grid must
  hold on Chromium 114, the floor VS Code 1.82 sets (`engines.vscode:
  ^1.82.0`; [ADR 2026-10-21](docs/adr/2026-10-21-vscode-engine-floor.md)):
  plain CSS grid, no `subgrid` (Chrome 117) or row wrappers (F-04).
  `webviewCssFloor.test.ts` fails on any new CSS feature above that floor;
  the only uses it allows are features Chromium 114 drops gracefully
  (its `GRACEFUL` list). The visual evidence harness measures the column
  edges and each label block beside its track, including in states that
  simulate the floor.

### Lightbox Run Controls

Follow [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md)
D6 and its addendum of 2026-10-23 (Slice 4I; epic decisions 41–45) when
adding a way to start a reading:

- **Four scopes, one planner.** A press sends `all` (Run AI analyses,
  Re-analyze), `rest` (Finish), `group` (one call: a widget's Analyze with
  its lens, a call's Run without) or `lens` (a tile's Re-read). The webview
  names a group and at most one lens, never a list of lenses; the host
  resolves what a call reads (`lightboxGroupCallLenses`: its lenses that
  are on, plus the lens named) through `lightboxPlannedCalls`, and checks
  the scope in `LightboxPressScope` before anything is reserved. A new way
  to run joins that union and that check, never a second planner.
- **No run clears first** (Slice 4J, decision 49, superseding 4I's
  clear-first): every scope keeps each lens's reading until a usable new
  one replaces it. See **Lightbox Keep Readings** below.
- **One verb for an AI run** (decision 48): "Analyze", "Re-analyze",
  "Re-analyze this tile". "Re-read" is only for reading the chapter file
  again ("Re-read file").
- **The Opinion alone reads the board.** `lightboxOpinionNothingToWeigh`
  (over `lightboxOpinionItems`) is the one rule the host's refusal and the
  webview's disabled Analyze share; F's own check at its digest stays the
  last word.
- **One run at a time, every control says so.** Every control comes from
  `lightboxCallControls`, over the run line's own board, estimate and
  running state, and presses through `useLightbox.run`, with the estimate
  key and model it was shown. A control that cannot run stays focusable
  (`aria-disabled`, its reason as its description), and its accessible name
  starts with its visible label, then names the call, its lenses and its
  price ("Run A, call A: … · ≈ $0.07"; PR #166 N-01).
- **A price is approximate, never a cap** (PR #166 F-01): "≈ $…" or
  "< $0.01" for every call, the Opinion's too; its name and tooltip add
  "input at digest limit" (`LIGHTBOX_DIGEST_INPUT_NOTE`). Never word an
  estimate as "up to" or "at most".
- **A widget's control replaces its bare "read" badge** (`LightboxTileFrame`'s
  `action`; a counted-read tile keeps "counted"). A new reading frame gets
  it for free from `LightboxCallControlsProvider`; a reading drawn outside a
  frame (the headline, the tension line, the Spark lane) draws
  `LightboxAnalyzeButton` for its lens itself, and keeps it mounted, in
  the same place, while its call reads it, so a focused control keeps the
  focus through its own rerun (the headline's row; PR #166 N-02).

### Lightbox Keep Readings

Follow [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md)
D6 and D12's addendum of 2026-10-24 (Slice 4J; epic decisions 49 and 52)
when touching how a run's groups start, settle or stop, what a lens shows
while it is read, or how a call's failure is said:

- **One rule, lens by lens** (`LightboxReadingState`). Every scope keeps a
  lens's reading (its tiles) while its call runs, replaces it only with a
  usable new block (one that drew a tile), and otherwise keeps it with an
  earlier mark and the host's reason: a failure, a Stop, a cut inside or
  before its block, a withheld block, or no tile. A lens with no earlier
  reading shows the new state as a first read does. Never add a scope or a
  path that clears a group first, and never decide a lens by its group's
  status alone: one call can replace one lens and keep another. Template
  and summary are decided together (`LIGHTBOX_KEPT_TOGETHER`).
- **Provenance is per lens.** A lens a call replaces records the run, the
  provider-reported model and the landing time (`settleLightboxGroup`'s
  landing, from `LightboxService.clock()`). The group's `model` and
  `error` are its latest call's; anything that names the model of what is
  on screen reads `lightboxLensModel` / `lightboxBoardModels`, never the
  group's model alone. Usage stays summed per group over every call made.
  Once a call settles, every reading its group shows has an entry: a
  reading from a board read before Slice 4J (its group has no `provenance`
  field at all) takes `{ lens, model? }`, its group's model then, before
  the group's model moves (PR #170 F-02); a reading whose entry a group
  with the field (even empty) lost takes `{ lens }` alone and stays unknown
  (the re-review). Never invent a model, run or time; `run` and `at` come
  together or not at all. Only an absent field reads its group's model.
  Once present, the field stays present, empty or not: never drop `[]`.
- **The Opinion is no exception.** It keeps its reading in every scope;
  its citation basis rule moves only when a new Opinion lands
  (`LightboxPressRun`'s `opinionLanded`).
- **Format 1's optional fields.** `provenance` is droppable, `earlierLenses`
  reads whole, like `staleLenses`. A carry keeps provenance, and an earlier
  mark only on a lens that still holds a reading (`settledCarry`). A saved
  board never holds a group `running` or a lens `pending`.
- **The webview reads it from the lens view.** `lightboxLensView` gives
  `reanalyzing` (its reading on show while its call reads it again: phase
  `ok`, not `reading`), `earlier` (the reason) and `callNote` (its call's
  note says what it would). A reading drawn outside `LightboxReadingFrame`
  (the headline, the tension line, the Spark lane) draws `LightboxKeptNote`
  and `LightboxCallLine` itself. Ribbon lanes and counts read kept readings
  as they read fresh ones.
- **A call's failure is said once** (decision 52). `lightboxCallNotes`
  gathers each call that failed or was stopped (its latest call, by its
  whole message) and each cut reply (by the place it was saved,
  `lightboxCutEvent`): one note per call or cut reply, never one per group,
  since kept readings can carry several calls' reasons (PR #170 F-01). Its
  whole message shows only in `LightboxCallNotes`, under the run line. A
  widget points to the note its own reason is
  (`lightboxBoardCallNote(board, group, reason)`) and is described by it;
  never match a cut by its prefix alone, and never render a group's `error`,
  or a ceiling reason, in a widget whose `callNote` is set. A lens the
  failed call never asked for shows nothing of it (N-01). A reply cut off
  at the ceiling names its never-reached blocks with
  `LIGHTBOX_CUT_BEFORE_REASON` and the same place (`LightboxGroupReply`), so
  the cut gathers into one note.

### Lightbox Passages

Follow [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md)
D10 (Passages, Slice 4E) when changing what the inspector's wells show:

- **One rule per figure.** A well finds instances with the rule that made
  the figure it shows (`LightboxInstances`):
  - the word-frequency tokenizer for top words and phrases (phrases across
    paragraph breaks included);
  - the tagger's placed occurrences for parts of speech;
  - `proseStatsWords` for hapax;
  - Style Flags' detectors for the flags that count instances.

  A figure counted another way gets no well. Repetitive Words and Clichés
  count words, not instances.
- **A new figure that opens a well** joins `LightboxPassageTerm`,
  `lightboxBoardCountOf`, `LightboxPassageIndex.instancesOf` and the
  every-entry test in `LightboxCountAgreement.test.ts`.
- **Correlated, never persisted.** Each request names its board by id and
  content hash, under a webview-minted id. `useLightboxPassages` takes only
  the answer still pending, for the board on screen. A newer board says "the
  text changed" until its answer lands. No passage text enters `setState`.
- **Pending is only the pin on screen's.** Going back to a pin or board
  whose answer is held asks nothing and drops any other request, so a late
  answer can never replace what is shown (PR #159 F-01).
- **An instance outside every sentence keeps its own row.** A counted
  token can stand where no sentence is (a lone `'` is a hapax word). Its row
  is that stretch of its own paragraph, lit, and the passage counts it apart
  (`outside`, "1 instance, outside any sentence"). Never put it in the
  nearest sentence, and never count it as one (PR #161 N-01).
- **Cut in linear time.** The row bound limits rows, not what one row
  holds. Match ranges to instances in one walk and cut segments in one
  open/close sweep, never by scanning every instance per segment (PR #159
  N-01).
  The tests bound the cut by counted work (`countLightboxPassageWork`: each
  read of an instance's bounds, throwing past a limit), never a clock, which
  failed unrelated PRs' CI under load.
- **Sentences are the board's.** Rows use each paragraph's
  `proseSentenceSpans`. Change the sentence rule there, never in the well.
  A sentence keeps the closing marks written directly after its end, and
  a lower-case speech tag continues its speech's sentence
  ([ADR 2026-10-21](docs/adr/2026-10-21-sentence-closing-marks.md)). The
  rule feeds every sentence figure, so a change to it moves measured
  figures: pin it with literal before/after figures on the *Alice*
  fixtures, and regenerate any worked example whose request states them.

### Lightbox Saved Boards

Follow [ADR 2026-10-19](docs/adr/2026-10-19-lightbox-inspiration-board.md)
D12 and its addendum of 2026-10-22 (Slice 5A) when touching what a board
records, when it saves, or how a saved one comes back:

- **The format is a contract.** `LightboxBoardCodec` (format 1, pure, its
  decoders split by layer) reads and writes the board whole. Its decoders
  are typed against the contracts, so a new field or tile kind does not
  compile until the codec reads it; give it a decoder and a round-trip
  case in `LightboxBoardCodec.test.ts`. Keys are exact. Invalid tiles and
  group notes are dropped and counted; the measured layers, the paragraph
  model, a group's own fields and its stale marks decode whole or not at
  all. Never add a migration for a development shape: a change that cannot
  read `__tests__/fixtures/board-v1.json` is a new format, with a new
  fixture and ADR 2026-07-30's release rule.
- **Rule ids move with their rules.** A board records the ids of the rules
  that measured it (`LightboxMeasureRules`). Change what a rule returns and
  give it a new id beside the rule, then record its fingerprint as a new
  entry in `measurementRuleIds.test.ts`; never edit a recorded one. The
  Opinion's basis is fingerprinted over the fixture's board.
- **A saved board only ever loses standing, never the board** (the
  writer-data rule). Any well-formed rule id decodes and is kept. A board
  whose Opinion was cited under another basis rule opens whole; its Opinion
  is stale with `LIGHTBOX_OPINION_EARLIER_RULE`, and its Bring is refused
  with it, until it is read again (group F's landing moves
  `rules.opinionBasis` to this build's). Never add a file-rejection reason
  for an internal rule change: lose the standing it affects instead.
- **The Opinion's basis is data.** A citation's basis hashes the cited
  item's canonical data (`lightboxOpinionBasis`), never the digest's
  words. A new item kind gives its canonical data there, with a case that
  rewording keeps it and a changed field moves it.
- **One store, one queue.** `LightboxBoardStore` is built only in
  `extension.ts`. It writes a new file per save through its queue: staged
  under a name with a random UUID (another window's store shares the
  folder), a synchronous commit point, then a rename requesting
  `overwrite: false`. Treat a reported collision as a refusal. A provider
  can still replace a file created after its destination check. Availability is read
  live: one folder saves; none, or several, is session-only.
- **One folder per source, read whole.** `<source-slug>-<source-hash>/`:
  never a folder by slug alone. `LightboxBoardFiles` lists every board of
  the source; never cap a listing or a same-text check. The rail pages
  what it shows and says how many there are.
- **One library decides.** `LightboxBoardLibrary`, built only in
  `extension.ts`, saves after a run that landed a group and on a source's
  first measured board, opens and restores. Handlers call it; none
  constructs it, and none writes a board.
- **Open and restore are source choices.** Each takes the service's ticket
  before its first await and adopts only under the newest (PR #148 F-01).
  Neither replaces a board a run is reading: checked at once, and again
  with nothing awaited at the adoption. A restore takes a ticket only when
  no source was chosen this session. Witness each with held promises
  (`LightboxBoardOwnership.test.ts`).
- **A board id is not an adoption.** Snapshots keep their board's id.
  Work that awaits captures `LightboxService.adoptionOf` before and checks
  it after (a press's snapshot holds it beside its estimate key, and the
  press checks both once its prompts load; a shelf names it, and
  `describesCurrent` gates its post). Within one adoption a shelf names its
  `observation`, taken before its first await: a handler never sends a
  shelf observed before one it sent of the same board, and the webview
  never takes one. A new kind of rail change must start a new
  observation (a push or an answer), or the rail will not hear it. Every adoption moves the reload
  pointer (`LightboxBoardAdoptions.test.ts`).
- **Names and rewrites in place (Slice 5A.1).** A board's name is
  optional writer text (`lightboxBoardName`: trimmed, one line, at most
  120 characters), saved as `board.name` in format 1; never log it or
  persist it in the webview. It belongs to the board: the retained board
  keeps it and every save writes it. A rename, and a spark set aside,
  rewrite the file that holds the board through `LightboxBoardStore.replace`
  (`LightboxBoardRewrite`): checked, staged privately, the file *claimed*
  by a rename requesting `overwrite: false`, then committed. Never rewrite
  a saved file another way: a plain overwrite can bring back a board
  another window deleted. A new in-place change joins `LightboxBoardEdits`,
  finds its file at the rewrite's turn in the queue, changes only what the
  writer acted on (one spark's mark, not the board's every mark: PR #164
  F-03), and never writes a file that does not read whole.
- **A save writes the board it was owed (PR #167 F-01).** A save waits
  its turn in the store's queue, and another run may start in the
  meantime, and be stopped with nothing back (since Slice 4J it keeps the
  readings it touched, marked earlier, rather than clearing them).
  At its turn, `owedBoard` writes the readings and rules its own run
  settled, exactly as captured, never a later state of them. It takes
  from the board as it stands only the file, revision and name, and each
  spark's set-aside mark. A later run that lands gets its own save. Never
  save a board with a group `running` or a lens `pending`: the codec
  refuses it. The store's save status clears on any commit before the
  commit is announced (N-01).
- **Owed writes drain before deactivation resolves (PR #183 F-03).**
  Every write `LightboxBoardLibrary` starts is owed until it settles. A new
  kind of write joins the owed set (`owe`), never a bare `void`.
  `deactivate` hands its parts to `shutDownExtension`
  (`apps/vscode-extension/src/application/extensionShutdown.ts`): tabs are
  disposed first, so their runs stop and queue their saves, then the
  library's `shutDown` and the Workshop's flush are awaited in the promise
  `deactivate` returns. `shutDown` ends the service's source requests
  (`LightboxSourceRequests`) before it waits, so a source still being
  read adopts nothing and starts no save after the wait (the re-review),
  then waits for every owed write and any started meanwhile. Only
  deactivation ends source requests: a tab's close keeps them, so they
  land in the next tab. A new producer of a write must be stopped by tab
  disposal or by that end. Never move a wait into a subscription's
  `dispose`: VS Code does not await it.
- **A mutation's outcome is shown where it outlives its sheet (PR #167
  F-02, F-03).** The name sheet is opened for a board and its adoption,
  and closes when either changes. A rename of the board on screen carries
  that adoption, and the host refuses one for an earlier adoption. The
  host's notice from an open, delete or rename answer goes to the
  outcome banner under the header (`LightboxBoardsOutcome`), never only
  to a sheet or the browser. A refused source stays on the board's source
  alert.
- **Claims are live or abandoned by age (PR #164 F-01, F-02).**
  `LightboxBoardClaims` names a claim with the time it was taken; younger
  than `LIGHTBOX_BOARD_CLAIM_LEASE_MS` it is live and no other window
  touches it. Abandoned claims are settled when a listing finds claims or
  a read, rewrite or delete finds its file gone: put back when the saved
  name is empty, removed (never put back) beside a standing file. A delete
  claims the file too and retires every other claim of it, and is
  acknowledged only when a second look finds none left; otherwise it puts
  the board back and fails, so a deleted board never comes back. A folder
  read error is `unknown`, never an empty folder. `missing` means the
  folder was read and neither file nor claim is there (every `missing` a
  read returns is classified); a live claim is `busy`, and a restore keeps
  its pointer on anything but `missing`. Never move, delete or put back a
  claim except through `LightboxBoardClaims`.
- **A rewrite stages inside its claim's staging directory** (the
  stored-file rewrite fence; ADR 2026-11-04 and ADR 2026-10-19 D12,
  addenda of 2026-12-04). That is `.<file>.staging-<claim id>/`, and the
  staging comes before the claim.
  - **No one but its writer moves or removes a claim without first
    clearing that directory and confirming it gone.** That covers settling,
    setting aside and a delete's retiring. A claim whose staging stays is
    left, and reads `busy`.
  - A rename resolves its source when it runs, so a writer stalled past
    the lease whose claim was recovered has nothing left to publish. A
    stale publish never lands after another window has acted on the file.
  - The shared rewrite's `lost` says so. The board store answers `busy`
    when the board was deleted or rewritten meanwhile, and `failed` when a
    recovery alone put it back. Never report success for it.
  - A new way to move a claim clears its staging first, in
    `StoredFileClaims`. The witnesses are
    `LightboxBoardStalledWriterFence.test.ts` and
    `ProjectMemoryStalledWriterFence.test.ts`.
- **One notice, two places.** The changed-file notice above the board is
  `lightboxChangedFileNotice` over the rail's own shelf; never compute it
  another way.
- **A snapshot is exactly as saved.** Nothing is measured again; its
  host-side parts are rebuilt from its own saved text. A changed file is
  said in the rail, and Bring is refused with words that point to "Read the
  current text", the existing re-read.
- **The rail is correlated.** `useLightboxBoards` takes only the pending
  request's answer, and a push (`requestId: null`) only for the board on
  screen, never an earlier adoption's or observation's over a later one;
  a Delete makes it ask again on return; it persists nothing. File ids are the host's; the
  webview never names a path.
- **Logs never carry the writer's text,** nor do tests, fixtures or
  evidence: use *Alice* or made-up names.

### Draft Edit

Follow [ADR 2026-10-21](docs/adr/2026-10-21-draft-edit-engine-and-document-write-back.md)
when touching Proofread, Craft Flags, or anything that reads, flags, or
(later) edits the writer's own document:

- **Passes are policies.** A new behavior joins `DraftEditPass` and
  `DRAFT_EDIT_PASS_POLICIES` and brings its own prompt, codec, and guard.
  Never add a pass-specific branch to the code that places or applies edits.
- **Quotes, not offsets.** A model returns quoted text with context; host code
  anchors it (`utils/draftEdit/anchorEdits.ts`) and fails closed on
  ambiguity. Never ask a model for offsets or line numbers.
- **One door.** Only the runs (`DraftEditUseCase`, `CraftFlagsUseCase`) and
  `DraftEditApplier` may reach `DocumentEditor` or `IssueAnnotator`, by type
  or through `Platform`'s members, and only the applier calls `applyEdits`;
  `boundaries.test.ts` enforces both. Widgets stay write-free. Never build a
  `WorkspaceEdit` for the writer's text anywhere else: a quick fix is a
  command into core.
- **A write is read back, never trusted** (Slice 2; the ADR's Slice 2
  amendment). The applier makes one change (one undo step), never saves, and
  reads what landed by replaying the document from the edits' version
  (`reconcileEdits`). VS Code's boolean only says something landed: the
  writer ticks entries in Refactor Preview (they open unticked), VS Code may
  split a replacement into smaller edits, and at 1,000 operations it merges
  them into one change spanning them all (PR #172 F-04). A host change reads
  as the edits only when its new text reads one way as the text between
  them, unchanged, with each edit original or replaced; the history the
  applier returns gives it back as those edits, and callers move flags
  through that history, never the raw one. Edits that touch are joined
  first. A fix that did not land is flagged where its text stands; one the
  writer rewrote is left alone. A quick fix asks `IssueAnnotator.current`
  where its flag sits now, goes through the applier, and shows the untouched
  flags again after.
- **A retry checks again** (PR #172 F-01). A direct apply the writer typed
  through follows its edits, then runs every check again on the document as
  it now stands before asking once more; never retry with the first check's
  verdict.
- **What a fix may change.** Never a line break (`changesLineBreaks`: the
  changed text between the common prefix and suffix holds none), and never
  the Markdown structure: counting markup characters is not enough
  (`< Rabbit >` → `<Rabbit>` is a tag), so each touched block's shape is
  compared before and after with `marked`, the batch together, every table
  cell's inline shape included (`editsChangingStructure`, PR #172 F-03), and
  every link and image going where it went: its resolved destination and
  title, so `[teh]` → `[the]` cannot reach another definition (PR #183
  F-01). A collapsed or shortcut reference's label is its visible text and
  stays fixable under that check. An
  anchor never ends inside a
  normalized expansion (`Wait.` is not `Wait…`). Tense, agreement, person, and
  wrong, missing and extra words are only ever flagged
  (`proofreadCategoryDisposition`); a judgment call's suggestion is applied
  only by its own *Replace with*. A category becomes fixable only after a
  recorded fixture run, with its own guard rule (Slice 3b).
- **Live text wins, one lifetime.** A run watches its open document from
  the version it read (`DocumentEditor.watch`). Findings follow their own
  occurrence through the writer's edits, never a fresh search; what an edit
  touched is stale, what the live text now protects is protected, and a
  document that closed (or reopened, or changed language) shows nothing and
  is never reopened (PR #171 F-03, F-04). A review belongs to the same
  lifetime, but VS Code gives no way to end one (PR #172 F-02, the writer's
  accepted limit): Refactor Preview commits inside `applyEdit`, and a
  language change moves no version, so an Apply after a close or language
  change during review still writes; the run reports it closed and shows
  nothing. Never send `refactorPreview.discard`, or any command, to the
  preview (F-06): Discard ends whichever preview holds the pane, and no
  public API ties a preview to the request that opened it (a pending
  request may wait to replace another's preview, and a preview's copy of
  the file arrives late or never).
- **A gesture is held, Proofread's too** (PR #183 F-02). `begin` takes it
  synchronously at the gesture, watch included, and returns the plan a
  long-file confirmation reads; `run(gesture)` sends it once; `release`
  ends it unsent, however the command ends. Never await anything between
  reading the editor and `begin`, and never take a watch after a
  confirmation: a URI and a version do not name a lifetime. A pass is
  asked `stillCurrent` in the turn each call starts.
- **A Clear is for good** (PR #172 F-05). A quick fix that lands after a
  Clear shows nothing again: it re-shows untouched flags only while the
  issues it captured still hold the document's flags.
- **Protected regions.** Front matter, fenced and inline code, link targets,
  a full reference's label (`[text][label]`, PR #183 F-01), URLs, reference
  definitions, HTML comments, and tags are never sent or edited, read as whole constructs wherever Markdown's containers put them
  (`markdownBlockRegions` over `marked`'s block lexer; PR #171 F-02). Inline
  constructs are read one scope at a time, the parser's own leaf blocks and
  table cells with container prefixes stripped, never across raw source
  (`markdownInlineRegions`, re-review). Where a scanner is unsure it protects
  more, never less. Indented code is deliberately prose.
- **Proofread's model** is an own scope with an inexpensive default; calls run
  at temperature 0, replies go through `parseModelJson`, and a key change
  mid-run stops starting chunks (PR #169 F-01). The shared manager's key and
  model subscriptions are `AIResourceRefresh`'s, built in `extension.ts`, not
  a webview's: a surface that hears a key change asks it to refresh (PR #171
  F-01). It numbers requests before awaiting, counts only the newest
  reading, and hands the manager exactly that key when it differs from the
  adopted one (`adoptedKeyFingerprint`); never rebuild the manager for a key
  change another way.
- **Whose flags a run replaces** (Slice 3; the ADR's Slice 3 amendment). A
  whole-file run replaces the document's flags. A selection run replaces only
  those overlapping its selection: the use case notes the others at the
  gesture (`flagsOutside`), against the text the selection's offsets name,
  and keeps those still shown when it shows its own. Never move a selection
  range through the writer's edits to decide it, and never bring back a flag
  the writer dismissed, edited or cleared during the run.
- **The narration baseline** (Slice 3b; the ADR's Slice 3b amendment).
  `measureNarrationBaseline` measures the whole document's tense and person
  once per run, a selection run's too, from the sentences no one speaks: a
  sentence touching dialogue, single-quoted speech (left out whole, its
  interior sentences too, and closed only at a mark after closing
  punctuation, never at a possessive or elision inside it: PR #174 F-01
  and its re-review) or a protected region, or still
  holding any quotation mark (an apostrophe between letters aside), is left
  out. The shared dialogue rule stays double-quotes-only. The tagger runs on
  the extension host, so it reads at most `sampleWords` words, chosen evenly
  by word position, never past the budget; a sentence over `sentenceWords`
  is read in pieces (F-02). A test of a new rule asserts the tagger's input,
  not a sample size. A
  field is named only past `NARRATION_BASELINE`'s thresholds. It is a hint beside each chunk, never a gate: tense and person
  stay flag-only, and a tagger that fails to load sends none.
- **The word list and name consistency** (Slice 3b, part 2).
  `proseMinion.proofread.wordList` is read at the gesture and normalized
  (`proofreadWordList`); each chunk carries only the listed words it holds
  (`acceptedWords`), and a spelling or wrong-word finding on one is dropped
  as `accepted`. Names are checked by host code over the whole document
  (`findNameVariants`), never by a model: a host category
  (`PROOFREAD_HOST_CATEGORIES`) a reply may never name, always flagged, and
  kept over a model's issue it overlaps. What host code reads of the whole
  document lives in `draftEditHostRead`. The check runs on the extension
  host, so it compares only names a deletion index finds close, and charges
  every deletion it makes, index entry it visits and pair it compares to
  `workBudget` before doing it; past it the check stops and finds nothing,
  logged (PR #176 F-01). Keep any new whole-document check bounded the same
  way, with its work charged where it is generated, not only where it is
  read. Headings are read from the Markdown block reader
  (`readDocumentRegions`), never a line pattern (F-02).
- **Quotation marks and consistency** (Slice 3b, part 3). Two more host
  categories, `quotation` and `consistency`, read by host code over the
  whole document in `draftEditHostRead`, beside the names, flag-only.
  - `findQuotationSlips` reads double marks paragraph by paragraph, a mark's
    role from its place, then its shape. It flags each mark once, with no
    replacement. A paragraph that opens with a quotation mark continues the
    speech before it.
  - `findInconsistentSpellings` reads the closed table `VARIANT_SPELLINGS`:
    every inflection written out, ASCII, each form once, held by a test. It
    flags the less used spelling, or, where an entry names the convention's
    side, the one the named convention does not use. A capitalized word
    mid-sentence (`followsMidSentence`) is a name, and is not read.
  - Both are linear in the document, so they need no budget. A check whose
    work can grow faster than the text charges a budget, as the name check
    does.
- **Reasoning levels** (Draft Edit ADR amendments of 2026-10-27 and 2026-11-27).
  Read each level at the gesture. Proofread defaults to `light` and accepts
  all four `REASONING_LEVELS`. Craft Flags reads `CRAFT_FLAGS_REASONING_LEVELS`
  (light, standard, deep) and defaults a historical `off` setting to
  `standard`. A sync test checks the manifest choices and defaults.
  For a positive level, `reasoningRequest` sends an effort with room on top
  of the reply where the catalog lists that effort, else a token budget (see
  **Thinking allowance**). Craft Flags consults the live model catalog and
  binds the model and that choice to its cost confirmation. It omits reasoning
  when the catalog identifies a model without that capability and uses the
  token budget if the catalog cannot tell.
  Proofread Off sends `effort: 'none'` when available. It refuses that setting
  on a model marked `reasoning.mandatory`. The helper uses a light budget
  for a mandatory-reasoning model (helper ADR 2026-11-05 D1).
  Each call's result and `ExecutionResult.reasoningTokens` carry reported
  thinking tokens. Persisted `TokenUsage` keeps its existing fields.
  `draftEditCeilingRejection` explains when thinking consumed most of the
  output at the ceiling and identifies the setting the writer can adjust.
- **The prompt and its worked example move together.** `proofreadPrompt.test.ts`
  holds the prompt's category list to `PROOFREAD_CATEGORIES`, and reads the
  example's response through the production frame reader, codec, anchoring
  and guard. A new category joins both, with a line in the example.
- **Settings a run reads are read at the gesture** and carried on the pass,
  as the spelling convention is (`spelling`; absent means none named). The
  request sends them as JSON fields beside the passage; a prompt section
  teaches each one, and a sync test holds the prompt to the domain's list.
- **Craft Flags is a second pass that only flags** (Slice 3c; the ADR's
  Slice 3c amendment).
  - **Its own run and flags.** `CraftFlagsPass` joins `DraftEditPass`, but
    it runs in `CraftFlagsUseCase`, which takes no applier. A Craft Flags
    issue has no replacement field, and a reply's `replacement` is ignored.
    No Craft Flags module may name the applier or `applyEdits`
    (`boundaries.test.ts`).
  - **Its own annotator.** `Platform.craftAnnotations` is, in VS Code, a
    second `VsCodeIssueAnnotator` (`CRAFT_FLAGS`): its own collection and
    source (`Prose Minion Craft`), `info`, Dismiss and Clear only. Neither
    pass's run replaces the other's flags.
  - **One call per category over the whole chapter,** under
    `PROMPT_BUDGETS.craftFlags.chapterWords`. Over it, a selection is read
    alone. A selection under it reads the chapter and shows only its own
    flags.
  - **The `craft` model scope** (`proseMinion.craftModel`) follows the
    assistant model until picked, as the Lightbox's does.
  - **The note.** It is the `why`, then "One way it could go: " and the
    `suggestion`, then the host's repeat line (a gesture flag's beat counts
    in its place). Every note is held to
    `craftFlagPhrasing`, a fence of word lists with its limits stated: a
    why that breaks it becomes the host's line for its kind, and a
    suggestion is withheld.
  - **Every run confirms first** with an estimated price ("≈ $…", never a
    cap) from `CraftFlagsService.estimate`, priced through a port so tests
    never reach the catalog.
  - **The approved model is the model** (PR #177 F-01). The estimate reads
    the engine's model once, before any await, and the run sends every call
    to it (`AgentRunOptions.model`). Never resolve the model again at
    dispatch.
  - **A gesture is held** (PR #177 F-02): `begin` (synchronous, with the
    watch), `plan`, `run` once, `release` however it ends. Before pricing
    ends and before sending, ask `DocumentWatch.ended()`; the service asks
    `stillCurrent` in the turn its calls start. A URI and a version do not
    name a lifetime.
  - **Cliché's kinds are the shared vocabulary.** `cliche` and `weighted`
    come from `FAMILIAR_PHRASE_KINDS` (`shared/constants/familiarPhrasing.ts`),
    which the Lightbox's `LightboxFamiliarKind` is too.
    `craftFlagsPrompt.test.ts` holds both prompts to it.
  - **Register shift's ground is its own reply's** (Slice 3c part 2, the
    writer's choice). The reply's root names the register the narration
    keeps (`register`). A reply with flags and no line is rejected, never
    read against a guess. The line is held to `craftFlagPhrasing` but for
    its digit rule (a period's years), withheld and counted when it breaks
    it, and ends each flag's note ("The chapter's narration: …"). Its kinds
    are `REGISTER_SHIFT_KINDS`, defined in the domain and held verbatim in
    its prompt. A root field belongs to one category (`ROOT_FIELDS`): a
    cliché reply's `register` is ignored and counted.
  - **Gesture strain: the model judges, host code counts** (Slice 3c part 3,
    the writer's choice). The model flags every kind (`GESTURE_STRAIN_KINDS`),
    `thin` only where the chapter leans on a beat or it alone carries a turn.
    Host code counts each stock beat a gesture flag names: `STOCK_BEATS`
    (`utils/craftFlags/stockBeats.ts`), a closed list with every form written
    out, counted in the live narration by `phraseRepeats`' walk
    (`matchesOutside`), at most one scan per beat. A beat's aliases that
    overlap are one gesture (`'once'`), while a phrase's overlaps each count
    (PR #179 N-01). That count stands in for the phrase line ("Nods appear 4
    times in this document."). Every kind's host why passes the fence (N-02).
    There is no density threshold and no tagger. A gesture in a dialogue beat
    is narration; words in quotation marks are speech. The Workshop's feature
    guard reads `GESTURE_*` and `Gesture[A-Z]` names as the Gesture
    Playground's, so each Craft Flags name of that shape is listed in
    `WORKSHOP_NON_FEATURE_SEMANTIC_COLLISIONS` (`boundaries.test.ts`).
  - **Continuity: a pair on two places** (Slice 3c part 4). A flag quotes the
    later place, and its `earlier` side the earlier one, with `holds` (which
    version the rest of the chapter keeps) and no `suggestion`, which would
    pick a side. Both sides are anchored by host code; a pair is dropped when
    either side fails to anchor, is protected or touches speech, when its
    sides overlap or come out of order, or when a section starts anywhere
    from its earlier side's start to its later side's end (`acrossBreak`,
    `spansSectionStart`; PR #180 F-03), checked on the gesture's sections at
    placement and on the live text's after the settle (`withinOneSection`,
    F-02). Sections come from `chapterSectionStarts`, which leaves out a
    marker any line of whose syntax (a setext underline included), read
    past its indentation, starts inside protected text before choosing the
    signal (F-01), and are
    read only when continuity runs, walking protected regions once (N-02).
    The lines that open each section are sent with continuity's request
    (`breaks`), masked. The flag
    sits on the later side; the earlier is its related place: the port's
    `DocumentAnnotation.related`, moved by `shiftRanges` (an edit touching
    either side drops the flag), held to its own text by `moveIssues`, read
    against protected regions and speech on every side (`placesOf`), and in
    VS Code `DiagnosticRelatedInformation`. A new check of a placed issue
    reads every place, never the flag's own alone. Draft Edit takes no
    Lightbox infrastructure (`boundaries.test.ts`): what both read lives in
    `utils/chapterSections.ts` and `utils/blankLineParagraphs.ts`.
  - **Which categories run** is `proseMinion.craftFlags.categories`, read at
    the gesture and normalized by `craftFlagCategoriesOf` (known ids, once
    each, canonical order). None on refuses the run before anything is
    read. A new category joins `CRAFT_FLAG_CATEGORIES`, the manifest's
    enum, `CRAFT_FLAG_KINDS`, `CRAFT_FLAG_LEAVES_SPEECH`, `ROOT_FIELDS` and
    `CRAFT_FLAG_PROMPTS`, with its prompt, worked example and sync test.
  - **Speech.** A category that leaves speech alone
    (`CRAFT_FLAG_LEAVES_SPEECH`) drops a flag touching
    `findSpeechSpansOutsideProtected` (`utils/draftEdit/speechSpans.ts`): the
    shared double-quote rule plus single-quoted speech, joined, read with
    protected syntax set aside, in the gesture's text and again in the
    settled live text (PR #177 F-03). Set aside means read as if absent: a
    mark inside protected syntax is no mark, and a single mark beside it is
    judged by the prose past it, never by the markup or a stand-in letter
    (the re-review). The narration baseline reads `findSpeechSpans` on the
    raw text, as before.
  - **Repeats are counted by host code** (`phraseRepeats`) in the live text
    once the run settles, and only when there is a flag: one scan per
    distinct phrase, at most `PHRASE_REPEATS.phrases` (PR #177 N-01, N-02).
    Case, apostrophes, dashes and space are folded, at word boundaries;
    overlapping occurrences count (N-03). The walk resumes a whole code point
    past each match's start, never one code unit: a `u`-flag search resumed
    inside a surrogate pair finds the same match forever (F-04). A test of a
    scan bounds it by its search count (`withPhraseScanLimit`), never a
    clock. Inflected forms count apart: the stated limit.

### Helper Agent

Follow [ADR 2026-11-05](docs/adr/2026-11-05-helper-agent.md) when adding a
small model job, or touching the memory sheet's automatic draft:

- **One engine, tasks as policies.** `HelperAgentService`
  (`infrastructure/api/services/helper/`) runs every task. A task is a policy
  in `HELPER_TASK_POLICIES`, keyed by the `HelperTask` union, and brings:
  - its prompt section (`resources/system-prompts/helper/10-<task>.md`);
  - an input builder (plain data in);
  - an exact-field decoder read through `parseModelJson`;
  - its bounds in `PROMPT_BUDGETS.helper.<task>`;
  - a worked example that decodes through the production codec, with a sync
    test.

  The engine never gets a task-specific branch.
- **It proposes; it never writes.** No tools, no capabilities, no file
  access. It imports no Workshop, Lightbox or Draft Edit module
  (`boundaries.test.ts`). A malformed, out-of-bounds or cut-off reply is
  dropped and logged by fault kind, never repaired into something the writer
  didn't see.
- **Built once.** It is built in `extension.ts`, joins `CoreServices`, and
  handlers call it. Its scope is `helper` (`proseMinion.helperModel`), which
  follows Proofread's model until picked.
- **Reasoning is off** (D1, amended 2026-11-06). Every call asks for `off`.
  A model the live catalog marks as always reasoning gets the `light` level
  with room on top of the ceiling, never `off` and never a refusal. The catalog read
  runs inside the call's timed window. Reasoning tokens are logged as a
  count, never added to `TokenUsage`.
- **Stops are checked where they can land** (PR #228 F-01, PR #242 F-01).
  - Preparation checks the caller's signal.
  - An abort that fired before the forwarding listener was installed is
    forwarded at once.
  - The caller's signal is read again immediately before dispatch.
  - A stop is `cancelled`, never a timeout.
- **The memory draft (D5).**
  - **What is read.** The webview posts `WORKSHOP_MEMORY_DRAFT_REQUEST` with
    ids only. The host reads the turn itself, from the ledger or recall's
    `savedTurn`.
  - **What is taken.** The sheet takes only its own request's answer, fills
    only fields the writer hasn't touched, and never changes the body.
  - **Failure** is one quiet line.
  - **`proseMinion.workshop.helperDrafts` off** is silence, and the
    host answers a stray request `off` with no call.
- **One Workshop-wide switch** (ADR 2026-11-05 amendment D8, #3's N3).
  `proseMinion.workshop.helperDrafts` covers every automatic helper draft in
  the Workshop: the memory sheet's and the session sheets'. A press (Draft
  again, Suggest a draft) is its own consent and is never gated by it.
  - It was renamed from `proseMinion.workshop.memory.helperDrafts`. The app
    moves the old value at every level it is set (user and workspace; both
    keys are window-scoped, so no folder holds one) before anything reads
    the key (`renamedSettingMigration.ts`,
    `VsCodeSettingLevels`), and keeps the old key where a write failed. The
    old key stays declared, deprecated, only so VS Code can remove it.
  - Every reader goes through `workshopHelperDraftsEnabled`
    (`services/workshop/WorkshopHelperDraftsSetting.ts`): an old key at a
    more specific level than the new one still decides, so a failed copy
    never turns the writer's opt-out back on (PR #399 review).
  - The Memory tab's **Helper drafts** row saves at once through
    `UPDATE_SETTING` (a boolean); the webview hears it from
    `WORKSHOP_HELPER_DRAFTS_SETTING`.
  - **A capability card's sheet asks for nothing** (`withheld`, PR #231
    F-01).
- **The `project-locations` task** ([ADR 2026-11-19](docs/adr/2026-11-19-workshop-persona-tools.md)
  D21, amending this ADR's D6) runs only on Settings' "Suggest from my
  folders" press, from the names-only folder scan, and is not covered by
  `helperDrafts`. Its answer goes through the shared checker and waits for
  the writer's Apply. See **Context Path Suggestions and the `locations.*`
  Family**.
- **The `reading-weight` task** ([ADR 2026-12-29](docs/adr/2026-12-29-read-aloud.md)
  D5a) runs only on a Read aloud press with the rhythm on. It returns word
  numbers and nothing else, and its caller checks each one. `estimate` prices
  a task without a call, and every result carries `charges`, so a caller that
  shows a price can show both. A call that was sent has a charge, unknown if
  not reported.
- **The `tool-call-repair` task** ([ADR 2026-12-04](docs/adr/2026-12-04-workshop-trailer-repair.md)
  D8, D9) runs on a Try again press and on a rejected capability call's
  correction, under
  `proseMinion.workshop.toolCallRepair`, not `helperDrafts`. It is given a
  failed request's skeleton (every value a `⟦n⟧` placeholder but one its
  slot's check admits: a configured group, a closed word, a count, the
  operation's own name or a host name), the host's reason phrase, the
  request's own section of its shipped grammar and the host's names, never
  a value, file or conversation. Its `corrected` is
  refilled and checked by production code in the Workshop before the
  persona sees it, and nothing it returns is run. See **Workshop Trailer
  Outcomes**.
- **Logs** carry the task, model, outcome and counts, never the text.

### Dictionary History Search

Follow [ADR 2026-10-14](docs/adr/2026-10-14-dictionary-lookup-history.md)'s
amendment of 2026-11-14 (D10, D11; PR #262) when touching the history
popup's search:

- **The popup filters what it holds.** Word, context preview and file name
  are matched in the webview over the summaries it already has
  (`utils/dictionaryHistorySearch.ts`, pure). No message is sent.
- **A word matches through `dictionaryPhraseKey`,** the prior-lookup
  offer's rule. A test holds the two together.
- **One fold, both sides.** `shared/utils/foldedTextSearch.ts` folds case
  and accents; matching is plain substring search on folded text. Never
  build a pattern from a query.
- **Definitions are searched on the host.** `SEARCH_DICTIONARY_HISTORY`
  goes to `DictionaryHistorySearchRoute`, which asks
  `DictionaryHistoryStore.searchDefinitions`.
  - The webview mints `requestId` and the host echoes it.
  - The answer carries ids and snippets, never a body.
  - The query is clipped on both sides, never refused.
- **Only the pending answer is taken,** and the popup shows it only for the
  query on screen (`useDictionaryHistorySearch`). A newer query, the toggle
  going off or the popup closing stops the wait before anything new is
  sent.
- **Nothing is persisted:** the query and the toggle are the open popup's
  state.
- **Logs carry counts only,** never the query, a word, a path or a snippet.

### Passage Search

Follow [ADR 2026-11-20](docs/adr/2026-11-20-passage-search.md) (with its
amendments S1–S41) when touching the Search tab's Passage Search, the
engine behind it, or anything that reads, prices or organizes its results.
A persona's request for a search is **Workshop Passage Search Requests**.

- **One engine, callers own consent (P3).** `PassageSearchEngine`
  (`application/services/passageSearch/`) resolves scopes through the window's
  `ProjectScopeFiles` (`application/services/projectScopes/`), shared with the
  Workshop Category Search card;
  `PassageSearchService` (`infrastructure/api/services/search/passage/`)
  does the model work. It is built once in `extension.ts`, in
  `CoreServices`. It asks the writer nothing.
  `passageSearchBoundaries.test.ts` holds that neither directory names the
  sidebar, the Workshop or a persona, and that their module lists are
  closed.
- **`plan`, then `run(plan)`.** A plan holds the model, the files as read,
  the chunks, the ceilings and the estimate. `run` reads nothing again and
  sends every call to the plan's model.
  - `planKey` covers everything that decides what is sent and what the
    writer was shown, the pricing basis included (D2a). A caller that
    cannot keep a plan plans again and runs only on the same key.
  - The price is approximate, never a cap ("≈ $…", `formatApproximateUsd`).
- **Scopes (P4, D3a):** active file, selection, context group (optionally
  narrowed by `match`, S43), file by catalog key, writer-typed pattern (the
  sidebar only), and `text` by value.
  - A narrowed group is its own listing's files that a pattern finds, by
    host identity (`ContextGroupNarrowing`), walked once per plan; the
    engine refuses an unsafe narrowing (`unsafe-pattern`), an incomplete
    walk (`catalog-unreadable`) and a pattern that finds no file of its
    group (`match-found-nothing`).
  - Files come from one root-aware listing per plan
    (`ContextResourceResolver.listGroupFiles`), never the browse catalog.
    Identity is the absolute path; a group is every file its own patterns
    match; a failed scan refuses.
  - Active file and selection read the *current* editor once, at the top
    of `plan`. An exterior file shows its name only
    (`projectScopeDisplayLabel`).
- **Quotes, not offsets.** Each call returns quoted instances.
  - `anchorQuote` places each in its own chunk. Unanchored and ambiguous
    quotes are dropped and counted.
  - What is shown is the slice of the plan's frozen text, never the
    model's spelling (D9a).
  - Overlapping ranges in one file are one moment, chosen by file, start,
    chunk index and reply item, never by completion order.
- **Chunks** (`passageChunks`): a whole file per call within
  `PROMPT_BUDGETS.passageSearch.chunkWords`; else paragraph chunks with the
  overlap inside the budget, split at sentences when a paragraph is over
  it. Each rendered request is measured against half a known window.
- **Stopping.** Stop, a key change (the held engine's
  `isProviderAvailable()`, read at each admission, when the reads settle
  and before the pass), and `failureStreak` provider errors in a row all
  stop starting calls and keep what was found. Count each exhausted chunk
  once toward the streak. None of these endings starts the
  organizing pass.
- **What a failed call was** is one classifier, `PassageSearchCallFailures`,
  for reads and the pass alike.
  - Not dispatched: a retired engine's refusal, or the engine's own
    preflight (`tooLarge`). These leave no usage entry and no request.
  - Dispatched: every other thrown call, with one unknown usage entry, so
    no cost or cache total is claimed over it.
  - A call that returned keeps the usage the provider reported, even when
    its reply is unusable: unreadable, cut off, stopped in flight, or (for
    the pass) nothing kept. Never record known usage as unknown (PR #297).
  - A rate limit or unavailable provider can be retried twice. A rate limit
    sets a run-wide admission deadline. Interrupt waits on Stop and check
    the key before another dispatch. Retry an unparseable or structurally
    incomplete reply once at temperature zero. See the retry bounds in
    `PROMPT_BUDGETS.passageSearch`.
  - `calls.dispatched` counts read attempts, including retries. Every
    dispatched attempt contributes exactly one usage entry, known or
    unknown. A chunk stopped during backoff ends `unsent`.
  - The classifier reads thrown calls only.
  - `answered + failed + cancelled + unsent + tooLarge = planned`.
    `requests` counts every dispatched call, reads and passes, retries
    included.
  - A new engine reason must be placed: the classifier's test has a
    `Record` over the reasons.
- For each incomplete file, project its display label, read counts and closed
  reasons. `shared/utils/passageSearchWords.ts` renders the bounded list.
  Logs, the Workshop transcript and its export retain counts only.
- **Retry failed reads** estimates the missing chunks of a held result.
  Confirm the current file identity, text, line origin and chunk boundaries before
  retrying. Report changed files. Merge checked instances in reading
  order under the original limit, rebuild numbering and clear analysis.
- **The organizing pass (P1)** reads only checked instances.
  - It goes out on the run's own engine, fitted to its bound by an exact
    walk.
  - Citations to instances it was not shown are dropped.
  - **Quotation grounding is closed by construction** (S32): marks take
    roles from their neighbours and pair like brackets, and every
    outermost quotation is checked whole. Anything ambiguous, unbalanced
    or unread fails closed. Never check a sub-span, and never add a rule
    that chooses among readings.
  - The label table's counts are the host's.
- **The sidebar** (`PassageSearchRoute`, registered by `SearchHandler`;
  `usePassageSearch`, tripartite) follows the correlated-request rule.
  - Webview-minted request ids; the newest plan only (`plan-expired`).
  - The webview never sends a path, a file or report text: open-at-a-line,
    Copy and Save name the held result by id, and the host builds the
    report (`PassageSearchReportExport`).
  - It persists only the scope choice and the organize toggle.
  - **Laid out as Category Search is** (S54–S57): the shared `ScopeBox`
    (one scope at a time), a `ModelSelector` for the `passageSearch`
    scope, then the question. The payload is unchanged:
    `passageSearchScopeChoicesOf` (`utils/passageSearchScope.ts`) maps the
    one choice onto `PassageSearchScopeChoices`, and a test pins each
    choice's payload. The scope is the hook's own, never the Metrics
    tab's.
  - **A scope fill goes to the scope box that asked** (S58–S61, PR #323).
    The fills and their `sources.*` errors carry no id, so every
    `ScopeBox` notes each request with its owner and a ticket
    (`utils/scopeSourceRequests.ts`), and the app router settles each
    answer to the oldest request of its kind. Passage Search applies only
    the ticket it still waits for; a late answer changes nothing in any
    tab. A new scope box needs nothing more; a new way to post one of
    those requests notes it there first.
  - **An estimate for a model the scope no longer runs on is dropped**
    (`passageSearchEstimateOutdated`), wherever the model changed.
- **One report, one set of words.** `shared/utils/passageSearchReport.ts`
  and `passageSearchWords.ts` say every count, gap and drop for the
  sidebar, the Workshop card and the persona's directive alike. Never
  write those words a second time.
- **Logs** carry counts, ids and fault kinds only: never the question, a
  quote, a note, a label, a headline, a claim, a path, a pattern or a file
  name.

### Editor Menus and Command Titles

Every contributed command takes `"category": "Prose Minion"` and a short
title: menus show the title alone, and the Command Palette writes
"Prose Minion: title" (Draft Edit Slice 3). The editor context menu holds
one **Prose Minion** submenu, `prose-minion.editorContext`. A new editor
command goes in that submenu's menu, with its own `when` clause, never
straight into `editor/context`. `editorContextMenu.test.ts` evaluates the
`when` clauses as VS Code does: add a row to its table for a new editor
state.

Two Workshop commands take a selection, and their titles keep them apart
(ADR 2026-11-14 D9):

- **`prose-minion.workshopSelection` is titled "Send to New Workshop
  Excerpt".** It replaces the room's excerpt, as it always has.
- **`prose-minion.addSelectionToWorkshopMessage` is "Add Selection to
  Workshop Message".** It stages a Selected Text pill for the next message
  and never touches the excerpt. It sits beside the first in the submenu
  (`2_open@1`, `2_open@2`).

### Operational Tips

**Parallel Subagents**: For independent tasks (e.g., updating multiple components), launch multiple Task tool calls in a single message. 3-5x faster than sequential.

**Testing**: Press F5 to launch Extension Development Host. Check Output Channel for backend logging. Verify persistence across reloads.

**GitHub CLI Authentication**: This machine's valid `gh` authentication is loaded by the interactive Zsh environment. A non-interactive shell can falsely report an invalid token. Run GitHub CLI authentication checks and GitHub CLI operations through an interactive login shell, for example `zsh -ic 'gh auth status'`.

**Memory Bank**: Use format `YYYYMMDD-HHMM-title.md` for all entries.

## Anti-Pattern Checklist

Before approving any PR, check for these anti-patterns:

- [ ] **God Component**: Any file > 500 lines? Any component with > 10 responsibilities?
- [ ] **Cross-Cut Crisis**: Persistence/logging/error handling duplicated?
- [ ] **Dependency Elevators**: Any imports going "up" the layer stack?
- [ ] **Domain Boundaries**: Clear which domain owns this logic?
- [ ] **Use Case Scattergories**: Related operations scattered across files?
- [ ] **Typing Tapestry**: `any` types without documented rationale?

If any checked, **request ADR revision** before coding.

## Publishing Standards + Metrics

- Use the `PublishingStandardsRepository` and `StandardsComparisonService` patterns when adding or modifying comparison logic.
- Do not conflate Type-Token Ratio (TTR) with lexical density; lexical density is the content-word ratio (non-stopwords/total) × 100.
- When exporting metrics, rely on the extension-side modal prompt to include/exclude the "## Chapter Details" section. Never remove the on-screen "📖 Chapter-by-Chapter Prose Statistics" summary table.
- Metrics reports should save under `prose-minion/reports/` using timestamped filenames.
- **Chapters and manuscripts count files by host identity** (2.18 tech-debt
  sweep, slice 5). `TextSourceResolver` deduplicates by `hostFileIdentity`,
  as `ProjectScopeFiles` and the persona measures do, so two roots' `ch01.md`
  are two chapters and the tab's figures match `measure.stats`. Each resolved
  file carries `root` (its folder's name) only when several roots are open,
  and the chapter tables label it `ch01.md · alice` (`metricsChapterLabel`).
  Per-chapter figures come from the files as read (`analyzeFiles`), never a
  file found again by its relative path.

## Questions and Support

For questions about the codebase:
1. Check [ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed architecture info
2. Review existing tool implementations as examples
3. Check the VSCode Extension API documentation for platform-specific features
4. Refer to OpenRouter API documentation for model capabilities

## Related Projects

- **Prose Minion MCP Tool**: The original MCP-based version
- **Claude Desktop**: Can integrate with this extension via MCP protocol (planned)
