# B · Persona Draft Edit runs

**2.20 · Medium · Merged into release** · `epic/workshop-draft-edit-runs` → `release/v2.20.0`

Let a persona suggest a priced Proofread or Craft Flags run on one file. The writer starts it and owns any later edit.

[#82 · P1–P11](../../features/feature-workshop-persona-draft-edit-runs/README.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md) · [Design review](../../releases/v2.20.0-design-review.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/workshop-draft-edit-runs-00-adr` | Addenda to 2026-10-21 and 2026-11-19, including lifetime, file authority, price identity and session state. |
| 1 | `sprint/workshop-draft-edit-runs-01-starter` | Share the command gesture, watch and flag-only start. Price both passes and prove stale plans dispatch nothing. |
| 2 | `sprint/workshop-draft-edit-runs-02-card` | Trailer, approved Run card, cancellation and room admission, persistence and outcome delivery. |

**Owners and dependencies.** B owns the card, shared admission and `DraftEditRunStarter`. Agree the reusable controls with A before A03. Keep D’s Category delivery intact. Coordinate trailer and prompt registries with C.

## Defaults taken

Finding numbers refer to the [2.20 design check](../../releases/v2.20.0-design-check.md).

| Implementation choice | Reason |
|---|---|
| Separate slot admission from document cancellation after dispatch. | Search aborts on replacement, while P8 keeps the started document run alive. |
| Require a price before Run. Keep a spent card with missing counts unavailable after reopen. | An unanswered dispatch can still cost money. |
| Start Proofread pricing at 750 typical output tokens per 1,200-word chunk plus half the selected reasoning allowance. | Initial estimate following the Craft Flags ratio. Compare with reported usage in the live pass. |
| Bind every priced Workshop attempt to the approved tier. | A model provider can decline Economy. A silent Standard retry would bypass the approved price. The editor commands retain their current fallback. |
| Keep Preparing until the document watch takes over. Preserve reported sub-cent charges. | Closing a room during pricing cancels unsent work. Once started, the run survives a closed tab. |
| Bind the Run action to the reviewed estimate even within a single room. | A retained control could otherwise submit the latest plan after the price changed. |
| P2-5 · Provide cancellable VS Code progress for both dispatched passes. Bind Cancel to the original operation through room closure and replacement. | [#486](https://github.com/okeylanders/prose-minion-vscode/pull/486) keeps Stop reachable when the card disappears. The Linux host check verified that a later run stays active. |
| P3-11 · Reconcile the shared lists against the actual release after every merge. | The [integration checks](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) cover route registration, native fields, prompts, session shapes, help and composition. |

## Price approval after a revised estimate

Use `sprint/workshop-draft-edit-runs-03-consent` for the follow-up to slice 02. Invoke the original Run action again after a price change. It must send no request. Only the writer pressing Run on the new estimate can accept it. Verify the same rule across room replacement and preserve Stop for the active request.

## Stop after closing Workshop

Use `sprint/workshop-draft-edit-runs-04-stop` for the [design check](../../releases/v2.20.0-design-check.md) follow-up. Preserve the document lifetime after dispatch and keep a cancellable VS Code progress notification available. Check a second room and confirm an old Stop cannot affect its successor.

## Progress

- [#466](https://github.com/okeylanders/prose-minion-vscode/pull/466) · Slice 00 merged into `epic/workshop-draft-edit-runs` at [`9373e77d7`](https://github.com/okeylanders/prose-minion-vscode/commit/9373e77d7721991e18d55101add072c273b53dff).
- [#471](https://github.com/okeylanders/prose-minion-vscode/pull/471) · Slice 01 merged into `epic/workshop-draft-edit-runs` at [`972047bc0`](https://github.com/okeylanders/prose-minion-vscode/commit/972047bc0feb233479872d36a7c5129d79add655).
- [#477](https://github.com/okeylanders/prose-minion-vscode/pull/477) · Slice 02 merged into `epic/workshop-draft-edit-runs` at [`503875554`](https://github.com/okeylanders/prose-minion-vscode/commit/503875554d9765ca74bad52cc05f324147a7773e).
- [#485](https://github.com/okeylanders/prose-minion-vscode/pull/485) · Slice 03 merged into `epic/workshop-draft-edit-runs` at [`426bbd4e3`](https://github.com/okeylanders/prose-minion-vscode/commit/426bbd4e3794119752545e656fa62deca83e7e85).
- [#486](https://github.com/okeylanders/prose-minion-vscode/pull/486) · Slice 04 merged into `epic/workshop-draft-edit-runs` at [`de67815d1`](https://github.com/okeylanders/prose-minion-vscode/commit/de67815d1cfdebff035a554401b70e3b71e4893b).
- [#481](https://github.com/okeylanders/prose-minion-vscode/pull/481) · [Approved](https://github.com/okeylanders/prose-minion-vscode/pull/481#issuecomment-7725499982) at [`748200087`](https://github.com/okeylanders/prose-minion-vscode/commit/7482000870306dee2b59686447fd253dc13016ce). Ada merged this into `release/v2.20.0` at [`72a7bee7c`](https://github.com/okeylanders/prose-minion-vscode/commit/72a7bee7cb1107271ae8aaaa9fd5da2d63a0e1fe).

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
