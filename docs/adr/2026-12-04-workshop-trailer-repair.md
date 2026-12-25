# ADR 2026-12-04: Dropped Trailers Show, the Helper Repairs Requests, and a Persona Opens a Saved Session

**Status:** Accepted 2026-12-04, before code (slice 0 of the epic). H1a,
H1b and O1 are Okey's. **H2–H10 and O2–O5 are Okey's too** ("yes on all",
2026-12-04, relayed by the bundle orchestrator), as the notes write them.
H3 keeps a door open for a later confidence-scored auto-send (a stated
future in D8, not built). #71's slice 3 (H5) is deferred to a follow-up
after the live pass (D11). Every other default is the build session's,
listed in the epic README's **Defaults taken** table, and each is Okey's to
overturn.
**Date:** 2026-12-04
**Epic:** [Dropped Trailers Show, the Helper Repairs Requests, and a Persona Opens a Saved Session](../../.todo/epics/epic-workshop-trailer-repair-2026-12-04/README.md)
(its runway, [runway.md](../../.todo/epics/epic-workshop-trailer-repair-2026-12-04/runway.md), says where each decision lands in the code)
**Designs:** [#71's warning](../../.todo/features/feature-helper-repairs-tool-calls/design.md)
and [#70's control](../../.todo/features/feature-workshop-persona-opens-saved-session/design.md),
each approved by Okey as drawn (2026-12-04), with their questions (Q1–Q4,
Q1–Q3) settled as drawn. Where this ADR and a design meet, the design
decides what the writer sees.
**Items:** [#71](../../.todo/features/feature-helper-repairs-tool-calls/README.md)
(minus H7, which ships on its own from
[its kickoff](../../.todo/features/feature-helper-repairs-tool-calls/kickoff-h7.md))
and [#70](../../.todo/features/feature-workshop-persona-opens-saved-session/README.md).
**Amends:**
- [ADR 2026-11-17](2026-11-17-everyday-conveniences-round-two.md) D13–D15
  (trailer outcomes): the record gains a writer-facing view (D1),
  misspelled tags join it (D3), and its go-to side gains saved refs' reasons
  and an optional `saved` mark (D12). The builder's rule (every frame
  counted once) and the persona's line are unchanged.
- [ADR 2026-11-10](2026-11-10-workshop-reply-edit-actions.md) and
  [ADR 2026-11-20](2026-11-20-passage-search.md) D18: `WorkshopDirectedRun`
  gains a third kind, the retry (D5).
- [ADR 2026-11-05](2026-11-05-helper-agent.md): a third helper task,
  `tool-call-repair` (D8).
- [ADR 2026-10-05](2026-10-05-workshop-session-transcript-recall.md)'s
  amendment of 2026-12-03 (Go to message): the go-to trailer takes saved
  refs (D12, D13).
- [ADR 2026-11-25](2026-11-25-workshop-tabs.md) D4–D5: opening a saved
  session from a reply's control is one more external target (D13).
- [ADR 2026-07-30](2026-07-30-workshop-session-codec-evolution.md): every
  session field here is optional, exact and forward-only, with no
  `schemaVersion` bump.

Paths below that start `core/` are under `packages/core/src/`; `app/` is
`apps/vscode-extension/`.

## Context

Two kinds of persona request fail, and they fail differently.

- **A capability call** (`resource.read`, `transcript.search`, …) fails
  inside the run. `WorkshopCapabilityXmlCodec` rejects it, and the engine's
  correction path sends fixed host words and lets the persona try again, up
  to the run's correction budget. The writer sees a delay, or at the end
  "The assistant could not complete its tool request…".
- **A trailer** (Passage Search, Category Search, file edits, memory notes,
  context paths, to-do status, go-to, highlights) fails after the run. It is
  settled when the reply commits; a bad frame is dropped and counted in the
  turn's `trailerOutcomes`, which never reaches the webview. The persona
  hears of it only with the writer's next message.

So a persona says "I'm running the passage search now…" and nothing
happens. H7 (separately) stops the bubble from claiming a dropped trailer
landed; this ADR makes the drop visible, lets the writer ask for one more
attempt with the helper's checked suggestion, repairs rejected capability
calls inside the run, and (#70) lets a persona point the writer at a
message in a *saved* session, which opens in its own tab.

**Where the code differs from the notes** is recorded in the runway's
"Drift" section. The two that shape decisions here:

- **The persona's reason phrases address the persona** ("you did not
  receive that link…"). The writer's warning needs its own table (D1).
- **The dropped frame's text is kept nowhere.** The turn stores its display
  line, retained history stores the reply with its trailers stripped, and
  `trailerOutcomes` holds counts only. A retry that hands the persona "the
  frame as you wrote it" needs it kept (D4).

---

## #71: the warning

### D1. The warning is a view derived from `trailerOutcomes`, never stored

- **The host derives it, for every turn it posts,** in
  `workshopTurnForWebview` (`core/application/services/workshop/fileEdits/WorkshopFileEditWebviewView.ts`),
  as it derives a passage-search card's `view`. The turn carries an optional
  `trailerWarning` that only the webview projection writes; the session
  codec never reads or writes it.
- **The view is closed codes and counts,** never text:

  ```ts
  interface WorkshopTrailerWarningView {
    /** One row per kind with something lost, in WORKSHOP_TRAILER_WARNING_KINDS' order. */
    rows: { kind: WorkshopTrailerWarningKind; reasons: { reason: WorkshopTrailerWarningReason; count: number }[] }[];
    /** Whether Try again is offered now, and if not, why (the design's second lines). */
    retry: 'offered' | 'not-latest' | 'turned-off' | 'author-left';
    /** The reply is a trailer-only retry's answer: "Jill tried again, and … still couldn't run". */
    again?: true;
  }
  ```

  `WorkshopTrailerWarningKind` is `passage-search`, `category-search`,
  `file-edit`, `memory`, `todos`, `locations`, `go-to`, `highlights`.
- **The words are the host's, from one table both sides import.**
  `core/shared/constants/workshopTrailerOutcomeWords.ts` gains
  `WORKSHOP_TRAILER_WARNING_KIND_WORDS` and
  `WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS`, each a `Record` over its
  closed type, so a kind or reason with no phrase does not compile. The
  persona's table (`WORKSHOP_TRAILER_DROP_REASON_WORDS`) is unchanged: it
  speaks to the persona, and the writer's speaks about it. One pure
  renderer, `workshopTrailerWarningLines(view, personaLabel)`, writes the
  lines in the design's words ("**Jill's passage search couldn't run:** it
  named a group that isn't one of your context groups."; counts first when
  some landed: "2 of Jill's 3 suggested edits couldn't be shown"; one line
  a kind when several dropped). No group, file, title or quote ever enters
  a line (the design's Q1; ADR 2026-11-17 D14 stands).
- **Which outcomes warn (H8, decided).** Every kind that would
  have made a card or a change: all `trailerOutcomes` sides. Reactions and
  edit offers have no side and stay silent, as they are today. Within a
  side:
  - every `dropped` entry warns, whatever its reason (the design gives
    each reason the writer's words, `duplicate` included);
  - highlights warn on a `rejected` set, never on a set's dropped places,
    which its summary already counts, and never on a set the writer
    declined at the highlight prompt (`skipped`: the writer's own choice;
    found while building slice 1);
  - a refused file-edit card, a context-paths card's refused patterns and a
    to-do row's later write state never warn: each already draws.
- **Try again is offered unless the design's Dismiss-only states hold.**
  `retry` is, in order:
  - `author-left` when the reply's author is no longer in the room (the
    edit offer's rule, `workshopEditOfferAuthorTarget`): "Jill isn't in
    this conversation now.";
  - `not-latest` when the room has moved on (H9, D5): "Jill was told with
    your next message.";
  - `turned-off` when every warning row's reason is `off` (the kind's
    setting was off): "Turn them on under Conversation behavior, then ask
    Jill again.";
  - `offered` otherwise. One Try again asks for every dropped request the
    reply's warning lists, except rows dropped as `off`.

  A warning that is not `offered` keeps Dismiss alone.
- **Dismissed is no view.** A turn whose warning was dismissed (D2) gets no
  `trailerWarning`.
- **A reply drawn into another (D6) hands its warning to the bubble it is
  drawn into:** the warning under a bubble is the view of the latest reply
  in its chain.

### D2. Dismiss is the writer's answer, kept on the turn, never told

- **Route:** `WORKSHOP_DISMISS_TRAILER_WARNING { requestId, roomRevision, turnId }`,
  behind the session-operation gate, answered by request id. Ids only. A
  run going in the room doesn't block it: no run reads the dismissal.
- **Stored:** `trailerWarningDismissed?: true` on the reply turn, optional
  and exact, only on a host or guest reply that holds `trailerOutcomes`
  with a warning. A save follows as for any room change (`markDirty`).
- **Never told to the persona.** No frame reads it; the persona's
  `<workshop-trailer-outcomes>` line is the same whether or not the writer
  dismissed (ADR 2026-11-17 D15 stands).
- **Rewind and Branch** keep or cut it with its turn; nothing of its own.
- **Export and recall** never show it (it joins neither projection).
- **Fixture:** `__tests__/fixtures/workshop-session-v2-before-trailer-repair.json`,
  a session saved before this epic, must keep reading.

### D3. A misspelled trailer tag is a drop of its kind (H10, decided)

- **The fold.** A tag's name is folded by lowercasing it, removing `-` and
  `_`, and removing a leading `proseminion`. A marker whose name is not a
  trailer tag but folds to one (`<prose-minion-passage_search>`,
  `<passage-search>`, `<Prose-Minion-GoTo-Turn>`) names that kind.
- **Only at the tail.** A folded frame counts only where an exact frame
  would stand at the tail: nothing but whitespace and other frames after it.
  A folded name in the middle of prose is the writer's to read, and stays
  text.
- **Inside a correctly spelled frame, a folded name is that frame's text**
  (PR #417 review P3-1): a passage search whose question quotes
  `<reaction>`, or a file edit whose replacement holds one, keeps its frame.
  Only a misspelled closing tag of the frame's own kind closes it.
- **Read as malformed, whole.** A folded frame is removed from `rest` and
  redacted like any frame, and recorded as its kind's `malformed`
  (highlights: a `rejected` set, `malformed`). Its inside is never decoded,
  so a folded frame never becomes a card, however well formed.
- **Every trailer kind folds;** only kinds with a `trailerOutcomes` side
  record it. A folded reaction, edit offer or no-file-edit frame is stripped
  and logged as its kind's drop, silent as today.
- **The extractor stays the tail's one owner**
  (`extractWorkshopReplyControls`), with one pass. The fold lives beside
  the frame finder (`core/utils/workshopReplyTrailerFrames.ts`).
- **H10's limit, stated:** a reply that promises an action and holds no
  frame at all is not detected; that needs a model. Revisit if the live
  pass shows it is common.

### D4. The dropped frames are kept on the reply, host-only, for a retry

*Built in slice 2, its only reader* (moved from slice 1 while building it:
keeping each dropped frame's text means mapping every kind's settlement
drops back to the frame that made them, which nothing in slice 1 reads).

- **Stored:** `droppedTrailerFrames?: { kind: WorkshopTrailerWarningKind; text: string; cut?: true }[]`
  on the reply turn, written in the reply's own commit, only for frames
  whose drop warns and could be retried (D1). Optional and exact.
- **Bounded** by `PROMPT_BUDGETS.workshopTrailerRepair`: `framesPerReply`
  frames, `frameCharacters` each. A longer frame is kept cut at the bound
  and marked `cut`; the retry says it was cut.
- **Host-only, like `trailerOutcomes`.** `workshopTurnForWebview` strips
  it; transcript export, recall and the room's catch-up never read it; no
  log carries it. A test pins each projection.
- **Why on the turn, not in memory:** Try again is offered while the reply
  is the room's latest, which survives a reload; a window-held copy would
  leave the retry without the frame after one. Session files already hold
  model text (every turn's content); this is the same reply's tail.
- *Default taken*, not an owner question: the notes ask for "the frame as
  the persona wrote it" and say nothing of where it lives.
- **As built (slice 2, `WorkshopDroppedTrailerFrames`).** A kind of at most
  one card (Passage Search, Category Search, context paths, a go-to link)
  keeps every frame of the kind but the one its judge keeps alone. A kind of
  several cards (memory notes, file edits, to-do changes) keeps its frames
  only when none of the kind landed: telling which frame of a mixed reply
  dropped would mean mapping each settlement's drops back to frames, so the
  retry asks with the reason and counts alone (a stated limit). Highlights
  keep none: a set is placed against the writer's message, so a retry
  cannot place it, and the view offers no Try again for highlights alone
  (`retry: 'not-retryable'`).
- **File-edit amendment (2026-12-14).** In a reply with several edits,
  keep the bounded text of each file edit that fails the production reader
  on its own. This gives Try again the missing request even when other
  cards landed. A frame that passes alone might already have a card, so
  the retry omits it. A rewrite, quote, replacement or insertion over its
  limit gets a distinct reason. For whole-note rewrites the writer sees
  the host ceiling and the persona receives the lower prompt limit, both
  from `workshopFileEdits`. Older `malformed` records retain their original
  meaning. Older strict readers reject sessions containing the new reasons.

### D5. Try again is the third directed run (H9, decided)

`WorkshopDirectedRun` becomes `WorkshopEditOfferDirectedRun |
WorkshopResultsDeliveryRun | WorkshopTrailerRetryRun`.

- **The press carries ids only:** `WORKSHOP_TRAILER_RETRY { requestId, roomRevision, turnId }`,
  answered by `WORKSHOP_TRAILER_RETRY_RESULT` with the request id. A new
  route owner, `WorkshopTrailerRetryHandler`, behind the session-operation
  gate, joins `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES`.
- **Checked before anything is awaited,** in order, each refusal a closed
  reason with host words:
  1. the room revision is the one shown, and no run is going;
  2. the turn is in the full ledger, is a host or guest reply, holds a
     warning whose `retry` is `offered`, and is not dismissed;
  3. it is the room's latest message (H9): no writer message or persona
     reply after it (dividers, receipts and host lines do not count);
  4. its author is still in the room.
- **The press is claimed** (one attempt per press; a second press while it
  is claimed is refused), then the helper is asked (D8) and the names are
  found (D7). **After that await**, checks 1–4 run again; a room that moved
  refuses the press with nothing recorded.
- **The run** rides the room's one message path to the author's own
  conversation (`runDirected`), as a press does:
  - its writer turn holds the host's sentence ("Asked Jill to send the
    passage search again.", the design's request line) and
    `trailerRetryRequest: { sourceTurnId }`;
  - its frame, `<workshop-trailer-retry>` (reserved in
    `RESERVED_PERSONA_FRAME`), is built from the ledger and the helper's
    checked answer, never from anything the press carried: per kind, the
    persona's reason phrase, the dropped frame as written (D4, neutralized
    as evidence), the host's names (D7) and the checked suggestion with its
    "What changed" (D8). It asks for the trailer again at the end of the
    reply; prose is the persona's choice;
  - the reply streams and is settled by `completeWorkshopRun`, as a results
    delivery's is, so its trailers settle as any reply's;
  - the reply turn carries `trailerRetryAnswer: { sourceTurnId, trailersOnly }`,
    stamped in its own commit: `trailersOnly` is whether the host wrote the
    display (the reply held no prose of its own);
  - a run that is not adopted is rolled back (`notAdopted: 'rollback'`), so
    a stopped or failed retry leaves no turns and the warning stays, Try
    again included;
  - it carries no reaction invite, no edit-offer reminder and no
    `<workshop-trailer-outcomes>` line: its own frame says what was dropped.
- **Answer by request id:** `answered` (with the answer's turn id and
  whether anything landed) or `refused`/`failed` with a closed reason.
- **No automatic retry.** Each press is one attempt; a second drop warns
  again under the same bubble (D6).
- **Rewind** needs nothing of its own: a cut that removes the ask and its
  answer makes the source the latest reply again, and its warning returns
  with Try again.
- **Session codec:** `trailerRetryRequest` (writer turn) and
  `trailerRetryAnswer` (reply turn), optional and exact, in their own
  decoder module, forward-only, tested against D2's fixture.

### D6. How a retry draws (Okey's rule; H1b)

A pure projection over the thread, `workshopTrailerRetryDrawing`
(`core/presentation/webview/utils/workshop/`), decides it from the stored
fields, as a split reply's parts are drawn from `replyPartStarts`:

- **Trailers only** (`trailersOnly`): the ask and the answer do not draw as
  turns. The answer's cards draw in the source bubble, under the source's
  own, and its warning (if it dropped again, with `again`) replaces the
  source's. Focus moves to the landed card (not its Run), announced once
  ("Jill's passage search is ready, under the reply.").
- **The source bubble's usage line counts the hidden answer's usage**
  (the design's Q2): the drawing sums each merged answer's stored `usage`
  into the bubble it is drawn in, so tokens spent are shown somewhere. The
  stored turns are unchanged.
- **Rewind on that bubble cuts after the last merged answer** (the design's
  Q3), so the bubble keeps what it shows: the bubble's Rewind names the
  latest merged turn's mark. Branch does the same.
- **Trailers and prose:** the ask draws as a host line (as an edit offer's
  request line does) and the answer as its own bubble, as any reply.
- **A chain** (a retry of a retry) folds to its root: the root bubble shows
  every trailer-only answer's cards, and the latest answer's warning.
- **While the retry runs,** Try again keeps its place and focus and reads
  "Asking Jill again…"; Dismiss waits beside it. Nothing else draws (a
  trailer-only answer streams nothing); if prose arrives, the request line
  and the streaming bubble draw then. Stop is the composer's Stop, and a
  stopped retry leaves the warning as it was.
- **Stored honestly.** The ask and the answer are their own turns in the
  ledger, so Rewind, retained history and the provider conversation stay
  true; only the drawing merges. Bookmarks, reactions and Find in chat keep
  addressing the stored turns: a bookmark on a merged answer jumps to the
  bubble it is drawn in.
- **Transcript export** shows one event line for the ask
  (`projectWorkshopTranscript` gets an explicit decision and a test); the
  answer exports as the reply it is.

### D7. Host names: "Did you mean…" (H4, decided)

- **No model for names.** For `unknown-group`, the nearest configured
  context groups; for `unknown-file` and `file-not-found`, the nearest
  paths in the group the frame named, from the authoritative listing
  (`listGroupFiles`). Nearest is a bounded edit distance, case-folded, at
  most `PROMPT_BUDGETS.workshopTrailerRepair.suggestedNames` names.
- **Read from the dropped frame** (D4) through its own decoder; an
  undecodable frame gets no names.
- **They go to the persona and the helper, never to a log** (counts only).
- **As built (slice 2, `WorkshopTrailerNearNames`).** Names come for Passage
  and Category Search frames, the kinds whose frame names a group or a
  configured file a listing can answer; other kinds get none (a stated
  limit). The bound is also relative: at most a third of the written name's
  length, so a short name is not "near" every other short name. An
  unreadable listing gives no file names and says nothing more.

---

## #71: the helper and the engine

### D8. The `tool-call-repair` helper task (H2, H3, H6: decided)

A third policy in `HELPER_TASK_POLICIES`, with its prompt section
(`resources/system-prompts/helper/10-tool-call-repair.md`), an exact
decoder, bounds in `PROMPT_BUDGETS.helper['tool-call-repair']` and a worked
example. The engine (`HelperAgentService`) gets no branch.

- **What it is given: plain data only,** built by the Workshop caller,
  because the helper imports no Workshop module (`boundaries.test.ts`'s
  allowlist):
  - `form`: `trailer` or `call`;
  - `name`: the host's closed word for what was attempted (a trailer's tag,
    or a capability operation from `WORKSHOP_CAPABILITY_OPERATIONS`), never
    a name the model wrote;
  - `attempt`: the failed request's **skeleton**, never its values (below),
    bounded (`attemptCharacters`);
  - `reason`: the host's fixed phrase for why it failed (the codec's reason
    or the settlement's), never a model's words;
  - `grammar`: that trailer's or operation's section of its persona prompt
    file, read by the caller from the shipped prompt, bounded
    (`grammarCharacters`);
  - `names`: the host's names (D7), when there are any.
- **What it is never given:** file contents, the conversation, the writer's
  text, manuscript text, a session title, or any frame but the one that
  failed.
- **The skeleton keeps a request's shape and drops its values** (PR #387's
  review, Astra P2: a failed frame can carry literal manuscript text, such
  as a highlight's quotes and context, a file edit's find and replace text,
  a note's body or a search's question, and a length bound does not remove
  it). Built by one pure Workshop module (`WorkshopRepairSkeleton`) from
  the parsed frame or call:
  - element and attribute names, their order and nesting are kept, so the
    helper can fix a tag, a misplaced or missing element, a wrong nesting;
  - every free-text value (text content and attribute values) becomes a
    numbered placeholder, `⟦1⟧`, `⟦2⟧`, …, and the host keeps the map;
  - only values a closed list names stay visible, each bounded
    (`visibleValueCharacters`): a closed vocabulary (a to-do status, an
    edit-offer kind, a reaction id), an id or ref (a to-do or session id, a
    go-to ref), and a configured context group or path. Each kind's list
    lives beside its codec; anything not listed is a placeholder;
  - **a frame or call that does not parse into elements gets no helper
    call** (no skeleton can be built without guessing what is a value); the
    persona still gets the reason and the host's names.
- **The host refills the placeholders before the check.** The helper's
  `corrected` is a skeleton too. The host puts each `⟦n⟧` back as the value
  it stands for; a placeholder the attempt did not have, one used twice
  where the grammar allows one, or a visible value the helper changed into
  free text, makes the suggestion `not-checked`. Only the refilled text
  goes on to H2's check and, if it passes, to the persona.
- **What it returns:** `{ "corrected": "…", "whatChanged": "…" }`, exact,
  read through `parseModelJson`. `corrected` is one trailer frame or one
  `<prose-minion-tool-call>` envelope in skeleton form, within
  `responseCharacters`; `whatChanged` is one line within
  `whatChangedCharacters` (`helperLine`), and it may name elements and
  placeholders, never a value. Anything else is the policy's `rejected`
  fault, logged by kind and never shown.
- **H2: a suggestion reaches the persona only after the production code
  accepts it,** in the Workshop, never in the helper:
  - a **trailer** suggestion must hold exactly one frame of the attempted
    kind, standing alone, and pass the same extractor
    (`extractWorkshopReplyControls`) and the same settlement as a reply's,
    with no drop: it is settled as a reply holding only that frame,
    through the room's own reply-context resolution, and nothing is
    committed;
  - a **call** suggestion must decode through
    `WorkshopCapabilityXmlCodec.inspect` to a request of the attempted
    operation;
  - one that fails is dropped as `not-checked` and the persona gets the
    rest (reason, names) without it. The writer never sees a suggestion.
- **H3: the host never runs a suggestion.** It is quoted to the persona as
  evidence, under "A corrected request, checked by the host:", and the
  persona sends it (or another) itself. The capability never fulfils it and
  no card is staged from it; a test holds both paths.
- **A stated future, not a decision (Okey on H3: "leave the door open for
  future auto bc we may give a confidence score back from helper agent then
  auto based on that").** Nothing in 2.18 rules it out:
  - the reply is an exact object read through the policy's decoder, so a
    later optional `confidence` field is one more optional key, additive,
    with no change to the fields above;
  - the check (H2) already runs before anything reaches the persona, so a
    later host send above a threshold would be one step after it, in the
    same place, sending only what passed;
  - the retry run (D5) already carries the checked suggestion as its own
    part of the frame, so a later auto path can send it as the persona's
    request without reshaping the run.

  No score, threshold or auto path is built, and no setting value names
  one (`toolCallRepair` stays `auto` | `off`, where `auto` means "ask the
  helper", never "send").
- **H6: `proseMinion.workshop.toolCallRepair`** (`auto` | `off`, default
  `auto`), read when a suggestion would be asked for. `off` asks the helper
  nothing: Try again still runs with the reason and the names, and a
  rejected call keeps today's correction words (with D10's trailer form,
  which needs no model). The warning itself has no setting. The setting
  maps to the help section that explains Try again.
- **Its model and cost.** The helper's own scope (`helperModel`), reasoning
  off, as every helper task. *Default taken:* the call is the helper's, as
  a memory draft is, and is **not** added to the reply's `usage` or
  `inferenceCalls`; the reply's cost line stays the persona's calls. The
  helper's tokens still reach the window's token counter. (The alternative,
  a nested-usage return from the correction seam like
  `CapabilityFulfillment`'s, is open to Okey.)
- **Bounded in time:** the policy's `timeoutMs`, and the caller's signal
  (the press's, or the persona turn's) forwarded, as every helper call
  does. A timeout or a stop is "no suggestion", never a failed press.
- **Logs:** task, outcome (`suggested`, `not-decodable`, `not-checked`,
  `off`, `failed`) and counts. Never the attempt, the suggestion, the
  names or "What changed".
- **As built for trailers (slice 2, `WorkshopTrailerFrameHelperService`,
  `WorkshopRepairSkeleton`, `WorkshopTrailerSuggestionCheck`):**
  - **Kinds.** H2's check runs for Passage and Category Search, whose
    settlement the room resolves outside a commit (`replyPassageSearch`,
    `replyCategorySearch`). Every other trailer kind gets no helper call in
    2.18: its settlement needs the commit's own context. Try again still
    carries the reason, the frame and any names (a stated limit; slice 3's
    calls are checked through the codec, which needs no commit).
  - **When the helper is not asked:** a reason no form fixes (a listing that
    could not be read, a missing excerpt, an extra or a misplaced frame), a
    frame kept cut, a frame with no skeleton, or a skeleton longer than the
    helper's `attemptCharacters` (sent cut, a correction could pass without
    the later fields).
  - **Visible slots** live beside the kinds' codecs
    (`workshopTrailerRepairSlots`), and each names the check its value must
    pass (PR #417 review, Astra P2): a group or a path's `group` attribute
    from the closed list of configured groups, Category Search's closed words
    from their own lists, and a path only when it is one of the host's
    nearest names (D7). A value that fails its check is a placeholder, so a
    misspelled group, the persona's own path, a question, a category and a
    `match` pattern list never reach the helper.
  - **The refill holds every value** (P3-4): each placeholder goes back once;
    a value in a slot must be one the attempt showed or one of the host's
    names; a placeholder may be left out only where it stood in a checked
    slot and a host name took its place (a misspelled group replaced by the
    nearest configured one). A dropped filter or question refuses the answer.
  - **The check** reads the refilled text as a reply: exactly one frame, of
    the kind, spelled right, at the tail, standing alone; then the room's own
    resolution and the kind's settle function give a card and no drop.
  - **The frame** prints a checked correction under "A corrected request,
    checked by the host (send it yourself if it is what you meant; the host
    sends nothing):", neutralized like any quote except its own frame's two
    markers, which are written plainly so the persona can copy it (the check
    passed it as exactly one frame whose values hold no `<`). "What changed"
    writes each placeholder as "your value".
  - **The grammar** is the trailer's own section of its shipped persona
    prompt file (`passage-search-request.md`, `category-search-request.md`),
    read through the persona prompt loader
    (`AssistantToolService.loadWorkshopPromptFile`) and cut by its form
    (`WorkshopRepairGrammar`, PR #417 review P2-3): the opening heading, the
    blocks that hold the trailer's form, the line leading into each and the
    prose after it, whole, within `grammarCharacters`.

### D9. The engine seam: a correction's instruction may be awaited (H1a)

- **`AgentCapability.invalidRequestInstruction` returns `string |
  Promise<string>`.** `recoverInvalidRequest` (`AgentRunEngine`) awaits it
  after the budget check and after it counts the correction, so an
  exhausted budget never asks for one, and the correction budget
  (`maxCorrectionTurns`) is unchanged. *Amended 2026-12-24:* the budget
  starts again after an answered request, up to a run total
  ([the engine ADR's addendum](2026-07-10-agent-run-engine-and-resource-catalogs.md#addendum-2026-12-24-a-correction-budget-that-starts-again)).
- **After the await the engine checks cancellation** as it does after any
  await, and a stopped run ends stopped.
- **The engine names no feature.** It does not know a helper exists: the
  capability bounds its own wait (the helper's timeout, the turn's signal).
  `boundaries.test.ts` gains a check that `AgentRunEngine` holds no
  `trailer`, `repair`, `helper` or Workshop operation name, beside the
  existing ones.
- **The Workshop's capability** (`WorkshopPersonaCapability`) keeps today's
  words and, when repair is `auto` and the rejection names a known
  operation (a field fault or a document fault), asks the helper (D8) with
  the rejected candidate's skeleton (its values held back as placeholders),
  holding the candidate privately from `inspectRequest` as it holds
  native-translation state. A checked suggestion, refilled with the
  persona's own values, is appended:

  ```text
  A corrected request, checked by the host:
  <prose-minion-tool-call name="resource.read">…</prose-minion-tool-call>
  What changed: …
  ```

- **No turn of its own.** The writer still sees only the delay. The
  correction is retained in the persona's history as any correction is:
  the honest record of what it was told.
- **The other capabilities** (`GuideCapability`, `ContextFileCapability`,
  `WorkshopToolContextCapability`) keep returning a string.
- **As built (slice 3, `WorkshopCapabilityCorrection`).** The words move out
  of `WorkshopPersonaCapability` unchanged; the capability holds the last
  rejected reply (`lastRejected`, from `inspectRequest`) and hands it to the
  correction.
  - **Every rejection of a known operation names it.**
    `WorkshopCapabilityXmlCodec.inspect` stamps the operation on a rejection
    a family's codec left unnamed (only the dictionary's field faults were),
    so the correction can read it. No rejected-attempt card changes: the
    dictionary family records none.
  - **The helper is not asked** for a fault no form fixes
    (`oversized-input`, `mixed-content`, `malformed-xml`), for a reply holding
    several calls, after a Stop, with `toolCallRepair` off, or when the call
    does not parse into a skeleton within `attemptCharacters`.
  - **Visible slots for calls** (`workshopCallRepairSlots`), each value
    checked before it is shown (PR #417 review, Astra P2): the root's `name`
    only when it is the operation's own, a group or a path's `group` from the
    closed list (or `excerpt`), and a page, line or count only as digits. A
    path, an id, a closed word, a query, a word, a context, a purpose or a
    question is always a placeholder. Calls send no names, so the refill keeps
    every value exactly (P3-4).
  - **The grammar** is the operation's own section (PR #417 review P2-3), cut
    by its form (`WorkshopRepairGrammar`) from the family's shipped prompt
    file, or for the dictionary and resource families from the capability
    contract in code (`createWorkshopCapabilityInstruction`), built with
    every configured group so each resource form is in it. Recall's file is
    near 19,000 characters, so its opening alone never reached most of its
    operations; a test holds every operation's section to its own form and
    no other's, within `grammarCharacters`.
  - **The check** is `WorkshopCapabilityXmlCodec.inspect` reading the refilled
    call as a request of the same operation. The call is quoted under "A
    corrected request, checked by the host (send it yourself if it is what
    you meant; the host sends nothing):", its "What changed" neutralized with
    each placeholder written as "your value".
  - **The engine reads only the persona's next reply,** so a call quoted in a
    correction never runs (`AgentRunEngine.test.ts`, "never runs a request
    the words quote").
  - **One stray `</>` is not a fault** (2026-12-24). An empty closing tag
    directly after the call's own, with nothing after it, is ignored when the
    call is read. Any other trailing text is still `mixed-content`.

### D10. A trailer written as a call gets that trailer's form, with no model

- **The codec keeps the name it could not place.** `unknown-capability`
  carries the operation as written (bounded), so the capability can read
  it. It never enters a log; `privateRejectionLogSummary` keeps logging the
  reason alone.
- **When the name folds to a trailer** (case, `.`, `-`, `_` and the
  `prose-minion` prefix removed: `passage.search`, `file.edit`,
  `prose_minion_go_to_turn`), the correction says, in host words, that it is
  a trailer written at the end of a reply, not a call, and shows that
  trailer's form from a fixed table (`WORKSHOP_TRAILER_FORMS`). Each form
  decodes through its kind's judge (sync test). No helper call.
- **Otherwise** an unknown operation keeps today's words.
- **As built (slice 3).** The name is kept at most
  `WORKSHOP_UNKNOWN_OPERATION_CHARACTERS` (80) and never echoed to the
  persona: the words name the trailer by its noun ("It named a passage
  search"). The table is `shared/constants/workshopTrailerForms.ts`, one form
  for each of the eight warning kinds, and `workshopTrailerForms.test.ts`
  decodes each through `extractWorkshopReplyControls` with no rejection.

### D11. The persona asks the helper itself (H5): deferred

Okey's first version (#71 item 10): a persona-callable operation that sends
its own attempt to the helper and gets back the corrected request with
commentary, as evidence. **Deferred to a follow-up after the live pass**
(Okey, 2026-12-04), recorded in
`.todo/features/feature-helper-persona-asks-repair/README.md` by the epic's
closing slice. **Nothing here builds it.** When it is taken up it is an
amendment: its name is open (H5; not `help.*`, which is the Prose Minion
help reference), and a new operation joins `WORKSHOP_CAPABILITY_OPERATIONS`
and every family switch (ADR 2026-11-17 D16), private and unpublishable,
calling D8's task with D8's rules.

---

## #70: a persona opens a saved session

**Where #70's note differs from the code** (the runway lists each with its
path):
- **No recall result prints a `{sessionId}/{turnId}` ref.** Saved search
  rows print the session's id and a turn *position* (`turn 4 · Jill: …`),
  reads print positions, and the bookmark list prints a *bookmark's* ref
  (`{sessionId}/{bookmarkId}`) beside its turn id. A position is a per-read
  address, never an identity. So "a saved ref copied from a recall result"
  needs recall to print one (D12).
- **Nothing records which saved refs a persona received.** The live
  provenance covers `current@` search refs only; the bookmark list's
  persisted `shown` metadata (`{ ref, turnId, sessionId }`) is the one
  saved-side record.
- **Open at bookmark does not use the Earlier Turns jump:** it calls the
  wrapped jump without a source, so a turn outside the window opens the
  read-only preview. And when the session is open in another tab, the
  reveal fires no landing at all.
- **No message opens a session in a new tab from a Workshop tab,** and no
  "open at a turn" seed exists. The provider's sidebar path
  (`WorkshopPanelProvider.openRecentSession`) already does reveal-or-open.

### D12. One trailer, two kinds of ref (O2, O4, O5: decided)

- **`<prose-minion-go-to-turn>` keeps one grammar; the ref decides** (O2).
  `current@{liveSessionId}/{turnId}` scrolls, as today. A saved ref opens a
  tab. The note's two saved forms, each copied exactly from a result:
  - **a saved message,** `{sessionId}/{turnId}` (the turn's durable id,
    never its position);
  - **a session alone,** `{sessionId}`, as every recall result already
    prints it ("open that session", O5).
- **Recall prints the saved message ref where a persona finds a message**
  (*default taken*, from the drift above): each saved search hit row, in
  both search scopes, and each saved bookmark in the bookmark list, gain
  `· message {sessionId}/{turnId}`. It is named `message`, not `ref`, so it
  can't be mistaken for a bookmark's ref (`{sessionId}/{bookmarkId}`),
  which the bookmark tools keep using. One short ref per row, within each
  result's existing bounds. Teaching a persona to compose a ref from two
  printed parts was the alternative; copying an exact ref is every other
  ref's rule.
- **Accepted only from results delivered to that participant** (O4). A
  saved ref is kept only when the room's ledger holds a recall result
  (`transcript.search`, `transcript.bookmarks`, `transcript.read`,
  `transcript.catalog`, `transcript.todos`) requested by that persona as that participant
  (`sameParticipantPrincipal`, as the live check reads it) whose persisted
  metadata delivered it:
  - search metadata gains `savedHits: { sessionId, turnId }[]`, bounded by
    the search's hit bound, beside `liveSearchHits`;
  - the bookmark list's `shown` already holds `{ ref, turnId, sessionId }`;
  - a session id counts when any of those results named the session.

  One pure reader, `workshopDeliveredSavedRefs`, beside the live check. A
  guessed id is never kept, however well formed.
- **Checked when the reply commits, through recall's projection.** Before
  completion (it reads a file), the room handler resolves the reply's
  saved ref with recall's writer-facing seam: `savedTurn(sessionId, turnId)`
  for a turn (a turn the projection omits is `unknown-turn`), and the
  session's document read for a session alone. `settleWorkshopReplyGoTo`
  then settles the frame against that verdict, in the reply's own commit,
  as it settles a live ref.
- **A saved ref that names the open room's own session** (recall's
  `live-session`) is checked against the open room's ledger instead (the
  turn is there and visible to that participant) and kept; pressing its
  control scrolls this thread (D13), as the design's "This is the session
  you're in" row draws.
- **The go-to outcome side records the form:** `saved?: true` when the
  frame named a saved ref (optional, additive, exact), so the warning says
  "Jill's link to a saved session couldn't be shown" (the #70 design) and
  not "link to a message".
- **The record:** `goToSavedSession?: { sessionId: string; turnId?: string }`
  on the reply turn, optional and exact, host or guest replies only, beside
  `goToTurn` (which stays current-room only, as its codec requires today).
  The webview receives it; it holds ids, never a title. `trailerOutcomes`'
  `goTo.kept` counts either kind (at most one link a reply, as today).
- **Drop reasons** join `WORKSHOP_GO_TO_DROP_REASONS`, each with a persona
  phrase and a writer phrase (D1):
  - `session-not-found`, `session-unreadable`, `sessions-unavailable`
    (existing reasons and phrases, shared with to-do status);
  - `ambiguous-session` (new: two saved files claim the id);
  - `turn-not-found` and `not-delivered` keep their meanings; the
    `not-delivered` phrase becomes "you did not receive that link in a
    search or recall result".
- **The prompt teaches both kinds** (`transcript-recall-capability.md`'s
  go-to paragraph), and its sync test decodes every taught form, not only
  the first example (today's test reads one).
- **Logs:** ids, kinds and closed outcomes; never a title or a snippet.

### D13. The writer opens it in a new tab, at the message (O1, O3: decided)

What the writer sees is [#70's design](../../.todo/features/feature-workshop-persona-opens-saved-session/design.md);
this is how it works.

- **A control, never an automatic tab** (O1). A reply holding
  `goToSavedSession` draws one chip in its footer row (`WorkshopTurnFoot`),
  where Go to message sits: **Open "Session title" in a new tab**, and with
  a turn, **· at this message** (the design's Q1). The title comes from the
  saved sessions the webview already lists, cut as the design cuts it; one
  it doesn't list reads "a saved session". The chip says nothing
  beforehand about another tab (the design's Q2).
- **The press carries ids only:** `WORKSHOP_OPEN_SAVED_SESSION { requestId, roomRevision, turnId }`,
  naming the reply. A new route owner (`WorkshopSavedSessionOpenHandler`)
  reads `goToSavedSession` from its own ledger, so the webview never names
  a session id. It is a read: not behind the mutation gate, and it changes
  nothing in the source room. While it is pending the chip reads
  "Opening "Session title"…" and a second press does nothing.
- **The destination, in order:**
  1. **this tab's own session:** answer `this-room`, and the webview moves
     to the turn through the wrapped jump (no tab opens);
  2. **a tab that owns it** (O3), checked before the first await: reveal it
     and send it the landing; answer `revealed`;
  3. **otherwise a new tab, only once the session can open.** The host
     reads the session first (recall's `savedTurn`, or the document read
     for a session alone), so a session that is gone, being saved in
     another window, left mid-save or claimed by two files answers
     `session-gone`, `session-busy`, `recovery-required` or
     `ambiguous-session`, and **no tab opens** (the design's frame 7).
     *Added 2026-12-25:* `newer-version`, for a file holding a field or
     format version this build doesn't know. Its words say to update, since
     trying again can't help.
     Ownership is checked again after that read (another tab may have
     opened it meanwhile, which is then revealed), then the tab opens
     through a new `WorkshopUiActions` port,
     `openSavedWorkshopSession(sessionId, landing)`, implemented by
     `WorkshopPanelProvider` on its reveal-or-open path
     (`openRecentSession`, `createPanel` with
     `{ purpose: 'reopen', sessionId, landing }`). Answer `opened`, or
     `turn-gone` when the read found the session but not the turn.
- **The landing goes to the destination tab,** never the source:
  `WORKSHOP_LAND_ON_TURN { landing }`, posted to that tab once its session
  is in place (a new tab after its first session state, as Branch's drafts
  are; an owner tab at once). `landing` is a turn id, or `turn-gone`:
  - a turn moves through the wrapped jump with a source of its own, so a
    turn outside the window walks the Earlier Turns pages
    (`loadThrough`); one past the jump's page cap opens the read-only
    preview, as a bookmark's jump does; the turn takes focus;
  - `turn-gone` opens at the end with the design's toast ("The message you
    were sent to is no longer in this session, so it opened at the end.").
- **Back in the source tab:** the chip's icon becomes a check and one line
  under the row says what happened, in the design's words for each answer
  (opened, revealed, turn gone, this room, and each can't-open reason).
  Pressing again shows that tab again. **Nothing of it is saved** (the
  design's Q3): the check and the line are the webview's, gone on reload.
- **The webview's answers** are correlated by request id; the hook
  (`useWorkshopSavedSessionOpen`) persists nothing.
- **Logs:** ids and outcomes (`opened`, `revealed`, `this-room`,
  `turn-gone`, `session-gone`, `session-busy`, `recovery-required`,
  `newer-version`, `ambiguous-session`, `failed`); never a title.
- **The saved-item screens use the same open** (#74, ADR 2026-11-25 D6).
  The steps after the link is read live in `openWorkshopSavedSessionElsewhere`
  (`WorkshopSavedSessionDestination.ts`), which this handler and the
  screens' reveal route both call. The screens name the session by their
  host-built row's id, never a path, and a split reply's part rides the
  landing. The persona press's contract is unchanged.


**As built (slice 4).** D12 and D13 as written, with these settled in the
build:

- **`savedHits` holds a session-label hit too,** as `{ sessionId }` with no
  turn, so a search that named a session by its labels delivers that
  session alone. Read refs are never message refs: a read prints positions.
- **A session id must read back as a session alone** (`workshopDeliveredSavedRefs`):
  one holding a slash is no session id, found by the tests.
- **Recall's read is a sibling of `savedTurn`,** `savedSession(sessionId,
  turnId?)` (`recall/WorkshopRecallSavedSession`), which tells a locked
  file's `busy` from `recovery-required`; the loader reports both, and
  `savedTurn` keeps reading them as `unreadable`.
- **The owner check is the coordinator's** `otherNamedSessionOwner`, before
  anything is awaited. Both the owner and a new tab then go through one
  port, `openSavedWorkshopSession(sessionId, turnId)`, the provider's
  existing reveal-or-open (`openRecentSession`: restored editors, retained
  rooms, a new tab), so there is no second opening path.
- **`turn-gone` is the destination's ledger's verdict** (`holdsTurn`), for an
  owner tab and a new tab alike; the pre-open read still decides every
  can't-open reason.
- **The landing is `{ sessionId, landing }`.** The tab holds it until its
  webview announces itself (`WorkshopTurnLandingHold`); the webview holds
  it until the room on screen is that session, and drops it for another.
  A turn lands through `jumpToTodoSource`, the To-dos screen's reveal (the
  Earlier Turns walk, the reader past it); `this-room` uses the same jump.
- **A trailer-only retry answer's link** draws in its source bubble (D6), so
  the press names that bubble; the handler finds the link along the
  `trailerRetryAnswer` chain, keeping the press ids-only.
- **A reaction list's saved rows deliver too** (after #415 brought
  `transcript.reactions` into the release): each saved row's ref,
  `{sessionId}/{turnId}` in the shown metadata, is a delivered message,
  since the prompt teaches a link "copied from a recall result". A
  `current@` row is no saved ref; this-room go-to keeps reading search
  results only, as round three built it.
- **With no title in the saved list,** the chip reads "a saved session"
  without quotation marks, and its name "Open a saved session in a new
  Workshop tab".
- **The help** has its own section, "Open a saved session a persona points
  to", since the recall section reached the section bound.

---

## Bounds

`PROMPT_BUDGETS.workshopTrailerRepair` (new): `framesPerReply`,
`frameCharacters`, `suggestedNames`, `nameDistance`.
`PROMPT_BUDGETS.helper['tool-call-repair']` (new): `inputCharacters`,
`attemptCharacters`, `visibleValueCharacters`, `grammarCharacters`,
`outputTokens`, `responseCharacters`, `whatChangedCharacters`. Numbers are set in the slice
that uses them, and every number a prompt states is pinned by a sync test.

## Session fields, all optional, exact and forward-only

| Field | On | Slice | Persisted |
|---|---|---|---|
| `trailerWarning` | reply (webview view) | 1 | never |
| `trailerWarningDismissed` | host/guest reply | 1 | yes |
| `droppedTrailerFrames` | host/guest reply (host-only) | 2 | yes |
| `trailerRetryRequest` | writer turn | 2 | yes |
| `trailerRetryAnswer` | host/guest reply | 2 | yes |
| `goToSavedSession` | host/guest reply | 4 | yes |

No `schemaVersion` bump (ADR 2026-07-30). Each is tested against
`workshop-session-v2-before-trailer-repair.json` (a session saved before
the epic) and rejected on any turn it does not belong to. An older build's
strict reader refuses a session that holds one: the stated limit, as for
every additive field since v2.16.

## Routes

| Message | Owner | Gate | Slice |
|---|---|---|---|
| `WORKSHOP_DISMISS_TRAILER_WARNING` / `…_RESULT` | `WorkshopTrailerWarningHandler` | mutation | 1 |
| `WORKSHOP_TRAILER_RETRY` / `…_RESULT` | `WorkshopTrailerRetryHandler` | mutation | 2 |
| `WORKSHOP_OPEN_SAVED_SESSION` / `…_RESULT` | `WorkshopSavedSessionOpenHandler` | read | 4 |
| `WORKSHOP_LAND_ON_TURN` (host → destination tab) | the provider | none | 4 |

Every new owner joins `WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES`.

## The decisions on the leans (Okey, 2026-12-04: yes on all)

| # | Question | Decision |
|---|---|---|
| H2 | Can a suggestion reach the persona unchecked? | No: the production codec and settlement accept it first (D8). |
| H3 | Does the host run a corrected request? | No: the persona sends it (D8, D9). The door stays open for a later confidence-scored auto-send (D8's stated future). |
| H4 | A model for names? | No: nearest configured names by host code (D7). |
| H5 | The persona-invoked operation's name | Open; the slice is deferred to a follow-up after the live pass (D11). |
| H6 | A setting? | `proseMinion.workshop.toolCallRepair` (`auto`, `off`), on by default, for the helper's part only (D8). |
| H7 | The host line for a dropped trailer | Names only what landed: shipping on its own branch. |
| H8 | Which kinds warn? | Every `trailerOutcomes` side (all but reactions; edit offers too stay silent); not `duplicate`; highlights on a rejected set (D1). |
| H9 | Try again after the room moves on? | No; Dismiss only (D1, D5). |
| H10 | Misspelled tags | Folded names at the tail count as their kind's `malformed` (D3). |
| O2 | A new trailer, or the existing one? | The existing one, the ref deciding: `{sessionId}/{turnId}` or `{sessionId}`; recall prints the message ref on saved hits and bookmarks (D12). |
| O3 | A session open in another tab? | Reveal it and land on the turn there (D13). |
| O4 | Which refs are accepted? | Only refs delivered to that participant in a recall result, read through recall's projection (D12). |
| O5 | A session without a turn? | Allowed: "Open "Session title" in a new tab" (D12, D13). |

Defaults the build session took (not owner questions), also in the epic
README: the dropped frames kept on the turn (D4); the helper's call kept
off the reply's bill (D8); recall printing the saved message ref (D12);
`ambiguous-session` as a go-to reason and the go-to side's `saved` mark
(D12); the press's outcomes checked before any tab opens (D13). The
writer-facing phrase table (D1) and the retry's drawing (D6) are the
designs'.

## Slices

| # | Slice | Decisions |
|---|---|---|
| 1 | The warning, Dismiss, misspelled tags | D1–D3 |
| 2 | The kept frames, Try again, names, the helper's checked suggestion | D4–D8 |
| 3 | Tool calls repaired inside the run; a trailer written as a call | D8–D10 |
| 4 | #70: saved refs and opening a saved session | D12–D13 |
| 5 | The persona asks: deferred to a follow-up after the live pass | D11 |

## Tests each decision owes

- **D1:** the view per side and reason (each warns or not as listed);
  `retry` in each state; the writer table covers every reason (a `Record`,
  plus a test that no phrase holds a quote mark or a digit); the view never
  holds frame text; a dismissed turn has no view.
- **D2:** the route's checks and answers; the field round-trips and is
  refused on other turns; the fixture reads; the persona's line is
  byte-identical dismissed or not.
- **D3:** each misspelling form folds; a folded name mid-prose stays text;
  a folded frame never becomes a card; conservation still holds.
- **D4:** bounds and `cut`; the webview, export, recall and catch-up never
  see the field.
- **D5:** each check, before and after the await; one attempt per press;
  rollback on stop or failure; no outcomes line, reaction invite or
  reminder on the run; Rewind brings the warning back.
- **D6:** the drawing rule's three cases and a chain; a bookmark on a
  merged answer lands on its bubble; the export's event line.
- **D7:** names are nearest and bounded; an undecodable frame gets none;
  logs hold counts only.
- **D8:** the worked example decodes through the helper's codec, and its
  `corrected`, refilled, passes the production extractor and settlement; an
  undecodable or unchecked suggestion never reaches the persona; `off`
  makes no call; the host never runs a suggestion; logs hold no text.
  **A synthetic test per trailer kind and for a capability call** builds a
  failed request holding *Alice*-style manuscript text in every free-text
  field (a highlight's quote and context, a file edit's find and replace,
  a note's body, a search's question) and asserts that none of those
  values appears in the helper's request (`buildHelperUserMessage`'s
  output); an unparseable frame makes no helper call; a placeholder the
  attempt did not have makes the suggestion `not-checked`.
- **D9:** a promise and a string both work; a stop during the await ends
  the run stopped; the budget is unchanged; the engine names no feature.
- **D10:** each trailer folds from its call form; each form decodes; an
  unknown operation that folds to nothing keeps today's words.
- **D12:** each saved form is kept only with provenance; a guessed id
  drops `not-delivered`; each new reason; the prompt's taught forms all
  decode; recall's saved hit rows and saved bookmarks print the message
  ref.
- **D13:** owner reveal lands; a new tab lands through Earlier Turns; a
  gone turn opens at the end with its toast and answers `turn-gone`; each
  can't-open reason answers and opens no tab; this room's own session
  scrolls; the webview never sends a session id.

## Consequences

- The writer sees every dropped request and can ask once more, without the
  retries cluttering the thread; the ledger stays the honest record.
- Session files grow by the dropped frames' text on replies that dropped
  something (bounded), and by small id fields.
- One more helper call per failure while repair is `auto`, on the helper's
  cheap model, kept off the reply's bill.
- Recall's saved search rows and saved bookmarks grow by one short ref
  each.
- The engine's correction seam becomes asynchronous; every other
  capability is unchanged.

## Alternatives considered

- **Tell the persona only with the next message** (Ada's first lean for
  H1b): leaves the writer seeing nothing until they write again. Okey chose
  the warning.
- **Send the failed frame to the helper as written, bounded** (the first
  draft of D8): a frame can hold manuscript text, and a bound does not
  remove it (PR #387's review). The skeleton keeps it out; the helper fixes
  form, which is all D8 asks of it.
- **Keep the dropped frame in window memory:** a reload would leave Try
  again without it, while the reply is still the latest (D4).
- **Reuse the persona's reason phrases for the writer:** they speak to the
  persona ("you did not receive…").
- **Retry automatically:** Okey's rule is one attempt per press.
- **Let the host run the corrected request:** every request stays the
  persona's (H3).
- **A new trailer for saved sessions:** two grammars to teach and check
  (O2).
- **Teach the persona to compose `{sessionId}/{turnId}` from a bookmark's
  printed parts:** copying an exact ref is the rule every other ref
  follows.
- **Accept a bookmark's ref (`{sessionId}/{bookmarkId}`) on the go-to
  trailer:** a third saved form, the same shape as a message ref, told
  apart only by provenance; the note's two forms are enough once recall
  prints the message ref.

## Addendum 2026-12-09 · Recommended Next Prompt (#75)

**Status:** Accepted 2026-12-09, before code (slice 0 of
[the epic](../../.todo/epics/epic-workshop-next-prompt-2026-12-09/README.md)).
Q1–Q3 and R1–R7 are Okey's (2026-12-08), as
[#75's note](../../.todo/features/feature-workshop-recommended-next-prompt/README.md)
writes them. N1–N12 below say how they land; where one goes past the note,
it is the build session's default, listed in the epic README's **Defaults
taken** table, and Okey's to overturn.

A persona that sees an obvious next step may end its reply with one
suggested next message. The empty composer shows it as ghost text; **Tab**
makes it the draft. Ghost text is never sent: only what the writer accepted
or typed is. This addendum joins it to the trailer family this ADR already
governs, so the warning (D1), Dismiss (D2), misspelled tags (D3), the kept
frames (D4) and Try again (D5) cover it with no new mechanism.

**Amends, beside this ADR:** ADR 2026-11-17 D13–D15 (`trailerOutcomes`
gains a `nextPrompt` side); ADR 2026-10-05 (the transcript projection makes
an explicit omit decision); ADR 2026-07-30 (one optional, exact turn field).

### N1. The trailer (R1)

`<prose-minion-next-prompt>` holds plain text: the message as the writer
would send it. It joins `extractWorkshopReplyControls`' one pass
(`core/utils/workshopReplyNextPrompt.ts` judges it), is removed from `rest`,
redacted as `[next prompt removed]`, stripped from retained history, and
folds from misspelled tags like every trailer (D3).

- **One a reply.** The first frame that passes holds the slot; a later
  frame that passes is `duplicate`.
- **Decoding.** The inside, with `\r\n` read as `\n`, trimmed. Nothing else
  is changed: no markup is read, no entity decoded.
- **Bounds:** `PROMPT_BUDGETS.workshopNextPrompt`: `characters` (600) and
  `lines` (4), both on the decoded text. Empty is `empty`; over either
  bound is `oversized`. **Dropped and counted, never cut.**

### N2. Which runs may carry it

Host and guest replies, the guest's join and the host's tool-run synthesis
included, and a Try again's answer (so a dropped suggestion can be sent
again: D5). **Never** a pressed edit offer's answer, a search-results
delivery's answer, or a tool sidecar's message: those runs have fixed
formats. A frame there is stripped and dropped as `wrong-run`. Completion
decides it from the run (`isPersonaReplyRun`, and no delivery receipt being
stamped), never from the frame.

### N3. The setting (R5)

*Amended by [N13](#n13-amendment-2026-12-09-the-setting-is-an-optional-instruction-set): the setting is now the optional-instruction table's `nextPrompt` entry, `proseMinion.workshop.instructions.nextPrompt`.*

`proseMinion.workshop.nextPrompt.suggestions`, a boolean, **on by
default**. Only an explicit `false` is off, read live, as
`workshop.reactions.personas` is.

- **The prompt section** `workshop-personas/next-prompt.md` is added to host
  and guest prompts by `workshopPersonaSystemPromptPaths` only while it is
  on. A mid-room change takes effect from the next turn, through the
  system-message rebuild (`WorkshopPromptGrammar` gains `nextPrompt`), as
  the memory suggestion level and persona reactions do.
- **Off drops a stray frame** as `off`, counted.
- **Off hides the ghost** too: the webview view leaves `nextPrompt` out
  while it is off (N6), so a reply that suggested before the change does
  not show one after it. The stored field is untouched; turning it back on
  shows it again.

### N4. The turn field (R6)

`nextPrompt?: { text: string }` on a host or guest reply turn: the decoded
text, already within N1's bounds. Optional and exact, written in the
reply's own commit (`recordNextPrompt`, beside `recordDroppedTrailerFrames`),
never updated after. No `schemaVersion` bump (ADR 2026-07-30); refused on
any other turn, refused when empty or past the bounds, and tested against
`workshop-session-v2-before-next-prompt.json`, an authentic session saved
before the field. An older build's strict reader refuses a session that
holds it: the stated limit.

The persona is never told whether the writer used it. The writer's next
message speaks for itself.

### N5. Trailer outcomes, the warning and the host line (R6)

- `trailerOutcomes.nextPrompt: { kept, dropped }`, as the go-to side.
  `WORKSHOP_NEXT_PROMPT_DROP_REASONS`: `malformed`, `misplaced`,
  `duplicate`, `empty`, `oversized`, `off`, `wrong-run`. A new reason does
  not compile until `WorkshopTrailerDropReasons` maps it, the persona's
  words (`workshopTrailerOutcomeWords`) and the writer's
  (`workshopTrailerWarningWords`) each give it a phrase.
- **The warning** (D1) shows every reason but `duplicate`, as for every
  side, and but `wrong-run` (PR #435 review): a fixed-format answer keeps
  no frames, so the writer could ask for nothing again, and only the
  persona is told. A one-card kind, so its kept frames (D4) are every frame
  but the one kept, and Try again (D5) is offered by the usual rules. A
  turned-off note names Settings for suggestions, and Conversation behavior
  too when other kinds were off beside them.
- **The host line:** a reply of nothing else reads "Suggested a next
  message.", and joins other kinds' lines as they join ("…, and suggested a
  next message."). It names only a suggestion that landed (#71 H7).

### N6. What the webview sees (the note's Safety section)

`workshopTurnForWebview` passes `nextPrompt` only while the setting is on
(the room view's `nextPromptOpen`, as `fileEditsOpen` gates edit offers),
and only **neutralized**: control characters but the line break removed,
reserved frame markers encoded (`neutralizeReservedPersonaPromptDelimiters`),
and clipped to N1's bounds again as defense in depth (a file edited by
hand). The webview treats it as display text only.

### N7. The ghost is derived, never an event (R2)

The webview shows it while all hold:

1. the composer's text is empty (staged attachments do not count), and no
   send is waiting on its acknowledgement (`submissionPending`; PR #435
   review: until the writer's turn arrives, the latest turn is still the
   reply);
2. the room's latest turn is a host or guest reply holding `nextPrompt`;
3. the message would go to that participant (the composer's chat target
   is the suggester);
4. the writer has not pressed Escape on it (N9).

So it survives a reload, follows Rewind, comes back if the writer empties
the draft again, and goes once the writer sends anything. The derivation is
a pure function (`utils/workshop/workshopComposerGhost.ts`), with the
placeholder and the hint (N8), so a later pill above the composer (lane E's
images) changes nothing in it.

### N8. How it draws (R3)

As the composer textarea's `placeholder`, in place of the usual one, so a
screen reader reads it as a placeholder. A slim hint beneath, tied to the
textarea by `aria-describedby`: "Tab to use Jill's suggestion · Esc to
dismiss", with the suggester's display name. The hint never holds the
suggestion's text.

### N9. The keys (R4)

- **Tab** in an empty composer with a ghost showing makes the suggestion the
  draft, caret at its end, and nothing else. Anywhere else Tab is
  unchanged: an active `@` option still takes it first, and with a draft or
  no ghost it moves focus as the browser does.
- **Escape** with a ghost showing (and no `@` list open) dismisses it for
  that reply: webview state, by turn id, never persisted; the next Tab
  moves focus. An open `@` list keeps Escape, as today. The ghost's key
  stops there, so one Escape never also closes the find bar.
- **Nothing acts during an IME composition.**
- **Enter** in an empty composer sends nothing, as now: the ghost is never
  sent.

Accepting writes the draft through the composer's own state, never
`seedComposerDraft`: Tab acts only on an empty composer, so the draft
simply becomes the suggestion, and the restore rule (PR #264 P2-1) is not
in play.

### N10. The prompt (R7)

`workshop-personas/next-prompt.md` teaches (and names the runs that can't
carry one: a pressed edit offer's answer and a results delivery's): suggest **only** when there is
a clear next step the writer is likely to want, never as a habit; write it
as the writer would send it, first person, addressed to the persona or the
room; never instructions to yourself, never frame markers; at most one, at
the reply's tail. `nextPromptPromptSync.test.ts` holds its numbers to
`PROMPT_BUDGETS.workshopNextPrompt`, its tag to the codec's, and decodes its
worked example through the extractor.

### N11. Export and recall leave it out

`projectWorkshopTranscriptTurn` omits `nextPrompt`: an explicit omit
decision, with a test, since it is a UI aid and not part of the
conversation. Recall reads that projection, so it never sees it. The
transcript's catch-up and the persona's frames carry nothing of it.

### N12. Logs

The reply's turn id, the side's counts and closed reasons
(`Workshop next prompt: {"kept":1,"dropped":[]}`), never the suggestion's
text. The webview logs nothing of it.

### N13. Amendment 2026-12-09: the setting is an optional instruction set

[ADR 2026-12-09 D9](2026-12-09-workshop-drawings.md#d9-amendment-okey-2026-12-09-next-prompt-is-the-tables-second-entry) (Okey; the D9 epic) amends N3. The behavior is unchanged; its home moves into `WORKSHOP_OPTIONAL_INSTRUCTIONS` as the `nextPrompt` entry:

- **The setting** is `proseMinion.workshop.instructions.nextPrompt`, a boolean, on by default; the old key leaves the manifest with no migration (no released build has it).
- **The prompt section** is the entry's `onPaths`, added by the assembly's walk of the table; the system-message rebuild comes from the table's one read per entry.
- **Off adds one line** (`next-prompt-off.md`): suggestions exist, and the writer can turn them on under Conversation settings → Advanced → Next prompt suggestions. A persona still writes no suggestion while off.
- **Off still drops a stray frame** as `off`, counted, and **still hides the ghost** (N6), both from the table's state.
- **The row** is the Advanced tab's, drawn by the table's row component.
- The ghost, Tab and Escape (N7–N9) are untouched.

### Slices

| # | Slice | Decisions |
|---|---|---|
| 1 | Host: trailer, bounds, turn field, outcomes, prompt section, setting, webview view | N1–N6, N10–N12 |
| 2 | Composer: the ghost, the hint, Tab and Escape; help | N7–N9 |

### Tests each decision owes

- **N1:** kept; empty; over each bound; a second frame; misplaced and
  malformed; a misspelled tag folds; retained history and streaming strip it.
- **N2:** an edit offer's answer and a delivery's answer drop it as
  `wrong-run`; a guest reply and a retry's answer keep it.
- **N3:** the path list holds the section only while on; a rebuild follows
  a change; off drops a frame as `off` and hides the view.
- **N4:** round-trip; refused on a writer turn, empty, past the bounds,
  with an unknown key; the fixture reads.
- **N5:** conservation; each reason's phrases (persona and writer); the
  host line alone and joined.
- **N6:** control characters and frame markers neutralized; clipped; absent
  while off.
- **N7–N9:** the note's completion criteria, case by case: reload, Rewind,
  after a send, with a draft, another chat target; Tab, the `@` list, Tab
  with a draft, Escape, IME, Enter; the placeholder and the hint's
  accessible description.
- **N10:** the sync test.
- **N11:** export and recall projections omit it.
