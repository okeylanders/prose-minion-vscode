# Kickoff prompt: Workshop Tabs and Session Files (2.19, lane B)

The 2.19 bundle orchestrator, 2026-12-09. Run it unattended. [The bundle's ground rules](../../releases/v2.19.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

Read **Workshop tab ownership**, **Workshop Rewind and Branch** (room replacement) and **Workshop To-do Status** (named session files and the lock) in `AGENTS.md`, ADR 2026-11-25 (Workshop tabs) with its addenda, and ADR 2026-11-19 D6a–D6e.

## Slice 1: About you off during an import (High, first)

- **Spec:** [tabs follow-ups, item 0](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md): evidence, fix and test are there. **Item 0 only;** 0b and 1 are out of scope.
- **Lean among the note's two fixes:** record the profile the import built prompts with against the conversations it installs, then compare it with the effective setting after the install and rebuild if they differ; a failed rebuild refuses the send. Cover Rewind's and checkpoint hydration's shared install step.
- **Its own PR,** `fix/about-you-import-bio` cut from `release/v2.19.0`, straight into `release/v2.19.0`. **Tell the orchestrator as soon as it's open;** it goes to the release reviewer on its own. Mark item 0 resolved in the note (leave the note in place: its other items stay open).

## Slices 2–4: a tab reloads when its session file changes on disk (#72)

- **Spec:** the [#72 note](../../features/feature-workshop-tab-reloads-changed-session/README.md). W1–W9 are decided; build them as written. W9 (the excerpt's chapter file) is a later slice, not in this epic.
- **Slice 2 is the ADR:** a short ADR, or an addendum to ADR 2026-11-25: the watcher port (W2: own port or a `watch` on `FileSystem`; pick one and say why), its debounce, how the host tells its own writes from others' (compare against the bytes or revision the tab last read or wrote), the host-started room replacement through the coordinator's transaction, the banner's routes and the send-time revision check. **Coordinate with lane A:** its legacy-overflow backfill (`epic/recall-paging`, slice 2) will write search-index files beside the sessions under the named-session lock. Say how the watcher treats those (index files are not session files; the glob shouldn't match them).
- **Slices 3 and 4** build it, split as the README's slice table says. The completion criteria in the note are the tests. Every byte of both versions is kept on every path; nothing overwrites the synced file; a running reply is never interrupted.
- Help says what happens on a sync; `AGENTS.md`'s Workshop tab ownership names the watcher.
- `live-pass.md`: git pull with a tab open, clean and dirty; a deleted file; another window on the same workspace.

## Slice 5: #420's P3s

The [note](../../archive/tech-debt/2026-12-08-open-keeps-unsaved-room-review-p3s.md)'s recommendations for P3-2 (held-promise test on the screens' reveal route), P3-3 (`workshopOpenReplacesRoom` checks the status's session id and reads a missing status as not saved) and D6a's clause (make it in slice 2's ADR edit if you amend ADR 2026-11-25 there). Archive the note. This slice is small and touches the webview's Open view; it may run any time after slice 1.

## Done

Slice 1 APPROVED and merged into `release/v2.19.0`; the epic's release PR APPROVED and merged; the #72 note's criteria checked and its status updated; help and `AGENTS.md` current; `live-pass.md` complete.
