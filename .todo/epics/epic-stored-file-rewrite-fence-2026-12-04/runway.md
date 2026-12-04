# Runway: the stored-file rewrite and a writer stalled past its lease

Slice 0 of [the epic](README.md), 2026-12-04. The decision is the
[project memory ADR's addendum of 2026-12-04](../../../docs/adr/2026-11-04-workshop-project-memory.md#addendum-2026-12-04-the-rewrite-stages-inside-its-claim),
which owns the shared rewrite (D10), with a pointer from
[ADR 2026-10-19 D12](../../../docs/adr/2026-10-19-lightbox-inspiration-board.md) (its addendum of 2026-12-04).

## The exposure, confirmed

`commitStoredFileRewrite` (`packages/core/src/infrastructure/storage/StoredFileRewrite.ts`)
runs these steps. A caller that passes no `stagingPath` stages beside the
file.

| Step | What it does |
|---|---|
| a1 | Stage the new bytes beside the file: `.<name>.tmp-<id>`. |
| a2 | Claim: rename `<name>` to `.<name>.claim-<ms>-<id>`, never over anything. |
| a3 | Read the claim; bytes other than the bytes read put it back (`again`). |
| a4 | Claim check: the claim still stands (`stat`). |
| a5 | The caller's `confirm`, then `beforeCommit` (synchronous). |
| a6 | Publish: rename the staged file to `<name>`, never over anything. |
| a7 | Drop the claim. |

`StoredFileClaims.settle` recovers a claim older than
`STORED_FILE_CLAIM_LEASE_MS` (30 s): with the saved name empty, it renames
the claim back under it. Every listing that sees claims settles, and so
does every read, rewrite or delete that finds its file gone.

A writer paused between a4 and a6 keeps its staged file, and nothing ties
that file to its claim. Once another window has recovered the claim, the
paused publish lands wherever the saved name stands empty.

The witnesses written for slice 1 were run against the unfenced code.
In both stores, window A is held at the rename that publishes. Window B's
clock is past the lease.

| B, after recovering A's claim | Board (`LightboxBoardStalledWriterFence.test.ts`) | Memory (`ProjectMemoryStalledWriterFence.test.ts`) |
|---|---|---|
| deletes the file | A reports `replaced`; the deleted board is back | A reports `replaced`; the deleted memory is back |
| rewrites it and commits, then A resumes | A's publish finds the name taken: `failed`; B's bytes stand | same |
| takes its own claim and is held at its publish; A resumes | A's stale bytes land in the name B's claim emptied (`replaced`). B's publish then fails, and its claimed bytes go to a fallback name: a second board file, or a second file with the same memory id (a conflict) | same |
| only recovers (a listing) | `failed`, and the file stands as read (the existing control, `LightboxBoardClaims.test.ts`) | `failed` |

The module headers ("the one race left needs … inside the stalled writer's
last file operation") understate it. The window is all of a4 to a6, not
only the final rename. And a rewrite is as exposed as a delete, when the
paused writer resumes inside the other window's claim.

## Every caller of `commitStoredFileRewrite`

| Caller | What uses it | Fencing `stagingPath`? | Exposed to |
|---|---|---|---|
| `LightboxBoardRewrites.once` (`LightboxBoardRewrite.ts`), called by `LightboxBoardStore.replace` and the in-place save (`LightboxBoardSaving`) | A board renamed, a spark set aside or brought back, a save in place (Slice 5A.2) | No | Both interleavings above |
| `ProjectMemoryStore.replace` | An edit, a pin, an archive, Forget | No | Both interleavings above |
| `WorkshopPinnedContextStore.rewrite` | A later write of the pinned list | Yes, inside `.pinned-context.lock/`, plus `confirm` (the lock still held) | Fenced: every writer holds the lock, and a takeover removes the stale staged file (PR #204 F-01; ADR 2026-11-19 D6d's check) |

Named Workshop sessions don't call it: they have their own lock
(`WorkshopNamedSessionLock`, ADR 2026-11-19 D6b–D6e).

### The claims' other callers, a delete

`StoredFileClaims.deleteClaimed` serves the board store's and the memory
store's deletes. It publishes nothing. A delete paused past the lease can
only remove its own claim's path, and a recovery has already renamed that
claim back, so the delete fails (`Could not delete …`), and the file stands
as the other window left it. A delete paused *before* its claim, whose
window then deletes the newer version another window wrote meanwhile, is
an ordinary delete issued after that write: nothing stale comes back, so
this epic leaves it alone.

### New files

A new board or memory is staged under a random hidden name and renamed,
never over anything, to a name no file holds. No claim is involved, and no
lease. A new file never takes an existing file's name, so it cannot
recreate a deleted one. (A save that is in flight while another window
deletes the board writes the board to a new file, as any save after a
delete does. That is Slice 5A.2's "no reading is lost" rule, not a lease
race.)

## Options weighed

1. **A per-file lock, as the pinned list and named sessions have**
   (`.<name>.lock/`, staging inside it, a takeover moving it aside). The
   note's recommendation. Rejected for boards and memory:
   - The fence holds only if a successor takes the lock *before* its claim
     empties the saved name. Otherwise the stale publish lands between the
     successor's claim and its takeover. So every rewrite and delete would
     hold the lock from before staging. Rewrites would serialize, which
     breaks a behavior the stores promise and test: a rewrite that read
     the file before another window rewrote it reads it again, so the last
     to commit keeps both changes (`ProjectMemoryStoreRaces.test.ts`).
   - Every delete would have to take the lock too, and an uncontested
     rewrite would gain a lock directory and two directory renames.
     `ProjectMemoryStore.test.ts` pins a rewrite's renames to exactly two.
   - The pinned list needs its lock for other reasons (it can be created,
     which no claim can serialize). Boards and memory already have one
     serializer, the claim.
2. **The claim as a directory**, holding the claimed bytes and the staged
   ones. Rejected:
   - It changes the claim on disk, and an older build's recovery would
     rename such a directory into the saved name.
   - Every claim test that seeds or reads a claim file would change.
   - It fences no better than option 3.
3. **Chosen: stage inside the claim's own staging directory, which every
   recovery clears first.** A rewrite mints its staging id and its claim id
   as it does now, in the same order. It stages at
   `.<name>.staging-<claim id>/.<name>.tmp-<staging id>`, a fresh name per
   write, then claims `<name>` as before. The claim stays a file, under the
   name it has today.

   The one new rule is for `StoredFileClaims`: **no one but its writer moves
   or removes a claim without first removing that claim's staging
   directory, and confirming it is gone.** That covers settling (put back,
   leftover, set aside) and a delete's retiring of other claims. A claim
   whose staging cannot be cleared stays where it is, and the file reads
   `busy`.

   A rename resolves its source when it runs. So once a recovery has
   cleared the staging, the stalled publish finds no source. The writer
   stages before it claims, so it never writes there again.

## Every interleaving, after the fence

Writer A: stage (a1), claim (a2), bytes check (a3), claim check (a4),
commit point (a5), publish (a6), clean up (a7). Recovery R, by another
window, of A's abandoned claim: clear A's staging (r1), then rename the
claim back (r2).

| A paused | R and then | Outcome |
|---|---|---|
| before a2 | R can't run: no claim exists | A claims what stands. Other bytes → `again`; none → `gone` |
| a2–a3 | r1, r2 | A's claim read finds nothing → `again`, then reads what stands (`missing` after a delete) |
| a3–a4 | r1, r2 | The claim check fails → `lost` |
| a4–a6, and R completes, then a delete | The delete claims, retires, deletes | a6 finds no source → `lost`; the file stays deleted |
| a4–a6, R completes, then a rewrite commits | — | a6 → `lost`; the rewrite stands |
| a4–a6, R completes, then a rewrite holds its own claim | — | a6 → `lost`; the name stays empty for the rewrite, which commits |
| a4–a6, R completes, nothing else | — | a6 → `lost`; the file stands as read, so A reports `failed` (the existing control) |
| a6, R paused between r1 and r2 | A resumes | a6 finds no source. A's release puts its own claim back; r2 then finds the name taken by that same claim's bytes, and stops (`present`) |
| a6, R paused before r1 | A resumes | a6 lands while A's claim still empties the name: A committed as the claim's holder. r1 finds nothing, r2 finds the name taken, and the claim is a committed rewrite's leftover, removed by the rules there are |
| a7 (cleanup) | — | Committed; the claim is a leftover, its staging already cleared or cleared with it |

**A stalled publish lands only before any recovery has cleared its
staging.** Until then, A's claim still empties the name, so A commits over
exactly the bytes it read and checked. A stale publish never lands after
another window has acted on the file.

`lost` is the rewrite's new outcome: the claim was taken back while the
write waited. The rewrite reads the saved file once more. If it holds the
bytes the writer read, nothing else changed, and the stores say `failed`,
as they do today. Otherwise (gone, held or other bytes) another window
deleted or rewrote it, and both stores say **`busy`**, their existing word
for "another window is changing this". The pinned list maps `lost` as it
maps a failed commit now, by its lock (`io` while held, else `lost`), so
its behavior is unchanged.

## What stays the same

- The claim's name, bytes and age rules; settling, retiring and the
  leftover check; every log line but the new ones.
- The id order: a rewrite still mints its staging id, then its claim id,
  so tests that name `.claim-<ms>-s3` and `.tmp-s2` hold.
- A rewrite still makes exactly two renames (claim, publish). The staged
  file keeps its base name (`.<name>.tmp-<id>`); only its folder moves.
- The pinned list keeps its `stagingPath` inside its own lock. Its fence
  is the lock, and it passes no claim staging.
- Listings skip the staging directory: boards and memory list only files
  of their own name patterns.

## Stated limits

- **An older build** in another window stages beside the file and recovers
  claims without clearing staging. The fence holds between windows on
  this build or later.
- **A crash between staging and claiming** leaves a staging directory with
  no claim, as today's crash leaves a `.tmp-` file. Listings skip it, and
  nothing reads it.

## Witnesses (slice 1)

`LightboxBoardStalledWriterFence.test.ts` and
`ProjectMemoryStalledWriterFence.test.ts` hold window A at the rename that
publishes, past its claim check, with promises (`storedFileGates.ts`). One
method may carry two gates. Window B's clock is past the lease.

- B recovers and deletes: the file stays deleted, A is `busy`, and the
  folder is empty.
- B recovers and rewrites: B's bytes stand byte for byte, and A is `busy`.
- B recovers, claims, and is held at its own publish while A resumes: A
  lands nothing and is `busy`, and B commits.
- Control: B only recovers: A `failed`, and the file stands as read.
- (Board) The recovery's own order: R held between r1 and r2, and R held
  before r1, each with A resuming then.
- (Memory) A staging that can't be cleared leaves the claim, which reads
  `busy` until it clears. A missing directory reported in a provider's own
  words ("Unable to delete nonexistent file") still counts as gone, once
  it lists as empty, or can't be listed and its `stat` confirms it
  missing. A delete and listing both refused keep the claim while the
  directory still stats, or while its `stat` fails with EACCES or EIO
  (PR #396, P3-1 and the re-review).

Every existing claim, rewrite, delete and recovery test passes unchanged.
