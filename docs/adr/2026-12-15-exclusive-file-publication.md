# Exclusive publication of a staged local file

Accepted for 2.20 on 2026-12-15. Applies to the final publication step in
saved reports and project file creation.

## Evidence

The [2.20 review](../../.todo/releases/v2.20.0-design-check.md)
records a race in VS Code 1.148. The disk provider can check that the
destination is absent, another writer can create it, and a subsequent
`rename(..., { overwrite: false })` can replace that file. Rechecking
existence only moves the window. A queue in one host cannot serialize
writers in another window. The Linux probe found a single intact winner
and a refusal in each of 125 hard-link races.

## Decision

The optional `FileSystem.publishExclusive(stagedPath, targetPath): void`
publishes an already complete private file under a new local name.
`VsCodeFileSystem` delegates to one native hard-link operation in
`linkExclusive`. The synchronous call lets each owner make its final
authority check immediately before publication. A successful return
means both names identify the same file. Close or unlink the private
name after checking ownership. Never edit through that name after
publication.

An occupied file causes a synchronous `EEXIST`. The caller retains
the stage and the competing entry is untouched. Propagate filesystem
errors intact to the owning adapter. It translates them to the existing
closed domain outcomes without logging paths. Missing support, a missing
stage, cross-volume publication and a volume refusing links cannot
authorize a fallback copy, rename or write. The primitive creates no
directories, removes no names and takes no dependency on a native module.

## Ownership and recovery

Only trusted adapters may supply these paths. They must establish local
provider identity, confine both names, own an immutable stage, validate
bytes and recheck authority. Keep alias checks, directory handles, leases,
revisions and recovery at their existing owners.

- The report adapter uses the same operation for its volume probe, a new
  version and restoration of an exact deletion claim. Unproven storage
  selects session history. Occupied restoration leaves the claim intact.
- The project file adapter keeps its directory walk and guarded stage.
  A competitor blocks Create or restoration. Remove preserves its private
  recovery item if the target is occupied.

[Okey deferred primary Workshop recovery](https://github.com/okeylanders/prose-minion-vscode/pull/482#issuecomment-7725345988)
beyond 2.20. In one of 1,500 races, a writer that had already resolved
the parent directory completed a late rename after the claim was retired.
Exclusive publication could protect a future first create. Replacing an
existing revision still needs a separate solution. The tabs D8 change
remains independent.

Stored formats, reads and existing provider operations remain compatible.
The [older rename callers](../../.todo/tech-debt/2026-12-15-never-overwrite-rename-is-check-then-rename.md)
need a separate migration. This decision gives directory renames no new
guarantee.

## Checks

Exercise the same adapter contract on real temporary files across
platforms. Verify complete bytes, retained staging, an occupied name,
a missing stage or parent, competing publishers and a simulated volume
refusal. Require the original error and zero provider rename or copy
calls. Keep owner-specific tests for final authority, stage identity,
stale claims, restoration, supported storage and failure reporting.
