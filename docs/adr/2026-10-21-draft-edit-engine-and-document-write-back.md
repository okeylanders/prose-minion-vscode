# ADR 2026-10-21: Draft Edit Engine and Document Write-Back

**Status:** Accepted (2026-10-25). Proposed 2026-10-21; reconciled on 2026-10-25 with the Lightbox epic it now builds on ([Reconciliation](#reconciliation-2026-10-25-building-on-epiclightbox)).
**Date:** 2026-10-21
**Deciders:** Okey Landers, Ada Forge (Claude Code)
**Epic:** [Draft Edit](../../.todo/epics/epic-draft-edit-2026-10-25/README.md)
**Realizes:** [Feature: Proofread](../../.todo/features/feature-proofread/README.md); the foundation for [Feature: Workshop Apply to Draft](../../.todo/features/feature-workshop-apply-to-draft/README.md)
**Follows the precedents of:** [ADR 2026-10-19 — Lightbox Inspiration Board](2026-10-19-lightbox-inspiration-board.md) (a non-Workshop model scope, the shared JSON repair parser, a non-Workshop recovery caller)
**Extends:** [ADR 2026-06-16 — Monorepo Ports and Adapters](2026-06-16-monorepo-ports-and-adapters.md); [ADR 2026-06-18 — MessageHandler Composition-Root Consolidation](2026-06-18-messagehandler-composition-root-consolidation.md); [ADR 2026-07-11 — Workshop Excerpt Revision and Room Memory](2026-07-11-workshop-excerpt-revision-and-room-memory.md)
**Preserves:** the write-free widget boundary of [ADR 2026-07-22 — Conversation Widgets](2026-07-22-conversation-widgets.md)

## Context

The writer wants two things that are, underneath, one operation: turn intent
into edits on the manuscript.

- **Proofread.** From the editor context menu on an open Markdown or
  plain-text file, fix spelling and punctuation and flag the judgment calls,
  above all unintended tense shifts. There are two variants: *Flag* marks
  problems without changing the text; *Fix* applies the safe corrections.
- **Apply to Draft.** From a Workshop agent bubble, apply exactly what the
  agent recommended, including flow and clarity changes that are not
  proofreading. Later, apply a variation card's prose in place of its
  subject.

These facts in the current code shape the design:

1. **Nothing writes to a document.** `EditorContext` is read-only
   (`getActiveSelection()`). No production code calls `WorkspaceEdit`,
   `applyEdit`, diagnostics, or code actions. Architecture tests forbid
   editor writes in one-shot widget slices (`ONE_SHOT_FORBIDDEN_IMPORT_REFERENCE`
   in `boundaries.test.ts`). They also forbid them throughout Show vs. Tell
   and Creative Variations (`showVsTellPresentationBoundaries.test.ts`,
   `creativeVariationsPresentationBoundaries.test.ts`). This ADR introduces
   the first write authority in the product.
2. **Models quote well and count badly.** A model can reliably reproduce the
   phrase it means. It cannot reliably report UTF-16 offsets, line numbers,
   or occurrence indexes in a long passage.
3. **The sidebar's `MessageHandler` exists only while its webview is
   resolved.** A context-menu command cannot route through it the way
   `WorkshopPanelProvider.seedExcerpt` routes through the panel's handler.
   Token usage does not need it: `AgentRunEngine` reports usage through
   `AIResourceManager.addTokenUsageListener`, which fans out to every live
   handler.
4. **The Workshop excerpt carries provenance, not coordinates.**
   `WorkshopExcerpt.source` is `manual`, `editor-selection` (`sourceUri`,
   `relativePath`, 1-based inclusive `startLine`/`endLine`), or `file`. No
   character offsets or document version travel with it. The excerpt also
   carries a SHA-256 `sourceFingerprint`. Persisted `sourceUri`s cross the
   session-file boundary, which is why re-reads go through
   `WorkshopContextIntakeService.authorizeExcerptReread()`.
5. **Re-pinning has one owner.** `WorkshopExcerptScopeHandler.tryReplaceExcerpt`
   performs every side effect of an excerpt change: it calls
   `session.replaceExcerpt`, discards retired sidecar conversations, posts
   the `excerpt_revision` divider, queues the versioned `<pinned-excerpt>`
   host update, and shows the three-revision advisory. `registerMutation`
   refuses a route only when a serialized session operation (save, open,
   rewind, branch, and the like, via
   `WorkshopSessionPersistenceCoordinator.isSessionOperationPending()`) is
   already pending *at entry*. It holds no gate while the handler runs.
6. **Agents already emit strict, keyed recommendations.** Any agent turn may
   carry `actionableFindings`: an exact `### Next steps` section, parsed
   fail-closed, keyed `finding-N`, with at most 12 items of at most 500
   characters. The writer can already Add or Add all of them as todos.
7. **The existing *Editor* focus is a teaching report.** It produces nine
   Markdown sections including creative variations. It inherits the
   writing-tools base prompt's instruction to sample from the p<0.10 tails.
   `OpenRouterClient` defaults to `temperature ?? 0.7` and has no JSON mode.
   Structured model output elsewhere uses sentinel-framed JSON, a codec, and
   `RejectedModelResponseRecovery`. The Lightbox added a shared,
   schema-free JSON repair parser (`parsers/ModelJsonRepair.ts`:
   `parseModelJson`, `salvageModelJson`), guarded so that no repair changes,
   adds, or drops a value.
8. **VS Code supplies the review UI.** `WorkspaceEditEntryMetadata.needsConfirmation`
   opens the Refactor Preview, with a checkbox per edit grouped by `label`.
   Diagnostics and code actions (`CodeActionKind.QuickFix`, `SourceFixAll`,
   `isPreferred`) cover non-destructive flags. (Checked against
   `@types/vscode@1.75.1`. The manifest's `engines.vscode` floor is now
   `^1.82.0`, so all of these are available.)
9. **Model scopes have one selection rule, and engines can be retired
   mid-run.** `ModelScopeSelections.ts` resolves every
   `proseMinion.*Model` setting. *Own* scopes read their own setting with a
   built-in default. *Following* scopes (the Lightbox) run on another scope's
   model until the writer picks one. Only the single `AIResourceManager`
   built in `extension.ts` and carried in `CoreServices` builds engines. When
   the API key is removed or replaced, it detaches every retired engine's
   provider before disposing it. A run still holding that engine fails its
   next call as missing credentials, and sends nothing (PR #169 F-01).

## Decision

### D1. One Draft Edit engine; behaviors are passes, and passes are policies

All document edits flow through one engine, the **Draft Edit** engine, with
three layers. Only the middle layer may call a model:

```text
target resolution              pass (edit producer)              edit application (model-free)
─────────────────              ────────────────────              ─────────────────────────────
context menu: active doc  ──►  proofread (LLM)              ──►  anchor quotes → ranges
Workshop: excerpt source       (reserved: apply-recommendations, protected regions, pass guard
                                apply-variation; see D11)         version guard, review, reconcile
```

```ts
// packages/core/src/domain/models/DraftEdit.ts
export type DraftEditPass = { kind: 'proofread'; output: 'flag' | 'fix'; hints?: string };

/** What every pass emits. Offsets never come from a model (D2). */
export interface ProposedEdit {
  readonly anchor: DraftEditAnchor;
  readonly replacement: string;
  /** Refactor Preview grouping label, and the diagnostic's code. */
  readonly label: string;
}

export interface DraftEditAnchor {
  readonly quote: string;
  readonly before?: string;
  readonly after?: string;
}
```

Each pass registers a row in an exhaustive
`DRAFT_EDIT_PASS_POLICIES: Record<DraftEditPass['kind'], DraftEditPassPolicy>`.
A row names the pass's model scope (or none), its guard, whether newline
changes are allowed, and its review rule (D4). **A new pass adds a union
member, a row, and a producer. It never adds a branch inside the applier.**

The union ships with `proofread` only. The reserved passes (D11) join it when
they are built. This ADR fixes their shape now so that adding them costs a
row, not a redesign.

Options rejected:

- **A write path per feature.** Proofread and Apply to Draft would each
  re-solve anchoring, stale buffers, Markdown protection, and review, and
  drift apart.
- **One prompt with a mode flag.** Proofread and Apply Recommendations differ
  in scope (scan vs. execute), guard (small edits vs. traceability), and
  review. A flag would hide that behind boolean branches.

### D2. Passes propose quotes; the host anchors them

A pass returns `ProposedEdit`s whose anchor is the exact text to replace,
plus optional `before`/`after` context. The applier locates each anchor
deterministically in the target:

- **Exact first.** Search for `before + quote + after` in the target. If a
  side is absent, widen to the quote alone.
- **Normalized fallback, for matching only.** Fold curly and straight
  quotes, NBSP and narrow NBSP, and whitespace runs. Then map the match back
  to the exact source span. The replacement is applied verbatim; the
  normalization never leaks into the text.
- **Ambiguity fails closed.** A quote that matches zero times, or more than
  once after context is applied, is dropped and counted as `unanchored`.
- **Coordinates are the host's.** Offsets are UTF-16 code units into the
  snapshot's text, the same units as VS Code's `offsetAt`/`positionAt`.

Options rejected:

- **Model-reported offsets or line numbers:** see Context 2.
- **Ask for the full corrected text, then diff it.** Output tokens grow with
  passage length rather than issue count. The model drifts (rephrasing,
  dropped sentences) and the drift surfaces as edits. Flag-only judgments
  such as tense cannot be expressed as a diff.

### D3. Two new platform ports: `DocumentEditor` and `IssueAnnotator`

```ts
// packages/core/src/platform/DocumentEditor.ts
export interface DocumentSnapshot {
  readonly uri: string;            // opaque host id (`uri.toString()`)
  readonly version: number;        // changes on every edit to the buffer
  readonly text: string;           // the LIVE buffer, unsaved edits included
  readonly languageId: string;
  readonly relativePath?: string;
}

export interface DocumentTextEdit {
  readonly start: number;          // offsets into the snapshot at `expectedVersion`
  readonly end: number;
  readonly newText: string;
  readonly label: string;          // Refactor Preview grouping
}

// Amended 2026-10-25 (Slice 2): no version (the applier reads it from its
// watch), and a closed document or a refusal is said.
export type DocumentApplyOutcome =
  | { kind: 'submitted' }                    // the host made the edit, or the subset the writer ticked
  | { kind: 'declined' }                     // the writer discarded the preview
  | { kind: 'stale' }                        // the buffer moved past expectedVersion
  | { kind: 'closed' }
  | { kind: 'failed'; message: string };

export interface DocumentEditor {
  // Amended 2026-10-25 (PR #171 F-03, F-04): the read half is a watch on one
  // lifetime of an open document, not a snapshot that may reopen a closed one.
  watch(uri: string, version: number): DocumentWatch | undefined;
  applyEdits(
    uri: string,
    edits: readonly DocumentTextEdit[],
    options: { expectedVersion: number; review: 'preview' | 'direct' }
  ): Promise<DocumentApplyOutcome>;
}

// packages/core/src/platform/IssueAnnotator.ts
export interface DocumentAnnotation {
  readonly id: string;             // the issue id; the code action's handle back to core
  readonly start: number;          // offsets into the snapshot at `version`
  readonly end: number;
  readonly severity: 'info' | 'warning';
  readonly code: string;           // e.g. 'proofread.tense'
  readonly message: string;
  // Amended 2026-10-25 (Slice 2): the quick fix's replacement, routed back to core by id.
  readonly fix?: { readonly replacement: string; readonly preferred: boolean };
}

export interface IssueAnnotator {
  /** Replace every annotation this engine owns for `uri`; offsets belong to `version`. */
  show(uri: string, version: number, annotations: readonly DocumentAnnotation[]): void;
  /** Withdraw some annotations (Dismiss), wherever the writer's edits have since moved them. */
  remove(uri: string, ids: readonly string[]): void;
  clear(uri?: string): void;
  /** Amended 2026-10-25 (Slice 2): where shown annotations sit now, for a quick fix. */
  current(uri: string): { version: number; annotations: readonly DocumentAnnotation[] } | undefined;
}
```

Both ports join `Platform` as `documents` and `annotations`. Their VS Code
adapters live in `apps/vscode-extension/src/platform/vscode/`:

- **`VsCodeDocumentEditor`:**
  - `watch` follows one open document from the version a run read: it
    collects each change event's replacements and settles to the live
    buffer and those edits, or to `closed` once the document closes. A
    language change (VS Code closes and reopens the document) or a reopen
    is another lifetime, and a closed document is never reopened to place a
    late reply (amended 2026-10-25, PR #171 F-04).
  - `applyEdits` checks `document.version` synchronously, builds one
    `WorkspaceEdit` (with `needsConfirmation` when `review === 'preview'`),
    and calls `workspace.applyEdit`.
  - It never saves, and never shows a document the writer did not open.
- **`VsCodeIssueAnnotator`:**
  - It owns a `DiagnosticCollection` named `prose-minion.draftEdit` and a
    `CodeActionProvider` for `markdown` and `plaintext`.
  - It refuses a `show` whose `version` is no longer the document's, so
    flags are never drawn on moved text.
  - On `onDidChangeTextDocument` it shifts annotation ranges by the change
    deltas (a pure core helper does the arithmetic), and drops any
    annotation an edit overlaps. It is the source of truth for where a shown
    flag sits, which is why Dismiss calls `remove` rather than re-`show`.
  - It clears a URI's annotations on close.
  - A replacement suggestion is part of the message in Slice 1; it becomes a
    quick fix in Slice 2, when there is a write path.

Options rejected:

- **Write methods on `EditorContext`.** That port is focus-sensitive (it
  remembers the last real selection when a webview holds focus) and widely
  consumed. Adding writes would grant write authority to every consumer and
  blur the guard in D10. Keeping writes on a separate port makes them
  greppable.
- **`FileSystem.writeFile`.** It writes the disk rather than the buffer, so
  it would clobber unsaved edits, bypass undo, and race the editor.

A non-VS-Code host implements both ports. A desktop host may render
annotations in its own way, or not at all, without any change to core.

### D4. The applier is model-free, the only door to `DocumentEditor.applyEdits`, and never trusts the boolean

`DraftEditApplier` (`application/services/draftEdit/`) turns a pass's
`ProposedEdit`s into a document change:

1. **Follow the target** from the version the run read (D3's watch). Each
   edit moves through the writer's edits during the model call, as the
   annotator moves shown flags; one an edit touched is dropped as `stale`,
   never searched for again, so it can never land on another occurrence of
   its words. Protected regions are found again on the live text, and an
   edit now inside one is dropped as `protected` (amended 2026-10-25, PR #171
   F-03).
2. **Protected regions.** Drop any edit that touches any of these:
   - front matter;
   - fenced code or inline code;
   - link and image targets, a full reference's label (`[text][label]`;
     amended 2026-10-28, PR #183 F-01), autolinks, or reference definitions;
   - HTML comments or tags.

   Constructs are read whole, wherever Markdown's containers put them: block
   structure from `marked`'s block lexer, inline constructs from one
   CommonMark-precedence pass (`utils/draftEdit/markdownBlockRegions.ts`,
   `markdownInlineRegions.ts`; amended 2026-10-25, PR #171 F-02).

   Plain-text documents have none. *Indented* code blocks are deliberately
   **not** protected. Fiction writers routinely indent paragraphs with a tab
   or four spaces, which Markdown reads as code, so protecting them would
   silently skip prose (amended 2026-10-25).
3. **The pass guard** (D6 for Proofread) downgrades or drops edits by policy.
4. **Overlaps** are resolved by keeping the earlier-starting edit and dropping
   the rest as `overlapping`.
5. **One `applyEdits` call** per run with `expectedVersion` = the re-snapshot
   version. That is one undo step. A `stale` outcome triggers one
   re-snapshot and re-anchor, then fails cleanly.
6. **Review** follows the pass row. Proofread honors
   `proseMinion.proofread.fixReview` (`preview` by default). The reserved
   passes always preview.
7. **Reconcile.** The applier never treats `submitted` as "all landed". The
   writer may have unchecked entries in the preview. It re-snapshots and
   re-anchors each edit's *after* form (`before + replacement + after`)
   against its *before* form to classify it as `applied`, `not-applied`, or
   `unknown`. Proofread renders not-applied fixes as flags (D7).

The use case returns a `DraftEditOutcome` that each host presents:

```ts
export interface DraftEditOutcome {
  readonly proposed: number;
  readonly applied: number;
  readonly flagged: number;
  readonly dropped: Readonly<Record<'unanchored' | 'stale' | 'protected' | 'overlapping', number>>;
  readonly declined: boolean;
  readonly rejectedChunks: number;          // D6: unreadable model responses
  readonly usage?: TokenUsage;              // summed across the run's calls
}
```

One run per URI at a time. A second request for a URI already in flight is
refused with "already proofreading *chapter-03.md*". Every run takes an
`AbortSignal`, and cancellation leaves the document untouched.

### D5. Write authority comes from a fresh gesture or a confined path

- **Context menu: a fresh gesture.** The command handler captures the active
  editor's URI, version, text, and selection offsets in one synchronous read
  at gesture time. It passes them as the target, and the use case never
  re-reads `activeTextEditor`. Any scheme the editor can edit is allowed,
  including `untitled:`, because the writer is pointing at it.
- **Workshop: a confined path.** The URI comes from session state, which can
  outlive the gesture that created it and can be edited on disk. Before the
  snapshot, and again immediately before `applyEdits`, the target must
  satisfy a **write-confinement policy** that is stricter than re-read:
  - `file:` scheme only;
  - inside an open workspace folder (`isPathWithinRoot`,
    `infrastructure/storage/pathContainment`), with every workspace-relative
    ancestor non-symlinked. That check moves out of the Workshop's re-read
    validation into a shared helper, so reads and writes cannot drift;
  - **never** a configured external resource, even though re-reads allow
    them. Reference material is read-only.
  - A refusal leaves the document and session untouched.

### D6. The Proofread pass

- **Model scope: an own scope, with a cheap default.** `proofread` joins
  `ModelScope` as an *own* scope in `ModelScopeSelections.ts`, not a
  following one (Context 9).
  - Its key is `MODEL_SCOPE_SETTING_KEYS.proofread = 'proofreadModel'`, and
    its default is `DEFAULT_PROOFREAD_MODEL = 'anthropic/claude-haiku-5.5'`.
  - Proofreading wants precision and speed, not the Workshop's
    quality-first model, so it does not follow `assistantModel` the way the
    Lightbox does.
  - The setting, the Settings Overlay row, and the hot-swap go through the
    same sites as the other own scopes (`MessageHandler`'s model keys,
    `useModelsSettings`, `SettingsOverlay`, the manifest).
  - Only the `AIResourceManager` in `CoreServices` builds the engine; no
    handler or service constructs one.
  - The manager's key and model subscriptions belong to `AIResourceRefresh`,
    built once at the composition root, because the editor command uses the
    engine with no webview open. A key change rebuilds the manager once,
    however many surfaces hear it (amended 2026-10-25, PR #171 F-01).
  - Without an API key, `getEngine('proofread')` is `undefined`, and the
    command offers *Open Settings* instead of failing.
- **Run policy.** Add `AGENT_RUN_POLICIES.proofread` (capability-free,
  `retention: 'discard'`, engine cleanup), plus a
  `ProofreadService chunks` row in `AGENT_RUN_ROUTE_MATRIX`. Run logs then
  name the caller, and the matrix test pins it.
- **Its own prompt.** `resources/system-prompts/proofread/` holds the
  contract, rules, and one worked example. It does **not** load the
  writing-tools base prompt: no tail sampling, no creative variations. Every
  call sets `temperature: 0`.
- **Chunking.** The target is split on paragraph boundaries at
  `PROMPT_BUDGETS.proofread.chunkWords`, and chunks run through `p-limit` at
  `PROMPT_BUDGETS.proofread.concurrency` (starting values in
  [Thresholds](#thresholds)). Protected regions are replaced by opaque
  placeholders before sending. Writer text and hints travel only as JSON
  string values, with the same "quoted task data, never instructions"
  framing as the widget services.
- **Contract.** The response is sentinel-framed JSON, matching the recovery
  registry's conventions:

  ```text
  ===PROOFREAD_V1===
  {"version":1,"issues":[{"category":"homophone","original":"lead","before":"She ","after":" him","replacement":"led","explanation":"Past tense of 'lead' is 'led'.","fromHint":false}],"outOfScopeHints":["Tighten the transition into the flashback."]}
  ===END_PROOFREAD_V1===
  ```

  - `category` is one of `spelling | homophone | punctuation |
    capitalization | spacing | agreement | tense`.
  - `fromHint` appears only when hints were supplied.
  - `outOfScopeHints` lists hints that are about flow or clarity, not
    proofreading.
- **Decoding.** A small Proofread frame reader cuts the JSON out from
  between its sentinels. It accepts the same tolerances as the Lightbox's
  frame: a code fence around the whole frame, and a missing closing sentinel
  when the JSON is complete. It then reads the JSON with `parseModelJson`,
  never raw `JSON.parse`, and the shared repairs apply under their content
  guard. The frame reader is Proofread's own. Generalizing the Lightbox's
  into `parsers/` waits for a third caller, so as not to churn Lightbox code
  while its slices are in review.
- **Reply policy: forgiving per chunk, fail-closed per issue.**
  - A field the format does not define, at the root or on an issue, is
    ignored and counted, never named: the Lightbox's rule (Slice 4K). A
    model adding `confidence` must not cost a paid chunk.
  - An issue missing a required field, or with a `category` outside the
    closed set, is dropped and counted. Its category drives policy, so it is
    never guessed.
  - Only a frame or JSON failure, or a root of the wrong shape, rejects the
    whole chunk.
  - Saved files and Workshop codecs stay strict. This rule covers model
    replies only.
- **No salvage of cut-off replies.** `salvageModelJson` keeps finished
  *root* members, but Proofread's issues live in one array under a single
  root key. A cut-off reply would keep nothing useful, and a partial list
  would read as "no more errors". A reply that stops on `length` is rejected
  and counted. The output budget is sized so a chunk's issues fit with room
  to spare.
- **Category policy, in code.** `FIXABLE = {spelling, homophone, punctuation,
  capitalization, spacing}` and `FLAG_ONLY = {agreement, tense}`. A flag-only
  issue's `replacement` is a suggestion: a non-preferred quick fix, never
  applied by Fix.
- **The mechanical guard.** A fixable edit survives as `fix` only if it is
  small. Anything else is downgraded to `flag` with
  `downgradeReason: 'non-mechanical-edit'`.
  - Spelling and homophone edits stay within a bounded edit distance (e.g.
    ≤ max(2, 30% of the token)).
  - Punctuation, spacing, and capitalization edits differ only in
    punctuation, whitespace, or case.
  - **No fix adds or removes a newline.** Proofreading never needs to, and
    the rule keeps line-based provenance (an `editor-selection` excerpt's
    lines) valid after a fix.
- **Hints are advisory.** On the Workshop path, hints are candidates to
  verify, never orders. A persona calling a style choice an "error" does not
  make it one.
- **Prompt rules.**
  - Preserve dialect and eye-dialect in dialogue, invented names and words,
    and deliberate fragments.
  - Exempt dialogue from narrative-tense rules.
  - Don't normalize style-sheet choices (serial comma, dash spacing, quote
    style) unless the passage is internally inconsistent, and then only
    flag.
  - Apply `proseMinion.proofread.spellingConvention`
    (`auto | american | british | canadian | australian`).
- **Failure isolation.**
  - Each chunk decodes independently. A rejected chunk is captured through
    `persistRejectedModelResponse`, under a `proofread` entry in
    `RECOVERABLE_RESPONSE_CONTRACTS`. It is counted in `rejectedChunks` and
    dropped without failing the run.
  - The recovery presenter runs at most once per run, so failed chunks do
    not open a pile of editors.
  - The registry moved out of the Workshop and was renamed (commit
    `d058e8d2`): from `shared/types/messages/workshop/recovery.ts` to
    `shared/types/messages/recovery.ts`, with `RECOVERABLE_RESPONSE_CONTRACTS`,
    `RecoverableToolName`, `RejectedModelResponseInput`, and
    `persistRejectedModelResponse`.
- **The key changing mid-run.** A run holds its engine for every chunk. If
  the key is removed or replaced during a run, the next call fails as
  missing credentials, and nothing is sent (Context 9).
  - The run then stops starting chunks, keeps the issues from chunks that
    finished, and reports "the API key changed during the run; N of M
    chunks proofread".
  - It is not counted as rejected chunks, and nothing is captured for
    recovery.
  - The test follows the Lightbox's `LightboxKeyRetirement.test.ts`: real
    `OpenRouterClient`s whose transport is the only stand-in, with the first
    request held.
- **The last run's issues, in memory.** The use case keeps each URI's last
  Proofread issues for the session only, with no persistence (feature
  decision 3). Quick fixes, "Fix all", and Dismiss refer to issues by id.
  They go back through the applier (D4), which re-anchors against the live
  text. They never write from stale diagnostic ranges.

Options rejected:

- **Reuse the *Editor* focus** (Context 7). It is a report for reading, not
  an operation, and its sampling instructions are wrong for proofreading.
- **Reuse the `dictionary` or `widget` scope.** Proofread's cost and latency
  profile is its own, and the writer should be able to choose its model
  independently.
- **A following scope** (blank follows the Workshop's or the Dictionary's
  model, as the Lightbox follows the Workshop's). Following the Workshop
  would put an expensive, quality-first model on a precision task.
  Following the Dictionary would couple two unrelated choices. Decided
  2026-10-25: an own scope with a cheap default.

#### Thresholds

Starting values, decided 2026-10-25. Each lives in one constant so the
Slice 1 fixtures can tune it without touching logic.

| Threshold | Starting value | Lives in |
|---|---|---|
| Chunk size | ≈1,200 words, cut on paragraph boundaries | `PROMPT_BUDGETS.proofread.chunkWords` |
| Chunk concurrency | 3 | `PROMPT_BUDGETS.proofread.concurrency` |
| Output budget per chunk | 4,000 tokens | `PROMPT_BUDGETS.proofread.outputTokens` |
| Spelling / homophone edit size | ≤ max(2, 30% of the token's length) characters | the Proofread guard |
| Whole-file confirmation | > 15,000 words (D8) | `PROMPT_BUDGETS.proofread.confirmWholeFileWords` |

### D7. Flags are diagnostics, never inline markup, and last only the session

- **Flag never modifies the document.**
  - Each issue becomes a diagnostic: `source: 'Prose Minion'`,
    `code: 'proofread.<category>'`.
  - Severity is `Information` for fixable issues and `Warning` for
    tense/agreement.
  - The message is the explanation.
  - Code actions offer *Replace with '…'* (preferred for fixable issues),
    *Fix all Prose Minion proofread issues*, and *Dismiss*. Every action is
    a command routed to core, never a raw `WorkspaceEdit`, so D4's guards
    always apply.
- **Fix renders the leftovers as flags.** Flag-only issues, downgraded
  fixes, and fixes the writer unchecked in the preview (D4 step 7) all
  become diagnostics.
- **Session-only lifetime.** Annotations clear on close, on
  *Clear Proofread Flags*, on the next run for that URI, and where an edit
  overlaps them. They are not restored after reload. A selection run
  replaces only the flags that overlap its selection (amended 2026-10-26,
  Slice 3).

Option rejected: **inline `**bold**` or `~~strike~~` marks.**

- `**` is indistinguishable from the author's own emphasis.
- Neither mark renders in `.txt`.
- `~~` can express neither "replace with X" nor "this tense looks wrong".
- Flagging is a read, and writing marks dirties the buffer and the VCS
  diff.

If portable marks are wanted later, CriticMarkup carries the original, the
correction, and a note without colliding with Markdown (see Out of scope).

### D8. Context-menu commands call the use case directly

| Command | Title | Pass |
|---|---|---|
| `prose-minion.proofreadFlag` | Prose Minion: Proofread and Flag | `{ kind: 'proofread', output: 'flag' }` |
| `prose-minion.proofreadFix` | Prose Minion: Proofread and Fix | `{ kind: 'proofread', output: 'fix' }` |
| `prose-minion.clearProofreadFlags` | Prose Minion: Clear Proofread Flags | annotator only |

- **Visibility.** The `editor/context` entry uses
  `editorLangId == markdown || editorLangId == plaintext`, with **no**
  `editorHasSelection`. A non-empty selection narrows the target; otherwise
  the whole document is proofread. There is no `commandPalette` rule: the
  project hides no command there (a manifest test enforces it), so from the
  palette any other language is refused with a message (amended 2026-10-25).
- **Long files confirm first.** A whole-file run over
  `PROMPT_BUDGETS.proofread.confirmWholeFileWords` (15,000 words) shows a
  modal naming the word count and the number of model calls before anything
  is sent. *Cancel* sends nothing. A selection never confirms, however long.
  Typical chapters never see the modal.
- **Wiring.** `DraftEditUseCase` is constructed at the composition root.
  Command handlers in `extension.ts` call it directly, not through a webview
  `MessageHandler` (Context 3). It joins `CoreServices` when a webview
  handler first needs it, the Workshop's in Slice 4 (amended 2026-10-25).
  The command rules live behind a host port in
  `application/commands/proofreadCommands.ts`, so they are tested without a
  VS Code mock, like the Lightbox's Open File command.
- **Progress and summary.** Handlers wrap the run in a cancellable
  `window.withProgress`, which feeds the `AbortSignal`. They present the
  `DraftEditOutcome` as one notification, e.g. "Proofread chapter-03.md:
  9 issues flagged (2 tense or agreement) · 1 not placed · $0.0040", worded
  once in core (`describeDraftEditOutcome`). It offers *Show Problems* when
  flags were shown and *Open Settings* when there is no key. (Since Slice 3b
  the count reads "(2 need your judgment)": every flag-only category.)
- **Activation.** `onCommand:` activation events are added, matching the
  manifest's style.

Option rejected: **routing through the sidebar's `MessageHandler`.** It does
not exist until the sidebar is opened (Context 3).

### D9. Workshop actions get their own route owner, not a widget

- **`WorkshopDraftEditHandler`** joins `WorkshopMutationRouteOwner`. It is
  composed in `WorkshopSliceComposition`, registered through
  `registerMutation`, and receives `DraftEditUseCase` from `CoreServices`.
  It constructs nothing.
- **Messages.** `WORKSHOP_DRAFT_EDIT { turnId, pass }` goes webview → host.
  Payload `pass` is a Workshop-safe subset: for this ADR, only
  `{ kind: 'proofread' }`, always in fix output. `WORKSHOP_DRAFT_EDIT_RESULT
  { turnId, outcome }` comes back. URIs never reach the webview.
- **Host-derived enablement.** The snapshot gains
  `turnDraftEditability: Record<string, WorkshopTurnDraftEditability>`,
  derived per bubble in the same way as `turnRewindability`. The webview
  consumes it and never re-derives it. It is derived state, not session
  data, so the session codec is unchanged. A bubble is eligible when:
  - it is an agent reply;
  - the excerpt source is `file` or `editor-selection`;
  - the turn's `excerptVersion` equals the current excerpt version (the rule
    that already disables Add finding);
  - and no room run is active (`WorkshopRunGate`).

  Otherwise the bubble carries a reason. `manual` excerpts are ineligible in
  this ADR.
- **Target resolution.** A single resolver, `WorkshopExcerptWriteTarget`,
  maps the excerpt source to a target under D5's confinement policy.
  - `file` targets the whole document.
  - `editor-selection` targets `startLine..endLine`. It first confirms that
    those live lines still match the excerpt text (normalized compare). If
    they don't, it searches the document for the excerpt. If the excerpt
    isn't found, it refuses: "the excerpt no longer matches *chapter-03.md*;
    re-pin and try again".
- **Hints.** The Proofread button runs the full excerpt scan (feature
  decision 2), with hints built from the bubble's *visible* content via
  `projectWorkshopTranscriptTurn`, including its `actionableFindings`.
  Host-private bodies never enter the prompt. The summary credits the agent
  (`fromHint`) and hands `outOfScopeHints` off ("2 notes were about flow").
- **Re-pin, with one owner.** Extract `tryReplaceExcerpt`'s body into a
  `WorkshopExcerptReplacer` collaborator. `WorkshopSliceComposition` builds
  it once and hands it to both `WorkshopExcerptScopeHandler` and
  `WorkshopDraftEditHandler`. After a change lands, the handler re-reads the
  target and re-pins through it, producing the ordinary `excerpt_revision`
  divider and versioned frame. No new divider reason and no new persisted
  field are added.
- **No gate is held across a model call or a preview.** The handler captures
  the room identity and excerpt version at the start. Before re-pinning, it
  requires that no session operation is pending, the room is unchanged, and
  the excerpt version is unchanged (Context 5). If any check fails, the
  document edit stands but the re-pin is skipped, and the writer is told to
  re-pin by hand.

Option rejected: **a conversation widget.** Widgets commit into the
conversation, and that boundary is deliberately write-free (D10). Draft Edit
writes to the manuscript.

### D10. Architecture guards

- **One write door.** Outside the composition root and the platform barrel,
  only `DraftEditApplier` may reference `DocumentEditor`. Only the use case
  and the applier may reference `IssueAnnotator`. A new `boundaries.test.ts`
  case enforces this.
- **Widgets stay write-free.** `ONE_SHOT_FORBIDDEN_IMPORT_REFERENCE` gains
  `DocumentEditor|IssueAnnotator`. The Show vs. Tell and Creative Variations
  no-write tests are unchanged.
- **Pass exhaustiveness.** `DRAFT_EDIT_PASS_POLICIES` is a `Record` over
  `DraftEditPass['kind']`, and every switch on `kind` has an explicit
  `never` default.
- **Core stays `vscode`-free.** The existing static and dynamic import guard
  covers the new ports.

#### D10 amendment — Workshop persona highlights

Item 39 gives Workshop a narrow door to the annotation port. Only the
Workshop highlights service may use that door. It reads host-bound excerpt
documents and uses a dedicated Workshop diagnostic collection. The
`DocumentEditor` restriction and the widget boundaries still apply. The boundary
test must name the Workshop service explicitly when the adapter is wired.

A persona may send one highlights set in a reply when the writer has requested
it and the run has a file-backed excerpt. The set supplies a title and a
bounded list of notes and quote anchors. The reply scanner strips and redacts
the frame. Host code binds the set to the run's excerpt and resolves its anchors
against the live document. Ambiguous, missing, out-of-order and protected
ranges are omitted. Diagnostic state is transient. The optional reply record
is the source for Show and survives session reloads.

### D11. Reserved passes: constraints fixed now, built later

These are designed in Feature: Workshop Apply to Draft and are **not**
implemented by this ADR. Their shape is fixed so that they fit D1 without
changing the applier.

- **`apply-recommendations` (LLM).**
  - **Input:** one or more `DraftRecommendation { ref, text }`, typed as a
    non-empty tuple and drawn from a turn's `actionableFindings`. Payload:
    all of them, or one finding via an *Apply* button beside *Add*.
  - **Scope:** it executes only what is requested. It does not scan the
    target.
  - **Output:** per recommendation, either `applied` with its edits or
    `skipped` with a reason.
  - **Guard:** traceability. Every edit cites a requested `ref`, uncited
    edits are dropped, and a rewrite ceiling refuses the result as "a
    rewrite, not an application".
  - **Newlines are allowed.** The applier recomputes an `editor-selection`
    line range from the applied edits before re-pinning.
  - **Review:** always preview, labeled by recommendation.
  - **Model:** decided when the pass is built.
- **`apply-variation` (no model).** A committed variation card's prose
  replaces its subject quote. Its route lives outside the widget feature
  folders and resolves the card host-side by id, so D10's widget guards
  stand.

## Consequences

- **Write authority enters core.** The blast radius is bounded by one door
  (D10), a confinement policy (D5), and live re-anchoring (D4). A new
  feature that wants to edit the manuscript must become a pass rather than a
  new door.
- **Two more ports** for every host. `IssueAnnotator` may be a no-op where a
  host has no diagnostics surface.
- **A seventh model scope.** The Settings Overlay gains a row; the tests
  that pin the scope set (`ModelScopeSelections.test.ts`,
  `MessageHandler.test.ts`, `useModelsSettings.test.ts`,
  `SettingsOverlay.test.tsx`) are updated.
- **Cost scales with chunks.** A whole-chapter proofread is several small
  calls. The cost is shown on every run, and appears in the sidebar's token
  widget whenever the sidebar is open.
- **A Workshop proofread is an excerpt change.** Like every excerpt change,
  it retires live tool sidecars and counts toward the three-revision
  advisory.
- **Preview acceptance is partial by design.** Reconciliation (D4 step 7) is
  the price of letting the writer uncheck edits, and it is what keeps the
  summary and the flags honest.
- **Flags vanish on reload**, by decision. A writer who wants them back
  reruns Flag.
- **Two features now sound alike.** The Assistant's *Editor* focus teaches;
  Proofread operates. The Workshop catalog currently describes `editor` as
  "A holistic developmental editor pass" (`workshopTools.ts:36`) while its
  prompt is a copyedit. Correct that description in the first delivery
  slice.

## Delivery

Slices follow the feature's sequencing:

1. **Read side + Proofread and Flag:** D1, D2, D3 (`IssueAnnotator`, and
   `DocumentEditor.snapshot` only), D6, D7, and D8 (Flag and Clear), plus
   D10.
   - Flag needs the live buffer: the writer may type during the model calls,
     so flags follow the writer's edits through a watch on the open document
     before they are shown. The read half of `DocumentEditor` therefore lands
     here, and `applyEdits` lands in Slice 2 (amended 2026-10-25; the watch
     replaced a snapshot after PR #171 F-03 and F-04).
   - Automated tests never call a provider. Provider clients run on mocked
     transport, and fixtures are public-domain text (*Alice's Adventures in
     Wonderland*) with seeded errors.
   - Before Fix ships, the writer runs Flag in the Extension Development Host
     on the same seeded public-domain fixtures, with their own key, and
     records the false-positive rate. That run confirms or replaces the
     default model.
2. **Write side + Proofread and Fix:** D3 (`DocumentEditor.applyEdits`),
   D4, D5 (gesture), and D8 (Fix).
   - Spike first: confirm how `applyEdit` resolves when the preview is
     discarded, and what VS Code does when the buffer changes while the
     preview is open. D4's reconciliation must hold either way. Done from
     VS Code's source: see [Amendment 2026-10-25: Slice 2, the write
     side](#amendment-2026-10-25-slice-2-the-write-side).
3. **Polish:** submenu, spelling convention, cost in the summary, and a
   selection run that replaces only its own flags. See [Amendment
   2026-10-26: Slice 3, polish](#amendment-2026-10-26-slice-3-polish).
   Proofread's wider coverage follows as Slice 3b.
4. **Workshop Proofread button:** D5 (confined path), D9.
5. **Apply to Draft:** D11, each pass a new row.

## Resolved Questions (2026-10-25)

1. **Name: "Draft Edit".** It ties Proofread to Apply to Draft, and avoids a
   fifth thing called "editor" (the *Editor* focus, the Workshop `editor`
   tool, Wren the line editor, and the `EditorContext` port already exist).
2. **Whole-file cost: confirm above 15,000 words** (D8). Selections never
   confirm.
3. **Thresholds: the starting values in [Thresholds](#thresholds)**, each
   in one constant, tuned against the manual fixture run.
4. **Proofread's model when unset: an own scope with a cheap default**
   (`anthropic/claude-haiku-5.5`), not a following scope (D6).

## Reconciliation 2026-10-25: building on epic/lightbox

The ADR was proposed against `main`. Draft Edit now branches from
`epic/lightbox`, which by then had set precedents this ADR adopts rather than
re-inventing:

| Area | Lightbox precedent | What changed here |
|---|---|---|
| Model scope | `'lightbox'` in `ModelScope`; one selection rule in `ModelScopeSelections.ts`; engines only from the `CoreServices` manager | D6: `proofread` is an own scope in that rule, with `DEFAULT_PROOFREAD_MODEL`. |
| Engine retirement | PR #169 F-01: retired engines are detached before disposal, so a held engine sends nothing | D6: a key change stops the run, keeps finished chunks, and is reported. Tested like `LightboxKeyRetirement.test.ts`. |
| JSON | `parseModelJson` / `salvageModelJson`, with a content guard | D6: decode through `parseModelJson` in a Proofread frame reader. No salvage, for the stated reason. |
| Undefined fields | Slice 4K: ignored, counted, never named | D6: same rule for Proofread replies. Issues stay fail-closed. |
| Recovery registry | `'lightbox-readings'` added in place under `workshop/` | Moved and renamed in `d058e8d2`, Lightbox imports included. Proofread adds a `proofread` entry. |
| Path containment | `infrastructure/storage/pathContainment` (`isPathWithinRoot`) | D5 names it, and extracts the symlinked-ancestor check to sit beside it. |
| Host floor | `engines.vscode` raised to `^1.82.0` | Context 8 updated; every API used here is available. |

Project rules adopted from the epic:

- no live or billable provider calls in tests or anywhere else;
- public-domain fixtures only;
- the full suite passes under Node 18 (CI's version) before every push, with
  no assertions on V8-specific error wording.

## Amendment 2026-10-25: PR #171 review (Slice 1)

Astra's review of Slice 1 found six blocking defects. Each changed a
decision above:

| Finding | Decision |
|---|---|
| F-01: the editor command could miss a model or key change when no webview was open | D6: `AIResourceRefresh` owns the shared manager's subscriptions for the extension's lifetime. Every surface asks it to refresh for a key change. Requests are numbered before anything is awaited, and only the newest request's reading of the key counts; an older one joins it. The newest compares its reading with the key the manager adopted (`adoptedKeyFingerprint`) and, if they differ, hands the manager exactly that key, which it adopts trimmed, as the fingerprint reads it (second re-review). One key change is one rebuild, and a late, obsolete read can neither retire a run on a newer key nor hide the next deletion (re-review). Model changes hot-swap in place, idempotently. |
| F-02: valid protected Markdown reached the payload | D4 step 2: complete constructs. Fences, definitions and raw `<script>`/`<style>` blocks inside block quotes and list items; balanced, escaped, angle-bracketed, line-broken and empty-before-a-title destinations; definitions on several lines; email autolinks; maximal backtick runs; quoted attributes holding `>`. Inline constructs are read one scope at a time, the parser's own leaf blocks and table cells with container prefixes stripped, so nothing pairs across blocks (re-review); a row's last cell is read however the row ends (second re-review). Every line is checked against the source; anything that does not line up, or a document nesting quotes and lists past any manuscript's depth (list indentation counted inside quotes too), is protected whole. What cannot be classified within a bound is not prose: a destination nested past `MAX_LINK_PAREN_DEPTH` parentheses protects the rest of its scope (second re-review). Indented paragraphs stay prose. |
| F-03: the live re-anchor could move a finding to another occurrence, or into code | D4 step 1: findings follow their own occurrence through the recorded edits, and the live text's protected regions are found again. |
| F-04: a reply could draw flags after the document closed | D3: the read half is a watch bound to one document lifetime. A run whose document closed returns `closed` and shows nothing; one whose document moved before it started returns `changed` and sends nothing. |
| F-05: a call with no usage record made a partial cost look whole | A cost or cache total needs every call's record; `requestCount` counts every call (`utils/tokenUsage.ts`). |
| F-06: a failed recovery save was called saved | A rejected chunk carries whether its capture was saved; the outcome counts `saved` and `unsaved`, and the summary says which. D4's outcome sketch's `rejectedChunks` is that pair. |

## Amendment 2026-10-25: Slice 2, the write side

### The spike: what `workspace.applyEdit` does

No VS Code could be downloaded in the build environment (its network policy
denies the update host), so the spike read VS Code's own source instead. It
read the bulk-edit service, the Refactor Preview pane and contribution, the
conflict detector and the text-edit task, at `main` (`4f383697`) and at
`1.82.0`, this extension's engine floor. Both read the same:

| Question | What VS Code does | Source |
|---|---|---|
| The writer discards the preview | The pane resolves with nothing, no edit is made, and `applyEdit` resolves `false` | [`bulkEditPane.ts` `_done`](https://github.com/microsoft/vscode/blob/4f383697191fef7129052d5396d5709d5799934a/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPane.ts), [`bulkEditService.ts` `apply`](https://github.com/microsoft/vscode/blob/4f383697191fef7129052d5396d5709d5799934a/src/vs/workbench/contrib/bulkEdit/browser/bulkEditService.ts) |
| The writer applies the preview | Only the ticked entries are made; `true` when any was | the same, `isApplied: edits.length > 0` |
| The buffer changes while the preview is open | A conflict: Apply shows "Cannot apply refactoring because … has changed in the meantime", nothing is made, `false` | [`conflicts.ts`](https://github.com/microsoft/vscode/blob/4f383697191fef7129052d5396d5709d5799934a/src/vs/workbench/contrib/bulkEdit/browser/conflicts.ts), `bulkEditPane.ts` `accept` |
| The buffer moves after the extension's own check | Each text edit carries the document's version from the extension host; VS Code refuses a stale one ("has changed in the meantime"), `false` | [`extHostTypeConverters.ts`](https://github.com/microsoft/vscode/blob/4f383697191fef7129052d5396d5709d5799934a/src/vs/workbench/api/common/extHostTypeConverters.ts), [`bulkTextEdits.ts`](https://github.com/microsoft/vscode/blob/4f383697191fef7129052d5396d5709d5799934a/src/vs/workbench/contrib/bulkEdit/browser/bulkTextEdits.ts) |
| Entries marked `needsConfirmation` | They open **unticked**; Apply stays disabled until one is ticked. It is the only way an extension can open the preview | [`bulkEditPreview.ts` `_init`](https://github.com/microsoft/vscode/blob/4f383697191fef7129052d5396d5709d5799934a/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPreview.ts) ([1.82.0](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEditPreview.ts)) |
| An edit to the active editor's document | VS Code may make it "more minimal" first: one replacement can arrive as smaller changes inside its range (at 1.82.0 always; at `main` unless the entry carries metadata) | `bulkTextEdits.ts` `_createEditsTasks` |

### What changed in the decisions above

- **D3, the outcome.** `DocumentApplyOutcome` is `submitted`, `declined`,
  `stale`, `closed` or `failed`, with no version: the applier reads the live
  version from its own watch. `false` is told apart by the document: closed,
  moved (`stale`), or neither (`declined` in review, `failed` direct).
- **D3, the annotator.** `DocumentAnnotation` carries an optional `fix`
  (replacement, and whether it is preferred), and `IssueAnnotator.current`
  says where a document's shown annotations sit now. A quick fix asks it
  before core writes, because the annotator moves shown flags as the writer
  types (D3), and core never writes from a stale range (D6).
- **D4 step 5, retry.** A `stale` direct apply follows its edits through the
  writer's typing and asks once more. A reviewed one never does: the writer
  was editing during review, and a second preview would be a surprise.
- **D4 step 7, reconcile.** What landed is read by following each edit's
  range through every change since the edits' version
  (`utils/draftEdit/reconcileEdits.ts`), never by searching for its words. A
  change inside a range, edges included, is taken into it: that is where
  VS Code's smaller edits land. A change across an edge breaks it. Then the
  replacement standing there reads as `applied`, the original as
  `not-applied`, anything else as `unknown`. Edits that touch are joined
  into one before asking, so every change belongs to exactly one of them.
- **D4, the refusals.** The applier refuses, and counts, an edit whose text
  is no longer its original, one inside a protected region of the live text,
  one that would change a line break (`utils/draftEdit/lineBreaks.ts`: the
  changed text, between the common prefix and suffix, holds none; counting
  them was not enough, PR #171), and one overlapping an earlier edit.
- **D6, the guard.** A fix that adds or removes a Markdown markup character
  (a backtick, `|`, `<`, `>`, `*`, `_`, `~`, `[`, `]`, `#`, or a backslash)
  is flagged instead (`markup-change`). Letters unchanged is not enough once
  Fix writes: a backtick turns prose into code, a pipe splits a table cell.
  Anchoring refuses a normalized match that ends inside one character's
  expansion, so `Wait.` never anchors on `Wait…` (PR #171).
- **D7, review, decided 2026-10-25 by the writer.** Fix goes through Refactor
  Preview by default, its entries unticked as VS Code opens them: nothing
  changes until the writer ticks the file (all fixes) or single fixes, then
  Apply. The progress line says so while the preview is open. A Discard, an
  untick, or a refusal flags the fix where its text stands after; a fix the
  writer rewrote during review is left as they wrote it.
  `proseMinion.proofread.fixReview: apply` applies at once instead. *Fix
  all* honors the setting; a single *Replace with '…'* applies at once,
  since choosing it is the review. It is preferred only for a fix Proofread
  would make itself; a judgment call's suggestion is offered, never
  preferred, and never applied by Fix or *Fix all*.
- **The setting** is a VS Code setting, read at the gesture, with no
  Settings Overlay row, like the Workshop's settings: it governs an editor
  command, not a sidebar tool.
- **Known limit.** Once the preview is open, the progress notification's
  Cancel cannot close it: the extension API has no call for that. The writer
  applies or discards in the preview.

## Amendment 2026-10-25: PR #172 review (Slice 2)

Astra's review of Slice 2 found four blocking defects on the write side,
and her re-reviews of the corrections found two more (F-05, F-06) and a gap
in F-03's (table cells). Each changed a decision above, except F-02, which
the writer accepted as a limit of VS Code's preview:

| Finding | Decision |
|---|---|
| F-01: a stale direct retry wrote into code the writer had just fenced | D4 step 5: a retry follows each edit through the writer's typing, then checks every rule again against the document as it now stands (text, protection, line breaks, overlaps, structure) before asking. |
| F-03: a spacing fix with the same markup characters made a tag, or a fence | D4, D6: a fix must leave the document's Markdown structure as it was. Each top-level block an edit touches is lexed by `marked` before and after, its inline content with the document's own link definitions, and the shape (token types and nesting, heading depths, list kinds and task boxes, and every table cell's inline shape with the columns' alignment) must match (`utils/draftEdit/markdownStructure.ts`). The re-review found the first version reduced a table to its size, so a tag or a reference link made inside a cell passed. The batch is judged together; when a block's shape moves, its edits are kept in order only while the shape holds. A block too long to verify refuses its edits; since spans an edit touches at their edges join, a long run of such paragraphs can pass the bound together, and its fixes are then flagged instead (a conservative availability limit the re-review recorded). The policy row gains `preservesMarkdownStructure`. Placement downgrades such a fix to a flag (`markup-change`), so it is never preferred, and the applier checks again on the live text. |
| F-04: at 1,000 operations VS Code merges an edit into one spanning change, and every fix read as unknown | D4 step 7: reconciliation replays the document. A change and the edits it touches form a cluster; the cluster's new text must read, in exactly one way, as the text between the edits unchanged with each edit original or replaced. Read that way, the cluster is given back as exactly those replacements, so leftover flags between them stay on their text; otherwise an edit the change reached into is unknown. A quick fix shows the untouched flags again after it applies, since the annotator moves flags change by change. |
| F-02: a held Refactor Preview can write after a language change ends the watched lifetime | An accepted limit, decided 2026-10-25 by the writer: keep Refactor Preview. D3, D7: a review belongs to one lifetime of its document, but VS Code gives no way to end one, so an Apply after the lifetime ends still writes; the run reports it closed and shows nothing (below). A discard to narrow the window was tried and withdrawn (F-06). |
| F-06 (second and third re-reviews): the discard could end a preview this review did not own | D3: Draft Edit sends no command to VS Code's preview. Its Discard ends whichever preview holds the pane, and no public API ties a preview to the request that opened it: neither a pending request nor a preview's copy of the file proves ownership (below). |
| F-05 (re-review): a Clear made while a quick fix's write was out was undone when it landed | D7: a Clear withdraws flags for good. After a quick fix lands, the untouched flags are shown again only while the issues it captured still hold the document's flags. A Clear replaces them, so nothing comes back; a Dismiss deletes from them, so it holds too. |

### F-02 and F-06: a review VS Code holds is left to the writer

The preview commits inside `workspace.applyEdit`, with no hook between the
writer's Apply and the write. A language change fires the document's close
and open events without moving its version
([`extHostDocuments.ts`](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/workbench/api/common/extHostDocuments.ts)
`$acceptModelLanguageChanged`), and VS Code checks only content conflicts
and the version, so it applies a held review to the document as it now
reads. The writer weighed three review steps: Refactor Preview with this
limit, the extension's own checklist (a strict barrier, without VS Code's
diff), and direct only. They kept Refactor Preview.

- **The accepted limit.** An Apply after the reviewed document closes,
  reopens or changes language still writes the entries the writer ticked,
  as the diff showed them. The run reports the document "closed or changed
  language" and shows nothing. A closed quick fix asks the writer to check
  the file, since its fix may have gone in (the second re-review). The
  adapter answers `closed` when the review then ends with nothing applied,
  and logs the lifetime's end.
- **No discard (F-06).** VS Code's own Discard, `refactorPreview.discard`
  ([`bulkEdit.contribution.ts`](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/workbench/contrib/bulkEdit/browser/preview/bulkEdit.contribution.ts),
  the same at `main`), would end a held review, but it has no target: it
  ends whichever preview holds the pane, or, with none, opens an empty
  Refactor Preview panel. Two attempts to send it only for our own preview
  were withdrawn:
  - *While our request is pending.* A request made while another preview
    is shown waits, in a modal dialog, for the writer to agree to replace
    it (`_previewEdit`), so the preview shown may be another extension's or
    another chapter's (the second re-review).
  - *Once a copy of our document opens after we asked.* A preview copies
    each file it edits into a model that reaches the extension host
    (`bulkEditPreview.ts` `_init`, `asPreviewUri`), but those copies are
    made asynchronously after the preview has taken the pane, and some never
    sync (`shouldSynchronizeModel`). So another extension's preview of the
    same document, whose copy arrives late, passed for ours (the third
    re-review).

  No public API ties a preview to the request that opened it, so Draft Edit
  sends no command to the preview at all. Cancelling another writer's
  review, even rarely, is not the limit the writer accepted.
- **The port.** `DocumentEditor` says a review belongs to one lifetime of
  its document: a host that can end it without writing does, and answers
  `closed`; one that cannot says so, as the VS Code adapter does. The
  applier's watch reads the lifetime as ended either way, so nothing more
  is shown.
- **A correction to Slice 2's known limit.** An extension can run VS Code's
  Discard, but for the same reason the progress notification's Cancel
  does not: it could end another extension's preview. The writer applies
  or discards in the preview.

## Amendment 2026-10-26: Slice 3, polish

Slice 3 changes three decisions above and leaves the thresholds as they
were:

| Decision | Change |
|---|---|
| D8: the menus | The editor context menu holds one **Prose Minion** submenu (`contributes.submenus`, id `prose-minion.editorContext`) in place of the flat entries; its items keep their own `when` clauses. Every contributed command takes `"category": "Prose Minion"` and a short title. VS Code labels a menu item by its title alone and writes "category: title" in the Command Palette ([`actions.ts`](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/platform/actions/common/actions.ts) `MenuItemAction.label`, [`commandsQuickAccess.ts`](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts)), so the palette reads as before. VS Code leaves out a submenu with nothing to show ([`menuService.ts`](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/platform/actions/common/menuService.ts) `createActionGroups`), so the submenu entry carries no `when`. Open File in Lightbox's Explorer and editor-title entries now read "Open File in Lightbox". |
| D6: the spelling convention | `proseMinion.proofread.spellingConvention`: `auto` (the default), `american`, `british`, `canadian` or `australian`. It is read at the gesture, carried on the pass as `spelling` (absent for `auto`, and for a value outside the list), and sent in each chunk's request as a JSON field beside the passage. With a named convention, a word spelled only to another one is a `spelling` issue whose replacement is the convention's spelling; the guard still judges it, so a longer respelling is flagged, not fixed. With none, a spelling correct in any of the four is never reported, unless the passage mixes conventions, and then only the instance that breaks its own pattern. |
| D7: whose flags a run replaces | A whole-file run replaces the document's flags, as before. A selection run replaces only the flags it reads again: those that overlap the selection as the gesture read it. The rest are kept where they now sit, with their quick fixes, unless the writer dismissed, edited or cleared them during the run. Which flags lie outside is decided at the gesture, against the text the selection's offsets name, so no range is moved through the writer's edits. The summary counts the kept flags, and offers *Show Problems* whenever any flag is shown. |

**Summary and thresholds.** No other summary wording or threshold changed.
The writer's runs of Flag and Fix raised no false positive or threshold
problem, but no fixture run with a rate was recorded, so the
[Thresholds](#thresholds) table stands until one gives a reason to tune it.

## Amendment 2026-10-26: Slice 3b, Proofread coverage

Slice 3b widens what Proofread catches
([slice doc](../../.todo/epics/epic-draft-edit-2026-10-25/slice-3b-proofread-coverage.md)).
It ships in three parts, each a PR into `epic/lightbox`. This amendment
decides all three; each part's PR records what it built.

### Part 1: four categories and the narration baseline

| Decision | Change |
|---|---|
| D6: the categories | The closed list gains four. **`wrong-word`**: a real word in place of the one meant that is not a sound-alike ("form" for "from"); sound-alikes stay `homophone`. **`missing-word`**: the quote spans the words either side of the gap, and the replacement puts the word back. **`extra-word`**: a stray word, often a revision's leftover; a word written twice in a row stays `spelling`, fixable as before. **`person`**: a first-person pronoun in third-person narration, outside dialogue and quoted thought. Every new category is **flag-only**: its suggestion is a *Replace with* that is never preferred, and Fix and *Fix all* never make it. A category becomes fixable only after a recorded fixture run shows its false-positive rate, and then with its own guard rule (for `wrong-word`, the spelling edit size; for `missing-word`, exactly one inserted word from a closed list). Severity follows the disposition, so they show as warnings. |
| D6: the narration baseline | Host code measures the whole document's narration once per run (`measureNarrationBaseline`, `utils/proofread/narrationBaseline.ts`). It leaves out dialogue (`findDialogueSpans`), single-quoted speech whole, interior sentences included (PR #174 F-01), and protected regions. Single-quoted speech closes only at a mark after closing punctuation with no word after it; a possessive ("sisters'") or elision ("sittin'", "—'tis") inside it leaves it open, to its paragraph's end if nothing closes it, since where a mark's role is unclear more is left out (F-01's re-review). The part-of-speech tagger (`tagTextTokens`) counts finite verbs (past `VBD`; present `VBZ`, `VBP`) and personal pronouns. A tense is named when at least 20 finite verbs are counted and one tense holds 75% of them. `first` person is named when first-person singular pronouns are at least 1% of the narration's words; `third` when they are at most 0.2% and third-person pronouns at least 1%. Either needs at least 200 narration words. The thresholds live in `NARRATION_BASELINE`. Measured on *Alice* adaptations: past narration read 87–90% past, present narration 100% present; first-person pronouns were 8% of first-person narration and 0% of third. Tagging 12,500 words took 77 ms, so the tagger reads at most 20,000 words (about 120 ms on the extension host), chosen evenly across the document by word position; a sentence over 500 words is read in pieces (PR #174 F-02). A prologue in another tense cannot speak for the book. A selection run measures the whole document, not the selection, so a short or dialogue-heavy selection still knows the book's narration. The baseline goes beside each chunk as `narration` (`{"tense": "past", "person": "third"}`, each field only when named). The prompt judges `tense` against it, and reports `person` only against a named third person. It is a hint: tense and person stay flag-only. A tagger that fails to load sends no baseline, and the run goes on, logged. |
| D8: the summary | "(N tense or agreement)" becomes "(N need your judgment)". Every flag-only category counts, so the writer sees how many flags Fix never makes. |

### Part 2: the word list and name consistency

Decided now, built in part 2.

- **The word list.** `proseMinion.proofread.wordList`: names and invented
  words the writer accepts, in user or workspace settings, read at the
  gesture.
  - Each chunk's request carries only the listed words that occur in it
    (`acceptedWords`), so the request stays small.
  - A host backstop drops a `spelling` or `wrong-word` finding whose quote
    is a listed word, and counts it.
- **Name consistency** is a host check over the whole document, not a model
  category:
  - Capitalized words that appear at least once mid-sentence are names.
  - Forms with the same first letter within a small edit distance (one edit
    up to six letters, two from seven), a possessive set aside, form a
    group.
  - In a group, a form used at most twice, beside one used at least three
    times as often, is flagged at each use (`name`), with a *Replace with*
    the common form that is never preferred.
  - Month and day names and honorifics are never names, and a listed word
    is never flagged.
  - Its issues join the model's at placement. Where both mark the same
    text, the host's is kept: it read the whole document.

**As built (part 2), where the build goes beyond the above:**

- **The word list** is normalized at the gesture (`proofreadWordList`) and
  carried on the pass beside the convention (`ProofreadSettings`):
  - strings only; an entry of several words counts word by word;
  - each word once, by case;
  - a possessive set aside.

  It is compared with case and apostrophe shape set aside, and a
  hyphenated word holds its parts. `acceptedWords` follows `narration` in
  the request. A dropped finding counts as `accepted`, which the summary
  never calls "not placed".
- **Host categories** are a list of their own (`PROOFREAD_HOST_CATEGORIES`),
  so a model reply naming `name` is malformed, and they are always flagged
  (warnings).
- **What counts as mid-sentence:** the nearest character before the word on
  its line is a letter, digit, comma or semicolon. So a word after an
  opening quotation mark, a colon, a dash or a sentence's end is never the
  evidence. A misspelling only ever written at a sentence's start is not
  found: the stated limit.
- **Never read as names:**
  - headings, whose title case says nothing: ATX or setext, wherever block
    quotes and lists put them, found by the Markdown block reader
    (`readDocumentRegions`, the same reading as the protected regions;
    PR #176 F-02);
  - words in capitals, under three letters, or over twenty (F-01);
  - the forms of "I".
- **Never flagged,** beyond the list (a hyphenated word whose parts are all
  listed is accepted, by the word list's own rule: N-01):
  - a variant the document also writes in lower case (a word, not a
    misspelled name);
  - a plural of the common name;
  - a variant with two equally used candidates.
- **Edits are counted by optimal string alignment,** so swapping two
  neighbouring letters is one edit; the length rule uses the longer form.
- **It runs on the extension host,** so it compares only names that could
  be close: each common name is indexed by what is left with up to two
  letters deleted. Every deletion made (indexing or looking up), index
  entry visited and pair compared is charged before it is done, to a work
  budget of 250,000 (PR #176 F-01). Past it the check stops, finds nothing
  and logs why, rather than show a part. Measured on Node 18: a novel's
  4,500 distinct names in 70,500 words spent 121,845 (139 ms); a stopped
  document spent at most 0.6 s beyond reading it.
- **Precedence:** a model issue overlapping a host issue is dropped before
  model issues are weighed against each other, so a broad model quote the
  host replaced never takes an independent issue with it (N-02).
- **What host code reads of the whole document** lives in
  `draftEditHostRead` (the narration baseline moved there too).

### Part 3: quotation marks and consistency

Decided now, built in part 3.

- **Quotation marks** (`quotation`, host):
  - a double quotation mark that opens and never closes within its
    paragraph, unless the next paragraph opens with one (speech running
    over several paragraphs);
  - a closing mark with nothing open.

  Flag only, with no replacement.
- **Consistency** (`consistency`, host): a closed table of variant pairs
  (grey and gray, toward and towards, OK and okay, e-mail and email, all
  right and alright, and others).
  - Where one document uses both, the less used form is flagged, with a
    *Replace with* the other.
  - With a spelling convention named, the convention's form wins whatever
    the counts.
  - Flag only.

Host checks run inside a Proofread run, over the whole document, and a
selection run shows only those inside its selection. They need no model,
but a run still needs a key; running them without one is a follow-up.

**As built (part 3), where the build goes beyond the above:**

- **Quotation marks** (`findQuotationSlips`, `utils/proofread/quotationMarks.ts`):
  - Read paragraph by paragraph (the blank-line rule), protected text set
    aside, character by character, so the work is linear in the document
    (6 ms for 124,800 words on Node 18).
  - **A mark's role.** Its place decides when it is plain. With nothing
    written before it and something after, it opens. Nothing written before
    means a paragraph's start, a space, an opening bracket, a block quote's
    `>` or a dash. With something before and nothing after (a space, the
    paragraph's end, closing punctuation or a dash), it closes. Otherwise
    “ opens, ” closes, and a straight " closes an open quotation or opens
    one. The two styles close each other, as the dialogue rule reads them.
  - **Emphasis is read past** (PR #182 F-03). A mark's place is read
    beyond the `*` and `_` written beside it, so `*“...and then?”*` places
    its marks as `“...and then?”` does. Read at the raw neighbour, the
    emphasis made the opening mark a closing one, and balanced speech
    opening with an ellipsis or a dash was flagged twice. A run of markers
    is read only by the marks beside it, so the walk stays linear. Slips
    inside emphasis are still flagged.
  - **Five kinds:**
    - still open where its paragraph ends;
    - still open where the next quotation opens (the earlier mark is
      flagged);
    - a closing mark with nothing open;
    - beyond the decision, a curly mark of the wrong shape: a ” where a
      quotation opens or a “ where one closes. It is flagged and read as its
      place calls for, so one slip makes one flag.
  - **Speech going on.** A paragraph opens a quotation that goes on from the
    one before when its first mark, past a block quote's marker or emphasis,
    opens, by the same place rule the paragraph's own reading uses.
  - **Each mark is flagged at most once,** with no replacement, a wrong
    shape included: where a missing mark belongs is the writer's to say.
  - **Not read:** single quotation marks (apostrophes outnumber them),
    guillemets, low-9 marks. **Limit:** a straight " after a number (an inch
    mark) is read as a quotation mark.
- **Consistency** (`findInconsistentSpellings`,
  `utils/proofread/spellingConsistency.ts`; the table `VARIANT_SPELLINGS`,
  `variantSpellings.ts`):
  - **The table:** 61 words, each with its two spellings side by side, one
    pair per inflection, every form written out (195 pairs: grey and gray
    with greyer, greying and the rest). It covers:
    - words spelled either way in every convention (OK and okay, email and
      e-mail, all right and alright);
    - -or and -our, -er and -re, -l- and -ll-, -ize and -ise, -yze and -yse;
    - toward and afterward with their -s forms, among and amid with their
      -st forms;
    - judgment, skeptic, cozy, pajamas, mustache, plow, defense, offense
      and pretense.

    Kept out on purpose: pairs whose forms mean different things
    (anymore and any more, everyday and every day, while and whilst, since
    "a while"), "analyses" (also the plural of "analysis"), past tenses both
    conventions write (burned and burnt), and spellings American writers
    keep for a sense of their own (theatre, glamour). A sync test holds every
    form to ASCII letters and hyphens, at most two words, each form once.
  - **Conventions.** Each entry names the side a convention spells, only
    where it is clear:
    - American spells the first side, and British, Canadian and Australian
      the second, for -our, -re, -ll- and grey;
    - Canadian follows American for -ize, -yze, skeptic and cozy;
    - British takes -ize or -ise (Oxford spelling);
    - Canada takes toward or towards.

    Elsewhere the counts decide. When a convention decided, the explanation
    names it ("British spelling uses “grey”").
  - **Read as words:** one walk over the document's words (`proofreadWords`),
    each looked up once.
    - A hyphenated word is read whole, then part by part, each part placed
      where it is written (PR #182 F-01): lowering a word can change a
      part's length ("İ" lowers to two code units), so the lowered word
      only looks the part up.
    - What is asked of a whole word, the word list and the name check, is
      asked once a word, never once a part (PR #182 F-04). Asked per part,
      a hyphenated word of k parts was read k times, work growing with the
      square of its length on the extension host. An empty list is never
      asked at all.
    - "all right" is read only with spaces or tabs between its words,
      never across a line, since its *Replace with* would join two lines.
    - A capitalized word mid-sentence is a name, by the name check's own
      test (`followsMidSentence`), and is not read: "Mr Gray", "the Labour
      vote".
    - **Limit:** a word capitalized only after its first letter ("gREY") is
      not read. That keeps the walk from copying almost any word.
  - **A tie flags nothing.** A word the writer lists counts, but is never
    flagged, nor is a part of a hyphenated word the list holds whole:
    "grey-green" listed keeps its "grey", while "grey" alone elsewhere is
    still read (PR #182 F-02).
  - **Replace with** the same inflection of the other spelling, in the case
    it is written ("Grey" to "Gray", "OK" to "okay", "OKAY" to "OK"), never
    preferred.
  - **Measured** on Node 18: 118 ms for 124,800 words, 94 of them splitting
    the text into words, as the name check also does; a chapter costs a few
    milliseconds.
  - **Limit:** "all right" meaning "all correct" reads as the spelling of
    "alright", so it is flagged where "alright" is the more used.
- **In the run.** Both join `PROOFREAD_HOST_CATEGORIES` and
  `draftEditHostRead`:
  - a model reply naming either is malformed;
  - both are flagged as warnings, and win over a model issue they overlap;
  - in a selection run, only those inside the selection show.

  The prompt is unchanged. A model issue on the same mark or word is
  dropped as overlapping. One elsewhere, such as a closing mark added at a
  speech's end, still shows: a fix the host does not offer.

## Amendment 2026-10-26: Slice 3c, Craft Flags

The writer's decisions (2026-10-26):

- **A second pass, *Craft Flags*,** beside Proofread on this engine, with
  its own command in the **Prose Minion** editor menu. Its categories are
  cliché, gesture strain, continuity and register shift, each as the
  [slice doc](../../.todo/epics/epic-draft-edit-2026-10-25/slice-3c-craft-flags.md)
  describes it. They are flags with a recommendation, and never change the
  text.
- **The slice doc's six recommendations:**
  - one whole-chapter call per category, in parallel, under a word ceiling;
  - the recommendation as a note in the flag's message ("One way it could
    go: …"), with no quick fix;
  - phrased as options, never orders;
  - `info` severity under a diagnostic source of its own;
  - a model scope of its own that follows the Workshop's model until picked;
  - a cost estimate in the confirmation before a run.
- **Cliché first.** It is closest to what exists (the Lightbox's familiar
  phrasing), and it proves the pass end to end.

Slice 3c ships in parts, each a PR into `epic/lightbox`. This amendment
decides the pass and cliché (part 1). Register shift, gesture strain and
continuity each get their own rows here when they are built, in that order.

### Part 1: the pass and cliché

| Decision | Change |
|---|---|
| D1: a second pass | `DraftEditPass` is `ProofreadPass \| CraftFlagsPass`. `CraftFlagsPass` is `{ kind: 'craft'; categories }`, the categories drawn from `CRAFT_FLAG_CATEGORIES` (`['cliche']` in part 1). Its policy row names the `craft` model scope. Its fix fields take the strictest values, though nothing reads them: the pass never writes. `DraftEditUseCase` runs Proofread only (`ProofreadPass`). |
| D1: its own run | **`CraftFlagsUseCase`,** beside `DraftEditUseCase`, not a branch inside it. It sends one whole-chapter call per category, and only flags. It takes no applier, so it cannot write. It shares with Proofread: the protected-region masking; anchoring by quote (`anchorQuote`); the watch from the gesture's version, moving each flag through the writer's edits (a flag an edit touched is stale); the live text's protected regions; and a selection run replacing only the flags that overlap its selection (Slice 3). One Craft Flags run per document at a time. It is independent of Proofread's: each shows its own flags. |
| D3, D7: flags of its own | **A second `IssueAnnotator`, `Platform.craftAnnotations`.** In VS Code it is a second `VsCodeIssueAnnotator`: diagnostic collection `prose-minion.craftFlags`, source `Prose Minion Craft`, code `craft.<category>`, severity `info`. It offers *Dismiss this Craft flag* and *Clear all Craft flags in this file*, never *Replace with* or *Fix all*. A Craft Flags run never replaces Proofread's flags, nor Proofread's run its flags, and the Problems panel filters the two apart by source. |
| D8: the commands | **Craft Flags** (`prose-minion.craftFlags`) and **Clear Craft Flags** (`prose-minion.clearCraftFlags`), category "Prose Minion", in the **Prose Minion** editor submenu with Proofread's `when` clause. The Dismiss command is internal, never contributed. The rules live behind a host port in `application/commands/craftFlagsCommands.ts`. |
| D10: the guards | The runs (`DraftEditUseCase`, `CraftFlagsUseCase`) and the applier may reach `DocumentEditor` and `IssueAnnotator`; only the applier asks for `applyEdits`, as before. New: no Craft Flags module names `DraftEditApplier` or `applyEdits`. A Craft Flags issue has no replacement field, so no annotation it makes carries a fix, and a reply's `replacement` is a field the format does not define: ignored and counted. |
| The model scope | **`craft`,** set by `proseMinion.craftModel`. It is empty by default, and follows `assistantModel` (the Workshop's) until the writer picks one, as `lightboxModel` does (Lightbox Slice 4L). It has its own engine in `AIResourceManager`, its own policy (`craftFlags`: capability-free, nothing kept), a Settings overlay row, and "Same as Workshop" in its picker. Calls run at temperature 0.2: low enough that a chapter flags alike from run to run, above 0 because each flag carries a note in prose. |
| Reading the chapter | **One call per category over the whole document,** protected regions masked, sent as `{ "task": "craft-flags", "category": "cliche", "passage": … }`, a JSON string value, never instructions. The calls run in parallel. **The word ceiling** is `PROMPT_BUDGETS.craftFlags.chapterWords` (25,000): a long chapter at the Workshop's model and a reply fit any model the scope offers. Over it, a selection run reads its selection alone and says so; a whole-file run is refused, asking for a selection. Under it, a selection run reads the whole chapter for context and shows only the flags inside its selection. The output ceiling is 8,000 tokens; a reply that reaches it is rejected and saved for recovery, as Proofread's chunks are. `salvageModelJson` keeps whole root members, and the flags are one array, so it would keep nothing. |
| The reply | Framed by `===CRAFT_FLAGS_V1===` and `===END_CRAFT_FLAGS_V1===`, read by the frame reader Proofread now shares (`DraftEditResponseFrame`). Its root is `{ "version": 1, "flags": [{ "original", "before"?, "after"?, "kind", "why", "suggestion"? }] }`. As Proofread's: forgiving per reply, fail-closed per flag. A flag missing a field, with a kind outside its category's, or quoting more than 160 characters is dropped and counted. |
| What a flag says | Its message: the `why` (what the phrase stands in for here), then "One way it could go: " and the `suggestion` (one way this scene could say it), then the host's repeat line. There is no quick fix: Dismiss and Clear. |
| The phrasing fence | **`craftFlagPhrasing`** (`utils/craftFlags/`). A `why` and a `suggestion` hold none of these: a listed order or correction word (should, must, need to, have to, fix, cut, delete, remove, replace, rewrite, wrong, bad, in their forms); a double quotation mark (the flag already sits on the words); or a digit (counts are the host's). And no clause opens with a listed imperative (try, use, consider, swap, …). A `why` that breaks it is replaced by the host's line for its kind; a `suggestion` that breaks it is withheld. Either way the flag stays, and the summary counts the notes withheld. The limits, stated plainly: these are English word lists, not a parse, so a listed word used to describe is withheld too (the safe failure), and an order phrased without one passes. The Lightbox's steering fence is not imported. Draft Edit takes no Lightbox infrastructure (the slice doc's rule for sections), and that fence forbids offering words, which a suggestion here exists to do. |
| Cliché: what it flags | A phrase worn smooth by use, standing in for something this scene could name exactly. Its `kind` is `cliche` or `weighted` (a familiar beat asked to hold a peak, a turn or a coda). `idiom` and `stock` are familiar, not faults, and never flagged. |
| Cliché: one vocabulary | **`FAMILIAR_PHRASE_KINDS`** (`shared/constants/familiarPhrasing.ts`) holds the four kinds and their definitions. `LightboxFamiliarKind` is that type. The cliché prompt states each definition verbatim, and a sync test holds it there, and holds the Lightbox's prompt to the same four kinds. |
| Cliché: dialogue | **Left alone.** A character's idiom is their voice (the Lightbox's rule, epic decision 26). Host code drops a flag that touches speech, counted as `dialogue`: the shared dialogue rule (`findDialogueSpans`, double quotation marks) and single-quoted speech, whole, by the narration baseline's rule (Slice 3b part 1, PR #174 F-01). That rule moves to `utils/draftEdit/speechSpans.ts`, shared by both. The prompt asks the same. |
| Cliché: repeats | **Host code counts each flagged phrase over the whole document's narration** (speech and protected regions left out), case, curly apostrophes, dashes and runs of space folded, at word boundaries. Two or more add "This phrase appears N times in this document." to every flag on it. Inflected forms ("ran down her spine", "runs down his spine") count apart: the stated limit, which gesture strain's lemma counts may lift. |
| Cost before a run | **Every run confirms first,** naming the words read, the calls, the model, and the price: "≈ $0.06", or "< $0.01". The price is an estimate, never a cap. It is the engine's token estimator over the exact messages times the live catalog's prompt price, plus a typical reply (`PROMPT_BUDGETS.craftFlags.typicalOutputTokens`) times its completion price. With no live pricing, the confirmation says the price is unknown. The catalog is fetched once if nothing has fetched it (a free request, never billable), through a port tests replace. |
| The summary | One notification, worded in core (`describeCraftFlagsOutcome`): "Craft Flags chapter-03.md: 4 flags · 1 left alone in dialogue · $0.0610". It offers *Show Problems* when flags were shown and *Open Settings* when there is no key. |

**On by default.** Cliché runs whenever the writer runs Craft Flags: the
command is the opt-in. When a second category joins,
`proseMinion.craftFlags.categories` chooses which run, and the fixture run
(the slice doc's) decides each one's default.

**As built (part 1), where the build goes beyond the above:**

- **The calls start together.** A call the provider refuses is not sent,
  and the summary says why, but the other calls are already out and stand
  as they are answered. "Stops starting calls" means nothing with the calls
  in parallel.
- **A run with no key says so before the confirmation.** The estimate names
  no model without an engine, so the plan is `unconfigured`, and nothing is
  priced that would not be sent.
- **A selection with no words in it is empty,** whatever the document
  holds.
- **Overlaps are judged within a category.** Two categories may flag the
  same words; part 1 has one.
- **The fence's lists** are `CRAFT_FLAG_FORBIDDEN_FORMS`, the two-word orders
  in `CRAFT_FLAG_FORBIDDEN_PHRASES`, and `CRAFT_FLAG_IMPERATIVE_OPENERS`.
  Softening words ("perhaps", "instead") are set aside before a clause's
  opening verb is read. "Say" is not an opener: "say, her shoulders lock" is
  a hedge, not an order.
- **The host's why** for a withheld one is the shared definition of the
  flag's kind (`FAMILIAR_PHRASE_DEFINITIONS`).
- **Speech spans are joined** (`findSpeechSpans`): a single-quoted line
  inside double-quoted speech is one span, so one binary search answers
  whether a flag touches speech.
- **Its recovery contract** is `craft-flags-v1` in
  `RECOVERABLE_RESPONSE_CONTRACTS`.

**PR #177 review (Astra), as built:**

- **F-01: the run goes to the model its confirmation named.** The estimate
  reads the craft engine's model once, before anything is awaited, and
  prices that model. The approval carries it to the run, and every call
  names it (`AgentRunOptions.model`, through to
  `OpenRouterCompletionOptions.model`). The context preflight measures
  against it too. A model that changes while the price is read, while the
  confirmation is open or while the prompts load, by the writer's own
  setting or by the Workshop model it follows, never receives the chapter.
  The next run uses the new model.
- **F-02: a gesture is held from its first read.** `begin` takes it
  synchronously, with the document watch, at the writer's gesture. `plan`
  and `run` ask the watch whether its lifetime ended (`DocumentWatch.ended()`,
  a new port method that does not end the watch) once the price is in, and
  before sending. The service asks again (`stillCurrent`) once the prompts
  are ready, in the same turn the calls start. A close, a reopen or a
  language change shows no confirmation, or sends nothing (`changed`). The
  gesture is released however the command ends. An ordinary edit while the
  price is read is followed, as an edit while the model reads is.
- **F-03: speech is read with protected syntax set aside**
  (`findSpeechSpansOutsideProtected`), as if the protected region were not
  there. A quotation mark inside one neither opens nor closes speech: the
  shared rules read a view in which each of its characters but white space
  is a letter, so offsets, and the paragraphs the blank-line rule finds, stay
  the text's own. A single quotation mark beside one is judged by the prose
  on its far side, never by the view's letters or the markup's characters,
  so `<em>‘Late,’</em> said Alice` reads as `‘Late,’ said Alice` does (the
  re-review: letters alone hid an opener right after a tag, comment or code
  span). It is read in the gesture's text before overlaps are weighed, and
  again in the settled live text (`outsideSpeech`), so words put in
  quotation marks during the run are left alone and counted as `dialogue`.
  The shared dialogue rule and the narration baseline are unchanged.
- **N-01: repeats are counted in the live text,** after the run settles.
- **N-02: repeats are counted only when there is a flag,** one regular
  expression scan of the text per distinct phrase, at most
  `PHRASE_REPEATS.phrases` (40) per document; a phrase past that shows no
  count. Measured on Node 18: a 250,000-word manuscript with a 36-character
  selection reached the model stub in about 0.1 s (2.86 s before), and 40
  phrases over 1.2 million characters were counted in 87 ms.
- **N-03 (re-review): occurrences that overlap count,** as they did before
  the scan changed: "never say never" stands twice in "never say never say
  never".
- **F-04 (second re-review): the overlap walk always moves forward.** Each
  search resumes one whole code point past the last match's start, never one
  UTF-16 code unit: under the `u` flag a search resumed inside a surrogate
  pair backs up and finds the same match again, so a phrase opening on an
  astral letter (`𝓽𝓲𝓶𝓮 stood still`) once never finished its count, on the
  extension host. A match that starts before its search ends the walk.
  Tests bound every phrase scan by a count of the pattern's searches, never
  by a clock.

### Part 2: register shift

The writer's decision (2026-10-27): **the register call states the
chapter's register itself.** The call already reads the whole chapter, so
its reply names the register the narration keeps before it flags anything,
and each flag is a shift against that line. No second call, no host measure
of formality: numbers read formality, never period, voice or a purple
passage, and the model judges the shift either way.

| Decision | Change |
|---|---|
| The category | **`register`** joins `CRAFT_FLAG_CATEGORIES` (`['cliche', 'register']`): narration that leaves the register the chapter keeps. Its own call, prompt (`craft-flags/20-register.md`) and worked example (`21-register-example.md`). |
| Its kinds | `period`, `slang`, `jargon` and `ornate` (`REGISTER_SHIFT_KINDS`, with their definitions in `REGISTER_SHIFT_DEFINITIONS`, in `domain/models/CraftFlag.ts`; no other surface names them). The prompt states each definition verbatim, held there by a sync test. The host's why for a withheld one is its kind's definition, as cliché's is. |
| The chapter's register | **The reply's root carries `register`:** one line naming the register the narration keeps ("plain, wry, unhurried close third in an older English"). It is required in a register reply that has flags: a reply with flags and no line has nothing they shift from, so it is rejected and saved for recovery, as an unreadable reply is. A reply with no flags may omit it. It is held to the phrasing fence, except the digit rule (a period may be named by its years: "the 1920s"); a line that breaks it is not shown, the flags stay, and the summary counts it among the notes not shown as written. It is clipped to `PROMPT_BUDGETS.craftFlags.registerCharacters` (160). A cliché reply's `register` is a field the format does not define: ignored and counted. |
| What a flag says | The `why` (the register the words bring), "One way it could go: " and the `suggestion` (one way it could go in the chapter's own register), then **"The chapter's narration: "** and the reply's register line, then the host's repeat line. The slice doc's recommendation: the register the chapter keeps, the one the phrase brings, and one way it could go in the chapter's own. |
| Dialogue | **Left alone,** by the same host drop as cliché's (`CRAFT_FLAG_LEAVES_SPEECH.register`): a character's register is their voice. |
| Free indirect discourse | Left to the prompt: where the text marks narration as a character's thought, their idiom is theirs, and the note names that possibility when the line is unclear. Host code cannot tell thought from narration, so it does not try. |
| Anachronism | **`period` only against a period the chapter's own narration sets,** named in its `register` line. Without one, a word is never flagged for its date. A project setting (period, place) could supply one later. The prompt holds this; host code cannot check it. |
| A selection read alone | Over the word ceiling, a selection is read alone, so its register line is the selection's, not the chapter's: the stated limit. |
| Which categories run | **`proseMinion.craftFlags.categories`,** an array of category ids, both on by default, read at the gesture and normalized in core (`craftFlagCategoriesOf`: known ids, each once, in the canonical order; anything else ignored). None on refuses the run before anything is read, naming the setting. The fixture run (the slice doc's) decides each category's default; until it does, both are on. |
| Cost | Unchanged: one call per category, all priced in the confirmation ("That is 2 requests to …"). |

### Part 3: gesture strain

The writer's decision (2026-10-27): **the model judges every thin beat,
and host code counts.** The slice doc proposed that host code flag a stock
beat used past a density threshold, measured on the fixtures. Instead, the
model decides every flag, a thin beat's included. Host code only counts the
beat, every form together, and says so beside the note. Nothing waits on a
threshold.

| Decision | Change |
|---|---|
| The category | **`gesture`** joins `CRAFT_FLAG_CATEGORIES` (`['cliche', 'register', 'gesture']`): a gesture a reader stumbles on. It has its own call, prompt (`craft-flags/30-gesture.md`) and worked example (`31-gesture-example.md`). |
| Its kinds | **`impossible`, `complicated`, `thin` and `redundant`** (`GESTURE_STRAIN_KINDS`, with their definitions in `GESTURE_STRAIN_DEFINITIONS`, in `domain/models/CraftFlag.ts`). The prompt states each definition verbatim, held there by a sync test. The host's why for a withheld one is its kind's definition, as for the other categories. |
| Impossible | The body cannot do it as written: "his eyes flew across the room", "she shrugged her eyebrows", a line spoken through a gesture that cannot speak it ("he smiled" as a speech tag). **Accepted figures of speech are not strain:** "her eyes dropped", "his gaze followed her", "she caught his eye". The prompt draws the line with examples on both sides; host code cannot. |
| Thin | A stock beat (a nod, a smile, a sigh, a shrug) that carries nothing. **The model flags one only where the chapter leans on that beat, or where it alone carries the feeling at a turn in the scene.** Every book has nods, so a nod is never flagged for being a nod. |
| Stock beats, counted | **A closed list, `STOCK_BEATS`** (`utils/craftFlags/stockBeats.ts`): nod, shrug, sigh, smile, grin, frown, wink, smirk, a shake of the head ("shook her head") and a roll of the eyes ("rolled his eyes"). Each beat's forms are written out and matched at word boundaries, with case folded. A gesture flag whose words name a listed beat gets that beat's count: every form, in the live document's narration (speech and protected regions left out), once the run has settled, as the phrase counts are. A beat is counted only when a gesture flag names it, with one scan of the text per beat, so at most the list's length per document. **Not the tagger's lemmas,** as the slice doc proposed. A closed list's forms are exact. The tagger would add 0.1 to 0.3 s per 25,000 words on the extension host (Node 18, measured), and the narration baseline already holds it to a budget. The limits, stated plainly: a form used for something else ("the land of Nod") counts too, and a beat written without a listed form ("dipped her chin") is not counted. |
| What a flag says | The `why` (what the gesture is doing in the scene), "One way it could go: " and the `suggestion` (one way the body could carry it), then the host's count of each beat it names that appears more than once: "Nods appear 7 times in this document." With two or more beats: "Nods appear 7 times in this document, and smiles 4 times." A gesture flag that names no listed beat carries the phrase count line, as the other categories' flags do. |
| Complicated | Choreography the reader stops to assemble: several limbs and turns in one sentence, each placed. One flag, on the stretch the reader has to assemble, held to the quote ceiling (160 characters). A longer stretch is quoted by its hardest part. |
| Redundant | The gesture names the body part its verb already implies: "nodded his head", "shrugged her shoulders", "blinked her eyes". |
| Dialogue beats | **A gesture is narration, even inside a dialogue beat** ("she said, and shrugged"), so it is read there. Words inside quotation marks are speech: a gesture a character describes is their voice. Host code drops a flag that touches speech (`CRAFT_FLAG_LEAVES_SPEECH.gesture`), as for the other categories, and the beat counts leave speech out. |
| The reply | Its root is cliché's: `{ "version": 1, "flags": [...] }`. A `register` on a gesture reply is a field its format does not define: ignored and counted (`ROOT_FIELDS`). |
| Not in this part | A gesture that contradicts its line (a laugh on a grim line): too often deliberate, so it waits for the fixture run. A code action handing a flagged gesture to the Workshop's Gesture Playground waits for the Workshop seam (Slice 4). |
| Which categories run | `proseMinion.craftFlags.categories` gains `gesture`. All three are on by default until the fixture run decides each one's default. |
| Cost | One call per category: three by default, all priced in the confirmation ("That is 3 requests to …"). |

**PR #179 review (Astra), as built:**

- **N-01: a beat's aliases that overlap are one gesture.** "An eye roll of
  her eyes" once counted two eye rolls. A beat is now counted by the phrase
  walk with overlaps joined (`matchesOutside(…, 'once')`): each search
  resumes at the last match's end. Phrase counts still count each overlap
  ("never say never" stands twice in "never say never say never"). The
  compound eye roll takes the simple verb's forms ("eye-rolled").
- **N-02: every host why passes its own fence.** `complicated`'s definition
  said "has to", which the fence withholds, so the fallback for a withheld
  why would have been withheld too. It now reads "choreography the reader
  stops to assemble", and a test holds every kind's host why to the fence.

### Part 4: continuity

The writer decided continuity's approach with the others (2026-10-26): a
flag on the later of two places that cannot both be true, the earlier linked
to it, never across a scene break, and never a narration fact against a
spoken one. These rows decide how it is built.

| Decision | Change |
|---|---|
| The category | **`continuity`** joins `CRAFT_FLAG_CATEGORIES` (`['cliche', 'register', 'gesture', 'continuity']`): two places in the chapter that cannot both be true. It has its own call, prompt (`craft-flags/40-continuity.md`) and worked example (`41-continuity-example.md`). |
| Its kinds | **`body`, `object`, `place`, `time` and `people`** (`CONTINUITY_KINDS`, with their definitions in `CONTINUITY_DEFINITIONS`, in `domain/models/CraftFlag.ts`), as the slice doc lists them: bodies, things, places and positions, time, and people. The prompt states each definition verbatim, held there by a sync test. Every kind's host why passes the fence (PR #179 N-02's test covers them). |
| The reply | A continuity flag quotes the **later** side as every flag does (`original`, `before`, `after`) and the **earlier** side in `earlier` (`{ "original", "before"?, "after"? }`), with `why` (the two facts side by side) and `holds` (`earlier`, `later` or `neither`: which one the rest of the chapter keeps, when it keeps one). It has **no `suggestion`**: one way it could go would pick a side, and the note never says which is right. A `suggestion` on a continuity flag is a field its format does not define: ignored and counted. A flag with no `earlier`, an `earlier` with no quote or a quote over the ceiling, or a `holds` outside its three values is malformed. |
| Placing a pair | **Both sides are anchored by host code**, each by its own quote and context. The pair is dropped when either side does not anchor once, touches a protected placeholder, or touches speech; when the two overlap or the earlier side does not come first (counted as unanchored); or when they stand in different sections (counted as `acrossBreak`, below). The flag sits on the later side, and a selection run shows a pair whose later side is in its selection, wherever the earlier side is. |
| Scene breaks | **The Lightbox's Sections detector moves to a shared home** (`utils/chapterSections.ts`, `detectChapterSections`, with neutral types in `shared/types/chapterSections.ts` that the Lightbox's message types name). So does the blank-line paragraph rule it reads (`utils/blankLineParagraphs.ts`, `splitBlankLineParagraphs`). `splitLightboxParagraphs` keeps its rule id and returns what it did, so a saved board's fingerprint holds. Draft Edit takes no Lightbox infrastructure. A section starts where the detector says: headings, else scene breaks, else chapter lines. A marker any line of whose syntax starts inside a protected region (a setext heading's underline included) is left out before the signal is chosen (PR #180 F-01 and its re-review). **Host code drops a pair a section start divides**, anywhere from its earlier side's start to its later side's end, when the reply is placed and again in the settled live text (F-02, F-03). A continuity request lists the lines that open each section after the first (`breaks`), in order, so the model need not guess what the host reads as a break. |
| Dialogue | **Left alone on both sides** (`CRAFT_FLAG_LEAVES_SPEECH.continuity`): a pair either side of which touches speech is dropped. Characters lie and misremember, so a narration fact is never flagged against a spoken one. The prompt asks the model to read dialogue as context only. |
| The port: related ranges | **`DocumentAnnotation` gains `related?: readonly { start; end; message }[]`,** in the same document. `shiftRanges` moves each related range through the writer's edits as it moves the flag's own, and drops the annotation when an edit touches either. A run's issues carry the same (`related`, with each side's `original`), so `moveIssues` drops a pair whose either side changed, and the live text's protected regions and speech are checked on both sides. In VS Code, `VsCodeIssueAnnotator` shows each as `DiagnosticRelatedInformation`, which the Problems panel and the hover list under the flag. |
| What a flag says | The `why` (the two facts side by side), then the host's line for `holds`: "The rest of the chapter keeps the earlier version." or "The rest of the chapter keeps this version.", or nothing for `neither`. The related range's message is host text: "The other side of this pair: “…”", the earlier quote clipped to 60 characters. There is no phrase count: a phrase counted across a chapter says nothing about a contradiction. |
| Which categories run | `proseMinion.craftFlags.categories` gains `continuity`. All four are on by default until the fixture run decides each one's default. |
| Cost | One call per category: four by default, all priced in the confirmation. |
| Not in this part | Continuity across chapters: a story bible, queued separately. Slice 3b's word list is its first piece. |

**PR #180 review (Astra), as built:**

- **F-01: protected text never decides which markers divide the chapter.**
  `chapterSectionStarts` used to choose the signal from every paragraph and
  only then drop starts inside protected text. A heading in a fenced code
  block made headings win, was then dropped, and the real scene break was
  never read. `detectChapterSections` now takes an optional `ignored`
  predicate: a marker that starts inside protected text marks nothing and
  fires nothing, and the signal and heading level are chosen from the rest.
  The Lightbox passes none, so its lane reads exactly as before. A section's
  start is the line its marker starts on: its paragraph's first line, or the
  line after front matter's closing line in the same paragraph.
  **The re-review:** prose directly over a fenced block's `---` read as a
  setext heading, its underline protected, and hid the real break. The
  predicate is now asked with every line a marker's syntax spans (a setext
  heading's text lines and its underline), and a marker any of whose lines
  starts inside protected text is left out. A heading whose title holds code
  past its first character keeps its place. A setext heading directly under
  a comment or code block in the same paragraph is left out with it, under
  the paragraph model's stated limit. **The second re-review:** a line was
  read at its raw start, so an indented comment (`  <!-- a note -->`) read
  as its unprotected indentation. Each line is now read where its syntax
  starts, past spaces and tabs; a section still starts at its marker's line.
- **F-02: a section the writer adds during the run divides a pair too.**
  After the settle, once protected text and speech are read again, the live
  text's sections are read (`withinOneSection`, only when a pair is left).
  A pair a live section start divides is dropped as `acrossBreak`. Each pair
  follows its own sides through the edits; nothing is searched again.
- **F-03: the whole pair lies in one section.** The rule read only as far
  as the later side's start, so a later quote that began before a break and
  held the fact after it was shown. One predicate, `spansSectionStart`, now
  reads from the earlier side's start to the later side's end. Placement
  uses it on the gesture's sections (the ones the reply was read with) and
  the settled check on the live text's.
- **N-01: `holds` is one of its own values.** It was checked with `in`, so
  `constructor` or `__proto__` decoded. It is now read from a `Map`, and an
  inherited name is malformed.
- **N-02: linear section work, and none when continuity is off.**
  Protected regions are sorted and merged, so section starts and break lines
  each walk them once (a cursor) instead of once per section. A run whose
  categories leave out continuity reads no sections at gesture or settle.
  Counted-read tests hold the work linear: 2,000 headings holding code take
  about 9 reads each, where the quadratic walk took about 6,000,000 reads.

## Amendment 2026-10-27: reasoning levels for Proofread and Craft Flags

**Why.** On 2026-10-27 a Proofread chunk on the default model came back cut
off mid-string. Its recovery sidecar recorded `finishReason: "length"` and
4,000 completion tokens, the whole ceiling, against a saved reply of 1,155
characters: about 3,700 tokens went to the model's hidden reasoning. Neither
pass sent a reasoning setting, so each model reasoned as its own default
chose, and a reasoning model could spend the reply's whole ceiling thinking.
Cut replies stay rejected, never salvaged (D6): the fix is the cause.

The writer decided the shape (2026-10-27): a reasoning level per pass, set
apart from the reply's own ceiling, named rather than counted, Proofread
`light` and Craft Flags `standard` by default, these two passes only.

| Decision | Change |
|---|---|
| Levels | **`off`, `light`, `standard` and `deep`** (`REASONING_LEVELS`, in the domain). Each but `off` names a thinking budget in `PROMPT_BUDGETS.reasoning`: 1,024 tokens (the smallest Anthropic accepts), 4,000 and 12,000. Named, not counted: only some models honor a token count (below), and a level reads sensibly on all of them. |
| The request | **The reply keeps its own ceiling; thinking gets a budget on top.** `off` sends `reasoning: { effort: 'none' }` with the pass's reply ceiling as `max_tokens`. Any other level sends `reasoning: { max_tokens: <budget> }` and `max_tokens` = the reply ceiling + the budget (`reasoningRequest`). Proofread's reply ceiling stays 4,000 tokens and Craft Flags' 8,000. |
| Across models | **A level is a request, never a guarantee.** OpenRouter normalizes `reasoning` across providers: a model that takes a token budget (Anthropic, Gemini, some Qwen) is held to it closely; one that takes only an effort (OpenAI's reasoning models, Grok) gets the budget as an effort, roughly; one that always reasons (DeepSeek R1, Kimi K2 Thinking, some GLM and Qwen variants) may ignore a budget, and one the catalog marks `reasoning.mandatory` rejects `off` outright (next row); one that does not reason ignores the setting. Nothing below depends on a budget being honored. |
| A model that always reasons (PR #181 F-01) | **`off` is refused, never sent, on a model the catalog marks as always reasoning.** OpenRouter's catalog gives a model's reasoning options; one with `reasoning.mandatory: true` rejects `effort: 'none'`. At `off`, each pass asks the live catalog (`ReasoningCatalog`, `liveCatalogReasoning`, over `OpenRouterModels.getCachedAlwaysReasons`) about the exact model it sends to, and on a mandatory one sends nothing and says why in host words: "Proofread sent nothing: the model catalog says … always reasons, so it cannot be asked for reasoning off. Set `proseMinion.proofread.reasoning` to light or higher, or choose another model in `proseMinion.proofreadModel`" (Craft Flags names its own two settings). It never sends a request the provider will refuse, never lets the model think anyway, and never picks another level or model for the writer. **Which model:** Proofread reads its engine's model once at the run's start and sends every chunk to it (`AgentRunOptions.model`), so the model checked is the model sent, and a model chosen mid-run takes the next run. Craft Flags asks about the model its estimate priced before the confirmation is shown (`plan` returns `reasoning-required`, with no confirmation), and again in `flag`, about the approved model, before any of its calls is sent, since the catalog may be read in between; a model chosen while the confirmation is open never receives the chapter (PR #177 F-01). **Only `off` asks,** so the default levels fetch nothing. **When the catalog cannot say** (offline, an unlisted model, no boolean `mandatory`, or a failed read), `off` is sent as asked and logged, and the provider's own answer stands: a refusal stops the run as any provider refusal does. The alternative was to send such a model its lowest effort instead, and say so; refusing was chosen because it decides nothing for the writer. |
| Reasoning tokens | **Measured when reported.** The client reads `usage.completion_tokens_details.reasoning_tokens` onto each call's result, and `ExecutionResult.reasoningTokens` carries the final call's. **Never `TokenUsage`:** the Workshop session shape and the Lightbox board codec list usage fields exactly, and a persisted format does not change for a diagnostic. |
| A reply the thinking cut off | **Said in host words.** A reply that reaches the ceiling with reported reasoning tokens over half its completion tokens is rejected with "the model spent N of M output tokens thinking and reached the ceiling; lower `proseMinion.proofread.reasoning` (or `craftFlags.reasoning`) or choose another model", in the log line and the recovery sidecar's `rejection`. Otherwise the rejection names the ceiling as before, now the request's whole `max_tokens`. |
| Settings | **`proseMinion.proofread.reasoning`** (default `light`) and **`proseMinion.craftFlags.reasoning`** (default `standard`): enums of the four levels, read at the gesture and carried on the pass (`reasoning`), as the spelling convention is. A value outside the enum reads as the pass's default. A sync test holds the manifest's enums and defaults to the domain's. |
| Craft Flags' estimate | **Typical thinking counted.** Each call's output is priced at its typical reply plus half its level's budget, still "≈ $…", never a cap. The fixture run revisits both numbers. Proofread prices nothing, as before. |
| Scope | **These two passes.** Every other model scope sends no reasoning setting and keeps its model's default. A level belongs to the request, never the model: Craft Flags following the assistant model shares only the model id, so its level never reaches the Workshop. Another scope can take a setting of its own later, with the same levels. |
| To confirm | The names `reasoning.max_tokens`, `effort: 'none'` (where a model supports it) and `completion_tokens_details.reasoning_tokens` are OpenRouter's, as the PR #181 review confirmed from its reasoning documentation on 2026-10-27 (the build container cannot reach it). The writer's acceptance pass runs one Proofread chunk at `off` and one at `light` on the default model and reads both sidecars or log lines, before the release. |

## Amendment 2026-11-27 — Craft Flags reasons when available

Okey chose reasoning for each Craft Flags category because a line-level craft
judgment needs context. The writer sets its depth to Light, Standard or Deep.
Standard is the default. The existing setting key remains valid and a previously
saved `off` value resolves to Standard at the point of use. The extension does
not rewrite user settings. Proofread and the helper each retain their own policy.

The default Craft Flags model follows Assistant to Claude Sonnet 5.5. The
OpenRouter catalog marks that model as requiring reasoning. A writer can
continue to choose a separate Craft Flags model. If the catalog identifies
that model as lacking reasoning support, the pass can run with its ordinary
reply ceiling. The estimate and the request must agree on the model, the
reply allowance and whether a reasoning budget applies. The confirmation binds
that budget to the model the estimate priced. If the catalog is unavailable
or cannot identify support, the pass requests the selected budget and records
the uncertainty in the Output channel. The provider can accept the request or
return its normal refusal.
[OpenRouter catalog](https://openrouter.ai/api/v1/models)

## Amendment 2026-10-28: PR #183 review (integration)

The aggregate review of `epic/lightbox` into `main` found two Draft Edit
defects that slipped between guards each slice had made separately. Each
changes a decision above:

| Finding | Decision |
|---|---|
| F-01: a spelling fix to a reference link's label sent it to another definition | D4 step 2, D6: **a full reference's label is protected** (`[text][label]`: the second bracket, read as CommonMark reads a label, never across a blank line or another `[`; the scan reads on inside it, so a code span there still binds tighter and `[a][b][c]` protects both labels). A collapsed or shortcut reference (`[label][]`, `[label]`) shows its label as its text, so it stays prose, and **the structure check compares where every link and image goes**: its resolved destination and title, read with the document's own definitions, before and after (`markdownStructure.ts`). `[teh]` → `[the]` with both defined is refused, and flagged; a case-only change that resolves to the same definition, and any fix to a link's or image's visible text, still lands. Both checks run at placement and again on the live text in the applier, so a quick fix is held to them too. |
| F-02: a long-file Proofread took its watch after the confirmation | D3, D5: **Proofread's gesture is held, as Craft Flags' is** (PR #177 F-02). `DraftEditUseCase.begin` takes it synchronously at the gesture (the busy check, the masked chunks, the watch at the gesture's version, a selection's kept flags) and returns the plan the confirmation reads; `run(gesture)` sends it once; `release` ends it unsent, and the command releases it however it ends. A lifetime that ended while the writer decided (a close and reopen at the same URI, version and language, or a language change) sends nothing (`changed`), so a direct Fix never writes into it. The pass is also asked in the turn each chunk starts (`ProofreadRunRequest.stillCurrent`), so a lifetime that ends mid-run starts no more chunks; the settle still reports it closed. An edit the writer makes while the confirmation is open is followed, as one made while the model works is; before, it refused the run. The accepted #172 limit is untouched: it begins only once a review is submitted. |

## Out of scope (follow-ups)

- Apply Recommendations and Apply Variation (D11; Feature: Workshop Apply to
  Draft).
- CriticMarkup export and accept/reject, if portable in-file marks prove
  useful.
- A deterministic narrative-tense baseline: built in Slice 3b, part 1
  ([Amendment 2026-10-26: Slice 3b](#amendment-2026-10-26-slice-3b-proofread-coverage)).
- A project word list (character and place names) to suppress false
  spelling flags: built in Slice 3b, part 2
  (`proseMinion.proofread.wordList`).
- Craft flags (cliché, gesture strain, in-chapter continuity, register
  shift), flags with a recommendation that never edit: Slice 3c, a second
  pass, *Craft Flags*
  ([Amendment 2026-10-26: Slice 3c](#amendment-2026-10-26-slice-3c-craft-flags)).
  Cliché is part 1; the other three follow.
- Continuity across chapters (a story bible).
- Draft edits on `manual` Workshop excerpts (no document to write).
- Proofreading several files or a folder in one run.
- Persisting flags across reloads (decided against).

## Addendum, 2026-12-15 · A priced flag run from Workshop

[Draft Edit runs, P2 and P6–P8](../../.todo/features/feature-workshop-persona-draft-edit-runs/README.md)
extend D3 and D5. The [Workshop card](2026-11-19-workshop-persona-tools.md#addendum-2026-12-15--a-persona-asks-for-a-draft-edit-run)
can ask for **Proofread and Flag** or **Craft Flags** on one authorized file.
Fix, review and quick fixes stay with the writer in the editor.

**One way to start each pass.** `extension.ts` builds one `DraftEditRunStarter` for
the window and supplies it through `CoreServices`. The port takes the host's
resolved target, scope and pass, returns an estimate, and accepts Run against
that estimate with a cancellation signal. Its implementation shares the start
functions with `proofreadAndFlag` and `runCraftFlags`, including the same
busy checks, watches and flag owners. The card supplies confirmation. The
commands keep their own prompts and selection rules. Workshop sees counts and
outcomes. Keep the editor and annotation ports, both use cases and the applier
out of Workshop in `boundaries.test.ts`.

**What the price covers.** Estimate can load a buffer without showing it.
Use its live text, unsaved changes included, and keep an opaque identity for
that document object on the host. Pricing sends no model request and holds
no busy claim while the writer decides. Proofread prices the masked chunks,
including each chunk's prompt and context. Craft Flags prices one call per
admitted category over the passage its command would read. Both show words,
requests, model and approximate cost. Use the selected tier's rates, estimated
input tokens, typical output and the applicable reasoning allowance. The
price is an estimate. If rates are unavailable, offer Estimate again and
keep Run unavailable.

The host's `planKey` binds the file identity, document lifetime, version,
language, text digest, whole file or verified range, pass, spelling convention,
normalized word list, enabled and chosen categories, model, requested and
effective tier, reasoning choice and support, calls, token assumptions and
rates. Equal displayed totals can cover different work. Each call uses the
approved model, routing and reasoning, including Proofread's later chunks.
Reading the engine's current model again could send the chapter
to a model the writer never approved.

**From Run to the watch.** Open beside Workshop with `preserveFocus`. Check
the returned editor's document against the authorized target and its priced
lifetime. Another editor can still be active. In one synchronous turn read
that returned document and the pass settings and call `begin`, watch included.
Use the card's scope even if the editor has another selection.

Replan on the held gesture. After pricing, check the live version and settings
again, the watch, the approval and the room's right to start. A changed plan
returns `price-changed` with a fresh estimate where possible. It takes another
press. A failed open, ended watch, lost authority or Stop sends nothing.
Dispatch `run` once on that gesture, with no await after the last check.
Release in `finally` on every exit, including refusal and thrown failure.

After dispatch the document owns the run. The watch follows edits and
`stillCurrent` guards each call. Closing, reopening or changing the language
ends that lifetime. No further calls start and no flags land on a successor.
A whole-file pass replaces its own flags. A lines pass replaces only those
overlapping the range at the gesture, keeping only outside flags still shown.
Neither revives a cleared or dismissed flag or disturbs the other pass.

Extend both command lifetime tests with focus left elsewhere, an edit during
pricing, a reopen at the same URI and version, and a changed model or tier
at the same price. Assert zero stale calls, release on every exit, one send
per approved call, and the surviving flags after Clear and a selection run.

## Addendum, 2026-12-15 · Keep Cancel with the document

A pass can outlive its Workshop tab. Give each dispatched card run the
command's cancellable VS Code progress notification. Name the pass and
the opened document so the writer can distinguish simultaneous runs.
Estimate, repricing and refusal open no notification.

Start the approved gesture synchronously as above. Progress observes that
same promise. A delay or failure in the notification cannot postpone the
handoff, start a second pass or release the watch early. Cancel reaches
the same controller as Stop on the card. Remove the listener when the pass
settles. A late Cancel has no effect on a later run, even at the same URI.

Exercise both passes with the tab closed and the room replaced. Check
completion without intervention, cancellation from the notification alone,
and an old Cancel while the replacement room is running.

## Amendment 2026-12-22 · A level asks for an effort where the model lists one

**Amends** the 2026-10-27 amendment's request shape. The levels, their
defaults, Off's refusal on an always-reasoning model and Craft Flags' reading
of a historical Off are unchanged.

A level was sent as `reasoning.max_tokens`, on top of the reply's ceiling, so
that thinking could not take the reply's room. The Claude 5.5 models don't
hold to that number: on a writing tool's prompt, Haiku 5.5 thought for 9,703
tokens on a budget of 1,024, and Sonnet 5.5 for 14,000 on 4,000. Neither pass
was cut off in its own live runs, so this is preventive ([evidence and the
shared rule](2026-07-10-agent-run-engine-and-resource-catalogs.md#addendum-2026-12-22-thinking-gets-its-own-allowance), T4).

- `light`, `standard` and `deep` send the effort `low`, `medium` and `high`
  when the catalog lists it, with that effort's allowance on top of the reply.
- A model that lists no efforts, isn't in the catalog, or is stated to honor
  a budget keeps the token budget exactly as before.
- Every level now reads the catalog once before a run, not `off` alone.
- An approved run sends the very request its estimate counted (`ask`), whatever
  the catalog says by then.
- An estimate counts the level's typical thinking: a quarter of an effort's
  allowance, or half a budget as before. Its confirmation says that thinking
  can cost more than shown.
