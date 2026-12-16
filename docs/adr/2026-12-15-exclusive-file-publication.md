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

## Amendment 2026-12-16: published names get the default mode

Accepted for 2.21 (lane C,
[tech-debt note](../../.todo/tech-debt/2026-12-16-new-files-and-reports-owner-only.md)).
The 2.20.0 installed smoke test found that files Create made, and every
saved report, were `0600`. A hard link shares the stage's inode, so the
public name kept the private stage's mode. Session files and the writer's
other files are `0644`.

### Decision

- **A published file gets the mode an ordinary new file gets there:**
  `0o666` less the process umask, or whatever a default ACL on the folder
  gives instead. The kernel computes it, not us. The stage is created with
  `0o666`, its mode is read from the held descriptor, and it is narrowed to
  `0o600` through that descriptor (`fchmod`) before a byte is written.
  Immediately before publication, once the bytes are verified, the same
  descriptor restores the recorded mode. The owner's last identity and
  authority checks then run, and the link carries the mode.
- **Never read the umask with `process.umask()`.** Without an argument it
  sets the process-wide umask and puts it back, a window in which another
  thread creates files with the wrong mode (Node DEP0139). Creating the
  stage is itself the probe: no extra file, no second cleanup path.
- **The bytes are never exposed early.** The stage's folder is private
  (`0700`, checked) for its whole life, the stage is empty while it holds
  the default mode, and it is `0o600` while it holds the bytes, until the
  owner's last check before the link.
- **Folders.** Public folders Create makes use `mkdir`'s default mode
  (`0o777` less the umask), as they already did: the smoke test's
  `ProjectFilePath.ts:169` is the private attempt area. Private stage,
  claim and remove folders stay `0700`. Saved reports' folders are made
  through the provider and are unchanged.
- **Saved reports take the normal mode,** like the session files, which
  hold the same kind of material at `0644`. Their stage and probe files
  stay private: the volume probe in `reportStorage.ts` publishes into a
  private temporary folder, and no project name ever carries its mode.
- **Unchanged:** a deletion claim's restoration and Remove's restoration
  publish the original inode, which keeps the mode it had. Remove's
  placeholder is private and is displaced by the rename.
- **Windows:** modes do not apply. The adapter keeps today's `0o600` open
  and makes no `fchmod` call. Create already refuses Windows.

### Checks

On real files: a published file's mode and a created folder's mode equal
the umask's defaults (`0o644` and `0o755` under `0o022`) and follow a
restrictive umask (`0o077`); the stage is `0o600`, in a `0700` folder,
until publication, checked at the instant before the link; a private
folder stays `0700`. Linux in CI; macOS has no CI runner, so the live pass
checks it on Okey's machine.
