# Build and review kickoff · C · Create a file in a project location

Read the [2.20 ground rules](../../releases/v2.20.0-bundle-ground-rules.md), [runway](../../releases/v2.20.0-bundle-runway.md), [sprint order](README.md) and `AGENTS.md` on release. Target `epic/workshop-create-files` for sprints. The release PR targets `release/v2.20.0`. Ada merges it.

**Decisions** · [#85 · C1–C12](../../features/feature-workshop-persona-new-files/README.md)

## 00 · Own the disk operation

Map C1–C12 onto the file-edit ADR, including all eight groups and the workspace trust boundary. Resolve prospective matching with the real resolver. Prove how the adapter observes link changes, knows it made a directory and prevents overwrites. Check actual provider guarantees. If it cannot guarantee safe cleanup or publication, fail closed and report the gap. Specify recovery for lost acknowledgements.

## 01 · One service

- Compose once in the app and expose through `CoreServices`. Pin the boundary. Workshop cannot call filesystem writes, rename or delete. Existing files remain Draft Edit's.
- At staging and at action validate a group and raw relative path before normalization. Reject excerpt, absolute, drive, traversal, tilde, backslash, control, oversized, ambiguous, linked and wrong-extension targets. Only .md and .txt matching that group's patterns in exactly one root. A missing group match directs the persona to the location proposal.
- Create parents in order. Publish the complete private stage in a single operation that refuses an occupied name. Prove that guarantee at the filesystem boundary, including a competing arrival after the last check. On an occupied name return exists. See the [C5 implementation finding](../../features/feature-workshop-persona-new-files/README.md#c5-implementation-finding). Never remove a pre-existing folder. Clean up only known owned, still-empty folders after failure or authorized removal. When the provider cannot prove ownership or ensure an empty-only operation, keep the folders and explain why. Okey approved this fallback on 2026-12-15. Check disk hash and unsaved edits before trash. Refuse any changed identity. Exercise races, partial failure and a missing trash provider.

## 02 · One card per file

Reuse the existing trailer, five-frame cap, required why, setting off/ask, claim and durable before-write checkpoint. A sole nonempty `<create>` accepts front matter and its own 16,000-character bound. Preserve #465's independent rewrite rules. Okey approved the updated Create and Remove design including folder retention.

Show the group, path, missing folders, reason and expandable contents. Create writes once, then opens beside the room without stealing focus. Give Open and guarded Remove after success. Model pending, creating, created, exists, refused and unknown. A lost outcome must never replay a write. Wire C10's closed reasons, the shared words, prompt sync, optional exact sessions and content-free export.

## Platform checks

Okey [accepted the partial Mac result](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7746437769) for [#484](https://github.com/okeylanders/prose-minion-vscode/pull/484). The [Mac D20 result](https://github.com/okeylanders/prose-minion-vscode/pull/484#issuecomment-7744952168) covers all 488 automated tests, Restricted Mode and the APFS provider checks. Keep Finder recovery and reveal in the [live pass](live-pass.md#finder-before-publication) before publication. Leave the harness unchanged. Until Windows is proven, refuse Create at staging and action time and explain the limit in help. Exercise the shared exclusive publication operation for both creation and rollback without loosening the host’s checks.

## Review before release

C owns the creation service and file-edit extension. Read #465's actual merged file-edit ADR and retry changes before editing shared paths. Sequence outcomes with B. Coordinate prospective path matching with D. Include failing-then-passing regression cases, the [live pass](live-pass.md), help and before-field evidence where applicable. Report each head to the orchestrator.
