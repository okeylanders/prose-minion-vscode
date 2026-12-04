# Kickoff prompt: Workshop Session Name Draft and Summary (#3, #18)

The 2.18 bundle orchestrator, 2026-12-04. Run it unattended. [The bundle's ground rules](../../releases/v2.18.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

You're building two features that share the Save session sheet and one helper call, as one epic shipped in 2.18. **Everything is decided:** #3's N1–N4 and the shared design's Q1–Q15, which Okey approved on 2026-12-03 ("go with your leans"). Where the notes' prose and the design disagree, the design wins (for example, its Q1: the host writes the Changes performed lines itself, with no model wording them; its Q12 answers "which turns").

## Read first

- **The [epic README](README.md):** the slice table you keep current, and E1.
- **#3's [note](../../features/feature-workshop-session-name-draft/README.md)** and **#18's [note](../../features/feature-workshop-session-summary/README.md)**, and **the [shared design](../../features/feature-workshop-session-summary/design.md)** with its `assets/` (the HTML and screenshots are the spec for layout, states and copy).
- **`AGENTS.md`:** **Helper Agent** (tasks as policies, it proposes and never writes, reasoning off, the memory draft as the pattern), **Workshop Session Recall** (one projection, the catalog fit, hints decode as written), **Workshop Session Codec Evolution**, **Workshop To-do Status** (named session files only under `WorkshopNamedSessionLock`), **Workshop Transcript Export** (the one projection), and **Adding New Settings**.
- **ADR 2026-11-05** (helper agent, D1, D5), **ADR 2026-10-05** (recall; export), **ADR 2026-07-30** (session codec).

## The slices

### 0. Runway and ADR

- **`runway.md`** in this folder, on the epic branch: per slice, the files it touches, checked against `release/v2.18.0` with paths, and where a note's "What exists" no longer matches the code.
- **Before code:** a new ADR for #18 (`docs/adr/2026-12-04-workshop-session-summary.md`): the field's name (not `summary`, which the file's metadata block already uses; the note suggests `description`), its parts and bounds, its provenance (writer, helper, later compaction) and the never-overwrite-the-writer rule, the search index rebuilt (derived, never migrated), recall's catalog and search, and the draft request/result routes. And an amendment to ADR 2026-11-05 for the new helper task (or tasks) and N3's setting.

### 1. #3: the default name, no model

N1 and N2: ` - ` separators, `Nov 6, 2026` in a fixed format, the room's start (`startedAt`) in the room's recorded time zone. A test covers a room started just before midnight. This ships with no helper call.

### 2. N3: the helper-drafts setting

`proseMinion.workshop.memory.helperDrafts` becomes one Workshop-wide helper-drafts setting. Migrate: read the old key at every level it's set, write the new one there, and a writer who turned drafts off stays off. Manifest, help tables regenerated, the Settings overlay row, and a migration test for each level.

### 3. #18: the summary field

The optional, exact session field with provenance, through the codec and an authentic pre-field fixture; the search index; the browser row shows it in place of the preview and its search reads it ("Matched in summary"); the writer edits it from the browser's row; recall's `transcript.catalog` and `transcript.search` read it, within the catalog's existing fit. A machine never overwrites writer text (test). Writes to a named session file go through the lock.

### 4. #3 + #18: the helper draft

- **One helper call** returns the name's 1–10 word summary and the topics, from the turns the design names, each through `projectWorkshopTranscriptTurn`, bounded per turn and in total (`PROMPT_BUDGETS.helper`). A test pins what is sent and what isn't (no excerpt text, context bodies, attachments or tool reports).
- **Code builds the name** (excerpt name and date are facts, never the model's).
- **Changes performed** are the host's own lines from the session's records (file edits applied, to-dos added / completed / dismissed, memories saved, searches run), with no model.
- **The sheet:** the untouched field takes the draft with Undo; a touched one keeps the writer's text with "Suggested: … Use it"; only the sheet's own request's answer is taken; failure shows nothing; the setting off makes no call. Export's name field behaves the same way. A named room's title is never replaced.
- **The policy:** prompt section, exact decoder through `parseModelJson`, bounds, a worked example that decodes through the production codec, and its sync test.

**Sequencing with lane A1:** lane A1 (`epic/workshop-saved-screens`) adds `transcript.reactions` to recall after your slice 3; see E1. If you touch the shared saved-item browser components (`components/fulltab/SavedItem*`), keep the Workshop's markup identical (their parity tests) and tell the orchestrator, since lane A1 builds on them too.

## Done

Every slice merged into the epic, the release PR open and APPROVED, merged with a merge commit, both notes' completion criteria checked, help and `AGENTS.md` current, and `live-pass.md` complete.
