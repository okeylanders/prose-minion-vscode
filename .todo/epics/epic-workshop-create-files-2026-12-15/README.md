# C · Create a file in a project location

**2.20 · Medium · In release review** · `epic/workshop-create-files` → `release/v2.20.0`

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

Finding numbers refer to the [2.20 design check](../../releases/v2.20.0-design-check.md).

| Implementation choice | Reason |
|---|---|
| P3-8 · Keep a separate 16,000-character Create bound. #465 asks for at most 24,000 and accepts up to 32,000 on rewrites. | C7 defines it independently of the larger rewrite allowance in #465. |
| Record invalid creates as closed drops at reply commit. Resolve later conflicts on the existing card. | Preserve retry counts and keep a durable outcome for an authorized operation. |
| On a trusted local disk, publish the private stage with an exclusive hard link and then remove the private name. Require a verified no-replace primitive on each supported provider. | The desktop disk provider can overwrite a competing file between the existence check and rename. On Linux, 125 two-worker races produced one complete winner and one refusal each. |
| Verify absent paths against the catalog matcher without creating a probe file. Treat ambiguous Unicode wildcard matches as incomplete. | The Linux VS Code matcher and ordinary character matching differ for some non-ASCII single-character names. |
| Reserve a private regular file before moving an unchanged creation to Trash. Keep a verified holding folder discoverable if another file arrives and rollback no longer has a free name. | A competing directory must stay put. A later writer’s file must survive even if a second writer takes the original name. |
| Keep each file action bound to the room revision that displayed it. Close a Remove dialog on room replacement. | A proposal in another room can have the same turn id and position. |
| P3-6, P3-7 · Require a single trusted local project folder. Explain this rule on the card and in help. Retain public folders when removing a file or when creation stops partway through. | The checkpoint requires one root. The adapter cannot prove that removing a directory would protect a concurrent addition. |
| P2-2 · Use `FileSystem.publishExclusive` for Create and for restoration to a free name after a refused Remove. | Keep the file authority, pinned directories and recovery checks with the host service. A competing file must survive every path. |
| P2-6 · Okey [accepted the partial Mac result](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7746437769) on 2026-12-15. Keep Windows Create disabled at staging and activation, including reopened cards. | The [Mac D20 result](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7744952168) establishes the APFS provider behavior. The [Finder checks](live-pass.md#finder-before-publication) require an interactive Extension Development Host before 2.20 ships. Windows still needs its own evidence. |
| P3-5 · Explain leftover `.pm-create-*` and `.pm-remove-*` locations in help. | A private holding area may contain the only recoverable copy. Do not sweep it or change a writer’s ignore file. |
| P3-11 · Reconcile the shared lists against the actual release after every merge. | The [integration checks](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) cover route registration, native fields, prompts, session shapes, help and composition. |

## Progress

- [#473](https://github.com/okeylanders/prose-minion-vscode/pull/473) · Slice 00 merged into `epic/workshop-create-files` at [`3cd106658`](https://github.com/okeylanders/prose-minion-vscode/commit/3cd1066589721dbed74d414e95e7ba4007d27e0a).
- [#479](https://github.com/okeylanders/prose-minion-vscode/pull/479) · Slice 01 merged into `epic/workshop-create-files` at [`6cc77f12f`](https://github.com/okeylanders/prose-minion-vscode/commit/6cc77f12f407e75ca4ba5656103d4797130852a0).
- [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484) · Slice 02 merged into `epic/workshop-create-files` at [`3ab46b479`](https://github.com/okeylanders/prose-minion-vscode/commit/3ab46b47954874bee0cef8335e059239400460fe). The reviewed head [`da8c8b16a`](https://github.com/okeylanders/prose-minion-vscode/commit/da8c8b16adfd5a4852ef63f6f4ac3e840b381d1b) passed [CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49477349805) and all 17,632 local tests. Independent review covered the provider refusal, restored cards, publication and rollback. The Mac result and remaining checks are in the [live pass](live-pass.md).
- [#498](https://github.com/okeylanders/prose-minion-vscode/pull/498) · Sent `epic/workshop-create-files` at [`3f4238cf2`](https://github.com/okeylanders/prose-minion-vscode/commit/3f4238cf249dd1f3cf1932456f60dafd2c4bd75a) for review against `release/v2.20.0`. [Release CI](https://github.com/okeylanders/prose-minion-vscode/actions/runs/49650649737) · [Screenshots](https://github.com/okeylanders/prose-minion-vscode/blob/3f4238cf249dd1f3cf1932456f60dafd2c4bd75a/docs/pr-reviews/evidence/workshop-create-files/README.md)

## Release integration

The [release sync](https://github.com/okeylanders/prose-minion-vscode/commit/1c72595843e434c3e94869500c1152357122c2e0) integrated release `fc2ccbd14` after [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484). All four conflicts from the [rehearsal](../../releases/v2.20.0-bundle-handoff.md#integrating-the-five-branches) recurred. Independent review verified the three service lists, both ownership checks, 146 registrations and 121 native fields across 34 operations. All six combined room checks passed. A final documentation change records the Mac decision. The tested adapter, service, session fixtures and Mac kit are unchanged.

- Apply the [tabs integration checks](../epic-workshop-tab-recovery-2026-12-15/README.md#integration-with-draft-edit) when integrating Draft Edit with Branch retry.
- In `WorkshopRouteTestHarness`, `MessageHandler` and `WorkshopRoomHandler`, keep `draftEditRunStarter`, `reportBatch` and creation in that order. Keep both ownership checks in `boundaries.test.ts` and preserve each trailer’s outcome words.
- With batch the integrated build has 141 room message types and 146 ownership entries. Check that only an explicit Create reaches the file service. A paid action cannot create a file.

## Finish

Record each sprint PR and merge SHA here. Close after current-head release review, green CI and Ada’s release merge. Update the source note, help, agent guidance and [manual checks](live-pass.md).
