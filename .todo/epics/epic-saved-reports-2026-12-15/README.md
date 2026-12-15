# A · Saved reports

**2.20 · Medium · Merged into release** · `epic/saved-reports` → `release/v2.20.0`

A writer needs a report from an earlier chat or the Assistant tab, associated with the file and version it describes. Keep the existing in-chat result, Copy and dated Markdown Save.

[#81 · F1–F12](../../features/feature-file-datastore/README.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md) · [Design review](../../releases/v2.20.0-design-review.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/saved-reports-00-adr` | New saved-reports ADR covering all three slices, storage failures, consent, reads, deletion and compatibility. |
| 1a | `sprint/saved-reports-01-store` | All sixteen tools, exact file provenance, automatic saving, storage and recovery. |
| 1b | `sprint/saved-reports-01-list` | Saved reports list with approved design, count, Open and Delete for the selected file. |
| 1c | `sprint/saved-reports-01c-availability` | Session-only fallback on unsupported storage. Keep count, reads, automatic saves, Delete and later batch consistent. |
| 2 | `sprint/saved-reports-02-reads` | Private `reports.catalog`, `reports.read`, `dictionary.history`, `dictionary.entry` and Workshop attribution on paid lookups. |
| 2b | `sprint/saved-reports-02b-publication` | Shared exclusive publication with C, competing destination and error tests. |
| 3 | `sprint/saved-reports-03-batch` | Reused #82 controls, same-key Estimate and Run, per-file outcomes, stored results, receipt and next-message line. |
| 4 | `sprint/saved-reports-04-review` | Restart dictionary history on workspace changes and reject padded path and file values. |

**Owners and dependencies.** A owns the new report store, Assistant completion, file input to `analysis.run`, dictionary integration and report reads. Coordinate composition with B and C and native fields with D. Okey approved the batch design. Slice 3 started at [`2767a2ab6`](https://github.com/okeylanders/prose-minion-vscode/commit/2767a2ab61a0bbfe88aae7c210a5c169b6a3e75b), which includes B’s merged card from [#481](https://github.com/okeylanders/prose-minion-vscode/pull/481).

**Slice 1 review order.** Review storage and automatic producers first. Review the approved list in a separate increment. Private reads can use the verified store in the meantime. Slice 1 remains open until the writer can open and delete reports from that list.

## Defaults taken

Finding numbers refer to the [2.20 design check](../../releases/v2.20.0-design-check.md).

| Implementation choice | Reason |
|---|---|
| Compare selections against their saved span and keep the dispatch digest. | An edit elsewhere must leave a still-identical selection current (F2). |
| Use one automatic-save setting for both automatic producers. Explicit batch Run authorizes its own saves. | F3–F5 distinguish unattended saves and a writer-approved batch. |
| Require a verified whole-file excerpt for batch. Keep an opaque window key for a source without a workspace. | Batch runs require a file. A session-only Open or Delete must never invent a workspace path. |
| Show Saved reports and a count beside the file name in Assistant. Open the existing modal for that source. | Keep reports from all three producers together and make the active file explicit. |
| P3-4 · Read only the editor identity when checking a file address. Give an explicit user opt-out priority over a workspace opt-in. | A short selection should never cause an unbounded copy of a dirty document. A project cannot reverse the writer’s choice. |
| P2-4 · Bind Open and Delete to the displayed source with an opaque file reference, even if a different editor or no editor is active. After clearing the excerpt, show the active file when available. | The list needs a verified source for Open and Delete without sending a local path in a request. |
| P3-1 · Preserve the analysed span and identify unsaved text when the saved bytes differ. | A report on a dirty selection should explain what it describes. When the file later matches, it becomes current. |
| P1-1, P2-3 · Decide once per window and workspace generation, before private reads. Use session-only storage for Remote, WSL, linked ancestors and unverified providers or volumes. Keep passive checks out of the project and avoid probes after opt-out. | Unsupported storage must keep working in memory without making the writer dismiss repeated warnings. |
| Preserve the provider address for Assistant. Require verified file authority for a configured persona read. | A path without the provider and workspace identity can point to unrelated content. |
| Use session-only dictionary history for virtual folders. Compare the entire provider identity on every read and write. | Distinct virtual providers and a local project can share the same apparent file path. |
| P2-2 · Route private publication through the shared `FileSystem.publishExclusive` operation. Keep preparation, final validation and cleanup with the report store. | Every lane must refuse an occupied name in the same operation that publishes the complete file. |
| P3-2 · Use the spelling returned by the host directory for a verified entry. | Alternate case or Unicode spellings may refer to the same file on an insensitive volume. Keep distinct entries separate. |
| P3-3 · Match the recorded dictionary file name exactly, including the workspace folder prefix when present. | The dictionary filter uses recorded history paths. The tests cover a matching name and a miss. |
| P3-5 · Document ignore patterns for `.stage-*` and `.claim-*` inside `prose-minion/reports/files/`. | An interrupted operation can leave recovery data. Avoid sweeping it or editing a writer’s ignore file. |
| Price the rendered request and the configured maximum output for each tool. Recheck model, tier, token ceilings and rates before dispatch. | A provider can accept fewer tokens than the model catalog advertises. Missing prices block Run. A changed plan requires a new confirmation. |
| Send one request at a time. Keep accepted reports on Stop and separate reported costs from missing charges. | Serial dispatch limits Stop to one outstanding request. A started call can incur a charge even on failure. |
| Preserve a charge reported with an unusable provider reply. Distinguish an explicit zero from an unknown cost. | A provider can return a successful HTTP response with no answer. The failed report can still cost money. |
| Keep one immutable source per file. Share identical system prompts within the plan and assemble the frozen messages on demand. | Ten large files across sixteen tools retained 6.62 MiB after collection, down from 90.87 MiB. The sixteen reference payloads were byte-identical. This is a fixture result. |
| Use the host’s verified name for a pinned file when showing the estimate and preparing its request. | A restored label can be stale even when the file bytes still match. |
| P3-11 · Reconcile the shared lists against the actual release after every merge. | The [integration checks](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) cover route registration, native fields, prompts, session shapes, help and composition. |

## Large project performance

The [#488 review](https://github.com/okeylanders/prose-minion-vscode/blob/b3613664e8d9c939ac846b85cbdf9c0181892d3d/docs/pr-reviews/2026-12-15-pr-488-astra-e7302fc.md) found that each group page recounts every configured file. It skips manuscript text. Large projects with many report versions may see slower page turns.

Keep exact counts in 2.20. Another window can save or delete a report without notifying this window, and group membership can change. A follow-up should measure first and later pages on large projects. Only reuse counts that remain current across those events. Preserve the last-page answer, the exact continuation and the check of current file access.

## Integration checks

The [five-lane rehearsal](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) passed all 18,204 tests with 141 room routes, 146 ownership entries and a single publication operation. Keep private report preparation, storage admission, canonical spelling and source notifications. Preserve the dictionary and reports fields beside paging, numbered reads and result sections. Confirm that each Stop affects only its own operation.

[#492](https://github.com/okeylanders/prose-minion-vscode/pull/492) passed [CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49482493280), all 17,897 local tests in 1,282 suites, type checks, lint and build. The local full run reported a Jest worker teardown warning. An additional 106 checks with open-handle detection passed without a warning. Simulated providers covered all sixteen tools, mixed charges and missing answers. Real provider behavior remains in the [live pass](live-pass.md).

## Progress

- [#468](https://github.com/okeylanders/prose-minion-vscode/pull/468) · Slice 00 merged into `epic/saved-reports` at [`a9c898ba3`](https://github.com/okeylanders/prose-minion-vscode/commit/a9c898ba3d65270702c400079cca574fc4eaa3fc).
- [#475](https://github.com/okeylanders/prose-minion-vscode/pull/475) · Slice 01a merged into `epic/saved-reports` at [`44aa3572a`](https://github.com/okeylanders/prose-minion-vscode/commit/44aa3572a27ff19cff67c902bc4e4e02d048edc2).
- [#483](https://github.com/okeylanders/prose-minion-vscode/pull/483) · Slice 01b merged into `epic/saved-reports` at [`fec4172df`](https://github.com/okeylanders/prose-minion-vscode/commit/fec4172dfc62d045c6a172aac729425fefef9192).
- [#487](https://github.com/okeylanders/prose-minion-vscode/pull/487) · Slice 01c merged into `epic/saved-reports` at [`ee93e8795`](https://github.com/okeylanders/prose-minion-vscode/commit/ee93e87958b5e26cc760b6555a091f55551cc170).
- [#488](https://github.com/okeylanders/prose-minion-vscode/pull/488) · Slice 02 merged into `epic/saved-reports` at [`b6a610d96`](https://github.com/okeylanders/prose-minion-vscode/commit/b6a610d9689676cb109abeeda3c1befbc6434952).
- [#490](https://github.com/okeylanders/prose-minion-vscode/pull/490) · Slice 02b merged into `epic/saved-reports` at [`cf0795bed`](https://github.com/okeylanders/prose-minion-vscode/commit/cf0795bed2b8aa72c75802215322be09810cc4d4).
- [#492](https://github.com/okeylanders/prose-minion-vscode/pull/492) · Slice 03 merged into `epic/saved-reports` at [`25690611c`](https://github.com/okeylanders/prose-minion-vscode/commit/25690611c7aa1f3d9e3d16f8d21d35af1598a68c).
- [#495](https://github.com/okeylanders/prose-minion-vscode/pull/495) · Slice 04 merged into `epic/saved-reports` at [`298e0f03a`](https://github.com/okeylanders/prose-minion-vscode/commit/298e0f03adae72d855e7bda9030ce5862eab1109).
- [#494](https://github.com/okeylanders/prose-minion-vscode/pull/494) · [Approved](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7741431064) at [`298e0f03a`](https://github.com/okeylanders/prose-minion-vscode/commit/298e0f03adae72d855e7bda9030ce5862eab1109). Ada merged this into `release/v2.20.0` at [`6c38f89c6`](https://github.com/okeylanders/prose-minion-vscode/commit/6c38f89c6cf23794b59be22deec6a9d16f6ff7d6).

## Review of [#494](https://github.com/okeylanders/prose-minion-vscode/pull/494#issuecomment-7733645076)

**P2 fixed in [#495](https://github.com/okeylanders/prose-minion-vscode/pull/495).** A folder change invalidates queued work and late replies and resets the history. The next lookup can use the new history without a reload. Clear and Delete are tied to the history the writer saw. An old confirmation cannot clear a new project’s entries. Regression tests cover the popup, Workshop and a change back to the original folder set.

**P3 item 5 fixed in [#495](https://github.com/okeylanders/prose-minion-vscode/pull/495).** The XML and native paths reject padding around `<path>` and `<file>`. Spaces inside the name remain valid.

The reviewer allowed tracking the remaining P3s separately. Each has its own acceptance checks.

- [P3 item 1](../../tech-debt/2026-12-15-batch-checkpoint.md) covers a durable claim before the first batch call.
- [P3 item 2](../../tech-debt/2026-12-15-batch-stop-after-reply.md) covers Stop after a reply and before save acceptance.
- [P3 item 3](../../tech-debt/2026-12-15-batch-refusal-words.md) covers actionable wording for refusals.
- [P3 item 4](../../tech-debt/2026-12-15-saved-records-partial-results.md) covers mixed readable and ambiguous report references.
- [P3 item 6](../../tech-debt/2026-12-15-saved-records-narrow-fit.md) covers fitting a whole item and its continuation.

Complete the [Remote and WSL walkthrough](live-pass.md) before publishing 2.20. It can follow the release merge.

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
