# C · Create a file in a project location

**2.20 · Medium · Cards passed CI · Platform decision pending** · `epic/workshop-create-files` → `release/v2.20.0`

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

## Folder cleanup · C4 and C6

In a two-process test, a replacement directory arrived between creation and the first identity check. In VS Code 1.148, an open directory handle allowed a writer to add a file after the last empty check. Trash moved that new file too. See the [ADR proposal and evidence](https://github.com/okeylanders/prose-minion-vscode/pull/473).

**Okey approved this fallback on 2026-12-15.** “Yes, preserve folders when cleanup is unsafe”. Create nested folders as needed. Move the unchanged file to the trash on Remove. Clean up a folder only if the adapter can prove it made that folder and the operation will refuse a late child. Otherwise preserve it and explain why, including after an interrupted Create.

## Defaults taken

| Implementation choice | Reason |
|---|---|
| Keep a separate 16,000-character create bound. | C7 defines it independently of the larger rewrite allowance in #465. |
| Record invalid creates as closed drops at reply commit. Resolve later conflicts on the existing card. | Preserve retry counts and keep a durable outcome for an authorized operation. |
| On a trusted local disk, publish the private stage with an exclusive hard link and then remove the private name. Require a verified no-replace primitive on each supported provider. | The desktop disk provider can overwrite a competing file between the existence check and rename. On Linux, 125 two-worker races produced one complete winner and one refusal each. |
| Verify absent paths against the catalog matcher without creating a probe file. Treat ambiguous Unicode wildcard matches as incomplete. | The Linux VS Code matcher and ordinary character matching differ for some non-ASCII single-character names. |
| Reserve a private regular file before moving an unchanged creation to Trash. Keep a verified holding folder discoverable if another file arrives and rollback no longer has a free name. | A competing directory must stay put. A later writer’s file must survive even if a second writer takes the original name. |
| Keep each file action bound to the room revision that displayed it. Close a Remove dialog on room replacement. | A proposal in another room can have the same turn id and position. |
| Require a single trusted local project folder. Retain public folders when removing a file or when creation stops partway through. | The checkpoint requires one root. The adapter cannot prove that removing a directory would protect a concurrent addition. |

## Progress

- [#473](https://github.com/okeylanders/prose-minion-vscode/pull/473) · Slice 00 merged into `epic/workshop-create-files` at [`3cd106658`](https://github.com/okeylanders/prose-minion-vscode/commit/3cd1066589721dbed74d414e95e7ba4007d27e0a).
- [#479](https://github.com/okeylanders/prose-minion-vscode/pull/479) · Slice 01 merged into `epic/workshop-create-files` at [`6cc77f12f`](https://github.com/okeylanders/prose-minion-vscode/commit/6cc77f12f407e75ca4ba5656103d4797130852a0).
- [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484) · Slice 02 passed [CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49471741728) at `0b239794227efbc8e14d3385e9799d21cb34c6a8`. Hold for the [macOS and Windows decision](../../releases/v2.20.0-design-check.md).

## Release integration

A disposable checkout combined reads and search (d813613a9), Draft Edit with the consent fix (544e21bd7), tabs (849564f65) and the creation cards (9bc29228a). Type checks and 907 tests in 43 suites passed. Repeat against the actual release branch.

- Apply the [tabs integration checks](../epic-workshop-tab-recovery-2026-12-15/README.md#integration-with-draft-edit) if both runs and recovery are present.
- Resolve the four collisions with Draft Edit by keeping its starter and then the creation service in `WorkshopRouteTestHarness`, `MessageHandler` and `WorkshopRoomHandler`. Keep both independent ownership checks in `boundaries.test.ts`. Preserve both sets of outcome words.
- With only these four changes, expect 138 room handlers and 143 owner pairs. Check again after the reports work lands.

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
