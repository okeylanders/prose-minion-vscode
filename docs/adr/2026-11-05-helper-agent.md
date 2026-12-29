# ADR 2026-11-05: A Helper Agent for Small Tasks

**Status:** Accepted (2026-11-07), after Okey's live pass. Proposed 2026-11-05.
- **Okey's choice:** automatic drafting for the first task.
- **Q1–Q3:** Okey handed the implementation to the coordinator, who took the
  recommended defaults ([below](#defaults-taken-2026-11-05)). The live pass
  kept all three.
- **The live pass** changed one thing: D1's reasoning amendment of
  2026-11-06 (PR #242).
**Date:** 2026-11-05
**Epic:** [Helper Agent](../../.todo/archive/epics/epic-helper-agent-2026-11-05/README.md)
**Related:**
- [ADR 2026-11-04: Workshop Project Memory](2026-11-04-workshop-project-memory.md):
  the memory sheet the first task fills.
- [ADR 2026-10-21: Draft Edit](2026-10-21-draft-edit-engine-and-document-write-back.md):
  the passes-as-policies pattern this follows.

## Context

Okey asked for a general assist agent with a generic system prompt:
- **First job.** When the writer presses **Save to memory…** on a bubble, the
  agent titles and summarizes the memory.
- **Later jobs.** For example, configuring the project's context paths by
  scanning the workspace's folder and file names.

What exists today:
- **The context assistant** (`ContextAssistantService`, the `context` model
  scope) writes context briefs from project resources. Its prompt and output
  belong to that one job, so it isn't a general agent.
- **The memory sheet.** Opened from a bubble (`saveTurn`, sheet mode `turn`),
  its body is the bubble's text, cut at `bodyCharacters`. The title and
  summary start empty, and Save needs both.
- **Draft Edit's passes** are policies: each brings its own prompt, codec and
  guard to a shared engine. Small, recurring model jobs fit the same shape.

## Decision

### D1. One agent, a generic prompt, tasks as policies

- **The prompt.** `resources/system-prompts/helper/00-helper.md` is generic:
  - be brief and exact;
  - return only the JSON the task asks for;
  - never invent facts the input doesn't hold;
  - the writer's words outrank yours.
- **The tasks.** Each task is a policy in `HELPER_TASK_POLICIES`, keyed by a
  `HelperTask` union. A policy brings:
  - its own prompt section (`10-<task>.md`);
  - an input builder (plain data in, prompt text out);
  - an output codec (`parseModelJson`, then exact fields);
  - its bounds in `PROMPT_BUDGETS.helper.<task>`;
  - its call settings (temperature 0, a small output ceiling, no reasoning
    level of its own).
- **Amended 2026-11-06 (Slice 3's live pass): reasoning off.** The first
  live Save to memory… came back cut off: the reply spent all 400 output
  tokens, where a finished draft is about 100 to 130. Most likely the model
  decided for itself to think, since the helper sent no reasoning setting;
  it may instead have written past the JSON. Both are covered:
  - **Reasoning off.** The engine asks every helper call for reasoning
    `off` (`reasoningRequest`, `effort: 'none'`), whatever the task.
  - **A model that always reasons** is never sent `off` (PR #181 F-01's
    rule): the live catalog is asked about the exact model the call goes
    to. Where Draft Edit refuses such a model, the helper sends it the
    `light` budget (`PROMPT_BUDGETS.reasoning.light`) on top of the output
    ceiling. Drafting is automatic, and a refusal would only show the quiet
    failure line. A catalog that cannot say sends `off` as asked, as Draft
    Edit's does. The catalog read counts in the call's time.
  - **The catalog rule is neutral ground.** `ReasoningCatalog` and
    `refusesReasoningOff` moved from `services/draftEdit/` to
    `orchestration/ReasoningCatalog.ts`, so the helper reads them without
    importing Draft Edit; Draft Edit's behavior is unchanged.
  - **The ceiling is raised** from 400 to 1,000 tokens. Drafts don't get
    longer: the decoder holds the title and summary to their bounds,
    `responseCharacters` still refuses a long reply, and a cut-off is still
    refused, never salvaged.
  - **Reasoning tokens** a provider reports are logged on the helper's line
    as a count (`, 312 reasoning`), never added to `TokenUsage`.
- **Adding a task** adds a policy, a prompt section, a worked example that
  decodes through the production codec, and a sync test. It never adds a
  branch in the engine.

### D2. It proposes; it never writes

The helper has no tools, no capabilities and no file access of its own:
- Code hands it exactly the input it needs.
- Its answer is data that code validates and the writer sees before anything
  is saved.
- A malformed or out-of-bounds answer is dropped and logged by fault kind. It
  is never repaired into something the writer didn't see.

### D3. Its own model scope: `helper`

- **The setting.** `proseMinion.helperModel` is empty by default. It follows
  another scope until the writer picks one, as the Lightbox's and Craft
  Flags' scopes do.
- **Which scope it follows** (Q1). Recommendation: **Proofread's**, an
  inexpensive default. The task runs automatically on every Save to memory…,
  so it should be fast and cheap.
- **What joins the model path** (AGENTS.md's model-setting steps):
  - `helper` joins `ModelScope`, `MODEL_SCOPE_SETTING_KEYS` and
    `ModelScopeSelections`;
  - it gets a bundle in `AIResourceManager`;
  - its key joins `MODEL_KEYS` in `MessageHandler`'s watcher;
  - it gets a row in the Settings overlay.

### D4. Where it lives

- **The service.** `HelperAgentService` lives in
  `infrastructure/api/services/helper/`. It is built in `extension.ts`, joins
  `CoreServices`, and handlers call it. No handler constructs it.
- **What it imports.** It never imports a Workshop, Lightbox or Draft Edit
  module. Tasks receive plain data, and `boundaries.test.ts` pins this.
- **Usage.** A call's `TokenUsage` is reported like every other scope's.
- **Logs.** They carry the task, the model, the outcome and counts, never the
  text.

### D5. First task: `memory-draft` (automatic)

1. **When.** The memory sheet opens from a turn: **Save to memory…** on a live
   bubble, or (Q3) a bookmark's **Remember this** on a saved turn. The
   webview posts `WORKSHOP_MEMORY_DRAFT_REQUEST`, with the turn id (and the
   saved session's id for a saved turn) and a minted request id.
2. **The host reads the turn itself.** It never takes text from the webview.
   It uses the same projection the sheet's body comes from, and asks the
   helper for `{ title, summary, kind }`:
   - the title within `titleCharacters`;
   - the summary within `summaryCharacters`;
   - the kind one of `PROJECT_MEMORY_KINDS`.
3. **The answer is correlated.** `WORKSHOP_MEMORY_DRAFT_RESULT` names its
   request id, and the hook takes only the answer it still waits for, on the
   sheet it was asked for. A closed or reopened sheet ignores it.
4. **The writer's typing wins.** The answer fills only fields the writer
   hasn't touched. The body is never changed: it stays the bubble's text.
5. **While it drafts:**
   - the title and summary fields read "Drafting…" (placeholder text, not
     values);
   - Save stays available;
   - a writer who types first simply keeps their words.
6. **Failure is quiet.** With no key, an error, a timeout or a malformed
   answer, the sheet stays as it is today. One muted line says "Couldn't
   draft a title and summary." Nothing blocks.
7. **The setting.** `proseMinion.workshop.memory.helperDrafts` (default
   `true`) turns it off.
   - **Off is silence, not failure.** The webview knows the setting, posts
     no request, and shows no "Drafting…" and no line.
   - **The host gates it too.** A request that arrives while it is off is
     answered `off` with no model call, and the webview treats `off` as
     silence.

   The call isn't confirmed first: Okey chose
   automatic. It is bounded (its input is the sheet's body, at most
   `bodyCharacters`, plus the prompt; its output is the three fields), and
   its cost depends on the source's length and the helper's model (PR #225
   N-01).

A proposal card's **Edit…** already has a persona's title and summary, so it
asks for nothing.

### D6. A later task: `project-locations` (not built in v1)

- **Code scans the workspace.** It reads folder and file names only, never
  contents, bounded by count and depth, and skips hidden folders, the build
  output folder and `node_modules`.
- **The helper maps the names** to `CONTEXT_PATH_GROUPS` patterns.
- **Settings shows the proposal.** Each group shows the files the real
  context-path resolver matches, counted. The writer applies all of it, part
  of it, or none. The helper never writes a setting.

## Defaults taken (2026-11-05)

Okey delegated these. Each is the recommendation below, taken as the
default until he says otherwise.

1. **Model.** Which scope should the helper follow until picked: Proofread
   (cheap and fast; recommended) or the assistant model (the Workshop's)?
2. **Kind.** Should the draft also choose the memory's kind?
   Recommendation: yes. The writer can change it in one click.
3. **Remember this.** Should a bookmark's Remember this get a draft too?
   Recommendation: yes. It is the same sheet, opened from a saved turn.

## Consequences

- Small model jobs get one home, with no new engine per job.
- Saving a bubble becomes one click plus a glance, not three fields typed.
- Each Save to memory… on a bubble costs a small, unconfirmed call. The
  setting turns it off.
- There is one more model scope in Settings, empty until the writer picks one.

## Alternatives considered

- **Reuse the context assistant.** Rejected: its prompt and output are a
  context brief's, and its model is chosen for that job.
- **Ask the room's persona to title the note.** Rejected:
  - it spends the room's model, which is expensive;
  - it adds a turn the writer didn't ask for;
  - it would only work in the open room.
- **A button instead of automatic.** Okey chose automatic. The setting covers
  writers who want neither.
- **Derive the title from the first sentence (no model).** A useful fallback,
  but a poor title. It may still serve as D5.6's failure fallback (not
  decided).

## Amendment 2026-12-04: the `session-draft` task and one Workshop-wide setting

**Status:** Accepted (2026-12-04), with the [session summary ADR](2026-12-04-workshop-session-summary.md). Decided by Okey on 2026-11-07 (#3's N1–N4) and 2026-12-03 (the [shared design](../../.todo/features/feature-workshop-session-summary/design.md)'s Q1–Q15).

### D7. A third task: `session-draft` (automatic on opening, and on a press)

One call returns both halves the Save session sheet drafts: the name's middle (#3) and the summary's topics (#18).

1. **When.**
   - **On opening** (`trigger: 'open'`): Save session or Export session opens on an unnamed room that has at least one exchange under [the session summary rule](2026-12-04-workshop-session-summary.md#d7-amendment-2026-12-15--rooms-that-start-in-tools). Gated by D8's setting.
   - **On a press** (`trigger: 'press'`): Draft again, Suggest a draft or Try again, in the sheet or a browser row's summary editor. Not gated by the setting: a press is its own consent, as Settings' "Suggest from my folders" is (design Q6).
   - **Never on autosave** (design Q5), and never on opening a named room.
2. **What is sent: a few turns, never the room** (design Q12). The host picks, in ledger order, without repeats:
   - the first two writer messages and the first persona reply (a guest's reply counts);
   - the latest writer message and its reply;
   - for topics on a room longer than that, the latest three writer messages too, cut shorter.

   **Tools amendment, 2026-12-15.** Count the transcript’s direct-run label as the writer’s request. Prefer the persona’s public reply or synthesis. If a public report is the only reply, use a label that says which instrument returned a report. Keep the report body and private conversations with an instrument out of the sample.

   Each turn goes through `projectWorkshopTranscriptTurn`, so attachment text, widget payloads, context bodies, capability evidence and tool report bodies never enter; a turn the projection leaves out is skipped. Each is cut to `turnCharacters` (`recentWriterCharacters` for the extra three), and the whole to `inputCharacters`, by sending fewer turns. The excerpt's text and context files are never sent. The input also carries D3 of the summary ADR's changes lines, so the topics don't repeat them, and whether the room has a named excerpt.
3. **The answer is `{ nameSummary, topics }`**, read with exact fields through `parseModelJson`:
   - `nameSummary`: one line within `nameSummaryCharacters`.
   - `topics`: one line, within the description's 600 characters (`PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters`).
   - A faulty answer is dropped and logged by fault kind, never repaired.
   - **Amended 2026-12-24 (Okey): what a name says is never judged, and a bad name never costs the topics.** The first version also refused a name over 10 words or holding a date, and any name fault dropped the topics with it. In use, both refusals hit one session in a row, and the writer saw "Couldn't draft the topics". The 1–10 words are now the prompt's ask alone, and a date is allowed: the writer sees the name first and can change it. `word-count` and `holds-a-date` are gone. A name that is missing, empty, not text, over its bound or on more than one line is left out alone; the answer is still `drafted`, with its topics, and the default name stays.
4. **Code builds the name.** The host joins the excerpt's file name (when the room has a named excerpt), the `nameSummary` and the room's start date with ` - ` (#3's N1, N2): `alice-ch3.md - The Rabbit's watch runs backward - Nov 4, 2026`. The excerpt name and the date are facts, so code always adds them.
5. **The sheet's rules** are the summary ADR's D2 and the design's:
   - an untouched name field takes the draft, with Undo; a touched one keeps the writer's text and offers "Suggested: … Use it";
   - an untouched topics box takes the draft; the writer's own text is never replaced, and a draft beside it is offered with Use this draft and Keep mine;
   - only the sheet's own request's answer is taken; failure shows nothing on the name and one quiet line on the topics.
6. **A worked example** in `helper/10-session-draft.md` decodes through `decodeSessionDraft`, and `sessionDraftPromptSync.test.ts` holds the prompt's numbers to `PROMPT_BUDGETS.helper['session-draft']` and its request to the input builder's output.

### D8. One Workshop-wide setting: `proseMinion.workshop.helperDrafts`

- **The rename** (#3's N3). `proseMinion.workshop.memory.helperDrafts` (shipped in v2.13.0 and v2.14.0) becomes `proseMinion.workshop.helperDrafts`, covering every automatic helper draft in the Workshop: the memory sheet's (D5) and the session sheets' (D7). Default `true`. Its description says a press still drafts.
- **The migration runs once per activation,** in the app (`apps/vscode-extension/src/application/settings/renamedSettingMigration.ts`, with `platform/vscode/VsCodeSettingLevels.ts`), at every level the old key is set: user and workspace. Both keys are window-scoped, so VS Code reads neither from a workspace folder's settings; the adapter still asks each folder, finds nothing to move there, and writes nothing (release review P3-3).
  - Where the new key is unset at that level, the old value is written there, so a writer who turned drafts off stays off.
  - Then the old key is removed at that level. A failed write leaves the old key where it was, and the next activation tries again.
  - The plan (which level gets which write) is pure and tested level by level; logs carry levels and counts, never a value.
- **Until the copy lands, the old key can still decide** (PR #399 review, P2). Every reader goes through `workshopHelperDraftsEnabled` (`application/services/workshop/WorkshopHelperDraftsSetting.ts`): when the old key sits at a more specific level than the new one (`SettingsStore.levelOf`), its value is read, so a failed copy of `false` never reads as the new key's default and starts an automatic draft. The config watcher pushes the setting when either key changes.
- **The old key stays declared** in the manifest, deprecated with a pointer to the new one, so VS Code can still read and remove it at every level. Only the migration and that one reader read it.
- **`helper.project-locations`** stays outside the setting: it only ever runs on a press.

## Amendment, 2026-12-29: the `reading-weight` task, and what a call costs

For [ADR 2026-12-29](2026-12-29-read-aloud.md) D5a.

- **The task** picks the words a voice should lean on. It reads a passage whose choosable words are numbered, and returns numbers and nothing else. It writes no word that anyone hears or reads.
- **It runs only on a press** whose price included it, so no automatic-draft setting covers it.
- **`estimate`** says the model and the likely price of a task's call, free, from the live catalog. **`charges`** on a result says what the call cost, in #88's shape. A call that was sent and failed without evidence has one unknown charge, never none. Callers that ignore both are unchanged.
