# ADR 2026-11-05: Personas Propose Edits to Project Files

**Status:** Accepted (2026-11-10), after Okey's live pass. Proposed 2026-11-05,
revised the same day after the PR #226 review
([how each finding is settled](#pr-226-review-how-each-finding-is-settled)).
The pass's answers amended D8 (transient refusals retry) and D11 (a row in
Conversation settings) on 2026-11-06.
- **Scope (Okey's choice):** project notes **and** chapter drafts
  ("option B"). Autonomous editing is out of scope; D12 keeps a seam for it.
- **Q1–Q5:** Okey handed the implementation to the coordinator, who took the
  recommended defaults ([below](#defaults-taken-2026-11-05)). The live pass
  kept all five.
**Date:** 2026-11-05
**Epic:** [Workshop Persona File Edits](../../.todo/archive/epics/epic-workshop-persona-file-edits-2026-11-05/README.md)
**Extends:**
- [ADR 2026-10-21: Draft Edit](2026-10-21-draft-edit-engine-and-document-write-back.md):
  its applier becomes the document write path for persona edits too, with
  a structure mode and a check on every attempt (D7).
- [ADR 2026-11-04: Workshop Project Memory](2026-11-04-workshop-project-memory.md),
  addendum of 2026-11-05 (Slice 6c): its edit grammar and exactly-once
  anchoring move to a shared planner. Memory's own persistence is unchanged.

**Supersedes in part:** [Workshop Apply to Draft](../../.todo/features/feature-workshop-apply-to-draft/README.md)
(a feature note, never an ADR). Its target rules become D5's prose policy.
Its Apply Variation becomes a later use of the gateway (D7).

## Context

What already exists:
- **Personas read project files.** `resource.catalog`, `resource.search` and
  `resource.read` address a file by `<group>` and `<path>`: a
  `ConfiguredResourceRef` in one of `CONTEXT_PATH_GROUPS` (`characters`,
  `locations`, `themes`, `things`, `chapters`, `manuscript`, `projectBrief`,
  `general`).
  - That address is a display key, not an identity.
  - `ContextResourceResolver` walks the groups in order and every workspace
    folder within each. It keeps the first match of a relative path,
    case-folded, so a file has one group and one root even when it matches
    several.
- **Personas propose memory edits.** Since Project Memory Slice 6c, a
  persona's trailer can rewrite a field, replace quoted text, or append or
  prepend.
  - The host anchors each quote exactly once (`WorkshopMemoryEditAnchor`).
  - An edit token covers every field the edit overwrites, so a note changed
    meanwhile refuses the edit.
  - An edit always waits for the writer.
- **Draft Edit writes the writer's documents.** `DraftEditApplier` →
  `DocumentEditor.applyEdits`:
  - one change, as one undo step;
  - checked against the version it was placed in;
  - never saved;
  - read back from a watch, never trusted.

  It works only on an open document. Its Markdown check
  (`editsChangingStructure`) keeps paragraph boundaries too, which is right
  for Proofread.
- **The excerpt records its source.** `WorkshopExcerptSource.file` and
  `editor-selection` keep a host-authorized `sourceUri` and a display
  `relativePath`, and the excerpt keeps a SHA-256 `sourceFingerprint`.
- **Apply to Draft** (parked) designed edits to the excerpt's document. It
  was never built.

What Okey asked for:
1. Personas can change a character file or a chapter draft.
2. One gateway for editing, rather than one per feature (his question during
   Slice 6c).
3. Room to add autonomous editing later without rework.

## Decision

### D1. A persona proposes; the writer accepts

Nothing in a file changes until the writer presses Apply. This is the
memory's "Ask first", and in v1 it is the only approval (D12).

### D2. The proposal: a trailer addressed like `resource.read`, bounded

- **One frame per edited file.** A reply may end with up to
  `proposalsPerReply` frames, each `<prose-minion-file-edit>`.
- **The target.**
  - `<group>` and `<path>`, exactly as `resource.read` takes them;
  - or `<excerpt/>`, for the document the room's excerpt came from.

  Either way the host stages it to an identity (D4).
- **The operations** are the memory grammar's, minus its field names:
  - `<rewrite>` replaces the file's content (everything after its front
    matter);
  - `<find>` followed at once by `<replace-with>`, at most `editReplaces`
    pairs;
  - `<append>` or `<prepend>`, each at most once.
- **`<why>`**: one line saying what the edit is for, shown on the card.
- **Quotes, never offsets or line numbers** (Draft Edit's rule). A file
  rewritten whole takes no other operation.
- **Bounds.** All live in `PROMPT_BUDGETS.workshopFileEdits`, and a sync
  test pins the prompt's numbers to them:

  | Bound | Value |
  |---|---|
  | `proposalsPerReply` | 5 |
  | `frameCharacters` | 24,000 for a frame of replacements, append or prepend |
  | `rewriteFrameCharacters` | 34,000 for a standalone rewrite including its target, reason and markup |
  | `whyCharacters` | 200 |
  | `editReplaces` | 8 |
  | `findCharacters` | 2,000 |
  | `replaceWithCharacters` | 4,000 |
  | `insertWords` / `insertCharacters` | 400 / 4,000, for each append and prepend |
  | `rewritePromptCharacters` | 24,000 in the persona prompt and retry feedback |
  | `rewriteCharacters` | 32,000 for the new text at decoding, in saved sessions and in the writer's warning |
  | `fileBytes` | 2 MiB (any target) |
  | `rewriteFileBytes` | 32 KiB (the content a rewrite replaces) |

  Frames past the cap, malformed frames and frames while the setting is off
  are dropped and counted, and never reach the reply's text.

  **Whole-note headroom (2026-12-14).** Models estimate character counts
  imprecisely. The host accepts up to 8,000 characters beyond the requested
  length. A separate 2,000 characters allow for the envelope. The reader
  checks the absolute frame bound before decoding, then applies the ordinary
  frame bound to other operations. Earlier strict readers can reject saved
  cards whose replacement text exceeds the former 16,000-character limit.

  **Whole-file text at 64K (2026-12-17).** The [amendment below](#amendment-2026-12-17--whole-file-text-up-to-64k)
  raises the rewrite and create rows and renames `rewriteFrameCharacters`
  to `wholeFileFrameCharacters`; the table above records the earlier values.

### D3. One pure edit planner, shared vocabulary

`utils/textEdits/` holds the operations and the anchoring (built in Slice 1):
- **Input:** a text, an ordered list of operations, and its rules: a leading
  region to skip (front matter) and whether `rewrite` is allowed.
- **Output:** non-overlapping edits, each naming its operations and keeping
  each operation's own range. Or a fault per operation: `not-found`,
  `ambiguous`, `overlapping`, `conflicting-operations`, `not-allowed`.
- **Anchoring:** exactly once (`findExactlyOnce`).

What is shared, and what isn't:
- **The vocabulary is shared.** Memory edits plan through it with no
  behavior change.
- **Memory's persistence is not.** It stays `ProjectMemoryWrites` and its
  claimed storage, never a dirty buffer.
- **The document write path is shared only by Draft Edit and persona file
  edits.** Both go through `DraftEditApplier` (PR #226 N-03).
- Draft Edit's own passes keep `anchorEdits.ts`, which anchors a model's
  quote by its context.

### D4. Staging: an identity, a class and a baseline, taken once

When a reply is read, each frame is **staged** through a `FileEditStaging`
port. The reply reader calls it, and the gateway's target module implements
it. Staging is host-only and needs no writer action.

1. **Every candidate, not the first.** The resolver gains a read that keeps
   every match: each workspace folder, relative path and group that matches,
   with its absolute path. Its existing catalog is unchanged. The containment
   and symlink checks (`safeWorkspaceResourceSize`) apply to every candidate.
2. **One physical file or a refusal.** `{group, path}` (case-insensitive, as
   `resource.read` matches it) must name exactly one physical file. Two roots
   holding the same relative path, or two spellings on a case-sensitive
   disk, are refused as `ambiguous-target`, never given to the first root.
   The same file reached through nested roots is one file.
3. **The identity** is the file's host-authorized `documentUri` plus its
   display `relativePath`, as the excerpt's `sourceUri` is (`WorkshopExcerptSource.file`):
   - written by the host only;
   - never authorized again without current containment, symlink and
     catalog checks (D7);
   - never sent to the webview, which sees the display path and an opaque
     card key.
4. **`<excerpt/>`** is staged to the excerpt the room holds at that moment.
   - Its source must be `file` or `editor-selection`, with a `sourceUri`
     inside a workspace folder. A `manual` excerpt is refused as
     `excerpt-not-a-file`.
   - The identity is that document, kept as staged. A later excerpt never
     retargets the card.
5. **The class** (D5) is computed from the identity.
6. **The baseline** (D6) is read.

A staging refusal becomes a card in `refused`, with the host's reason. The
writer sees what the persona tried, and nothing can be applied.

### D5. Policies by class, decided by identity

**The class is decided by identity, never by the trailer's group.** A file is
**prose** when any of these holds:
- any of its memberships is `chapters` or `manuscript`, counted over every
  group whose patterns match it, through every root containing it (nested
  roots included);
- it was staged from `<excerpt/>`;
- it is the room's excerpt document at staging or at Apply.

Every other file is **notes**. The class is computed again at Apply (D7), and
a file that turned prose since staging gets prose rules.

| | Prose | Notes |
|---|---|---|
| `rewrite` | Refused | Allowed, after front matter, within `rewriteFileBytes`. Refused when the content holds protected syntax (links, images, code, HTML), with a reason that asks for replace edits instead (N-02) |
| `find` / `replace-with` | Allowed | Allowed |
| `append` / `prepend` | Allowed, each within `insertWords` and `insertCharacters`, and a plain paragraph | Allowed |
| Line breaks | Allowed | Allowed |
| Structure mode (D7) | `prose-paragraphs` | `free` |
| Protected regions | Never touched | Never touched |
| Rewrite ceiling | Yes (below) | None |

**Structure modes.** The applier's policy gains `structure`, replacing
`preservesMarkdownStructure` (F-05):
- **`strict`:** today's `editsChangingStructure`, unchanged. Proofread and
  Craft Flags keep it, and their tests keep their expectations.
- **`prose-paragraphs`:** plain paragraphs may split, merge, appear or go,
  meaning blank-line boundaries between plain paragraphs are free. Everything
  else compares as in `strict`:
  - headings, lists, block quotes, code blocks, tables, thematic breaks and
    HTML blocks (kind, order, nesting);
  - inline links and images (destination and title), code spans, autolinks
    and inline HTML.

  Emphasis and strong emphasis may change. An added paragraph that is a heading, a list or any other non-paragraph
  block is refused.
- **`free`:** no structure comparison. Protected regions still hold.

**The rewrite ceiling** (prose only; F-06). It is measured on the live text
at every attempt:
- `replaced` is the characters (UTF-16) the replace edits change: for each
  replace, its quote minus the start and end it shares with its replacement,
  summed;
- `touched` is the total characters of the distinct blank-line paragraphs
  (`splitBlankLineParagraphs`) that any replace range overlaps;
- the apply is refused as `rewrite-ceiling` when
  `replaced > rewriteFloorCharacters` (300) and
  `replaced > rewriteCeilingShare × touched` (0.6);
- insertions are not counted toward it; `insertWords` bounds them, words
  being `/\S+/gu` matches.

**`FILE_EDIT_TARGET_POLICIES`** is data keyed by class, the way
`DRAFT_EDIT_PASS_POLICIES` is.

### D6. Baseline and freshness

At staging the host reads the target as it stands: the live buffer when the
document is open, else the file. It records `baseline`, the SHA-256 and
length of the **content** (the planner's content: after front matter,
surrounding whitespace trimmed). The rules at Apply, checked on every
attempt:

| Operation | Fresh when |
|---|---|
| `rewrite` | The live content's SHA-256 equals the baseline. Otherwise the card is `stale`. |
| `replace` | Each quote is found exactly once in the live text. Otherwise `stale`. Edits elsewhere in the file don't stale it (product rule). |
| `append` / `prepend` | Always: they overwrite nothing. D8's claim prevents a second landing. |

A frame's operations must all be fresh.

**Resource quotes (2026-12-14).** Staging prefers a literal match in the
live text. If absent, it can undo one layer of the resource reader's
`&amp;`, `&lt;` and `&gt;` escaping when the decoded quote occurs exactly
once. In the replacement, each escape must match an occurrence in the
quote by spelling and at least one adjacent word with its exact spacing.
Two matching neighbors outrank one. Each occurrence must be the other's
unique best match. The spelling already in the file competes with the
escaped spelling. If it ties or wins, leave the escape literal. This also
holds for nested escapes (`&amp;lt;` competes with `&lt;`). The card, saved
session and Apply use this one pair. Apply always requires an exact match.

**The card's before and after for a rewrite** come from the host on request
(D9). The host returns them only while the baseline holds; otherwise the card
turns `stale`. The writer always reviews the text actually being replaced.

**The baseline is the host's, not the persona's.** A persona may propose a
rewrite without having read the file. The baseline and the card's
before/after make that visible.

**After a reopen.** The baseline persists (D10), so Apply after reopening a
saved or imported session checks the live text again.

### D7. The gateway's apply

`ProjectFileEditGateway` (built only in `extension.ts`, reached through
`CoreServices`) applies a staged proposal. The handler's claim (D8) is
already held when it runs.

1. **Re-authorize the recorded identity:**
   - it lies inside a current workspace folder, with no symlink segment
     (the resolver's checks);
   - it is still a member of the catalog, read fresh with every candidate.

   If not, it is refused as `no-longer-configured` or `outside-workspace`.
2. **Recompute the class** (D5).
3. **Open the document** (`DocumentEditor.open`: in VS Code,
   `openTextDocument`, not shown) and read the live snapshot. Its URI must
   equal the identity.
4. **Plan** with D3's planner, then check freshness (D6) and the policy
   (D5).
5. **The last dispatch boundary** (D8): the durable `applying` checkpoint is
   acknowledged, then the authority predicate holds, with nothing awaited
   between them and the applier's call.
6. **Apply through `DraftEditApplier`**, with the class's `allowsNewlineChanges`
   and `structure`, and a `beforeAttempt(snapshot, edits)` callback.
   - The applier runs `beforeAttempt` synchronously, **immediately before
     every `applyEdits` call**, its internal direct retry included. A
     refusal writes nothing and makes no further attempt (F-06, F-04 re-review).
   - `beforeAttempt` checks two things, both synchronously:
     - **the authority predicate:**
       - the handler's claim is held;
       - the room generation captured at the action (`readRoomRevision()`)
         is unchanged;
       - the setting is still `ask`;
       - the **authority epoch** captured at re-authorization is unchanged.
         The epoch is a counter the host bumps on any workspace-folder
         change or context-path setting change (a `FileEditAuthorityEpoch`
         port), so a membership or root change between attempts refuses
         without an await.
     - **the text:** freshness, the ceiling, the insertion bounds and the
       structure mode, on the live text and the moved edits.
   - An attempt refused after an earlier one wrote nothing reports nothing
     landed. One refused after a partial landing reports what landed.
   - This changes nothing for an existing Refactor Preview: no command is
     sent to it (ADR 2026-10-21's accepted limit).
7. **Report what landed, by operation**, from the applier's result:
   - applied ids landed;
   - `notApplied` didn't;
   - `unknown` is unknown;
   - refusals carry their reasons.
8. **Show the document.** When something landed and the document isn't
   visible, it is shown in a preview tab, so the writer sees the dirty buffer
   and saves or undoes it.

The gateway and Draft Edit's runs are the only callers of the applier, and
only the applier calls `applyEdits`. No Workshop module reaches
`DocumentEditor`. `boundaries.test.ts` pins all three.

### D8. The claim, duplicates and outcomes

- **The claim.** On an Apply, Review in editor… or Decline message, before
  anything is awaited, the handler captures the room generation
  (`readRoomRevision()`) and takes a claim keyed by
  `(roomGeneration, turnId, index)` in a host map it owns.
  - A session reopened or imported mints a new generation, so an action from
    the old one can never continue into it, even with matching ids
    (F-04 re-review).
  - Outcomes are owned by that generation too: an outcome for an earlier
    generation is logged (counts) and dropped.
- **Duplicates join.** A second Apply or Review while claimed, with the same
  or a different request id, joins the claim, and each request gets the one
  outcome.
- **Decline while claimed** is answered `applying`, and nothing changes.
- **A terminal card replays its state.** Apply or Decline on one writes
  nothing. Operations always come from the host's stored proposal, never
  from the request.
- **`applying` is durable before the write** (F-04 re-review).
  1. **A checkpoint with a result.** The card's state becomes `applying`.
     The handler then calls the session service's
     `checkpointFileEdit(generation, turnId, index)`, which writes the room's
     recoverable checkpoints now and returns `{ ok: true }` only when every
     one of them holds that exact `applying` state:
     - `current.json`, always;
     - the named session file too, when the room is named, since Open
       restores it.
  2. **Anything else is a refusal.** The checkpoint answers
     `{ ok: false, reason }`, and no document write happens, when any of
     these holds:
     - a write fails;
     - the store is unavailable;
     - a mirror fails;
     - the room generation moved;
     - a persona run is active, during which autosave defers capture. The
       card says "Apply after the current reply finishes".

     A `flush()` that merely resolves is never taken as success. The card
     returns to `pending`. Its revert is best effort, and a stale `applying`
     reads as `unknown` on reopen, which is safe.
  3. **Then the boundary.** The authority predicate (D7.6) runs, with nothing
     awaited before the applier's call. A failure here returns the card to
     `pending`, with nothing written.
- **A room replaced after dispatch.** Its outcome is logged (counts) and
  dropped. The durable checkpoint holds `applying`, which reads as `unknown`
  when reopened.
- **States.**
  - `pending`: may be applied or declined.
  - `applying`: transient; persisted only around a dispatched write.
  - `applied`: every operation landed.
  - `partial`: some operations landed and the rest didn't, by operation. For
    example, entries left unticked in Refactor Preview.
  - `declined`: the writer declined the card.
  - `stale`: D6.
  - `refused`: staging or policy refused it, with the host's reason, and
    nothing was written.
  - `unknown`: the applier reported `unknown`, a preview's document closed or
    changed language during review (VS Code's accepted limit, ADR
    2026-10-21), or the card was found in `applying` on reopen.
- **No blind retry.** `unknown`, `partial`, `stale` and `refused` offer no
  Apply; the writer asks the persona again. A discarded Refactor Preview
  (`declined` from the host) wrote nothing, so the card returns to `pending`.
  - **Amended 2026-11-06: transient refusals where nothing was written
    return to pending (Okey, 2026-11-06).** Two more refusals return the
    card to `pending`, through the same path as the boundary refusals, so
    the next flush persists `pending` over the durable `applying`:
    - `catalog-unreadable` at Apply (the gateway's candidate read failed);
    - `host-failed`.

    The answer carries the reason, so the writer reads why beside Apply
    offered again. A pending card stores no reason, so the line is not kept
    across a reload. **A retry is offered only when nothing could have
    landed.** The gateway gives `host-failed` only for a failure before the
    applier is let through to `applyEdits` (marked in `beforeAttempt`,
    immediately before every call), or for a read-back that found nothing
    landed and nothing unknown. A failure after `applyEdits` was called may
    follow a landing, so it reads `unknown`, by operation, with no Apply.
    Once the read-back has settled what landed, a failure to show the
    document (D7.8) keeps that result, `applied` or `partial`, with
    `revealed: false`. Neither offers Apply, so a retry can't follow (PR
    #236 N-01). A crash between the checkpoint and the flush still reads
    `unknown` on reopen, which is safe. Every other refusal (`unreadable`
    among them) stays terminal.
- **Preview.** No command is ever sent to Refactor Preview: no discard.
- **Shutdown.** Claims are not awaited at deactivation, since a preview may
  wait on the writer indefinitely. The acknowledged `applying` reads as
  `unknown` after a reload.

### D9. Cards in the thread

Each proposal is a card under its bubble:
- **What it shows.** The file's display path and class ("chapter" or "note"),
  the `<why>`, and each operation:
  - replace: its find and replace-with, as a word-level diff;
  - append or prepend: the added text;
  - rewrite: before and after, from the host's preview route
    (`WORKSHOP_FILE_EDIT_PREVIEW`), which answers `stale` when the baseline
    no longer holds.
- **Actions,** offered only while `pending`:
  - **Apply** applies directly (`review: 'direct'`); the card was the review.
  - **Review in editor…** goes through Refactor Preview (`review: 'preview'`).
  - **Decline.**
- **Copy replacement** is available for nonempty replacements on cards
  blocked by protected Markdown or a missing quote. On a `partial` card,
  only a nonempty replacement marked `not-applied` offers it. The saved
  outcome covers both blocked and unticked changes. Copy uses the existing
  clipboard route. Fenced examples retain the same protection as other
  code blocks.
- **Correlation.** Every route carries a webview-minted request id, and an
  answer to an earlier room is ignored (the #221 receipt pattern). This
  correlates answers only. D8's claim is what serializes writes.

### D10. Session state

A turn carries `fileEditProposals`, a list. The types live in
`shared/types/messages/workshop/fileEdits.ts`. Each entry holds:
- **`target`:** `{ kind: 'file' | 'excerpt', documentUri, relativePath }`,
  host-written. The webview's view omits `documentUri`.
- **`class`:** `'prose' | 'notes'`, as staged.
- **`operations`** and **`why`**.
- **`baseline?`:** `{ sha256, length }`. Absent on a card refused at staging.
- **`state`**, with an optional `reason`, and per-operation `outcomes` once
  settled.
- **`landed?`:** one record per landed operation (N-01):
  - `{ operation, before, after, contextBefore, contextAfter, versionAfter }`;
  - `before` and `after` are each at most `revertCharacters` (4,000);
  - the context is up to 80 characters on each side, which anchors a
    deletion;
  - an operation over the bound records only `{ operation, beforeSha256,
    afterSha256 }`, and is not revertible.

Codec rules:
- **Development shapes** go through `WorkshopSessionCheckpointNormalization`,
  logged and tested.
- **Release:** the schema decision is ADR 2026-07-30's, at the epic's end.
- **Transcript export** (one projection) shows a card's display path, `why`
  and state, never its operations' text or `documentUri`.

### D11. One setting

`proseMinion.workshop.fileEdits`: `off` | `ask`, default `ask`.
- **`off`** teaches nothing and stages nothing; a stray frame is dropped and
  counted.
- **When it's read:**
  - when the reply is read, deciding whether its frames are staged;
  - at the last dispatch boundary (D8): with `off`, nothing is written.
- **No other value.** v1's type has no `auto`, and no model or webview input
  can name one.
- **A row in Conversation settings** (added 2026-11-06, Okey). The Behavior
  tab's "Suggested file edits" row offers Off and Ask first. It is a draft
  applied with the others, written to this global setting the way the
  project-memory mode is: before the prompt rebuild, set back when the apply
  fails, and read back into the webview with no reload.

### D12. The seam for autonomous editing (not built)

Approval is a policy, not a code path.
- **Later, `auto`** would apply a staged proposal at once. It uses the same
  staging (D4), freshness (D6), gateway (D7) and claim (D8).
- **A mid-turn `file.edit` capability** would stage through the same port,
  with `source: { kind: 'capability', … }`. It would join
  `WORKSHOP_CAPABILITY_OPERATIONS` in a new `file` family.
- **Revert** would be an inverse request through the same gateway, using
  D10's `landed` records. Only operations within `revertCharacters` are
  revertible. Revert would refuse when a recorded `after` and its context no
  longer stand exactly once, or when protected regions or policy now forbid
  it. A partial landing is reverted operation by operation.
- **Its own authorization.** That feature chooses its authorization policy
  on its own. Nothing in v1 accepts `auto` from any input.

What keeps these additive:
- staging and apply don't care where a request came from;
- Apply is a host action keyed by a stored proposal, never a webview write;
- what landed is recorded.

### D13. Guards that never depend on the model

These are code, tested without a model:
- the bounds (D2);
- identities that are catalog-only, ambiguity-refusing and contained (D4);
- the class by identity (D5);
- the baseline (D6);
- the version guard, protected regions, structure modes and the ceiling on
  every attempt (D7);
- the claim (D8);
- the read-back.

Logs carry ids, counts and fault kinds, never the writer's text, a quote, a
path or a URI. Sentinel tests prove it for malformed, oversized and disabled
frames, for staging refusals, and for apply failures.

## PR #226 review: how each finding is settled

| Finding | Settled in |
|---|---|
| F-01 (P1) Rewrite baseline | D6. A hash of the content is staged and checked on every attempt; the rewrite's before/after comes from the host while the baseline holds; append and prepend are fresh by rule, guarded by D8's claim. |
| F-02 (P1) Target identity | D4. Every candidate is resolved; ambiguity is refused; the identity is a host-written `documentUri`, re-authorized at Apply (D7.1, D7.5); an excerpt is bound to the document it was staged from. |
| F-03 (P1) Prose by identity | D5. The class comes from every membership through every root, plus excerpt documents; it is recomputed at Apply. |
| F-04 (P2) Claim and outcomes | D8. The claim is keyed by the room generation and taken before any await; duplicates join; Decline and terminal states replay; `partial` and `unknown` exist, with no blind retry (amended 2026-11-06: `catalog-unreadable` at Apply and `host-failed` return to `pending` only when nothing was written; a possible landing reads `unknown`). After the re-review: `applying` must be acknowledged durable in every recoverable checkpoint (`checkpointFileEdit`) before dispatch; and the authority predicate (claim, generation, setting, authority epoch) runs before every `applyEdits` attempt (D7.6). |
| F-05 (P2) Markdown structure | D5's structure modes. `strict` is unchanged for Proofread and Craft Flags; `prose-paragraphs` frees plain-paragraph boundaries only. Built and tested in Slice 2. |
| F-06 (P2) Ceiling on retry | D5's exact ceiling, and D7.6's `beforeAttempt` on every attempt. The refusal witness uses a quote over the 300-character floor, with a below-floor control. |
| N-01 Revert record | D10's `landed` records, and D12's narrowed Revert. |
| N-02 Rewrite and protected syntax | D5. A notes rewrite over protected syntax is refused, with a reason; protection is never weakened. |
| N-03 Shared write path wording | D3 and Consequences: shared vocabulary, memory's persistence separate. |
| Preview is not Apply | D8, `partial` and `unknown`, with no discard command. |
| `auto` unavailable | D11 and D12. |
| Bounded input and logging | D2's bounds table and D13's sentinel tests. |

## Defaults taken (2026-11-05)

Okey delegated these. Each is the recommendation below, taken as the default
until he says otherwise.

1. **Default.** File edits are on ("Ask first"). Nothing changes without
   Apply, and a card is cheap to decline.
2. **New prose in a chapter.** Append and prepend are allowed, up to 400
   words each, and the ceiling is 60%.
   - **Added after the review:** the ceiling applies only above 300 replaced
     characters (`rewriteFloorCharacters`), so a short paragraph can still be
     replaced whole.
3. **Apply on chapters.** Apply is direct everywhere, with "Review in
   editor…" beside it.
4. **Cap per reply.** 5 files.
5. **Apply to Draft's "Apply Recommendations"** is dropped. Apply Variation
   (no model) is a later gateway use.

## Consequences

- **Shared vocabulary.** Persona edits and memory edits share one operation
  vocabulary and planner. Memory keeps its own persistence.
- **Shared document write path.** Persona edits and Draft Edit share one
  document write path. It gains a structure mode and a check on every
  attempt, with no change to Proofread's behavior.
- **Apply to Draft** needs no engine of its own.
- **The writer's draft is protected** by:
  - an identity that never drifts;
  - a class that follows the file;
  - a baseline;
  - a claim;
  - the version guard and protected regions;
  - read-back;
  - never saving.
- **Prompt cost.** A persona's reply can carry more output, so prompt budgets
  grow by the frame's teaching. That cost is paid only while the setting is
  on.
- **New seams.** `DocumentEditor` gains `open`, and the resolver gains an
  every-candidate read. A desktop host implements both.

## Alternatives considered

- **Write files directly through the `FileSystem` port.** Rejected: no undo,
  no live-buffer awareness, and it would overwrite unsaved edits.
- **Line-number or offset edits.** Rejected: models miscount, and a moved
  line silently retargets the edit (Draft Edit's rule).
- **A gateway per feature.** Rejected: several anchoring rules and write
  paths to review.
- **`{group, path}` as the identity.** Rejected (F-02): the resolver keeps
  the first root and folds case, so a root change can retarget a card.
- **A rewrite's whole before-text in the session.** Rejected for the
  baseline: a hash is enough to refuse, and the host shows the live text
  while it matches. Bounded before-text is recorded only for landed
  operations, for a future Revert (D10).
- **Turning a rewrite into minimal edits** so it can pass protected syntax.
  Deferred: v1 refuses it (N-02).
- **Autonomous editing first.** Deferred by Okey's choice. D12 keeps it
  additive.

## Addendum 2026-12-15 · Create a file in a project location

**Decided for 2.20** · [#85, C1–C12](../../.todo/features/feature-workshop-persona-new-files/README.md)
· [Slice order and live pass](../../.todo/epics/epic-workshop-create-files-2026-12-15/README.md)

The writer can review a whole new file and its missing folders, press
**Create**, then move that creation to the trash with **Remove** while it
is unchanged. The persona can only propose. Existing files keep D3–D9,
including the single undoable edit through Draft Edit and the writer's Save.

**Local desktop first.** Use Node's exclusive file operations for a trusted
local workspace and VS Code's desktop trash for Remove. D16 describes a
descriptor-based Linux implementation and the portable checks. Verify
the provider on each supported filesystem. Unsupported operations fail
closed. Okey approved the [HTML](../../.todo/features/feature-workshop-persona-new-files/design.html)
on 2026-12-15, including folder retention and recovery.

**C4 and C6, approved by Okey on 2026-12-15.** “Yes, preserve folders
when cleanup is unsafe”. Create may make missing folders in order.
Remove may trash the verified, unchanged file. If an operation cannot
prove ownership or guarantee safe folder cleanup, leave the folders in
place and tell the writer why. This applies after both a failed Create
and a successful Remove.

### D14. A fifth operation in the same trailer (C1, C2, C7)

```xml
<prose-minion-file-edit>
  <group>characters</group>
  <path>characters/supporting/the-hatter.md</path>
  <why>The Hatter needs his own note.</why>
  <create># The Hatter

It is always six o'clock.</create>
</prose-minion-file-edit>
```

- Extend the file-edit reader with a single `create` operation. Require
  `group`, `path` and D2's one-line `why` of at most 200 characters.
  Reject `excerpt`, mixed operations, repeated elements and empty or
  whitespace-only text. The limits of five proposals per reply and one
  per file cover edits and creates together, including aliases across groups.
  Keep the first by reply order, even if another check finishes first.
- Take the whole body, including front matter, indentation and line endings.
  Check its actual UTF-16 length before encoding. Show and save the same
  text that will be written as UTF-8. Reject text that cannot round-trip.
  Add `PROMPT_BUDGETS.workshopFileEdits.createCharacters` at **16,000**.
  The ordinary **24,000** limit covers the inside of the entire frame.
  Drop an overlong frame whole. Never truncate.
- Preserve [#465](https://github.com/okeylanders/prose-minion-vscode/pull/465).
  The reader first checks the absolute 34,000 limit. Only a standalone
  rewrite gets that envelope, with 24,000 taught and 32,000 accepted.
  Keep the specific size faults, literal-first CRLF quote matching and
  Copy replacement rules. Preserve D6's paired escape checks including
  competition from raw text and nested escapes. A create never passes
  through quote decoding or the text edit planner.
- D11 governs host and guest. `off` omits the teaching, drops stray frames
  and blocks writes. `ask` waits for a writer's press. No automatic mode,
  native call or edit-offer authority is added. Refuse a create in a
  directed fixes or rewrites answer before assigning the offer's intent.

### D15. One service and one resolver (C3, C11)

Build `ProjectFileCreateService` in `extension.ts` once per window, before
`createRoomServices`. Supply its narrow interface through `CoreServices`.
The room owns consent, the card and the claim. The service owns staging,
publication, Open and guarded trash. It takes the resolver, authority
epoch and a host port for the filesystem and editor checks in D16–D18.
Only the adapter knows VS Code or native filesystem operations.
`boundaries.test.ts` pins the construction, core barrel, callers and sole
owner of the mutating port. Workshop gets no filesystem write, rename,
directory creation, delete, document editor or applier access.

Stage without writing when the reply commits. Repeat authorization on
Create, Open and Remove, using the recorded target and current workspace.
Create requires an absent destination. Open and Remove require the
confirmed creation there.
Keep Restricted Mode unsupported under [Persona Tools D16](2026-11-19-workshop-persona-tools.md).
Require `workspace.isTrusted`, a desktop extension host, no
`env.remoteName` and a writable `file` root with no authority. Check
the actual folder URI before any `fsPath` conversion. Decline virtual,
remote and unsupported filesystems.

1. Inspect the original path element before trimming, normalizing or joining
   it. `readWorkshopTrailerElements` retains it. The existing target decoder
   trims first. Require a literal workspace-relative path of at most
   `workshopResource.pathCharacters` (500), with slash separators. Reject
   absolute paths, drives, URI schemes, tildes, backslashes, control
   characters, line and paragraph separators, empty segments, `.` and
   `..`. Reject ambiguous host spellings such as Windows device names
   and alternate streams.
   Use `isContextPathGroup` and `isContextResourceFile` for the group and
   the `.md` or `.txt` extension.
2. Add a prospective query to [ContextResourceResolver](../../packages/core/src/infrastructure/context/ContextResourceResolver.ts).
   It walks every root for the **named** group, using the same comma split,
   `normalizeContextPattern`, relative include and exclusion patterns as
   `forEachMatch`. Exclude `node_modules`, `.git`, `.svn`, `.hg`, `dist` and
   `out` at any depth. Allow `characters`, `locations`, `themes`, `things`,
   `chapters`, `manuscript`, `projectBrief` and `general`. A new file has
   no prose to overwrite.
3. `matchPatterns` and `listCandidates` enumerate existing files.
   `Workspace.findFiles` cannot test an absent file. Give the resolver a
   matcher for one prospective relative name. Start with literal names,
   `*` and `?` within a segment and `**` as zero or more whole segments.
   This covers all shipped defaults, including `characters/**/*` and
   `**/story-bible.md`. Use the provider's case and exclusion rules.
   Test against `listGroupFiles` on real files. If no supported pattern
   proves membership, distinguish an incomplete check from a known miss.
   Never create a probe in the project.
4. Require exactly one open project folder. The same configuration
   applies to every root. A missing folder in a second root still
   leaves that root eligible, so a matching relative name cannot identify
   a unique root. Return `one-folder` on that refusal and explain the
   requirement on the card and in help. Reject case collisions separately.
   The browse catalog keeps the first hit and cannot prove uniqueness.
   If no pattern matches, tell the persona to propose a location first.
   `WorkshopSessionStore.availability` also requires one open root for
   durable checkpoints.
5. Bind the root, existing directory identities, relative name, destination
   URI and missing parent suffix. Check containment and inspect every
   component without following links, including the root and a dangling
   final link. An existing parent must be a directory. Only an explicit
   missing-name result proves absence. During staging and Create, reject
   unreadable metadata, conflicting open buffers and any existing target.
   Never retarget a staged card when the root, membership or parent
   identities change.

### D16. What the local adapter can guarantee (C4–C6, C11)

[VsCodeFileSystem](../../apps/vscode-extension/src/platform/vscode/VsCodeFileSystem.ts)
uses recursive `createDirectory`, replacing `writeFile` and a `stat` with
no stable object id. `inspectWorkspaceResource` folds all stat failures
into `unreadable`. Keep these contracts for existing callers.

**Publication.** In VS Code 1.148.0 the disk provider's `doRename` awaits
`validateMoveCopy` before ordinary rename. A file arriving between them
can be replaced. Use a same-volume hard link from the complete private
stage to the destination, then unlink the private name. This implements
C5's no-overwrite move in two steps. The link is the single publication
point. It fails with `EEXIST` if another writer wins. Even a crash between
the steps leaves a complete destination. Never substitute ordinary rename,
copy, or a write through an empty public placeholder. Use the synchronous
[FileSystem.publishExclusive](2026-12-15-exclusive-file-publication.md)
port for this link and for restoration after a failed Remove. The
composition root supplies the same filesystem to both operations.
Without this capability, refuse before making folders or detaching a file.
Staging, authority, ownership and rollback stay with the create service.

**Directory identity.** Walk from the filesystem root one literal segment
at a time. On Linux open directories with `O_DIRECTORY | O_NOFOLLOW`.
Resolve each child through the held parent's `/proc/self/fd/<fd>` entry.
Verify that facility and the expected directory identities before use.
Compare bigint device and inode numbers plus reliable birth time, keeping
descriptors open for the operation. Use decimal strings in receipts.
Reject links, unexpected mounts, ambiguous aliases and unreliable identity
data. Rewalk the public chain and compare to the handles immediately
before and after each mutation. Hold no descriptors across a room reload.

**Directory ownership.** A successful public `mkdirSync` and the first
no-follow open are separate calls. Another process can replace even an
empty folder between them. The handle identifies what was opened. Only
a provider that identifies the created object before public exposure
may grant cleanup authority. One implementation would build the missing
suffix inside a fresh private directory on the same volume, hold each
directory open, then publish the top entry with an atomic no-replace
move such as Linux `renameat2(RENAME_NOREPLACE)`. Verify the whole chain
against the held identities after publication. Refuse an unverified
move. Node's ordinary directory rename can replace an empty directory.
`fs-native-extensions` 1.5.5 offers exchange and advisory locks. Neither
provides that move. Keep external utilities out of the adapter.

**Desktop limits, decided by Okey on 2026-12-15.** Enable this adapter
only on Linux and macOS. On macOS keep directory descriptors open and
compare each entry's no-follow metadata, native real path and open handle
at the operation. Require `O_DIRECTORY` and `O_NOFOLLOW`. Refuse missing
identity data, a redirected ancestor or a detected substitution. The
filesystem still enforces exclusive publication. Revalidation of a public
path has a check-to-call interval, so it cannot exclude a simultaneous
change by another program.

Okey accepted the [APFS evidence in D20](#d20-evidence-required-before-release-c12)
for #484. Windows lacks the needed Node no-follow
flag and has no verified NTFS pass. Refuse these operations on Windows,
including requests from an already staged or reopened card. Give a
provider explanation on the dropped suggestion and on the reopened card.
Keep Decline available. A card view never grants permission. The service
and adapter repeat the checks independently of the view. Keep edits to
existing files available under their own rules. Before enabling Windows,
verify redirects including junctions, case, Unicode, permissions, held
identities, exclusive publication and trash on its actual provider.

For directory publication, candidate native operations include
`renameatx_np` with `RENAME_EXCL` on macOS and `FileRenameInfo` with
`ReplaceIfExists` false on Windows. Verify collisions with empty folders
on the actual volume before relying on either. Neither operation supplies
empty-only trash.

**Scope of the checks.** The filesystem enforces no replacement at
publication, including against another process. On Linux the held parent
keeps child lookups anchored across a substituted link. A directory can still move
between a check and a syscall. A mismatch after dispatch means stop,
retain evidence and report uncertainty. Never repeat the operation at
the new path. The adapter relies on a trusted local account for its
private, randomly named directories. It cannot fence hostile interference
by another process using that account. Do not present these checks as a
transaction over the workspace.

**Trash.** The [public API](https://code.visualstudio.com/api/references/vscode-api#FileSystem)
describes `useTrash` as “whenever possible”. In desktop releases
1.82.0, 1.100.0, 1.118.0 and 1.148.0,
[`doValidateDelete`](https://github.com/microsoft/vscode/blob/1.82.0/src/vs/platform/files/common/fileService.ts)
rejects unsupported trash. The
[local provider](https://github.com/microsoft/vscode/blob/1.148.0/src/vs/platform/files/electron-main/diskFileSystemProviderServer.ts)
calls Electron's `trashItem` and propagates failure. Enable Remove only on
a verified trash-or-error path. Use `workspace.fs.delete` with
`useTrash: true` and `recursive: false` on D18's isolated item. Never
retry as permanent deletion. Missing trash support leaves Create usable.
The empty-directory check precedes `trashItem`. Even after detachment,
a process holding an open directory handle can add a child in that
interval. This API cannot provide empty-only folder trash.

### D17. From a press to publication (C2–C5, C8)

The card shows group, path, each missing folder, why and the complete
expandable text, initially collapsed. D8's mutation route takes only
`requestId`, `roomRevision`, `turnId`, `index` and an allowed action.
Check the action against the stored operation and state. Apply, Review
and rewrite preview cannot act on a creation. Only `pending` offers Create.

1. Claim `(roomRevision, turnId, index)` before awaiting anything. Identical
   actions join. A conflicting action while held gets a busy answer.
   Duplicates after settlement receive the recorded result. Never queue a
   second effect. Bind the action to this room, claim and card. The
   window service serializes mutations across rooms so two creations
   cannot race each other's parent cleanup.
2. Set `creating` with a host attempt id. Extend
   [checkpointFileEdit](../../packages/core/src/application/services/workshop/WorkshopSessionPersistenceCoordinator.ts)
   through `checkpointHolding`. Today's predicate checks only `applying`.
   For both Create and Remove, read back the exact card, action and attempt
   in every recoverable checkpoint, including the room's rolling slot and,
   when named, the named file first under `WorkshopNamedSessionLock`.
   A busy run, unavailable store, stale revision, failed write, mirror
   failure or mismatched read-back permits zero project mutations.
3. Revalidate D15. Capture the authority epoch before the check. At
   every mutation require the claim, room, attempt, `ask`, trust and epoch
   still current. `VsCodeFileEditAuthorityEpoch` covers roots and context
   settings. The provider checks on-disk identities separately. Repeat
   after awaits and check synchronously at dispatch.
4. Make missing parents in order. Where D16's private tree publication
   is available, record only the verified identities it published as
   owned. On `EEXIST`, preserve the competing entry and inspect afresh.
   Never replace a competitor. Stop on a link, non-directory, changed
   ancestor or ambiguous result.

   **Bundled Node adapter.** For each missing folder,
   use single-component `mkdirSync` with `recursive: false`. Inspect and
   open each directory without following links, including after
   `EEXIST`. Bind each safe observed identity for traversal. Treat every
   public mkdir result as **unowned** for cleanup, even on success.
   Record which folders may remain so D18 can explain them. Preserve
   exclusive file publication and guarded file trash independently.
5. In the target folder reserve a hidden directory with mode `0700` and
   a random host attempt id. Refuse a collision. Open a fresh private
   stage outside the catalog's extensions with
   `O_RDWR | O_EXCL | O_CREAT | O_NOFOLLOW` and mode `0600`. Write, flush
   and verify the complete bytes. Keep the handle and compare the stage
   name to it. Check the public parent chain, authority and conflicting
   buffers again, then call `publishExclusive` without yielding. A competing
   destination remains untouched and settles `exists`. An unsupported
   link fails closed. Never switch to Apply.
6. Verify the public identity against the stage and the exact byte digest.
   Unlink only the same private stage and remove its empty private folder.
   An unconfirmed publication is `unknown`. A proved publication stays
   `created` even if private cleanup or reveal fails. Report any leftover
   stage and withhold Remove while an extra link remains. On proved failure
   before publication, clean only that stage and the owned empty parents
   under D18. Never sweep by prefix.
7. Record the creation receipt and persist the result through the room
   coordinator. Open the verified URI with `ViewColumn.Beside` and
   `preserveFocus: true`. The card offers **Open** again after checking
   identity. Never undo publication to compensate for a display or
   session fault.

### D18. Remove, cleanup and interrupted actions (C4, C6, C8, C9)

**Remove needs a new press.** Require a confirmed creation and the
receipt in D19. Use D17's claim and durable checkpoint with
`removal: removing`. The attempt id also identifies this attempt's
private location for recovery. No action may consume another attempt's
private item.

1. Recheck group, root and parent identities. Open the exact regular file
   without following links or blocking on a device. Require one link.
   Compare SHA-256 and length over **all disk bytes**, including front
   matter, whitespace and line endings. Bound the read by the expected
   byte count plus one. D6's trimmed baseline omits some of these bytes.
   Equal bytes in a replacement file confer no authority.
2. Inspect `workspace.textDocuments` for this host target, including
   hidden editors and alternate spellings. `DocumentSnapshot` has no
   dirty flag. Check `isDirty`, document lifetime, version and text in
   the editor's line endings. Disk bytes still have to match exactly.
   A dirty buffer matching the bytes still blocks Remove. Repeat after
   awaits, at the move and immediately before trash dispatch. Refuse
   divergence, a new lifetime during the check or unverifiable identity.
   Never save, close or discard a buffer.
3. Reserve a fresh private directory for this attempt as in D17, under
   the verified root, outside the removable suffix and on the same
   volume. Give it one private child named `out`, covered by the existing
   catalog exclusion. This child exists only inside the new, exclusively
   owned directory. Never create, use or clean the project's build
   folders. Refuse any collision. Keep the item's original basename.
   Create a zero-byte regular file there with exclusive creation, keep
   its descriptor and verify its identity, type and empty bytes before
   the move. Only this attempt's private placeholder may be replaced.
   A populated directory can be renamed to an absent name. It cannot
   displace a regular file. Require that filesystem guarantee and never
   retry a failed rename against an empty name. Delete a leftover
   placeholder only after proving it is still the same empty file.
   Verify the detached entry against the handle, bytes and authority
   again. Never trash a replacement caught by the move. Only the verified
   private URI goes to VS Code. A new arrival at the public name survives
   even during an asynchronous trash call.
4. On a known refusal or failed trash with the item still held, restore a
   regular file with `publishExclusive` to its original verified parent. Drop
   the private link only after checking both names. If the name is taken,
   the parent changed or safe restoration is unavailable, preserve the
   held item and offer the recovery guidance below. Never
   replace another arrival. A lost answer with an uncertain result is
   `unknown`. A confirmed trash move settles removal once.
5. Walk only the known owned parent suffix, deepest first. Stop on a
   missing, unowned, changed or populated folder. Before detaching a
   folder require safe no-replace restoration and a provider that
   enforces emptiness at the actual operation. On failed Create this
   means nonrecursive `rmdir` on a proved private entry. After Remove it
   means trash that atomically refuses a populated folder. Rechecking
   the listing and passing `recursive: false` cannot provide this on
   VS Code desktop. Never permanently delete a project folder on Remove.

   **When safe cleanup is unavailable.** Leave an unowned folder in
   place and say “We couldn't verify which folders Workshop made, so
   we left them in the project.” If ownership is proved but the provider
   lacks safe folder trash, say “Another file could go to Trash with
   these folders. We left them in the project.” Where safe restoration
   is unavailable after a failed Create, explain that another folder
   could take the name. Explain a changed or populated folder separately.
   Give the reason on the affected card and describe each case in help.
   No folder move or trash request is authorized in these cases.
   The bundled adapter always keeps public folders. Explain before
   Create that even a partial attempt leaves its folders in place.

   On a capable provider, verify the private child is still empty and
   the same directory before reuse. Recheck the isolated folder's
   identity and emptiness as in step 3. A new child, identity mismatch
   or provider failure stops cleanup. Restore a detached folder only by
   no-replace move. If blocked, preserve it intact for recovery. Never
   recurse. Folder failure leaves the file's confirmed result intact.
   At the end remove only this attempt's verified, still-empty private
   directories, inside out.

The editor check covers documents visible to this extension host at
dispatch. VS Code provides no cross-window dirty-buffer lock. A process
already holding an open handle can still write during the native trash
operation. Keep the private source inaccessible through the public name,
check it at dispatch and surface any observed uncertainty.

**Recovery the writer can use.** The desktop recorded the private parent
as the restore location. Explain this beside Remove, in the settled
card's guidance and in Workshop help. Keep the displayed project path
and original basename. Use words like “Restore may put this file in a
hidden folder. Drag it from Trash to the project folder shown here.”
If that folder was also removed, recreate it in the file manager first.
Keep both files when a new one occupies the name.

If Restore already put an item in the private location, or an interrupted
move left it there, let the writer reveal it in the system file manager.
Reuse the card's existing Open position only for this recovery case, with
a clear reveal label. The host rechecks the bound root, attempt, expected
basename and entire no-link path before `revealFileInOS`. If another
file replaces the source at the rename and a second arrival blocks
rollback, the held item can belong to another writer. Require the
host's recovery proof and the matching interrupted reservation to show
the **holding folder**. Explain that the item inside needs checking.
Never open or follow a substituted entry. Reveal is read-only.
It never moves, overwrites or automatically trashes anything.
Never put a private path or token in the webview, notification or log.
Use the approved guidance and recovery case in the card.

An interrupted action or a failed private cleanup can leave draft text
or other work in a hidden folder. The card asks the writer to check
before committing or sharing the project. Help names the generic
`.pm-create-` and `.pm-remove-` prefixes and explains where to look.
Never sweep these folders on open or edit a project’s ignore rules.
Even a failed Remove that restores the original must report a leftover
private area if its cleanup also failed.

| What the host knows | Card and recovery |
|---|---|
| No mutation dispatched, transient checkpoint failure | Restore the prior state in this room. A fresh press must pass every check. |
| Known Create refusal or competing arrival | Terminal `refused` or `exists` with a closed reason. Preserve anything of uncertain ownership. |
| Known Remove refusal before detachment or safe restoration confirmed | Keep `created`, show the reason and withhold Remove while unsafe. |
| File reached trash | Keep the history with `removal: removed`. No more Remove or ordinary Open. Reveal only an actual recovered item. |
| Lost acknowledgement, failed restoration or reopen with `creating` or `removing` | Show `unknown` for the interrupted action. Point the writer to the project, any held item and trash. Never replay or infer success from absence or matching text. |
| Room replaced after dispatch | Drop the late result from the new room. Its predecessor's durable marker follows the same reopen rule. |

Hydration applies the reopen rule. The codec must preserve the marker
for checkpoint read-back. A lost webview answer after a recorded
settlement replays the answer only. Rewind, Branch, import, reload and
shutdown never publish, retry, clean up or trash anything.

### D19. What a session and a persona learn (C9–C12)

- Add an exact alternative in `WorkshopFileEditProposalRecords` for a
  resource request, one `{ op: 'create', text }`, why and one of
  `pending`, `creating`, `created`, `exists`, `refused`, `unknown` or `declined`.
  Decline settles a pending suggestion without a filesystem action.
  A later Create cannot revive a declined suggestion. Keep
  a bounded host target and missing suffix. An in-flight action or
  recovery record carries the host attempt id. Only a confirmed creation
  carries its receipt and optional removal status (`removing`, `removed`,
  `unknown`). Persist a closed retention reason on the affected action
  for unproved ownership, a changed or populated folder, unavailable
  empty-only trash or unavailable safe restoration. Validate combinations
  and closed reasons. Reject edit
  class, baseline, intent, per-edit outcomes and landed records on this
  alternative.
- The receipt binds a random creation id, root, group, target, file
  identity, byte count, digest, parent chain and ordered owned subset.
  Keep the digest of this canonical receipt under its id in the host's
  private `context.workspaceState`. Verify and reserve it before trash,
  retire it on confirmation and restore it only on a known refusal.
  An unresolved reservation blocks a repeat. Retain a separate host-only association of
  the attempt with the expected root and item for read-only recovery.
  Editable session JSON alone cannot establish ownership. A missing or
  mismatched proof keeps the history and blocks Remove. Derive all
  paths from the freshly authorized target. Never take cleanup paths
  from an imported list.
- Keep optional, exact forward-only additions under
  [session codec v2](2026-07-30-workshop-session-codec-evolution.md).
  Preserve old records without defaults and never rewrite unreadable
  sessions. Older readers can refuse a newer save. Strip host identifiers,
  ownership evidence and attempt ids in `workshopFileEditProposalForWebview`.
  `WorkshopTranscript.withFileEdits` exports only display path, why and
  effective state to every export format. Never export the body.
- At reply commit, send invalid create requests through the existing
  file-edit drops so the persona hears the reason. Map `exists`,
  `not-in-group`, `unsafe-path`, `wrong-type`, `too-long`,
  `folder-is-file`, `one-folder` and `link` in `WorkshopTrailerDropReasons`. An existing
  file calls for an edit. A path outside the group calls for a location
  proposal. A conflict discovered **after** the card was shown settles
  that card. Never amend earlier trailer outcomes with a writer's action.
- Keep the [one count per frame](2026-11-17-everyday-conveniences-round-two.md)
  in both completion paths. Existing refused cards remain counted apart
  from drops. Keep [Try again's mixed-reply rule](2026-12-04-workshop-trailer-repair.md)
  from #465. With no cards, retain the bounded file-edit frames. When a
  sibling card landed, retain only bounded frames the production reader
  rejects on their own. A retry can propose a new card and has no write
  authority.
- Put action words in `workshopFileEditWords.ts`, persona and warning
  phrases in their respective shared tables. Log ids, counts and closed
  kinds only. Omit paths, folders, URIs, text, hashes, tokens and raw
  provider errors.

### D20. Evidence required before release (C12)

**Mac provider check, 2026-12-15.** Okey [accepted the partial result](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7746437769)
for #484. He ran the [disposable Mac kit](../../scripts/workshop-create-files-mac/README.md)
at `da8c8b16a` on macOS 26.7.2 arm64, case-insensitive APFS, VS Code
1.149.0, Node 24.22.3 and Electron 43.8.13. The [Mac run](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7744952168)
passed 488 tests in 22 suites and every provider check reached. Restricted
Mode refused before any write. All 125 races produced one intact winner
and one `EEXIST`. The provider refused aliases, links and writes without
a checkpoint. Remove blocked changed bytes and a dirty hidden buffer,
then trashed an unchanged file, retained the parents and refused replay.

The test runner suppressed the first Finder dialog. Before publishing
2.20, use the Extension Development Host to check dragging a trashed file
back, Finder’s Put Back, revealing the verified item from the card and
preserving a new file at the original name. If Put Back or reveal behaves
differently, correct the card and help text before release. Windows
remains disabled pending separate NTFS evidence.

**Primitive checks on Linux.** In VS Code 1.148.0's Electron 43.8.10
runtime in Node mode (24.22.1), two workers raced 125 publications of
16,000 bytes. Every race produced exactly one intact winner, one
`EEXIST` and both private stages intact. Separate checks exercised
competing mkdir, a substituted link, same-name folder replacement,
a late child, occupied file rollback and safe restoration.

In a two-process check, replacing a newly created empty folder before
first open caused that open to identify the replacement. A separate
Linux syscall probe held both levels of a private tree before
`renameat2(RENAME_NOREPLACE)`. An occupied empty destination caused
`EEXIST`. With a free name both directory identities survived publication.
This establishes the kernel capability. The bundled adapter lacks it.

**Desktop provider check on Linux.** A fixture-only extension ran on
VS Code 1.148.0 in a private dummy X11 display with a fresh profile,
workspace and XDG trash. A first run in Restricted Mode stopped before
fixture writes. Separate provider runs used `--disable-workspace-trust`
only for their disposable profiles. They exercised the actual filesystem
API. They do not establish production trust enforcement.

- `workspace.fs.delete` with trash and no recursion moved a held file
  and empty directory into the isolated trash. Device, inode and birth
  time matched. All 43 bytes, including CRLF and front matter, survived.
  The public name's new occupant was unchanged. The original basename
  survived. The trash metadata named the private parent.
- VS Code refused a populated folder and preserved its child. A synthetic
  provider without trash support received zero delete calls. A hidden
  dirty document appeared in `workspace.textDocuments` with disk bytes
  unchanged. This checks visibility of the buffer.
- In a separate host run, a second process retained a directory handle
  from before detachment. It waited for the listing to close, then wrote
  a child and verified it at the private source. VS Code's trash call
  with `recursive: false` succeeded. The same folder and the new child's
  complete bytes reached the isolated trash. D18 therefore withholds
  folder trash on this provider.
- `workspace.findFiles` included hidden Markdown files under
  `characters/**/*`. The explicit exclusions kept out a retained child
  in the private `out` directory. A dot prefix alone gives no privacy.

**C01 host service on Linux.** Separate isolated Extension Development
Hosts ran the production service, resolver, authority epoch and local
adapter. Restricted Mode refused staging. In a disposable profile with
workspace trust disabled for the provider check, an unacknowledged
checkpoint caused no project write. A fresh press created the nested
note with exact bytes, opened it and moved it to the isolated trash
under its original basename. Parent directories remained in place.
A hidden dirty editor blocked a second removal. The fixture supplied
the room checkpoint and settings. The actual room, card, recovery flow,
and native APFS and NTFS checks remain part of the live pass.

**C02 host check on Linux.** In a fresh VS Code 1.148.0 profile
with workspace trust disabled, the production file handler, coordinator,
store, resolver and adapter used an offline fixture. The new file joined
the catalog and opened beside the room. Changing just CRLF to LF after
preview blocked removal and saved the refusal in the named and rolling
copies. After reopening the room and restoring the original bytes on
the same inode, a fresh preview succeeded. One confirmed Remove sent
those bytes to the isolated XDG Trash. Replay caused no second write.
The integrated live pass and native platform checks remain separate.

Use invented Alice projects and regressions that fail before the fix.

- **Resolver and adapter.** Compare prospective and real listings in all
  eight groups for direct and nested globs, bare names, exclusions, case,
  changed settings, duplicate roots and unreadable results. Test raw path
  attacks, wrong extensions, linked roots, dangling links and substitutions.
  Race two publishers at the final operation on each supported provider.
  Preserve the winner byte for byte. Test partial writes, swapped private
  stages, a competing mkdir, moved parents and unavailable capabilities.
  Exchange the empty directory between public mkdir and first open.
  Assert the replacement cannot enter the owned set or receive a cleanup
  call. In a nested project, verify a failed Create and a successful
  Remove both retain unproved folders and explain why. On a capable
  provider, race an empty competitor against private
  tree publication and verify both identities survive.
- **Remove and recovery.** Exercise changed bytes, identical replacement
  bytes, dirty hidden buffers, late edits, missing trash, changed ownership,
  partial folder cleanup and duplicate presses. At the native rename,
  substitute a populated directory and verify it stays in place. Race a
  first file into the source then a second into the rollback name. Verify
  both survive and only an authenticated attempt can show the folder.
  Test replacement after detachment, forged receipts and
  a live buffer made dirty during the check. Add a child through a
  retained directory handle after validation and before the trash move.
  Require the provider to reject the move or the adapter to withhold it.
  Check the child survives outside trash and the right folder retention
  reason reaches the writer. Exercise OS Restore and
  reveal, a missing restore directory, a substituted link, and an
  unrelated project build directory. Inject failures at every
  checkpoint, dispatch, acknowledgement, settlement and reveal boundary.
  Reopen named and rolling rooms after each cut. Assert zero unapproved
  writes, repeated writes and unrelated trash calls.
- **Contracts.** Read authentic pre-field named and rolling fixtures.
  Round-trip both variants, reject malformed combinations and verify the
  redacted view and every export. Extend `fileEditProposalPromptSync.test.ts`
  for every taught form and boundary. Retain #465's rewrite, quote,
  replacement and mixed-retry witnesses. Check frame conservation, log
  sentinels, composition and boundaries. Explain Create, Remove and any
  provider limits in Workshop help. Update the help index and agent guide.
  Check the approved card in light and dark themes at 760 and 1240 px.
  Run the [live pass](../../.todo/epics/epic-workshop-create-files-2026-12-15/live-pass.md)
  against the integrated build.

## Amendment 2026-12-17 · Whole-file text up to 64K

**Decided for 2.20** (Okey, 2026-12-17: "We need to increase the character
limits on create/edit files to 64K.") Only the bounds on a whole file's
text move. Find-and-replace, insertions, `<why>`, the ordinary frame and
the reply cap are unchanged.

| Bound | Was | Now |
|---|---|---|
| `createCharacters` (taught and accepted) | 16,000 | **65,536** |
| `rewritePromptCharacters` (taught) | 24,000 | **65,536** |
| `rewriteCharacters` (accepted, saved, writer's warning) | 32,000 | **88,000** |
| `wholeFileFrameCharacters` (was `rewriteFrameCharacters`) | 34,000 | **90,000** |
| `rewriteFileBytes` (the note a rewrite replaces) | 32 KiB | **64 KiB** |
| `frameCharacters` (every other frame) | 24,000 | 24,000 |

- **The slack stays proportional.** A rewrite was accepted a third above
  what the persona was told (24,000 → 32,000). A model's count of its own
  characters errs in proportion to the length, so 65,536 is accepted to
  88,000 (a third above, rounded up), not 8,000 above. A create keeps its
  D14 rule: the taught bound is the accepted bound.
- **A create gets the whole-file frame.** D14 put a new file inside the
  ordinary 24,000 frame, which a 64K file cannot fit. The reader now gives
  the larger envelope to a standalone create as to a standalone rewrite:
  checked before decoding, the frame is held to `frameCharacters` only
  when it is neither. The envelope is still 2,000 above the accepted
  rewrite text. The envelope follows the frame's shape, never its fault
  (`isWorkshopFileEditWholeFileFrame`: every operation element is
  `<create>`, or every one `<rewrite>`), so a long create or rewrite with
  a bad path, group or `<why>` is told that fault, not "too long". The prompt says the 24,000 frame covers
  find-and-replace, append and prepend; for a new file or a rewrite the
  persona counts only the file's text.
- **Forward-only.** The session codec reads both bounds from these
  numbers: a rewrite's text through `rewriteCharacters`, a create's
  through `projectFileFault`. No `schemaVersion` bump (ADR 2026-07-30). An
  older strict reader refuses a session holding a longer proposal: 2.19
  and earlier refuse a rewrite over 16,000, as 2.20's upgrade notes say,
  and a 2.20 development build from before this amendment refuses a rewrite
  over 32,000 or a create over 16,000.
- **What a persona can actually write is capped elsewhere.** Every persona
  run (host, guest, directed runs, tool synthesis) sends
  `proseMinion.maxTokens` (default 10,000) as `max_tokens`, with any
  reasoning counted inside it. 65,536 characters of English prose is
  roughly 16,000 tokens or more, so at the default a 64K proposal is cut
  off before its frame closes. The cut frame is dropped as
  `malformed:unclosed` (recorded `malformed`). The writer sees the bubble's
  "Response hit the max-token limit and was truncated." line and a warning
  that the request "wasn't written in a form Prose Minion can read", with
  Try again, which reruns under the same cap with at most 4,000 characters
  of the dropped frame. The persona hears only "1 dropped (malformed)".
  Whether to raise the default, size the output cap for these replies, or
  add a cut-off reason is open for Okey; this amendment changes none of it.
  Okey chose the cut-off reason (below, 2026-12-17b); the default and the
  output cap are unchanged.

## Amendment 2026-12-17b · A request cut off at the response limit

**Decided for 2.20** (Okey, 2026-12-17: option 3 of the amendment above,
"an honest notice when a file proposal is cut off by the response limit").
The default `proseMinion.maxTokens` and the output cap are unchanged, and
no setting is added.

- **Cut off is the run's word.** A reply whose run ended with finish reason
  `length` (`workshopReplyCutOff`) is cut off; nothing is guessed from the
  text or its length. A provider that interrupted the stream is not cut
  off: a higher limit would not help it, and its frame stays `malformed`.
- **Only the frame the ceiling cut.** In such a reply, the last frame is
  `cut-off` when it never closed, is not nested or misspelled, runs to the
  reply's end, and holds no inexact marker but its own tag cut before its
  `>`, standing at the reply's very end (`markWorkshopReplyCutOffFrame`,
  `inexactMarkerAt`). A frame malformed before the cut keeps
  its own verdict, and the frames before it are judged as ever. A cut that
  falls inside a new frame's tag name (`<prose-minion-file-e`) is set aside
  so the frames before it stay at the tail, by every reader that sees the
  engine's notice after it, and counts as that kind's cut frame, for a
  reader told the cut, when the fragment names one kind
  (`workshopReplyCutTagFragment`). The quick tag checks before staging and
  listing (file edits, edit offers, memory) accept such a fragment.
  Counts stay conserved: the cut frame is one drop.
- **Every trailer kind, one rule.** The frame is marked where frames are
  found, so every kind reads it alike: file edits and new files, memory
  notes, to-do changes, context paths, searches, report batches, Draft Edit
  runs, go-to links, next prompts and highlights. Each side's closed reason
  list holds `cut-off`, mapped in `WorkshopTrailerDropReasons` with one
  phrase in `workshopTrailerOutcomeWords` and one in
  `workshopTrailerWarningWords`. One rule is simpler to state than a
  file-edit exception, and no kind can disagree with the notice the bubble
  shows.
- **One honest notice.** The engine appends its notice
  (`AGENT_RUN_TRUNCATED_SUFFIX`, in `shared/constants/agentRunTruncation`:
  a rule, then "Response truncated. Increase Max Tokens in settings.")
  after the cut text, where an unclosed frame used to swallow it. The
  extractor now sets that exact suffix aside before it finds the frames,
  for every reader and whatever it was told, so a closed frame just before
  the notice stays at the tail for the resolvers that run before
  completion too. Only the `cut-off` verdict needs the run's word.
  Completion shows the notice after the reply or the host's line, and
  retained history keeps it after the persona's own text, as it always did
  for a reply cut in prose (`withWorkshopTruncationNotice`). The warning
  under the reply agrees with it: "it was cut off at the response limit
  before it finished. Raise proseMinion.maxTokens first, so a reply that
  long can finish". "Wasn't written in a form Prose Minion can read" stays
  for frames that really are malformed.
- **What the persona hears.** "1 dropped (cut off when your reply reached
  its response limit, so none of it was read. Send it again with less
  before it, or shorter, or ask the writer to raise the response limit, the
  proseMinion.maxTokens setting)".
- **Try again stays offered.** A retry asks for the request alone, so a
  request that shared its reply with long prose may fit; one too long for
  the limit is cut again and says so again. The warning names the setting
  before the button, and help says to raise it first. The repair helper
  is never asked about a `cut-off` request: its form is not the fault, and
  no correction restores the missing text (`NOT_FORM`).
- **Forward-only.** `cut-off` joins every side's closed reason list in a
  stored `trailerOutcomes` record. No `schemaVersion` bump (ADR
  2026-07-30). 2.19.0's reader checks each side's reasons against its own
  lists (`WorkshopTrailerOutcomeRecords`) and refuses a session holding
  one, as it already refuses 2.20's other new reasons (`rewrite-too-long`,
  the create reasons). 2.20's upgrade notes already say a session saved in
  2.20 may not open in 2.19.
