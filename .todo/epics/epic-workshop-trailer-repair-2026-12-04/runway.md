# Runway: Dropped Trailers, Repairs, and Opening a Saved Session

Slice 0 of the epic, 2026-12-04. Every path below was checked on
`release/v2.18.0` at `d46757f` (the epic branch's base). Paths starting
`core/` are under `packages/core/src/`; `app/` is `apps/vscode-extension/`.
The decisions are [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-trailer-repair.md);
this file says where they land.

## Before any slice: what's already true

- **Files already over 500 lines that the slices must touch.** None is in a
  closed 500-line list, but the bundle's rule is that files stay under 500,
  so the slices put new logic in new modules and only wire it into these:
  - `core/application/services/workshop/WorkshopRunCompletion.ts` (532; 545 after H7)
  - `core/utils/workshopReplyControls.ts` (540)
  - `core/application/handlers/domain/workshop/WorkshopRoomHandler.ts` (2103)
  - `core/application/handlers/domain/workshop/WorkshopSliceComposition.ts` (637)
  - `core/application/services/workshop/WorkshopSessionService.ts` (3237)
  - `core/application/services/workshop/WorkshopSessionStateV1Shape.ts` (1212)
  - `core/application/services/workshop/WorkshopPersonaCapability.ts` (1370)
  - `core/presentation/webview/components/workshop/WorkshopTurnBubble.tsx` (899)
  - `core/infrastructure/api/orchestration/AgentRunEngine.ts` (1579)
  - `core/shared/constants/promptBudgets.ts` (1393; a table, grown by entries)
- **Shared lists other lanes also grow** (keep both sides on a merge):
  `PROMPT_BUDGETS`, `workshopTrailerOutcomeWords.ts`, `boundaries.test.ts`'s
  closed lists (`WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES` at line 525),
  `help/index.json`, the session shape's turn key list
  (`WorkshopSessionStateV1Shape.ts` ~line 625–665), `MessageType`
  (`core/shared/types/messages/base.ts`), `AGENTS.md`.
- **Lane A** (sessions menu, saved-session reads) touches recall and the
  session store. Slice 4 reads recall's `savedTurn` and the panel
  provider's named-session opening; if lane A changes those seams first,
  slice 4 rebases on them.

## What H7 changes (not this epic; PR #383, `fix/workshop-trailer-host-line`)

From [H7's kickoff](../../features/feature-helper-repairs-tool-calls/kickoff-h7.md)
and PR #383 as it stood at `3976ba9` (open, in the release review queue):

- `core/application/services/workshop/WorkshopRunCompletion.ts` (+15 −2,
  so 532 → 545 lines):
  - line 338, `const kinds = {…}` becomes a multi-line object: memory, file
    edits, to-dos, locations, Passage Search and Category Search are chosen
    from what landed (`memory.proposals.length`, `fileEdits.proposals.length`,
    `todos.commit?.rows.length`, `locations.card`, `passageSearch.card`,
    `categorySearch.card`), not `controls.trailers.*`; a new `landedAny`;
  - line 345, the reaction's `only`, becomes `hostLine && !landedAny`;
    `unlandedContent` and the displayed line (line 354) read the new `kinds`;
  - line 329, `hostWritesDisplay`: unchanged (still the frames found).
- Tests: a new `__tests__/application/services/workshop/WorkshopTrailersOnlyHostLine.test.ts`;
  `WorkshopPersonaReactionCommit.test.ts` changes on purpose.
- Not touched: `workshopReplyControls.ts` (retention keeps the intent line),
  the edit-offer and side-pass completions.

Slice 1 starts after H7 merges and the release branch is merged into the
epic. Slice 1's own changes to `completeWorkshopRun` sit beside H7's: D3's
folded frames reach settlement as drops (so H7's `kinds` already leave them
out of the line), and D4's frames are collected beside the outcomes record.

## Drift: where the notes' "What exists" no longer matches the code

1. **The persona's reason phrases address the persona.**
   `WORKSHOP_TRAILER_DROP_REASON_WORDS` says "you did not receive that link…",
   "the message is no longer visible to you". The writer's warning can't
   reuse them: slice 1 adds a writer-facing table beside them (ADR D1).
2. **The note's example warning quotes a group name** ("“drafts” isn't one
   of your context groups"). The display view is codes and counts only
   (ADR D1); the line says "a group it named isn't one of your context
   groups".
3. **The dropped frame's text is kept nowhere.** The turn stores its display
   line, retained history the reply without trailers (`retainedWithoutTrailers`),
   `trailerOutcomes` counts only. Try again's "the frame as the persona wrote
   it" needs a new host-only field (ADR D4).
4. **Highlights count differently.** Their side has `placed`, `closed`,
   `dropped` (places) and `rejected` (sets), with their own reasons
   (`WORKSHOP_HIGHLIGHT_FRAME_REASONS`), outside `WorkshopTrailerDropReason`.
   The warning reads `rejected` only (ADR D1).
5. **Reactions and edit offers have no outcomes side** (ADR 2026-11-17's
   "Item D: out of scope"). So H8's "all but reactions" is, in the code,
   "every `trailerOutcomes` side"; edit offers stay silent too.
6. **A capability's unknown operation name is thrown away.**
   `WorkshopCapabilityXmlCodec.inspect`'s default (`core/application/services/workshop/WorkshopCapabilityXmlCodec.ts:258–259`)
   returns `{ kind: 'invalid', reason: 'unknown-capability' }` with no
   `operation`, so item 9 (a trailer written as a call) can't see
   `passage.search` today. Slice 3 keeps the name on the rejection (ADR D10).
7. **`invalidRequestInstruction` gets no signal and returns a plain
   string** (`AgentRunContracts.ts:205`, called inline at
   `AgentRunEngine.ts:662–666`). Slice 3 widens the return to a promise
   (ADR D9); the persona capability already holds the turn's signal
   (`WorkshopPersonaCapabilityTurn.signal`).
8. **A helper call made inside a correction has no usage path:** a string
   carries no `usage`/`inferenceCalls`. ADR D8 takes "not on the reply's
   bill" as a default and names the alternative.
9. **The helper can't import Workshop code** (`boundaries.test.ts:2936–2969`'s
   allowlist), so the repair task is given plain data and the Workshop
   checks its answer (ADR D8). The generic prompt `helper/00-helper.md` may
   not name a task or hold a digit (`helperPromptSync.test.ts:44–54`).
10. **The persona's capability factory has no helper or settings port**
    (`WorkshopPersonaCapabilityFactory`, `WorkshopPersonaCapability.ts:207–223`;
    built at `app/src/extension.ts:730–745`). Slice 3 adds a narrow
    repair port.
11. **The correction budget is one turn** for `workshopHost`
    (`AgentRunPolicies.ts:28–33`), so slice 3's suggestion rides the one
    correction a persona already gets.
12. **H7's kickoff says "near line 337"**; the `kinds` object is at line 338.
    After H7, `WorkshopRunCompletion.ts` is 545 lines.

(#70's drift is under slice 4.)

## Slice 1: the warning (ADR D1–D3)

**Waits for:** H7 (PR #383) merged into `release/v2.18.0`; the full tab's
card-button tokens from lane D1 (PR #389,
[tech debt](../../tech-debt/2026-12-03-workshop-card-buttons-without-primary-tokens.md)).
The warning's [design](../../features/feature-helper-repairs-tool-calls/design.md)
is approved; its mockups assume `--pm-primary*` values that PR #389 defines.

Touches:

- **Fold (D3):** `core/utils/workshopReplyTrailerFrames.ts` (a folded
  marker search beside `findWorkshopReplyTrailerFrames`, tail-only);
  `core/utils/workshopReplyControls.ts` (`extractWorkshopReplyControls`
  routes folded frames to each kind's judge as `malformed:tag`, and to
  `rest`/`redacted` removal); each kind's judge already maps `malformed:*`
  to `malformed` through `WorkshopTrailerDropReasons.ts`. Highlights' judge
  (`core/utils/workshopReplyHighlights.ts`) records a `rejected` set.
- **The view (D1):** new `core/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView.ts`
  (derives `WorkshopTrailerWarningView` from `trailerOutcomes`, the ledger's
  latest message, author presence and dismissal); called from
  `workshopTurnForWebview`
  (`core/application/services/workshop/fileEdits/WorkshopFileEditWebviewView.ts:68`),
  with the room facts it needs added to `WorkshopEditOfferRoomView`
  (author presence is already there).
- **Words (D1):** `core/shared/constants/workshopTrailerOutcomeWords.ts`
  gains the writer tables and `workshopTrailerWarningLines`; or a sibling
  `workshopTrailerWarningWords.ts` if the file passes 250 lines.
- **Types:** `core/shared/types/messages/workshop/trailerWarning.ts` (new:
  the view, Dismiss and retry messages), exported from the subdomain barrel
  `core/shared/types/messages/workshop/index.ts`; `MessageType` entries in
  `core/shared/types/messages/base.ts`; `WorkshopTurn` gains
  `trailerWarning?` (view, never persisted), `trailerWarningDismissed?`,
  `droppedTrailerFrames?` (`core/shared/types/messages/workshop/session.ts`,
  beside `trailerOutcomes` at ~line 520).
- **Dismiss route (D2):** new `core/application/handlers/domain/workshop/WorkshopTrailerWarningHandler.ts`
  (Dismiss now; slice 2 adds Try again beside it or in its own owner),
  constructed in `WorkshopSliceComposition.ts`, joining
  `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES` (`__tests__/architecture/boundaries.test.ts:525`)
  and `WorkshopMutationRouteOwner` (`WorkshopRouteContracts.ts`).
- **Session (D2, D4):** a decoder module beside
  `core/application/services/workshop/session/WorkshopTrailerOutcomeRecords.ts`
  for `trailerWarningDismissed` and `droppedTrailerFrames`, called from
  `WorkshopSessionStateV1Shape.ts` (turn key list ~line 651–665, decoders
  ~line 774); a session method records the dismissal. Fixture
  `core/__tests__/fixtures/workshop-session-v2-before-trailer-repair.json`.
- **Webview:** new `core/presentation/webview/components/workshop/trailerWarning/WorkshopTrailerWarning.tsx`
  (centered, under the reply, `role="status"` region, Dismiss; Try again
  slot for slice 2), drawn from `WorkshopTurnBubble.tsx` (reply branch,
  ~line 648 on) by one line; new hook
  `core/presentation/webview/hooks/domain/workshop/useWorkshopTrailerWarning.ts`
  (tripartite, empty persistence, request id correlation), routed from
  `WorkshopApp`'s message routes. Styles in the Workshop surface sheet with
  the lane D1 tokens.
- **Help:** `packages/core/resources/help/workshop.md`, a new section ("When
  a persona's request doesn't go through"), mapped in `help/index.json`.
- **AGENTS.md:** **Workshop Trailer Outcomes** (the view, the writer
  table, Dismiss, the fold, the kept frames).
- **Screenshots:** full tab, 760px and 1240px, dark and light, under
  `docs/pr-reviews/evidence/workshop-trailer-repair/`.

## Slice 2: Try again (ADR D4–D8)

**Waits for:** slice 1. (H2–H10 decided, Okey, 2026-12-04.)

Touches:

- **Frames kept (D4, moved here from slice 1, which has no reader for it):** `WorkshopRunCompletion.ts` collects the dropped
  frames' text from the extractor (new: the extractor reports each dropped
  frame's span); bounds in `PROMPT_BUDGETS.workshopTrailerRepair`
  (`core/shared/constants/promptBudgets.ts`). Export and recall exclusions:
  `core/application/services/workshop/transcript/WorkshopTranscript.ts`
  (and recall's `projectWorkshopTranscriptTurn`) get pinning tests.
- **The run kind (D5):** `WorkshopRouteContracts.ts` (`WorkshopDirectedRun`
  at line 83 gains `WorkshopTrailerRetryRun`; the doc comment's "one of
  two" becomes three); `WorkshopRoomHandler.ts` `executeMessage`
  (~line 1385–1460: frame slot, no outcomes frame, no reaction invite,
  streaming on; ~line 1558: completion with the run's `completion()`
  fields, `notAdopted: 'rollback'`).
- **The route owner:** new `core/application/handlers/domain/workshop/WorkshopTrailerRetryHandler.ts`,
  modeled on `WorkshopEditOfferHandler.ts` (ids-only press, checks before
  the first await, `runDirected`, `workshopEditOfferAuthorTarget` reused for
  the author's conversation).
- **The frame:** new `core/utils/workshopTrailerRetryFrame.ts`
  (`<workshop-trailer-retry>`, neutralized evidence); the tag joins
  `RESERVED_PERSONA_FRAME` (`core/utils/workshopPromptFrames.ts:15`);
  tallied in `WorkshopTurnFrameTally.ts` under its own piece
  (`WORKSHOP_CONTEXT_TALLY_PIECES`).
- **Turn fields:** `trailerRetryRequest`, `trailerRetryAnswer`
  (`session.ts`; their decoder module; stamped by `completeRun`).
- **Names (D7):** new `core/application/services/workshop/trailerOutcomes/WorkshopTrailerNearNames.ts`
  over `ContextResourceResolver.listGroupFiles` and the configured groups.
- **The helper task (D8):** new `core/infrastructure/api/services/helper/tasks/ToolCallRepairTask.ts`;
  `HelperTaskPolicies.ts` registry; `PROMPT_BUDGETS.helper['tool-call-repair']`
  (type ~line 786–807, values ~line 1328–1347);
  `packages/core/resources/system-prompts/helper/10-tool-call-repair.md`;
  `__tests__/architecture/helperPromptSync.test.ts` gains its case; the
  value-redacted skeleton and its refill (PR #387's review, Astra P2): new
  `core/application/services/workshop/trailerOutcomes/WorkshopRepairSkeleton.ts`
  (pure; each kind's visible-value list beside its codec), with the
  synthetic no-manuscript-text tests; the Workshop-side check of a
  suggestion: new
  `core/application/services/workshop/trailerOutcomes/WorkshopTrailerSuggestionCheck.ts`
  (runs the reply-context resolutions the room handler uses: memory,
  file edits, to-dos, locations, Passage/Category Search; a sync test runs
  the worked example's `corrected` through it).
- **Setting (H6):** `app/package.json` `proseMinion.workshop.toolCallRepair`;
  a constant beside `WORKSHOP_MEMORY_HELPER_DRAFTS_SETTING`
  (`core/shared/types/messages/workshop/settings.ts:119`); `help/index.json`;
  regenerate the settings table
  (`node apps/vscode-extension/scripts/generate-help-tables.js`).
- **Drawing (D6):** new `core/presentation/webview/utils/workshop/workshopTrailerRetryDrawing.ts`
  (pure), used by `WorkshopThread.tsx` (turns map at line 237) and the
  bubble; the ask's host line beside `WorkshopEditOfferRequestLine`.
- **Transcript:** `WorkshopTranscript.ts` (~line 338, the event-line
  decision).
- **Help, AGENTS.md** (**Workshop Trailer Outcomes**, **Workshop Reply
  Edit Actions**' directed-run sentence, **Workshop Passage Search
  Requests**' "a union" sentence, **Helper Agent**).

### As built (slice 2)

- **New modules:** `trailerOutcomes/WorkshopDroppedTrailerFrames.ts`,
  `WorkshopTrailerRetryAid.ts`, `WorkshopTrailerNearNames.ts`,
  `WorkshopRepairSkeleton.ts`, `WorkshopTrailerSuggestionCheck.ts`,
  `WorkshopTrailerFrameHelperService.ts`; `session/WorkshopTrailerRetryRecords.ts`;
  `handlers/domain/workshop/WorkshopTrailerRetryHandler.ts` (the 30th composed
  owner); `utils/workshopTrailerRetryFrame.ts`;
  `presentation/webview/utils/workshop/workshopTrailerRetryDrawing.ts`; the
  helper's `tasks/ToolCallRepairTask.ts` and `helper/10-tool-call-repair.md`.
- **Wiring only** in the files already past 500 lines: the room handler (the
  retry branch of `runDirected`, the prompt reader, a stopped run's
  `cancelled`), `WorkshopRunCompletion.ts` (the kept frames and the answer's
  stamp), `workshopReplyControls.ts` (`trailerFrames`), the session service
  (three record methods), `WorkshopTurnBubble.tsx` and `WorkshopApp.tsx`.
- **A widened port:** the room's helper port is `WorkshopHelperPorts` (memory
  drafts plus `tool-call-repair`), so the harnesses' `unusedMemoryDrafts()`
  turns `workshop.toolCallRepair` off.

## Slice 3: tool calls, automatically (ADR D9, D10)

**Waits for:** slice 2.

Touches:

- **Seam:** `core/infrastructure/api/orchestration/AgentRunContracts.ts:205`
  (return type); `AgentRunEngine.ts:644–668` (`recoverInvalidRequest`
  awaits, then checks cancellation). Engine tests with synchronous mocks
  keep passing (a string is still a valid return).
- **Codec:** `WorkshopCapabilityXmlCodec.ts:258–259` keeps the written
  operation on `unknown-capability` (bounded).
- **Capability:** `WorkshopPersonaCapability.ts` `invalidRequestInstruction`
  (line 868–884) moves its words to a new
  `core/application/services/workshop/WorkshopCapabilityCorrection.ts`
  (today's words, the helper's checked call, D10's trailer forms), with a
  narrow repair port on `WorkshopPersonaCapabilityFactory` (line 207–223),
  built in `app/src/extension.ts:730–745` from `coreServices.helperAgentService`.
- **Trailer forms:** new `core/shared/constants/workshopTrailerForms.ts`
  (one form per trailer kind), with a sync test decoding each through its
  judge.
- **Boundaries:** `boundaries.test.ts` (engine names no `trailer`,
  `repair`, `helper`); the host-never-runs test.
- **AGENTS.md:** **Workshop Native Tool Calls**' neighbour rules and
  **Helper Agent**.

### As built (slice 3)

- **Engine:** `AgentRunContracts.ts` (`string | Promise<string>`),
  `AgentRunEngine.ts` (`recoverInvalidRequest` awaits after counting, then
  checks the signal).
- **Codec:** `WorkshopCapabilityXmlCodec.ts` keeps an unknown name (bounded)
  and stamps a known operation on every rejection (`inspect` over
  `inspectCall`).
- **New:** `application/services/workshop/WorkshopCapabilityCorrection.ts`
  (today's words moved, D10's trailer words, D9's checked call);
  `shared/constants/workshopTrailerForms.ts`.
- **Wiring:** `WorkshopPersonaCapability.ts` (`lastRejected`, the
  correction), the factory's optional `repair` port, built in
  `apps/vscode-extension/src/extension.ts` from `helperAgentService`,
  `platform.settings` and the prompt loader.

## Slice 4: #70, open a saved session (ADR D12–D13)

**Waits for:** slice 3. (O2–O5 decided, and the control's [design](../../features/feature-workshop-persona-opens-saved-session/design.md) approved, Okey, 2026-12-04.)

**Sequencing with lane A (orchestrator, 2026-12-04):** D12's recall
renderer change (`message {sessionId}/{turnId}` on saved hits and saved
bookmarks) is done in this slice and not earlier, since lane A2's slice 3
(#18's summary in `transcript.catalog` / `transcript.search`) and lane A1's
slice 3 (`transcript.reactions`) change the same files. Merge
`release/v2.18.0` into the epic before this slice; if A2's recall slice
hasn't reached the release branch by then, tell the orchestrator before
editing `WorkshopTranscriptRecallRenderer`, the recall prompt or its sync
test.

### #70's drift

13. **No recall result prints a `{sessionId}/{turnId}` ref** (the note's
    "What exists" says they do). Saved search rows print
    `"Title" · id {sessionId} · turn {position} · speaker: snippet`
    (`core/application/services/workshop/recall/WorkshopTranscriptRecallRenderer.ts:229`,
    `:359–360`, `hitLine` at `:367–384`); reads print positions
    (`recall/WorkshopRecallReadWindow.ts:215`, `:283`); bookmarks print
    `turn id {turnId} · ref {sessionId}/{bookmarkId}`
    (`recall/WorkshopRecallBookmarkList.ts:226`, `:338`), where the part after
    the slash is a *bookmark* id (`recall/WorkshopRecallBookmarkRef.ts`). ADR D12
    has saved hit rows and saved bookmarks print `message {sessionId}/{turnId}`,
    so the persona copies the note's saved ref exactly.
14. **No record of saved refs delivered.** The live provenance is an
    in-turn set (`recall/WorkshopTranscriptRecallCapability.ts:40`, filled at
    `:62–68`, read at `:81–83`) plus a ledger fallback over
    `transcript.search` capability turns
    (`WorkshopPersonaCapability.ts:324–330`, `deliveredLiveSearchRefs` at
    `WorkshopTranscriptRecallCapability.ts:105–110`). Saved search metadata
    holds no per-hit ids (`recall/WorkshopRecallSearchOperation.ts:79–90`);
    the bookmark list's `shown` metadata (`WorkshopRecallBookmarkList.ts:85–88`,
    `:134–138`) is the one saved-side record.
15. **The live ref is `current@{liveSessionId}/…`**, the persistence
    identity's session id (`WorkshopRoomHandler.ts:1559–1564`), not the tab's
    room id; the parser is `core/shared/utils/workshopCurrentTurnRef.ts:7–23`.
16. **`useWorkshopRoomSearchView` has no `goToTurn` function.** The chip is
    `core/presentation/webview/components/workshop/editOffers/WorkshopTurnFoot.tsx:54–56`,
    `:98–104` ("Go to message", calling `roomSearchNavigation.jump(ref)`);
    the jump is `WorkshopApp.tsx` `jumpRoomRef` (`:1132–1135`) through
    `jumpToTurn` (`:1122–1131`).
17. **Open at bookmark does not use the Earlier Turns jump**
    (`controllers/useWorkshopBookmarkOpenAt.ts`, wired at `WorkshopApp.tsx:1163–1170`):
    it calls `jumpToTurn` without a `source`, so a turn outside the window
    opens the preview (`openTurnPreviewSheet`). With an owner tab, the reveal
    leaves the revision unchanged and no landing ever fires.
18. **No Workshop-tab message opens a session in a new tab,** and no "open at
    a turn" seed exists. `OPEN_RECENT_WORKSHOP_SESSION`
    (`core/shared/types/messages/ui.ts:314–316`) is the sidebar's, by ticket;
    the Workshop panel's `uiActions` are `revealWorkshopRoom` and
    `openAssistantSettings` (`app/src/extension.ts:888–893`) plus
    `reserveWorkshopBranch`.
19. **Existing tests pin today's refusal of saved refs:**
    `__tests__/application/services/workshop/WorkshopReplyGoTo.test.ts:45–46`
    (`frame('saved/turn-1')` is `malformed`) changes on purpose; `:105–107`
    (the `goToTurn` codec refuses a saved ref) stays, since saved refs get
    their own field.
20. **The go-to prompt sync test reads only the first example**
    (`__tests__/architecture/transcriptRecallPromptSync.test.ts:173–178`, a
    non-global regex). Slice 4 makes it decode every taught form.

### Touches

- **Judge and parser:** `core/utils/workshopReplyGoTo.ts` (accepts the
  saved forms; a new `core/shared/utils/workshopSavedTurnRef.ts` parser
  beside `workshopCurrentTurnRef.ts`).
- **Provenance:** new `core/application/services/workshop/recall/WorkshopDeliveredSavedRefs.ts`
  (pure, over the ledger's recall capability turns), joining
  `WORKSHOP_RECALL_MODULES` in `boundaries.test.ts`; search metadata gains
  `savedHits` (`recall/WorkshopRecallSearchOperation.ts`); the renderer
  prints `message {sessionId}/{turnId}` on saved hits
  (`WorkshopTranscriptRecallRenderer.ts` `hitLine`) and the bookmark list
  on saved bookmarks (`recall/WorkshopRecallBookmarkList.ts:226`, `:338`).
- **Settlement:** `core/application/services/workshop/WorkshopReplyGoTo.ts`
  (`settleWorkshopReplyGoTo`, `WorkshopReplyGoToContext` gains the saved
  verdict); the room handler resolves it before completion beside
  `replyPassageSearch` (`WorkshopRoomHandler.ts` ~line 1552–1572, and the
  guest join at ~line 927–932), through recall's `savedTurn`
  (`recall/WorkshopTranscriptRecallService.ts:470–476`, outcomes in
  `recall/WorkshopRecallSavedTurn.ts:16–65`) reached by a narrow port.
- **Record and reasons:** `goToSavedSession` on `WorkshopTurn`
  (`session.ts` beside `goToTurn` at line 542); stamped in
  `WorkshopSessionService.completeRun` (~line 2065); codec in
  `WorkshopSessionStateV1Shape.ts` (~line 657, ~line 774); drop reasons in
  `core/shared/types/workshopTrailerOutcomes.ts:122–125`, mapped in
  `WorkshopTrailerDropReasons.ts` (`:55`, `:63–66`), counted in the codec
  (`session/WorkshopTrailerOutcomeRecords.ts:54–65`), phrased in both word
  tables.
- **The route and port:** new
  `core/application/handlers/domain/workshop/WorkshopSavedSessionOpenHandler.ts`;
  `WorkshopUiActions.openSavedWorkshopSession`
  (`core/application/handlers/MessageHandlerContracts.ts:113–139`),
  implemented in `app/src/application/providers/WorkshopPanelProvider.ts`
  on `openRecentSession` (`:149–203`) and `createPanel` (`:330–343`);
  `WorkshopPanelOpening` (`WorkshopPanelTab.ts:34–36`) gains
  `landOnTurnId`, posted after the first session state as Branch's drafts
  are (`:236–245`); wired in `app/src/extension.ts` (~line 888).
- **Webview:** the control in `WorkshopTurnFoot.tsx`; a new hook
  `useWorkshopSavedSessionOpen.ts` (press and answer by request id); the
  landing handled in `WorkshopApp.tsx` through `jumpToTurn` with a new
  `source` so `loadEarlierThrough` runs (`:1122–1131`); titles from
  `useWorkshopSessions`' `savedSessionSummaries`.
- **Prompt:** `packages/core/resources/system-prompts/workshop-personas/transcript-recall-capability.md`
  (go-to paragraph at line 72; hit rows' ref); sync test as above.
- **Help:** `packages/core/resources/help/workshop.md` (the Go to message
  paragraph at line 125, under "Earlier turns and saved sessions").
- **AGENTS.md:** **Workshop Session Recall** (Go to message, lines
  ~1465–1472), **Workshop tab ownership** (one more external target),
  **Workshop Earlier Turns** (one more jump source).
- **Screenshots:** full tab, 760px and 1240px, dark and light.

### As built (slice 4)

- **Host:** `shared/utils/workshopSavedTurnRef.ts`; `utils/workshopReplyGoTo.ts`
  (both forms); `WorkshopReplyGoTo.ts` (the saved verdict, the pre-commit
  read `resolveWorkshopReplySavedGoTo`); `WorkshopRunCompletion.ts`,
  `WorkshopSessionService.completeRun` and `WorkshopSessionStateV1Shape.ts`
  (`goToSavedSession`); the go-to side's `saved` mark and reasons.
- **Recall:** `recall/WorkshopDeliveredSavedRefs.ts`,
  `recall/WorkshopRecallSavedSession.ts` and the service's `savedSession`;
  `savedHits`, `sessionIds` and a bookmark read's `sessionId` in metadata;
  the message ref on saved hit rows and bookmarks; the prompt and its sync
  test.
- **Route:** `WorkshopSavedSessionOpenHandler.ts` (the 34th owner, direct),
  `shared/types/messages/workshop/savedSessionOpen.ts`, the
  `openSavedWorkshopSession` UI action through `MessageHandler`, the room
  handler and the slice composition.
- **App:** `WorkshopSavedSessionOpening.ts` (over `openRecentSession`),
  `WorkshopTurnLandingHold.ts`, `WorkshopPanelTab` (`holdsTurn`,
  `landOnTurn`), `WorkshopPanelProvider.namedSessionTab`, `extension.ts`.
- **Webview:** `WorkshopSavedSessionChip.tsx` in `WorkshopTurnFoot`,
  `useWorkshopSavedSessionOpen.ts`, `workshopSavedSessionOpenView.ts`, the
  landing in `WorkshopApp.tsx`, `editOffers.css`, the `external` icon.

## Slice 5: #71 slice 3, the persona asks (ADR D11): deferred

Deferred by Okey (2026-12-04) to a follow-up after the live pass. The
closing slice writes `.todo/features/feature-helper-persona-asks-repair/README.md`
(status: follow-up from #71). When taken up it would touch
`core/shared/types/workshopCapabilities.ts` (`WORKSHOP_CAPABILITY_OPERATIONS`,
line 28–57, and every family switch), the codec, a persona prompt section
and its sync test, and D8's task.
