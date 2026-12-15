# "Never overwrite" renames are check-then-rename in VS Code's disk provider

**Date:** 2026-12-15
**Status:** Identified; needs confirming against the shipped stores
**Priority:** Medium
**Found in:** #85's ADR work in 2.20 (the note's "C5 implementation finding", on `release/v2.20.0`), raised as P2-2 by the [2.20 design check](../releases/v2.20.0-design-check.md)

## Problem

Several shipped stores promise never to overwrite a file. They keep that promise with the `FileSystem` port's `rename(from, to, { overwrite: false })`. In 2.20, lane C's probe found that VS Code 1.148's desktop disk provider checks for the destination first and then renames, so a file created in between is overwritten. On Linux, a hard link (an exclusive operation) produced one intact winner and one refusal in each of 125 races.

AGENTS.md still describes these stores as never-overwrite through that call:

- **The Lightbox board store's new files** (`LightboxBoardStore`, `LightboxBoardNewFile`): "a rename that never overwrites".
- **Workshop image assets:** "renames without overwriting".
- **`WorkshopSessionStore`'s non-overwriting creates,** for example a named session's recovery copy ("a non-overwriting create").
- **Lightbox board claims and rewrites** ("claimed by an atomic rename that never overwrites"), and the named-session lock's renames, which take the lock "by renaming a staged directory, never over anything". Check whether directory renames have the same window.

The window is small, and each store already guards around it: claims, expected revisions, one queue per window. But the guarantee as written is stronger than the primitive.

## Recommendation

- **One exclusive-publish primitive behind one `FileSystem` port method,** with one cross-platform test suite. 2.20 is building three:
  - lane A's `prepareLocalFile.ts`, with the `preparePrivateFile` port;
  - lane C's `publishProjectFile.ts`;
  - lane E's first-publish protocol.

  Converging them on A's port is the design check's suggestion. That convergence belongs to 2.20; it's P2-2.
- **After 2.20,** move each writer listed above onto that primitive where it publishes a new name, and confirm whether directory renames have the same window.
- **Update AGENTS.md's "never overwrite" wording** for each store until it moves, so it doesn't claim more than the primitive gives.

## Related Files

- `packages/core/src/platform/FileSystem.ts`, `apps/vscode-extension/src/platform/vscode/VsCodeFileSystem.ts`
- `packages/core/src/infrastructure/storage/` (the board store and its files, `WorkshopSessionStore`, `WorkshopNamedSessionLock`, the image assets)
- `.todo/features/feature-workshop-persona-new-files/README.md`, "C5 implementation finding"

## Completion Criteria

- One primitive, tested on Linux, macOS and Windows.
- Every never-overwrite writer either uses it or is documented with its real guarantee.
- AGENTS.md matches.
