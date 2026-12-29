# Architecture

> **Status**: Current as of v2.0.1 (monorepo ports-and-adapters split, June 2026).

## Overview

Prose Minion is an npm-workspaces monorepo with a **host-agnostic core** and a **thin VS Code adapter**. The core engine contains all domain logic, infrastructure, and presentation code with zero `vscode` imports. The VS Code extension app is a composition root that wires concrete platform implementations into core.

```
prose-minion-vscode/
├── packages/core/          # Host-AGNOSTIC engine (zero vscode imports)
│   ├── src/
│   ├── resources/          # system-prompts/ + craft-guides/
│   └── tsconfig.json + tsconfig.webview.json
└── apps/vscode-extension/  # VS Code ADAPTER + composition root
    └── src/
        ├── extension.ts              # Composition root
        ├── application/providers/     # ProseToolsViewProvider (webview shell)
        └── platform/vscode/           # VS Code Platform port implementations
```

### The Two Invariants

1. **`packages/core` never imports `vscode`.** It depends only on the `Platform` ports (`packages/core/src/platform/`). A non-VS-Code host can reuse core by implementing these ports.
2. **`apps/vscode-extension` is the only composition root.** `extension.ts` constructs concrete services + the VS Code Platform and threads them inward. The app imports core only through the `@prose-minion/core` barrel (enforced via `eslint no-restricted-imports`).

---

## Platform Ports

Core defines host-agnostic ports in `packages/core/src/platform/`. The VS Code adapter implements each one in `apps/vscode-extension/src/platform/vscode/`.

| Port | Purpose |
|------|---------|
| `LogSink` | Structured logging (Output Channel) |
| `SecretStore` | Encrypted secret storage (API key) |
| `SettingsStore` | VS Code configuration read/write |
| `FileSystem` | File reads for context/prompts/guides |
| `Workspace` | Workspace folder + glob discovery |
| `ShellService` | Subprocess execution (future MCP) |
| `EditorContext` | Active editor selection + source metadata |
| `DocumentEditor` | A watch on one lifetime of an open document (its edits and live buffer, or closed), and one reviewed or direct change to it (Draft Edit) |
| `IssueAnnotator` | Draft Edit's flags on a document, without changing it, and where they sit now for a quick fix (diagnostics and code actions in VS Code) |

All ports are composed into a single `Platform` bundle at the composition root.

---

## Core Architecture (`packages/core/src`)

Clean Architecture with dependencies flowing inward:

```
Presentation → Application → Domain ← Infrastructure
                    ↓
                  Shared
```

```
packages/core/src/
├── platform/           # Ports the host must implement
├── application/         # Orchestration
│   ├── services/       # Cross-domain services (StandardsComparisonService)
│   └── handlers/       # Message routing + domain handlers
│       ├── MessageHandler.ts           # Main dispatcher
│       ├── MessageHandlerContracts.ts  # CoreServices + typed transport/cache/seams
│       ├── MessageRouter.ts            # Strategy registry (MessageType → handler)
│       └── domain/                     # 12 flat domains (incl. LightboxHandler, with LightboxReadingHandler beside it) + Workshop feature family
│           └── workshop/               # Room owner, 5 shared slices, 3 widget owners
├── domain/             # Domain models
│   └── models/
├── infrastructure/     # External integrations
│   ├── api/           # OpenRouter: providers/ orchestration/ parsers/ services/
│   ├── account/       # OpenRouter account-balance client + service
│   ├── lightbox/      # Lightbox paragraph model, measured set, LightboxService; readings (prompts, codec incl. gravity/palette, quote verifier, term and field counts, runner, estimate, stale carry-over, handoff checks)
│   ├── context/ guides/ secrets/ standards/ storage/ text/
├── presentation/       # React webview UI
│   └── webview/       # Components + domain hooks
├── tools/             # Assist + Measure tools
│   ├── assist/ measure/ shared/ utility/
├── utils/             # Shared helpers
└── shared/            # Shared types
    └── types/messages/  # Message contracts (domain-organized)
        └── workshop/    # 9 subdomain modules behind index.ts
```

---

## Composition Root

`apps/vscode-extension/src/extension.ts` is the **single composition root**. It:

1. Constructs concrete infrastructure services into a typed `CoreServices` bundle.
2. Constructs the VS Code `Platform` implementations.
3. Threads both bundles into `ProseToolsViewProvider`, which passes them to `MessageHandler`.
4. `MessageHandler` wires domain handlers and lifecycle callbacks but does **not** construct infrastructure.

This invariant is guarded by architecture and assembly tests (`packages/core/src/__tests__/architecture/`).

**Reference**: [ADR 2026-06-18: MessageHandler Composition-Root Consolidation](adr/2026-06-18-messagehandler-composition-root-consolidation.md)

---

## Core Architectural Patterns

### 1. Message Envelope Pattern

All extension ↔ webview communication uses a typed envelope with source tracking and echo prevention:

```typescript
interface MessageEnvelope {
  type: MessageType;
  source: string;          // e.g. 'webview.domain.component' or 'extension.handler.analysis'
  payload: T;
  timestamp: number;
}
```

**Reference**: [ADR 2025-10-28](adr/2025-10-28-message-envelope-architecture.md)

### 2. Strategy Pattern for Message Routing

Both backend (`MessageRouter`) and frontend (`useMessageRouter`) use a declarative handler registry — no switch statements:

```typescript
// Backend
private routeMessage(message: MessageEnvelope): void {
  const handler = this.messageRouter.get(message.type);
  if (handler) handler(message);
}

// Frontend
useMessageRouter({
  [MessageType.ANALYSIS_RESULT]: analysis.handleResult,
  [MessageType.METRICS_RESULT]: metrics.handleResult,
});
```

### 3. Domain Mirroring (Frontend ↔ Backend)

Frontend hooks mirror backend handlers by domain:

| Frontend Hook | Backend Handler | Domain |
|---------------|-----------------|--------|
| `useAnalysis` | `AnalysisHandler` | Prose/dialogue analysis |
| `useMetrics` | `MetricsHandler` | Word frequency, stats, style flags |
| `useDictionary` | `DictionaryHandler` | Word lookups |
| `useContext` | `ContextHandler` | Context generation |
| `useSearch` | `SearchHandler` | Word search |
| `useSettings` (+ 6 settings hooks) | `ConfigurationHandler` | Settings, models, API keys |
| `usePublishingSettings` | `PublishingHandler` | Publishing standards |
| `useSelection` | `UIHandler` | Selection/paste operations |
| `useAccountBalance` | `AccountBalanceHandler` | OpenRouter balance |
| `useLightbox` | `LightboxHandler`, `LightboxReadingHandler` | Lightbox counted board, readings and the Build-as-a-lens handoff (ADR 2026-10-19) |
| `useWorkshopRoom` | `WorkshopRoomHandler` | Room/thread/context state and retained host orchestration |
| `useWorkshopSessions` | `WorkshopSessionMessageHandler` | Named-session lifecycle and browser actions |
| `useWorkshopWidgetHost` | `WorkshopWidgetHostHandler` | Config lookup and the family-generic one-shot commit route |
| `useGesturePlayground` | `WorkshopGesturePlaygroundHandler` | Gesture generation and correlation |
| `useCreativeVariations` | `WorkshopCreativeVariationsHandler` | Creative generation and correlation; the authoring controller owns writer choices |
| `useLexicalGravity` | `WorkshopLexicalGravityHandler` | Lens catalog/build/preview workflows, and Build lens opened from a Lightbox seed |
| `useShowVsTell` | `WorkshopShowVsTellHandler` | Show vs. Tell generation and correlation; the authoring controller (`controllers/showVsTell/`) owns writer choices |
| `useWorkshopStandingDirectives` | `WorkshopStandingDirectiveHandler` | Generic standing apply/remove lifecycle |

### 4. Tripartite Hook Interface

Each domain hook in `packages/core/src/presentation/webview/hooks/domain/` exports three interfaces:

- **State** — read-only state the UI displays
- **Actions** — write operations the UI triggers
- **Persistence** — what gets saved to `vscode.setState`

### 5. Composed Persistence

`App.tsx` composes each hook's `persistedState` into a single `usePersistence()` call that syncs to webview storage on every state change.

### 6. Workshop Host and Retained Participants

Workshop session truth lives in the composition-root-owned
`WorkshopSessionService`, never in React. Its private participant graph has one
selected persona host, the latest retained conversation for each tool, and an
optional direct-tool target. Provider conversation ids never cross the
extension/webview boundary; `WorkshopSessionSnapshot` exposes only host
identity, each sidecar's latest report correlation/availability, the current
target, and the in-flight phase.

`WORKSHOP_SEND_MESSAGE` is the only composer action. It starts or continues
the selected persona host unless `WORKSHOP_SET_CHAT_TARGET` selects a live tool
sidecar; the handler validates that sidecar rather than trusting the webview.
Persona prompts are immutable for a retained conversation, assembled through
`PromptLoader` from a shared base and one curated prompt under
`packages/core/resources/system-prompts/workshop-personas/`. The deterministic
persona catalog stays in shared code; presentation-only focus icons stay in
the webview.

`RunWorkshopToolSidePass` is a composition-root-owned application use case.
Every user-triggered tool run starts a fresh retained tool conversation,
atomically adopts its exact report as the latest sidecar for that tool, and
only then starts/continues the host with bounded structured evidence. The
report and persona synthesis remain separately attributed turns; synthesis
failure never rolls back the valid report. Reserved persona-frame delimiters
inside quoted excerpts/evidence are encoded before prompt assembly.

Persona-callable operations use the same isolated analysis boundary through
`WorkshopAnalysisSidePass`, but remain inside the active host turn. A fresh
`WorkshopPersonaCapability` is minted per user turn, for the host and for each
guest, from the composition-root-owned factory. Its strict single-root XML
codec recognizes only the closed `WORKSHOP_CAPABILITY_OPERATIONS` list, and
`workshopCapabilityFamily()` maps each operation to one of four families
exhaustively:

| Family (label) | Operations | Grammar lives in | Evidence framing | Published with the reply |
|---|---|---|---|---|
| Writer's Dictionary | `dictionary.lookup`, `dictionary.full-entry` | First-turn contract | Separately attributed capability output | Yes |
| Analysis | `analysis.run` | `analysis-capability.md` (system prompt) | Separately attributed capability output | Yes |
| Project Resources | `resource.catalog`, `resource.search`, `resource.read` | First-turn contract, only when configured files match | Untrusted project-file content | `resource.read` only |
| Session Recall | `transcript.catalog`, `transcript.search`, `transcript.read`, `transcript.todos` | `transcript-recall-capability.md` (system prompt) | Quoted record of a saved session, never memory | `transcript.read` and `transcript.todos` only |

Runtime validation rejects unknown fields/tools and oversized values before
any service executes. Dictionary services, the analysis side-pass, and the
recall service are injected directly—capabilities never route through
handlers or fabricate webview messages. Resources and recall delegate to
per-turn sub-adapters (`WorkshopResourceCapability`,
`WorkshopTranscriptRecallCapability`). Completed evidence becomes a separately
attributed, expandable, reload-safe artifact stamped with the excerpt version
it observed; publishable evidence reaches the room when its invoker's reply
commits (`WorkshopRoomAudience`).

`AgentRunEngine` treats capability work as a per-turn concern for both initial
and retained conversations. The initial turn appends the capability contract
to history once; every later host turn mints fresh validation/budget state.
Initial and continuation paths share one bounded loop and one correction
budget. They build a working transcript (writer message, capability calls,
evidence, final prose) and commit it atomically only on success. Consequently a
pending excerpt/context frame appears once across all capability rounds, while
cancellation or transport failure leaves both retained history and pending
delivery state untouched. The Workshop host permits five calls per user turn,
at most one full dictionary entry and one analysis side pass, then forces final
prose.

Direct-tool exchanges continue the report-owned sidecar without a persona
relay call. Returning to the host prepares at most the newest 8 unseen turns
and 20,000 characters; omission/truncation provenance is explicit, and the
per-sidecar delivery cursors advance only after the host turn is successfully
adopted. Quick actions carry the report turn id and are rejected once a newer
run replaces that sidecar.

Excerpt replacement is a versioned host-memory transition. It preserves the
retained persona conversation, retires only stale tool sidecars/direct mode,
and records a participant-neutral divider. The newest replacement is queued as
a bounded `<pinned-excerpt version="N">` update ahead of the next host turn;
failure or cancellation leaves it pending, while successful adoption clears
it. Multiple pre-delivery replacements collapse to the newest version. The
editable project context brief uses the same pending-update transaction when
changed after host start, survives excerpt replacement, and is read fresh by
every tool run. Reset clears the thread, participants, brief, and pending
updates while preserving the current excerpt.

All static prompt-side input ceilings live in
`packages/core/src/shared/constants/promptBudgets.ts`; word- and
character-based trim helpers report provenance rather than hiding slices.
Workshop capability inputs are rejected rather than truncated at 100
characters for `word`, 4,000 for `context`, 500 for `purpose`, and 1,000 for
analysis `instructions`.

Model selection is transport state, not conversation identity. A model-setting
change hot-swaps the corresponding `OpenRouterClient` through the existing
`AgentRunEngine`; engines, conversation managers, provider-independent message
history, and Workshop participant ids remain intact. Full resource rebuilds
are reserved for credential/lifecycle changes. An in-flight request uses the
model captured when its HTTP request was dispatched; the next request uses the
new selection.

**References**: [Workshop Persona Host, Tool Sidecars, and Capabilities (2026-07-09)](adr/2026-07-09-workshop-persona-hosted-conversations.md), [Workshop Excerpt Revision and Room Memory (2026-07-11)](adr/2026-07-11-workshop-excerpt-revision-and-room-memory.md)

### 7. Workshop Feature-Family Ownership

Workshop is internally sliced under `application/handlers/domain/workshop/`.
`WorkshopRoomHandler` owns the nine room/run routes, one active-run slot, and
the sole Workshop session-state envelope. `WorkshopSliceComposition` constructs
and registers the context, excerpt/scope, session, todo, standing-directive,
widget-host, Gesture Playground, Creative Variations, Lexical Gravity, Show
vs. Tell and Lightbox-tile route owners behind the shared session-operation
mutation gate. A seed handed over from another tab (a Build lens subject, a
Lightbox tile) reaches its owner only through the panel provider's
claim-before-open delivery (ADR 2026-10-19 D11).
`WorkshopWidgetHostHandler` owns the single family commit route, while
`WorkshopOneShotWidgetCommitCoordinator` owns retry-config, turn/artifact
acceptance, and linkage mechanics; named feature compilers retain feature
validation and artifact wording. Production generation, commit, and persona
recommendation paths share the catalog-backed availability policy.
`WorkshopSessionService` remains the whole-session mutation boundary; extracted
ledgers and state machines stay behind that facade.

The final filename-first dependency map and five-facade audit live in
[Workshop Responsibility and Dependency Map](architecture/2026-08-06-workshop-responsibility-map.md).

Contracts mirror those owners under `shared/types/messages/workshop/`:

```text
workshop/
├── index.ts                 # Stable subdomain barrel; @messages remains public
├── session.ts               # Snapshot, turns, excerpt, session IPC
├── context.ts               # Context and message-attachment contracts
├── participants.ts          # Persona/tool ids and participant IPC
├── bookmarks.ts             # The writer's bookmarks: stored entry, summary, set and rename
├── bookmarkBrowser.ts       # The Bookmarks screen: saved pages by cursor, the open room's rows, a saved turn's preview (ADR 2026-11-05 D8)
├── reactions.ts             # Message reactions: stored entry, snapshot summary, the writer's set and Hide (ADR 2026-11-07 D2)
├── reportBatch.ts          # Workshop report requests, prices, progress and receipts
├── readAloud.ts            # A persona's read-aloud request, the kept reading and their card (ADR 2026-12-29 D10)
├── reportBrowser.ts        # The Reports tab: every saved report a page of files at a time, open, delete, open file (ADR 2026-12-15 addendum)
├── searched.ts              # The rail's Searched well: the snapshot's host-derived rows (ADR 2026-11-03 D11)
├── projectMemory.ts         # Project memory's proposal, receipt and write routes
├── memoryDraft.ts           # The helper's draft of a memory's title, summary and kind (Helper Agent Slice 2)
├── projectMemoryManager.ts  # The memory manager: listing, estimate, residency, its own actions
├── editOffers.ts            # A reply's edit offers: the closed kinds, an offer's resolved file and optional count (ADR 2026-11-10 D2)
├── trailerWarning.ts        # A dropped trailer's warning: the view's codes and counts, Dismiss (ADR 2026-12-04 D1, D2)
├── savedSessionOpen.ts      # A persona's saved-session link: the press, what it came to, a destination tab's landing (ADR 2026-12-04 D13)
├── fileEdits.ts             # Persona file edits: the setting, a card's target, operations, state and what landed (ADR 2026-11-05 D8)
├── findInChat.ts            # Find in Chat requests, matching turn IDs and counts
├── pinnedContext.ts         # The Pinned context tab: the list, pin, unpin, move, attach missing, open
├── widgets.ts               # Explicit family unions and generic widget IPC
├── standingDirectives.ts    # Standing family snapshot/summary/change
├── creativeVariations.ts    # Creative authoring, workup, overlap, and selection grammar
├── gesturePlayground.ts     # Gesture draft, generation, and commit contracts
├── lexicalGravity.ts        # Lens, preview, build, and apply contracts
├── showVsTell.ts            # Show vs. Tell draft, grouped workup, and artifact line keys
├── seedDelivery.ts          # Handed-over seeds: claim, grant or deny, answer
├── lightboxTiles.ts         # A Lightbox tile staged above the composer: item, bounds, offer/accept/staged
├── selectedText.ts          # The editor's selection as a one-shot attachment: seed offer/accept/staged, watch and current
├── pastedText.ts            # Correlated pending pasted-text stage, read, edit, take and remove
├── images.ts                # An image attachment's meta, and the picker, stage, result and thumbnail messages (ADR 2026-12-09)
├── todoBrowser.ts           # The To-dos screen: saved sessions' pages, Complete/Dismiss/Reopen/Undo, a reveal in another tab (ADR 2026-12-04)
├── reactionBrowser.ts       # The Reactions tab: saved sessions' reacted messages a page at a time, the open room's (ADR 2026-12-04 D10)
├── todoStatus.ts            # A persona's to-do changes: closedBy, receipt rows, Undo (ADR 2026-11-19 D8, D9)
├── locationsProposal.ts     # A persona context-paths card: the checked view, baselines, answers (ADR 2026-11-19 D27)
├── highlights.ts             # Reply highlight Show and Clear, addressed by room revision and turn ID
├── passageSearch.ts         # A persona passage-search card: scopes, the derived view, the receipt, its routes (ADR 2026-11-20 D16–D21)
├── categorySearch.ts        # Category Search request, count-only receipt and derived card view
├── draftEditRun.ts          # Flag-only request, durable claim and counts
├── sessionDescription.ts    # A session's summary: topics with provenance, and the derived changes performed (ADR 2026-12-04)
├── sessionDraft.ts          # The helper's draft of a session's name and topics, by request id (ADR 2026-12-04 D7)
├── sessionFileSync.ts       # A tab following its session file on disk: reloading, reloaded (ADR 2026-12-09 D8)
├── sessionRecovery.ts       # Recover… for a saved session left mid-save: request and answer by request id (ADR 2026-11-19 D6e)
└── settings.ts              # Defaults, validators, coercers, equality
```

The rejected-model-response recovery registry is not Workshop-owned: it lives at
`shared/types/messages/recovery.ts` because the Lightbox captures through it too.

Application and presentation consumers import these contracts through
`@messages`. Generic modules may name a feature only at reviewed composition,
exact-union, or closed-registry seams; architecture witnesses scan the inverse
case so feature semantics cannot hide behind a generic filename.

### 8. Workshop Session Persistence, Rewind, and Branch

A Workshop session file holds both halves of a room: the aggregate
(`WorkshopSessionStateV1`) and every retained participant history
(`ConversationArchiveEntryV1[]`). `WorkshopSessionPersistenceCoordinator` is
the one seam that captures, hydrates, and retires both, so `current.json` and
a named file never describe a room from two moments. New, Open, Rewind, and
Branch replace the live room through one private transaction:

1. capture a rollback;
2. prepare, install, and durably write the new room;
3. restore the prior room on any failure;
4. discard the replaced provider conversations only after success.

A participant's retained history is an append-only projection of the ledger,
with no index shared between them. **Retained-history marks** record each
history's state at every settled commit: message, context-source, and
writer-source counts, the room offset, and, for the host, the context revision
it holds. Marks are host-private. The webview receives only the per-turn
`turnRewindability` verdict, which `WorkshopRewindPolicy` computes and every
operation re-checks.

`rewindWorkshopSession` (`session/WorkshopSessionRewind.ts`) is the one pure
transform. It cuts the ledger and every history together at a real rest
point, slicing histories only at marks and never parsing provider messages.
The working set (excerpt, context, to-do statuses, widget configs) stays
current. Whatever the cut host was never handed is re-queued through the
ordinary update frames, and id counters are never lowered.

- **Rewind** (`WORKSHOP_REWIND_SESSION`, `rewindTo`) installs the cut room in
  place and writes it before reporting success.
- **Branch** (`WORKSHOP_BRANCH_SESSION`, `branchFrom`) saves the cut room as a
  new named session and opens it through the named-session promotion Open
  uses. It needs a saved source with nothing waiting to be written, whose
  file on disk still matches the room, before it saves the branch and again
  at the commit that replaces `current.json`. It never writes the source file.

A writer-message cut is an edit. Its text returns to the composer
(`WORKSHOP_COMPOSER_DRAFT_RESTORED`), or a widget commit's released config
reopens in its widget (`WORKSHOP_WIDGET_CONFIG_RESTORED`).

**References**: [Workshop Session Persistence (2026-07-14)](adr/2026-07-14-workshop-session-persistence.md), [Workshop Rewind and Branch (2026-09-30)](adr/2026-09-30-workshop-rewind-and-branch.md)

### 9. Workshop Session Recall

Session Recall lets a host or guest persona look back at the writer's other
saved sessions in the accepted workspace. It reads; it never writes, flushes,
or reads `current.json`, and the live room is never in its own corpus.

- **One projection.** `projectWorkshopTranscriptTurn`
  (`application/services/workshop/transcript/`) decides what a recalled turn
  shows, the same rule transcript export uses: writer text, replies, one-line
  events, and attachment and widget labels, never their bodies.
- **Read-only ports.** `WorkshopTranscriptRecallService` reads the store
  through `availability()`, `list()` without a query, and `readNamed()`, and
  asks the coordinator one question, `recallScope()`. The `recall/` modules
  may import the store and coordinator only as types.
- **Data, then text.** The service returns data; the renderers
  (`WorkshopTranscriptRecallRenderer`, `WorkshopRecallReadSection`,
  `WorkshopRecallReadWindow`, `WorkshopRecallTodoList`) write the
  model-facing text. Every rendered continuation and hint decodes, exactly as
  written, through the codec.
- **The engine's window seam.** `AgentCapability.fulfill(request, window?)`
  receives a `CapabilityContextWindow` that `AgentRunEngine` measures with the
  preflight's own estimator. `reads/WorkshopReadWindowFit` fits each read into
  half of the free window; other capabilities ignore it. When the model's
  context length is unknown, the engine passes no window and runs no
  preflight, so a turn's reads share one read's worth (`readCharacters`)
  instead of two.
- **Composition.** `extension.ts` builds the store, the coordinator, one
  `WorkshopTranscriptRecallService` (it owns the document cache), then the
  persona-capability factory that consumes it. No handler constructs it.

| Module (`application/services/workshop/`) | Job |
|---|---|
| `WorkshopTranscriptRecallXmlCodec` | Validates the `transcript.*` requests and their bounds |
| `recall/WorkshopTranscriptRecallCapability` | Per-turn sub-adapter: read limits, the window clamp, provenance, manifest rows |
| `recall/WorkshopTranscriptRecallService` | Corpus, scope checks, the document cache, and the four queries |
| `recall/WorkshopRecallDocument`, `WorkshopRecallDocumentLoader`, `WorkshopRecallDocumentCache` | Recall documents from saved sessions, loaded within a byte budget and cached |
| `recall/WorkshopTranscriptRecallSearch`, `WorkshopRecallCorpusSelection` | Ranked lexical search, `<match>`, and session selection |
| `recall/WorkshopTranscriptRecallRenderer`, `WorkshopRecallReadSection`, `WorkshopRecallReadWindow`, `WorkshopRecallTodoList` | Model-facing text and continuations |
| `openTabs/WorkshopOpenTabs`, `recall/WorkshopRecallOpenTabs` | This window's open Workshop tabs, read from their rooms through a types-only port (`transcript.tabs`, a tab's id in `transcript.read`; [amendment 2026-12-29](adr/2026-10-05-workshop-session-transcript-recall.md)) |
| `reads/WorkshopReadShares` | Fair shares of one read, across sessions or files (shared with `resource.read`) |
| `reads/WorkshopReadWindowFit` | Fits a read into half the free context window (shared with `resource.read`) |
| `recall/WorkshopRecallCopy`, `WorkshopRecallText`, `WorkshopRecallTime`, `WorkshopTranscriptRecallRequestCopy`, `WorkshopTranscriptRecallResults` | Shared copy, bounded labels, clocks, status lines, and result types |

The grammar lives in `transcript-recall-capability.md` in the system prompt,
not the frozen first-turn contract, so a room reopened from before recall
existed learns it when archive import rebuilds its system prompt.

**References**: [Workshop Personas Recall Saved Session Transcripts (2026-10-05)](adr/2026-10-05-workshop-session-transcript-recall.md), [Workshop Transcript Export (2026-10-05)](adr/2026-10-05-workshop-transcript-export.md)

### 10. Workshop Conversation Widgets

Four shared registries keep the widgets closed and their identities aligned.
Each named feature still owns its own prompts, codec, and artifact wording.
Playgrounds (Gesture Playground, Creative Variations, Show vs. Tell) share the
one-shot rail: play first, then commit one config, turn, and artifact.

- **Catalog.** `WORKSHOP_WIDGET_CATALOG` in `shared/constants/workshopWidgets.ts`
  is the one source of widget ids, labels, rails, and `live` state. Show vs. Tell
  is live in the Playgrounds group. Route-time availability reads the same
  catalog through `WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY`.
- **One-shot commit rail.** `WorkshopOneShotWidgetCommitCoordinator` is the
  feature-neutral transaction for config, turn, and artifact. Show vs. Tell's
  compiler owns its validation. Its artifact is the counted `widget:show-vs-tell`
  body, capped at 600 characters, and built by the single formula in
  `ShowVsTellArtifact.ts`. Model warnings sit outside that count, so a writer can
  commit with them. The host re-checks the ceiling before commit, and commit never
  touches editor text.
- **Recommendation registry.** `WORKSHOP_WIDGET_RECOMMENDATION_ENTRIES` in
  `WorkshopWidgetRecommendationOperations.ts` maps each recommendable widget to
  its own parser. Show vs. Tell's entry produces an input-only seed: the beat,
  optional surrounding-context text and up to eight context sources, the
  optional constraints (must survive is optional since the 2026-10-09 design
  edits), and suggested settings. It never carries a workup, selections, or a
  note, and opening the seed never auto-generates.
- **Shared narrative-handling vocabulary.** `shared/constants/narrativeHandlingVocabulary.ts`
  owns the five continuum positions, the three Controller values, their labels,
  and the position → value mapping. Show vs. Tell imports it; Prose Controller
  (Sprint 04) must import it rather than redeclare it. Position names, tradeoff
  copy, and the readout stay feature-owned.
- **Persistence lifecycle.** `WorkshopWidgetPersistenceLifecycle.ts` is the closed
  registry of persisted widget-config arms. Show vs. Tell has its own arm beside
  Gesture Playground, Creative Variations, and Lexical Gravity. Its draft
  stores the writer's surrounding passage text and 0–8 canonical context
  references (resolved source text never persists), optional invariants, and
  0–5 channels; a checkpoint repair fills a blank passage text on drafts saved
  before those design edits, per ADR 2026-07-30.

Show vs. Tell's gear and evidence-mode independence from Lexical Gravity is pinned
by architecture witnesses (`architecture/showVsTellWitnesses.test.ts`) and by the
host and webview independence tests.

---

### 11. Draft Edit

Draft Edit turns intent into anchored, reviewable edits on the writer's own
document ([ADR 2026-10-21](adr/2026-10-21-draft-edit-engine-and-document-write-back.md)).
Proofread is its first pass: it flags (Slice 1) or fixes (Slice 2).

- **Passes are policies.** `DRAFT_EDIT_PASS_POLICIES` is an exhaustive
  `Record` over `DraftEditPass['kind']`. A new pass adds a union member, a
  row, and a producer, never a branch in the code that places edits.
- **Quotes, not offsets.** Only a pass calls a model, and a model returns
  quotes with context. `utils/draftEdit/` masks protected Markdown regions
  (block structure from `marked`'s block lexer, container-aware; inline
  constructs read one leaf block or table cell at a time, in CommonMark
  precedence), chunks on paragraph
  boundaries, and anchors each quote deterministically, failing closed on
  ambiguity. The Proofread guard (`utils/proofread/`) decides fix vs. flag
  by category and edit size.
- **One run, one door.** `DraftEditUseCase` and `DraftEditApplier` alone
  reach the `DocumentEditor` and `IssueAnnotator` ports, and only the
  applier writes (`applyEdits`); boundary tests enforce both. A run watches
  its open document from the version it read: each flag follows its own
  occurrence through the writer's edits, the live text's protected regions
  are found again, and a document that closed shows nothing, so a flag is
  never drawn on moved, protected, or reopened text.
- **Writes are read back.** The applier makes one change (one undo step,
  through Refactor Preview by default), never saves, and reads what landed
  by following each edit's range through the document's changes, never from
  the host's answer. A fix that did not land is flagged where its text
  stands. The quick fixes (*Replace with*, *Fix all*) are commands into core
  that ask the annotator where their flag sits, then go through the applier.
- **Its own model scope.** `proofread` is an own scope in
  `ModelScopeSelections` with an inexpensive default. `ProofreadService` calls
  it at temperature 0, reads replies with the shared `parseModelJson`, and
  stops starting chunks when the API key changes mid-run.
  `AIResourceRefresh`, built at the composition root, owns the shared
  manager's key and model subscriptions, so the command sees every change
  with no webview open, and one key change is one rebuild.
- **Host commands.** `apps/vscode-extension/src/application/commands/proofreadCommands.ts`
  holds the editor commands behind a host port, so their rules are tested
  without a VS Code mock.

## Settings Architecture

All settings use the **Domain Hooks pattern** (6 specialized hooks) with bidirectional sync between VS Code Settings, the backend `ConfigurationHandler`, and the webview. An echo-prevention system in `ConfigurationHandler` stops infinite loops.

**Reference**: [ADR 2025-11-03: Unified Settings Architecture](adr/2025-11-03-unified-settings-architecture.md)

---

## Import Conventions

Prefer semantic aliases for cross-boundary imports and barrel imports where available. Local sibling/nearby module imports still exist in app and webview code; the important boundary rule is that the VS Code adapter enters core through `@prose-minion/core`, and shared/core imports use the alias table from `tsconfig.base.json` as the single source of truth.

| Alias | Resolves To | Used In |
|-------|-------------|---------|
| `@prose-minion/core` | `packages/core/src/index.ts` | App (barrel only) |
| `@messages` | `packages/core/src/shared/types/messages/index.ts` | Both |
| `@handlers/*` | `packages/core/src/application/handlers/*` | Core (backend) |
| `@services/*` | `packages/core/src/infrastructure/api/services/*` | Core (backend) |
| `@providers/*` | `packages/core/src/infrastructure/api/providers/*` | Both |
| `@standards` | `packages/core/src/infrastructure/standards` | Core (backend) |
| `@secrets` | `packages/core/src/infrastructure/secrets` | Core (backend) |
| `@components/*` | `packages/core/src/presentation/webview/components/*` | Webview |
| `@hooks/*` | `packages/core/src/presentation/webview/hooks/*` | Webview |
| `@formatters` | `packages/core/src/presentation/webview/utils/formatters` | Webview |
| `@/*` | `packages/core/src/*` | Both (fallback) |

---

## Build System

The VS Code adapter uses **dual webpack** (`apps/vscode-extension/webpack.config.js`):

1. **Extension** — Node target, entry `extension.ts`, output `dist/extension.js`
2. **Webview** — Browser target, entry `presentation/webview/index.tsx`, output `dist/webview.js`

---

## Key ADRs

- [Monorepo Ports and Adapters (2026-06-16)](adr/2026-06-16-monorepo-ports-and-adapters.md)
- [MessageHandler Composition-Root Consolidation (2026-06-18)](adr/2026-06-18-messagehandler-composition-root-consolidation.md)
- [Presentation Layer Domain Hooks (2025-10-27)](adr/2025-10-27-presentation-layer-domain-hooks.md)
- [Message Envelope Architecture (2025-10-28)](adr/2025-10-28-message-envelope-architecture.md)
- [Unified Settings Architecture (2025-11-03)](adr/2025-11-03-unified-settings-architecture.md)
- [Secure API Key Storage (2025-10-27)](adr/2025-10-27-secure-api-key-storage.md)
- [Lightweight Testing Framework (2025-11-15)](adr/2025-11-15-lightweight-testing-framework.md)
- [Workshop Persona Host, Tool Sidecars, and Capabilities (2026-07-09)](adr/2026-07-09-workshop-persona-hosted-conversations.md)
- [Workshop Rewind and Branch (2026-09-30)](adr/2026-09-30-workshop-rewind-and-branch.md)
- [Workshop Personas Recall Saved Session Transcripts (2026-10-05)](adr/2026-10-05-workshop-session-transcript-recall.md)
- [Draft Edit Engine and Document Write-Back (2026-10-21)](adr/2026-10-21-draft-edit-engine-and-document-write-back.md)

See [TESTING.md](TESTING.md) for the test strategy, [CONFIGURATION.md](CONFIGURATION.md) for settings, and [TOOLS.md](TOOLS.md) for the tool inventory.
