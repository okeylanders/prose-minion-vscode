/**
 * The image assets folder beside the sessions (ADR 2026-12-09 D5): the
 * session store names it, live, and every listing of sessions passes over
 * its files, so an image arriving or leaving is never a session.
 */

import * as path from 'path';
import type { Workspace } from '@/platform';
import { WorkshopSessionStore } from '@/infrastructure/storage/WorkshopSessionStore';
import { WorkshopImageAssetStore } from '@/infrastructure/storage/WorkshopImageAssetStore';
import { HARNESS_ROOT, harnessNow, scriptedCheckpoint } from '../../application/services/workshop/session/WorkshopCoordinatorHarness';
import { MemoryFileSystem } from '../../mocks/MemoryFileSystem';
import { pngBytes, webpBytes } from '../../mocks/workshopImageBytes';

const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() };

function storeWith(folders: Array<{ name: string; path: string }>) {
  const workspace: Workspace = { workspaceFolders: () => folders, extensionPath: '/extension', asRelativePath: (value) => value, findFiles: async () => [] };
  const fs = new MemoryFileSystem();
  fs.listsFolders = true;
  return { fs, store: new WorkshopSessionStore(fs, workspace, log, harnessNow) };
}

describe('the image assets folder (ADR 2026-12-09 D5)', () => {
  it('is `assets` inside the sessions folder, and none without exactly one workspace folder (P11)', () => {
    expect(storeWith([{ name: 'novel', path: HARNESS_ROOT }]).store.imageAssetsFolder())
      .toEqual({ available: true, directory: path.join(HARNESS_ROOT, 'prose-minion', 'sessions', 'assets'), root: HARNESS_ROOT });
    expect(storeWith([]).store.imageAssetsFolder()).toEqual({ available: false, reason: 'no-workspace' });
    expect(storeWith([{ name: 'a', path: '/a' }, { name: 'b', path: '/b' }]).store.imageAssetsFolder())
      .toEqual({ available: false, reason: 'multi-root' });
  });

  it('leaves every listing of sessions as it was when images are stored beside them', async () => {
    const { fs, store } = storeWith([{ name: 'novel', path: HARNESS_ROOT }]);
    await store.saveNamed(scriptedCheckpoint('alice-hall'));
    const before = { list: await store.list(), recent: await store.listRecentNamed(), unsaved: await store.listUnsavedRooms() };
    const assets = new WorkshopImageAssetStore(fs, store, log);
    await expect(assets.write({ format: 'png', bytes: pngBytes(40, 30), thumbnail: webpBytes(40, 30) })).resolves.toMatchObject({ ok: true });
    expect([...fs.files.keys()].filter((name) => name.includes(`${path.sep}assets${path.sep}`))).toHaveLength(2);
    expect({ list: await store.list(), recent: await store.listRecentNamed(), unsaved: await store.listUnsavedRooms() }).toEqual(before);
  });
});
