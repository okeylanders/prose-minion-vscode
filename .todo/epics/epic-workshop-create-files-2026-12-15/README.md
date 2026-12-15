# C · Create a file in a project location

**2.20 · Medium · ADR drafted · awaiting #465** · `epic/workshop-create-files` → `release/v2.20.0`

A persona can propose a new note or chapter, including missing parent folders. Only the writer can create it or move an unchanged creation to the trash.

[#85 · C1–C12](../../features/feature-workshop-persona-new-files/README.md)

[Build and review kickoff](kickoff-prompt.md) · [Architecture runway](../../releases/v2.20.0-bundle-runway.md) · [Live pass](live-pass.md) · [Design review](../../releases/v2.20.0-design-review.md)

## Order and acceptance

| Slice | Sprint branch | Required evidence |
|---|---|---|
| 0 | `sprint/workshop-create-files-00-adr` | Amend Persona File Edits (2026-11-05). Model authority, race and crash paths for both actions. |
| 1 | `sprint/workshop-create-files-01-host` | One host service, prospective group validation, exclusive publication, owned folder tracking and guarded trash tests. |
| 2 | `sprint/workshop-create-files-02-cards` | Create protocol and approved card, durable checkpoints, Remove, prompt and outcome sync, export. |

**Owners and dependencies.** C owns the creation service and file-edit extension. Read #465's actual merged file-edit ADR and retry changes before editing shared paths. Sequence outcomes with B. Coordinate prospective path matching with D.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Keep a separate 16,000-character create bound. | C7 defines it independently of the larger rewrite allowance in #465. |
| Record invalid creates as closed drops at reply commit. Resolve later conflicts on the existing card. | Preserve retry counts and keep a durable outcome for an authorized operation. |

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
