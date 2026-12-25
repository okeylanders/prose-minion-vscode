# ADR 2026-12-04: A Searchable Summary for Each Workshop Session

**Status:** Accepted (2026-12-04). Every question was decided by Okey on 2026-12-03 ("go with your leans"), through the [shared design](../../.todo/features/feature-workshop-session-summary/design.md)'s Q1–Q15.
**Date:** 2026-12-04
**Epic:** [Workshop Session Name Draft and Summary](../../.todo/epics/epic-workshop-session-name-summary-2026-12-04/README.md) (2.18 bundle, lane A2)
**Features:** [#18 Session summary](../../.todo/features/feature-workshop-session-summary/README.md), [#3 Session name draft](../../.todo/features/feature-workshop-session-name-draft/README.md)
**Related:**
- [ADR 2026-07-30: Session codec evolution](2026-07-30-workshop-session-codec-evolution.md): optional, exact, forward-only fields.
- [ADR 2026-10-05: Session recall](2026-10-05-workshop-session-transcript-recall.md) and [Transcript export](2026-10-05-workshop-transcript-export.md): the one projection.
- [ADR 2026-11-05: Helper agent](2026-11-05-helper-agent.md), amended 2026-12-04 for the `session-draft` task (D7) and the Workshop-wide setting (D8).
- [ADR 2026-11-19: Workshop persona tools](2026-11-19-workshop-persona-tools.md) D6a–D6e: named session files only under `WorkshopNamedSessionLock`.

## Context

A saved session is found by its title. Nothing says what it was about, so "the session where we decided the tea party's ending" means opening rows one by one. Okey asked for a searchable summary (2026-11-11), filled by the writer, by compaction when that ships, and by the helper when it's empty; then said what it holds (2026-12-01): topics discussed and changes performed.

What exists on `release/v2.18.0`:

- **The file already has a `summary`.** `WorkshopPersistedSessionV2['summary']` is the row's metadata block (host, counts, excerpt label, `preview`), and `WorkshopSessionSummary` is the browser's row type. A project memory note has a `summary` too.
- **The search index is derived.** `WorkshopSessionSearchIndexV1` (`<file>.summary.json`) is rebuilt from the full snapshot on every write and never trusted over it. The browser reads it for rows and metadata matches, and greps the full file for content.
- **Recall's catalog** (`renderWorkshopRecallCatalog`) shows title, id, saved time, participants, scope and last turn. `transcript.search` reports session-label hits and turn hits.
- **The title is envelope metadata,** held by the coordinator's live identity beside the aggregate, never in `WorkshopSessionStateV1`.

## Decision

### D1. The field is `description`, on the session envelope

- **Name.** `description`, as #18's note proposed (design Q15). "Summary" stays the on-screen word; the code keeps `summary` for the existing metadata block.
- **Where.** An optional top-level key of the persisted envelope, beside `title`, never in the product aggregate. Like the title, it describes the session; no persona frame reads it (D6), and the room's operations treat it as identity:
  - **New** starts without one. **Open** reads it from the file. **Rewind** keeps it (its age line clamps at zero). **Branch** opens a new unsaved room without one, as it gets a new identity.
  - The coordinator holds it in `LiveSessionIdentity`, so a room replacement's rollback restores it with the title.
- **Shape** (exact keys; `WorkshopSessionDescriptionV1`):

  ```ts
  description?: {
    topics: {
      text: string;            // trimmed, 1–600 UTF-16 code units
      by: 'writer' | 'helper' | 'compaction';
      turnCount: number;       // the room's turns when it was written
      writtenAt: string;       // ISO timestamp
    };
  };
  ```

  - **Bounds.** `PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters` (600, design Q7). Line breaks are allowed in the writer's text; every reader that shows one line folds whitespace.
  - **No `changes` key.** Changes performed are derived (D3), never stored, so they can never go stale.
  - **`compaction`** is in the vocabulary now so the "machine never overwrites the writer" rule has its third writer before compaction ships. Nothing writes it yet.
- **Codec** (ADR 2026-07-30). Optional, exact, forward-only, no `schemaVersion` bump, and no normalization. An older build's strict reader refuses a session holding it (`exactKeys` on the envelope), the stated forward-only limit. `__tests__/fixtures/workshop-session-v2-before-description.json`, an authentic session from before the field, must keep reading.

### D2. Provenance, and the writer's words are never written over

- **The host decides provenance, never the webview.** A save or a row edit sends the topics text only:
  - text equal to the description the host holds keeps that description, provenance and all;
  - any other non-empty text is the writer's (`by: 'writer'`, this turn count, now);
  - empty text clears the field.
- **A machine writes only an empty or machine-written field.** The helper's draft (D7 of the helper ADR) and, later, compaction pass one rule, `workshopDescriptionAfterMachineDraft(current, draft)`: it returns the draft when `current` is absent or `by !== 'writer'`, and `current` otherwise. A test holds it for both machine writers.
- **The live room keeps a sheet's draft** (design Q8). A helper draft for the open room is written into its live identity by that rule, so the rolling checkpoint carries it and an unsaved room is ready when saved. A draft the sheet cancelled (Close, Save, a newer request) is aborted and writes nothing (design Q4: no write after the sheet closes).

### D3. Changes performed are the host's own lines (design Q1)

- **One pure derivation,** `workshopSessionChanges(state)`, over the session's own records, never a model:
  - **file edits** whose state is `applied` or `partial`, counted, with up to three distinct workspace-relative paths and a count of the rest;
  - **to-dos** added, completed and dismissed in this session;
  - **project memory** notes saved and updated through this room;
  - **searches run:** passage searches and category searches whose results reached the room.
- **One renderer of words,** `workshopSessionChangesLines` (`shared/`), for the Save sheet and the row editor (with file names) and the row (counts only, joined by " · ", design Q13). A kind with a zero count is left out; none at all reads "No changes yet." in the sheet and "No changes" on a row.
- **Recomputed at every save,** autosaves included. The search index carries the counts and up to three file names, derived like everything else in it.

### D4. The search index carries it, rebuilt, never migrated

- `WorkshopSessionSearchIndexV1` gains an optional `description` (the topics with their provenance) and an optional `changes` (D3's counts and names), exact inside. The index stays schema 1: both keys are optional, and an index written before them reads as a row with neither.
- **Rebuilt on the next write.** Every write already rebuilds the index from the full snapshot, so a session saved again carries both keys. An old index is never edited in place, and nothing walks the folder to rewrite indexes.
- **A row from an old index keeps its preview line,** as design row 4 shows. Such a session has no topics; its changes appear once it is next saved.
- **The 64 KiB index bound holds:** 600 characters of topics and three paths are far inside it.

### D5. The browser shows, searches and edits it

- **The row** (`WorkshopSessionSummary.description` and `.changes`, display-safe) shows `TOPICS` (two lines, then an ellipsis), `CHANGES` (counts) and a provenance line in place of the preview. A row with no topics shows "No topics yet" when it has changes, and its preview when it has neither (an old index).
- **Search reads it.** `summaryMatches` includes the topics text, so an index match needs no full parse. A row matched in its topics (and not its title) carries `matchedIn: 'summary'`, drawn as **Matched in summary** with the words marked. Field name and placeholder say "names, summaries and content".
- **The writer edits it from the row.** A utility button, "Edit the summary of {title}", opens the Summary section inside the row (Workshop markup through the shared row's `extra` and `utilities` slots; the shared components do not change). **Save summary** and **Cancel**; Escape cancels and returns focus; leaving the box does not save (design Q14).
- **The route.** `WORKSHOP_SET_SESSION_DESCRIPTION { sessionId, topics }`, a session mutation behind the session-operation queue, answered by `WORKSHOP_SESSION_ACTION_RESULT` with the new action `describe`. It applies D2's provenance rule.
  - The open room's own named session updates its live identity and writes through the coordinator's named update, so the next autosave cannot undo the edit.
  - Any other named session goes through `WorkshopSessionStore.describeNamed`, which replaces the file through `WorkshopNamedSessionLock` exactly as `renameNamed` does: busy, recovery-required and changed-meanwhile answer in the browser's existing words.

### D6. Recall reads it; the room's personas don't (design Q11)

- **`transcript.catalog`** adds one line per session, `Summary: …` (the topics, whitespace folded and neutralized through `recallQuoted`), when the session has topics. The catalog's existing fit (half the room left, whole rows) sizes it: a row with topics simply costs more, and the fit shows fewer rows.
- **`transcript.search`** matches the topics as a session-label hit (`summary "…"`, a bounded snippet around the match), beside title, excerpt and context labels. The catalog's `match` filter reads it the same way.
- **It never enters a room's frames,** catch-up or system prompt. Recall reads saved files only, so the open room's own description is never shown to its personas.
- **Not in export** (design Q10). The transcript projection makes no include decision for it in this build.

### D7. The draft routes

- **`WORKSHOP_SESSION_DRAFT_REQUEST`** `{ requestId, trigger: 'open' | 'press', want: 'name' | 'topics' | 'both', roomRevision }` for the open room, or `{ requestId, trigger: 'press', want: 'topics', sessionId }` for a saved session's row. The webview sends ids only; the host reads the room's ledger, or the saved file through recall's read-only port.
- **`WORKSHOP_SESSION_DRAFT_RESULT`** names its request id and holds an outcome (`drafted`, `off`, `nothing-to-draft`, `named`, `failed`, `refused`) and, drafted, the host-built `name`, the `topics` and the turn count. The sheet takes only the answer it still waits for.
- **`WORKSHOP_SESSION_DRAFT_CANCEL`** `{ requestId }` aborts the call in flight: the sheet's Close and Save, and a newer request.
- **The setting gates only `trigger: 'open'`** (design Q6). A press is its own consent.
- **One draft serves the room as it stands.** The host keeps the last drafted result for the open room by room revision and ledger length; a request for the same state (Export after Save) answers from it, with no call. *Amended 2026-12-25:* a draft whose name could not be used is not kept, so the next opening asks again.
- **A named room drafts nothing on opening** (`named`), and nor does a room without an exchange (`nothing-to-draft`).

#### D7 amendment, 2026-12-15 · Rooms that start in Tools

A writer can start a conversation by pressing **Run** without typing a message. Count a public writer message or an explicit Tools run on the writer’s side. A public persona reply, including a synthesis, or a visible tool report supplies the reply. Private instrument exchanges, persona capability evidence, empty messages and other events supply neither side.

Save and Export use the same pure rule as the host. Carry its full-ledger result in the open room’s summary view so paging older turns out of the thread cannot hide an exchange. The host checks again when asked, including for a saved row. A `nothing-to-draft` reply carries a reason so the topics field can explain what is missing and keep **Suggest a draft**. These are display facts only. No file format, consent or cache rule changes.

See [helper D7](2026-11-05-helper-agent.md#d7-a-third-task-session-draft-automatic-on-opening-and-on-a-press) for the sample. Check a Tools run with either reply, both together, a clipped thread, a private-only room and a retry that succeeds.

### D8. Logs

Ids, counts, outcomes and provenance only: never the topics, the name, a path or a turn's text.

## Consequences

- A saved session says what it was about in the browser, the catalog and search.
- A file holding a description can't be opened by a build from before it (forward-only).
- A row's changes line appears for older sessions only after they are next saved.
- The coordinator's identity grows one field, so every room replacement carries it.

## Alternatives considered

- **Call it `summary`.** Rejected: the file and the row type already use the name.
- **Put it in the product aggregate.** Rejected: the description is identity metadata like the title, and the aggregate's state flows into persona frames and Rewind cuts it has no part in.
- **Store the changes.** Rejected: derived lines are never stale, and the records are already in the file.
- **Bump the index schema and rebuild every index at once.** Rejected: a walk of 500 files to rewrite metadata is a write the writer didn't ask for. Optional keys and the next write's rebuild cost nothing.
- **A model words the changes.** Rejected (Q1): the host already holds the counts and names, as it holds the excerpt name and date.
