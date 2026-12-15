# B · Persona Draft Edit runs

**2.20 · Medium · Planned** · `epic/workshop-draft-edit-runs` → `release/v2.20.0`

Let a persona suggest a priced Proofread or Craft Flags run on one file. The writer starts it and owns any later edit.

[#82 · P1–P11](../../features/feature-workshop-persona-draft-edit-runs/README.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/workshop-draft-edit-runs-00-adr` | Addenda to 2026-10-21 and 2026-11-19, including lifetime, file authority, price identity and session state. |
| 1 | `sprint/workshop-draft-edit-runs-01-starter` | Share the command gesture, watch and flag-only start. Price both passes and prove stale plans dispatch nothing. |
| 2 | `sprint/workshop-draft-edit-runs-02-card` | Trailer, approved Run card, cancellation and room admission, persistence and outcome delivery. |

**Owners and dependencies.** B owns the card, shared admission and `DraftEditRunStarter`. Agree the reusable controls with A before A03. Keep D’s Category delivery intact. Coordinate trailer and prompt registries with C.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Separate slot admission from document cancellation after dispatch. | Search aborts on replacement, while P8 keeps the started document run alive. |

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
