# Epic: Workshop Tabs and Session Files (2.19, lane B)

**Status:** Started 2026-12-09. **Branch:** `epic/workshop-tab-sync`, cut from `release/v2.19.0`. **Orchestrator:** `session_01UrwceuUECA9pfdWfkDKDBK`.
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) (what the release reviewer reviews against).

## Slices

| # | Slice | Branch | Spec | State |
|---|---|---|---|---|
| 1 | About you off during an import stops the bio (tabs follow-ups item 0, High) | `fix/about-you-import-bio`, its PR straight into `release/v2.19.0` | [item 0](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md) | Not started |
| 2 | ADR slice: #72's watcher port, host-started reload, routes | `sprint/workshop-tab-sync-02-adr` | [#72 note](../../features/feature-workshop-tab-reloads-changed-session/README.md) W1–W9 | Not started |
| 3 | The watcher port, the VS Code adapter, a clean tab reloads, own writes ignored | `sprint/workshop-tab-sync-03-clean-reload` | the slice 2 ADR | Not started |
| 4 | A dirty tab asks, a running reply waits, a deleted file asks, the send-time check | `sprint/workshop-tab-sync-04-dirty-and-send` | the slice 2 ADR | Not started |
| 5 | #420's P3-2, P3-3 and ADR 2026-11-25 D6a's clause | `sprint/workshop-tab-sync-05-open-p3s` | [note](../../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md) (archived) | PR open; D6a's clause went in with slice 2's ADR edit |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
