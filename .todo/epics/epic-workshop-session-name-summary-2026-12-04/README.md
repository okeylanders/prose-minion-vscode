# Epic: Workshop Session Name Draft and Summary

**Status:** Complete 2026-12-05: in `release/v2.18.0` through release PRs #406 (slices 0–3, merge 3e35dfc) and #414 (the rest, merge d7eabee). Started 2026-12-04 by the 2.18 bundle orchestrator. Lane A2 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
**Branch:** `epic/workshop-session-name-summary`, cut from `release/v2.18.0`. Release PR into `release/v2.18.0` through the release reviewer.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md). **Live pass:** [live-pass.md](live-pass.md).

## Items

| # | Item | Note | State |
|---|---|---|---|
| 3 | The helper drafts the session name | [note](../../features/feature-workshop-session-name-draft/README.md) | Decided: N1–N4, design Q1–Q15. |
| 18 | A searchable session summary | [note](../../features/feature-workshop-session-summary/README.md), [design](../../features/feature-workshop-session-summary/design.md) (shared with #3) | Decided: design Q1–Q15. |

## Slices

| # | Slice | Sprint branch | State |
|---|---|---|---|
| 0 | Runway and ADR (#18's session field and its provenance, the search index, recall's catalog and search; the helper ADR's amendment for the session-name / summary task; N3's settings rename and migration) | `sprint/name-summary-00-runway` | Merged (#385, 12e2362): [runway](runway.md), [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-session-summary.md), [helper ADR amendment](../../../docs/adr/2026-11-05-helper-agent.md#amendment-2026-12-04-the-session-draft-task-and-one-workshop-wide-setting) |
| 1 | #3, N1 and N2 with no model: the default name `excerpt - persona - Nov 6, 2026`, the room's start date in its own time zone | `sprint/name-summary-01-default-name` | Merged (#393, 699c529) |
| 2 | N3: one Workshop-wide helper-drafts setting, renamed with a settings migration that keeps "off" off | `sprint/name-summary-02-helper-drafts-setting` | Merged (#399, 37ec97e; Astra's P2 fixed) |
| 3 | #18: the session's summary field (topics, provenance), codec, search index, the browser's row and search, recall's `transcript.catalog` and `transcript.search` | `sprint/name-summary-03-summary-field` | Merged (#403, ff8b5ae) |
| 4 | #3 + #18: the helper task (name summary and topics in one call), the Save session sheet's name and Summary section, Export's name, the host's Changes performed lines | `sprint/name-summary-04-helper-draft` | Merged (#404, fdd283a; Astra's P2 fixed) |

### Two release PRs (E1)

Lane A1's `transcript.reactions` needs slice 3's recall changes in `release/v2.18.0`, so the epic ships in two release PRs from this branch:

1. **Release PR 1: slices 0–3** (default name, the helper-drafts setting rename, the summary field, index, browser and recall).
2. **Release PR 2: slice 4** (the helper's draft of the name and topics, the Save sheet's Summary section, Export's name line), once #404 merges into the epic.

## Defaults taken

| Where | Default | Why |
|---|---|---|
| ADR D1 | `description` lives on the session envelope beside `title`, not in the product aggregate; Branch starts without one. | It is identity metadata like the title, and no persona frame reads it (Q11). |
| ADR D1 | Provenance vocabulary includes `compaction` now, written by nothing yet. | The never-overwrite rule names its third writer before compaction ships. |
| ADR D2 | The host decides provenance: text equal to what it holds keeps it; other text is the writer's. | The webview never claims a provenance. |
| ADR D4 | The index stays schema 1 with optional keys, rebuilt on the next write. | Rewriting every index at once is a write nobody asked for; the design's old-row look (preview) falls out. |
| Helper D7 | The draft's topics are one line, within 600 characters. | Q7 asks for one to three sentences; the decoder's one-line rule is the shared one. |
| Helper D8 | The old setting key stays declared, deprecated, so the migration can remove it at every level. | VS Code can't write an undeclared key. |
| Slice 2 | The Helper drafts row goes on the Workshop's Conversation settings Memory tab, after Suggest notes, saved at once ("Draft as sheets open" / "Only when I ask"). | No settings row existed; the Memory tab already holds the save-at-once rows, and the Behavior tab's rows are a draft applied through a rollback path built for two modes. |
| Slice 3 | A Recent item's tooltip needs an optional `hint` on the shared `SavedItemsMenu.Recent`; without it the markup is unchanged. | The design asks for the topics in the Recent item's `title`; the shared component had no slot. Lane A1 told. |
| Slice 3 | To-dos count as added only when created since the room started; changes are counted from receipts and results turns. | A carried to-do was added in another session. |
| Slice 2 | The webview hears the switch through the memory hook (`helperDraftsEnabled`), which already held it, and the message types are renamed `WORKSHOP_(REQUEST_)HELPER_DRAFTS_SETTING`. | Least churn; the hook's doc names it Workshop-wide. |
| Slice 4 | A press (Draft again, Suggest a draft, Try again) asks for the topics alone; only the opening's answer may land a name. | A press is about the topics; a name arriving later would move a field the writer may be reading. |
| Slice 4 | One draft serves the room as it stands (its revision and ledger length): Export after Save makes no second call. | Design Q4's "no second call"; a new turn is a new room state. |
| Slice 4 | Draft again over the helper's own text clears the box while it runs and puts the text back if the call fails. | The box never shows stale text as the new draft, and a failure loses nothing. |
| Slice 4 | Shift alone does not touch the name field (with Tab, Enter and Escape). | Shift+Tab is a way out of the field, not typing. |
| Slice 4 | A sheet asks on opening only when the turns on screen hold an exchange; the host decides again from the full ledger. | No call for a room the helper could not draft from; the host stays the authority. |
| Slice 4 | The help's session-name text is its own section, **Suggested session names**. | "Earlier turns and saved sessions" would pass `sectionCharacters` (6000). |
| Release PR 2 | #406's P3-2 shortened the setting's text to the memory sheet; merging the epic into #404 restored slice 4's fuller text (4dea060). | The text names the session sheets and the presses once they exist. |

## Decisions added by the orchestrator

- **E1.** Slice 3 (recall's catalog and search) is the slice lane A1's `transcript.reactions` waits on. Ship slice 3's release value early: open the epic's release PR after slice 3 if slice 4 is still more than a day out, and tell the orchestrator; otherwise one release PR at the end.
