# A · Saved reports

**2.20 · Medium · Store in progress** · `epic/saved-reports` → `release/v2.20.0`

A writer needs a report from an earlier chat or the Assistant tab, associated with the file and version it describes. Keep the existing in-chat result, Copy and dated Markdown Save.

[#81 · F1–F12](../../features/feature-file-datastore/README.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md) · [Design review](../../releases/v2.20.0-design-review.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/saved-reports-00-adr` | New saved-reports ADR covering all three slices, storage failures, consent, reads, deletion and compatibility. |
| 1 | `sprint/saved-reports-01-store` | All sixteen tools, exact file provenance, automatic saving, Saved reports list with approved design, Open and Delete. |
| 2 | `sprint/saved-reports-02-reads` | Private `reports.catalog`, `reports.read`, `dictionary.history`, `dictionary.entry` and Workshop attribution on paid lookups. |
| 3 | `sprint/saved-reports-03-batch` | Reused #82 controls, same-key Estimate and Run, per-file outcomes, stored results, receipt and next-message line. |

**Owners and dependencies.** A owns the new report store, Assistant completion, file input to `analysis.run`, dictionary integration and report reads. Coordinate composition with B and C and native fields with D. Slice 3 waits for B’s card in `release/v2.20.0` and an approved batch design.

**Slice 1 review order.** Review storage and automatic producers first. Review the list as a separate increment after its design is approved. Private reads can use the verified store in the meantime. Slice 1 remains open until the writer can open and delete reports from that list.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Compare selections against their saved span and keep the dispatch digest. | An edit elsewhere must leave a still-identical selection current (F2). |
| Use one automatic-save setting for both automatic producers. Explicit batch Run authorizes its own saves. | F3–F5 distinguish unattended saves and a writer-approved batch. |
| Require a verified whole-file excerpt for batch. Keep an opaque window key for a source without a workspace. | Batch runs require a file. A session-only Open or Delete must never invent a workspace path. |

## Progress

- [#468](https://github.com/okeylanders/prose-minion-vscode/pull/468) · Slice 00 merged into `epic/saved-reports` at [`a9c898ba3`](https://github.com/okeylanders/prose-minion-vscode/commit/a9c898ba3d65270702c400079cca574fc4eaa3fc).

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
