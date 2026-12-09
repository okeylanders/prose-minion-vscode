/**
 * A rewrite stalled past its claim's lease cannot land after another window
 * recovers the claim (the stored-file rewrite fence; ADR 2026-11-04,
 * addendum of 2026-12-04; ADR 2026-10-19 D12, addendum of 2026-12-04).
 *
 * Window A renames a saved board. It has claimed the file and passed its
 * claim check, and is held at the rename that publishes. Its clock stops;
 * window B's runs past the lease. B recovers A's claim (the board goes back
 * under its saved name, and A's staged bytes, which live in the claim's
 * staging directory, go first), then deletes or rewrites the board. When A
 * resumes, its publish finds no source: B's result stands, and A reports
 * the board busy, never replaced.
 *
 * - **Delete:** the board stays deleted; nothing is left in its folder.
 * - **Rewrite:** B's bytes stand, byte for byte, whether A resumes after B
 *   commits or while B's own claim holds the saved name empty.
 * - **Recovery alone:** A's write did not land and nothing else changed, so
 *   A says it failed, as the existing control says (LightboxBoardClaims).
 * - **The recovery's own order:** a recovery held between clearing the
 *   staging and putting the claim back fences A all the same; a publish
 *   that lands before the recovery clears the staging is A's, committed as
 *   the claim's holder, and the recovery leaves it standing.
 *
 * The board is the production service's measure of ¶1–¶8 of "Alice's
 * Adventures in Wonderland" (1865, public domain), with every reading kind.
 * Names are made up.
 */
import type { LightboxBoard } from '@messages';
import { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { everyKindBoard } from '@/__tests__/infrastructure/lightbox/lightboxSavedBoardFixtures';
import { gatesOn } from '@/__tests__/infrastructure/storage/storedFileGates';
import {
  PAST_LEASE,
  SAVED_AT,
  everyFile,
  fileIdOf,
  named,
  pathOf,
  readSaved as read,
  storeHost as host,
  text
} from '@/__tests__/infrastructure/storage/lightboxBoardStoreHost';

let BOARD: LightboxBoard;
let TEXT: string;

beforeAll(async () => {
  ({ board: BOARD, text: TEXT } = await everyKindBoard());
});

/** A saved board, and window A held at the rename that publishes its rename to `name`, past its claim check. */
async function stalledRename(name = 'Alice, as A renamed it') {
  const fileSystem = new MemoryFileSystem();
  const mine = host(fileSystem, 'a', [], { at: SAVED_AT });
  const fileId = fileIdOf(await mine.store.save({ board: BOARD, text: TEXT, name: 'Original' }));
  const original = text(fileSystem.files.get(pathOf(fileId)));
  const renames = gatesOn(fileSystem, 'rename');
  const publish = renames.hold((from) => from.includes('.tmp-a'));
  const renaming = mine.store.replace({ fileId }, named(name), { renames: true });
  await publish.reached;
  // A holds the claim: the saved name stands empty.
  expect(fileSystem.files.has(pathOf(fileId))).toBe(false);
  const theirs = host(fileSystem, 'b', [], { at: PAST_LEASE });
  return { fileSystem, fileId, original, renames, publish, renaming, theirs };
}

describe('a rename stalled past the lease, between its claim check and its publish', () => {
  it('another window recovers the claim and deletes the board: it stays deleted, and the stalled rename is busy', async () => {
    const { fileSystem, fileId, publish, renaming, theirs } = await stalledRename();
    expect(await theirs.store.delete(fileId)).toEqual({ kind: 'deleted' });
    publish.open();

    expect(await renaming).toEqual({ kind: 'busy' });
    expect(fileSystem.files.has(pathOf(fileId))).toBe(false);
    expect(await theirs.store.read(fileId)).toEqual({ kind: 'missing' });
    expect(everyFile(fileSystem)).toEqual([]);
  });

  it('another window recovers the claim and renames the board: its name stands, byte for byte, and the stalled rename is busy', async () => {
    const { fileSystem, fileId, publish, renaming, theirs } = await stalledRename();
    expect(await theirs.store.replace({ fileId }, named('Alice, as B renamed it'), { renames: true })).toEqual({ kind: 'replaced', fileId });
    const theirsBytes = text(fileSystem.files.get(pathOf(fileId)));
    publish.open();

    expect(await renaming).toEqual({ kind: 'busy' });
    expect(text(fileSystem.files.get(pathOf(fileId)))).toBe(theirsBytes);
    expect(read(fileSystem, fileId).board.name).toBe('Alice, as B renamed it');
    expect(everyFile(fileSystem)).toEqual([fileId]);
  });

  it('the stalled rename resumes while the other window\'s own claim holds the saved name empty: it lands nothing, and the other window commits', async () => {
    const { fileSystem, fileId, renames, publish, renaming, theirs } = await stalledRename();
    // B recovers A's claim, takes its own, and is held at its own publish: the saved name stands empty again.
    const theirsPublish = renames.hold((from) => from.includes('.tmp-b'));
    const theirsRenaming = theirs.store.replace({ fileId }, named('Alice, as B renamed it'), { renames: true });
    await theirsPublish.reached;
    expect(fileSystem.files.has(pathOf(fileId))).toBe(false);
    publish.open();
    expect(await renaming).toEqual({ kind: 'busy' });
    expect(fileSystem.files.has(pathOf(fileId))).toBe(false);
    theirsPublish.open();

    expect(await theirsRenaming).toEqual({ kind: 'replaced', fileId });
    expect(read(fileSystem, fileId).board.name).toBe('Alice, as B renamed it');
    expect(everyFile(fileSystem)).toEqual([fileId]);
  });

  it('control: another window only recovers the claim: the board stands as it was, and the stalled rename failed', async () => {
    const { fileSystem, fileId, original, publish, renaming, theirs } = await stalledRename();
    expect((await theirs.store.list(BOARD.source)).entries.map((entry) => entry.name)).toEqual(['Original']);
    publish.open();

    expect(await renaming).toEqual({ kind: 'failed' });
    expect(text(fileSystem.files.get(pathOf(fileId)))).toBe(original);
    expect(everyFile(fileSystem)).toEqual([fileId]);
  });
});

describe('the recovery\'s own order: the staging goes before the claim moves', () => {
  it('a recovery held after clearing the staging and before putting the claim back: the stalled rename lands nothing', async () => {
    const { fileSystem, fileId, original, renames, publish, renaming, theirs } = await stalledRename();
    // B's listing clears A's staging, then is held at the rename that puts A's claim back.
    const putBack = renames.hold((from) => from.includes('.claim-') && from.endsWith('-a3'));
    const listing = theirs.store.list(BOARD.source);
    await putBack.reached;
    publish.open();
    // A's publish finds no source; A puts its own claim back.
    expect(await renaming).toEqual({ kind: 'failed' });
    putBack.open();
    // Its put-back finds A's claim already back under its name, and stops; the listing it read while the claim held the name is its own.
    await listing;

    expect((await theirs.store.list(BOARD.source)).entries.map((entry) => entry.name)).toEqual(['Original']);
    expect(text(fileSystem.files.get(pathOf(fileId)))).toBe(original);
    expect(everyFile(fileSystem)).toEqual([fileId]);
  });

  it('a publish that lands before the recovery clears the staging is the claim holder\'s commit, and the recovery leaves it standing', async () => {
    const { fileSystem, fileId, publish, renaming, theirs } = await stalledRename();
    // B's listing is held at the delete that clears A's staging; A's publish lands first.
    const clearing = gatesOn(fileSystem, 'delete').hold((target) => target.includes('.staging-a3'));
    const listing = theirs.store.list(BOARD.source);
    await clearing.reached;
    publish.open();
    expect(await renaming).toEqual({ kind: 'replaced', fileId });
    clearing.open();
    // Its put-back finds the name taken by A's commit, and stops.
    await listing;

    expect((await theirs.store.list(BOARD.source)).entries.map((entry) => entry.name)).toEqual(['Alice, as A renamed it']);
    expect(read(fileSystem, fileId).board.name).toBe('Alice, as A renamed it');
    expect(everyFile(fileSystem)).toEqual([fileId]);
  });
});
