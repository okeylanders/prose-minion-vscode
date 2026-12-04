# Epic: Workshop Session Name Draft and Summary

**Status:** Started 2026-12-04 by the 2.18 bundle orchestrator. Lane A2 of the [2.18 bundle](../../releases/v2.18.0-bundle-orchestrator-kickoff.md).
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
| 0 | Runway and ADR (#18's session field and its provenance, the search index, recall's catalog and search; the helper ADR's amendment for the session-name / summary task; N3's settings rename and migration) | `sprint/name-summary-00-runway` | Not started |
| 1 | #3, N1 and N2 with no model: the default name `excerpt - persona - Nov 6, 2026`, the room's start date in its own time zone | `sprint/name-summary-01-default-name` | Not started |
| 2 | N3: one Workshop-wide helper-drafts setting, renamed with a settings migration that keeps "off" off | `sprint/name-summary-02-helper-drafts-setting` | Not started |
| 3 | #18: the session's summary field (topics, provenance), codec, search index, the browser's row and search, recall's `transcript.catalog` and `transcript.search` | `sprint/name-summary-03-summary-field` | Not started |
| 4 | #3 + #18: the helper task (name summary and topics in one call), the Save session sheet's name and Summary section, Export's name, the host's Changes performed lines | `sprint/name-summary-04-helper-draft` | Not started |

## Defaults taken

| Where | Default | Why |
|---|---|---|

## Decisions added by the orchestrator

- **E1.** Slice 3 (recall's catalog and search) is the slice lane A1's `transcript.reactions` waits on. Ship slice 3's release value early: open the epic's release PR after slice 3 if slice 4 is still more than a day out, and tell the orchestrator; otherwise one release PR at the end.
