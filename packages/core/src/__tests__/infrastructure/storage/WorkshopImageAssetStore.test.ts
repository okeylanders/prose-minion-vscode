import * as path from 'path';
import { FileType, type FileStat } from '@/platform';
import {
  WorkshopImageAssetStore,
  workshopImageAssetId,
  type WorkshopImageAssetsFolder
} from '@/infrastructure/storage/WorkshopImageAssetStore';
import { MemoryFileSystem } from '../../mocks/MemoryFileSystem';
import { gifBytes, jpegBytes, pngBytes, webpBytes } from '../../mocks/workshopImageBytes';

const FOLDER = '/workspace/alice/prose-minion/sessions/assets';

function setup(folder: WorkshopImageAssetsFolder = { available: true, directory: FOLDER }) {
  const fs = new MemoryFileSystem();
  const lines: string[] = [];
  const log = { appendLine: (line: string) => lines.push(line), clear: jest.fn(), show: jest.fn() };
  let staging = 0;
  const folders = { imageAssetsFolder: jest.fn(() => folder) };
  const store = new WorkshopImageAssetStore(fs, folders, log, { mintStagingId: () => `s${(staging += 1)}` });
  return { fs, store, lines, folders };
}

const image = pngBytes(1200, 800);
const thumbnail = webpBytes(256, 171);
const asset = workshopImageAssetId(image);

describe('WorkshopImageAssetStore (ADR 2026-12-09 D5)', () => {
  it('stores an image and its thumbnail under the image\'s SHA-256, one flat folder', async () => {
    const { fs, store } = setup();
    await expect(store.write({ format: 'png', bytes: image, thumbnail })).resolves.toEqual({ ok: true, asset, created: true });
    expect(asset).toMatch(/^[0-9a-f]{64}$/);
    expect([...fs.files.keys()].sort()).toEqual([path.join(FOLDER, `${asset}.png`), path.join(FOLDER, `${asset}.thumb.webp`)].sort());
    // Staged under a private name and renamed without overwriting.
    expect(fs.renameCalls.map(({ fromPath, overwrite }) => [path.basename(fromPath), overwrite])).toEqual([['.staging-s1', false], ['.staging-s2', false]]);
    await expect(store.read(asset, 'png')).resolves.toEqual({ ok: true, bytes: image });
    await expect(store.readThumbnail(asset)).resolves.toEqual({ ok: true, bytes: thumbnail });
  });

  it('names each format\'s file by the table\'s extension', async () => {
    const { fs, store } = setup();
    const jpeg = jpegBytes(30, 20);
    const gif = gifBytes(30, 20);
    await store.write({ format: 'jpeg', bytes: jpeg, thumbnail });
    await store.write({ format: 'gif', bytes: gif, thumbnail });
    expect(fs.files.has(path.join(FOLDER, `${workshopImageAssetId(jpeg)}.jpg`))).toBe(true);
    expect(fs.files.has(path.join(FOLDER, `${workshopImageAssetId(gif)}.gif`))).toBe(true);
  });

  it('reuses a file already under the name, and says it did not create it', async () => {
    const { fs, store } = setup();
    await store.write({ format: 'png', bytes: image, thumbnail });
    fs.renameCalls.length = 0;
    await expect(store.write({ format: 'png', bytes: image, thumbnail })).resolves.toEqual({ ok: true, asset, created: false });
    expect(fs.renameCalls).toEqual([]);
  });

  it('keeps another writer\'s file when it takes the name between the read and the rename', async () => {
    const { fs, store } = setup();
    const rename = fs.rename.bind(fs);
    jest.spyOn(fs, 'rename').mockImplementationOnce(async (from, to, options) => {
      // Another window commits the same picture first.
      fs.files.set(to, new Uint8Array(image));
      return rename(from, to, options);
    });
    await expect(store.write({ format: 'png', bytes: image, thumbnail })).resolves.toEqual({ ok: true, asset, created: false });
    expect([...fs.files.keys()].filter((name) => name.includes('.staging-'))).toEqual([]);
  });

  it('replaces a damaged file under the name, since the name says what its bytes must be, and does not claim it as new', async () => {
    const { fs, store } = setup();
    fs.files.set(path.join(FOLDER, `${asset}.png`), pngBytes(1200, 800, 99));
    await expect(store.write({ format: 'png', bytes: image, thumbnail })).resolves.toEqual({ ok: true, asset, created: false });
    await expect(store.read(asset, 'png')).resolves.toEqual({ ok: true, bytes: image });
  });

  it('refuses bytes its format does not prove, a thumbnail that is not one, and a file past the bound', async () => {
    const { fs, store, lines } = setup();
    await expect(store.write({ format: 'jpeg', bytes: image, thumbnail })).resolves.toEqual({ ok: false, fault: 'unreadable' });
    await expect(store.write({ format: 'png', bytes: image, thumbnail: pngBytes(10, 10) })).resolves.toEqual({ ok: false, fault: 'unreadable' });
    const large = new Uint8Array(10 * 1024 * 1024 + 1);
    large.set(pngBytes(10, 10));
    await expect(store.write({ format: 'png', bytes: large, thumbnail })).resolves.toEqual({ ok: false, fault: 'too-large' });
    expect(fs.files.size).toBe(0);
    expect(lines.join('\n')).not.toMatch(/[0-9a-f]{64}|assets|sessions/);
  });

  it('removes the image it wrote when its thumbnail cannot be committed', async () => {
    const { fs, store } = setup();
    fs.failRenameToPath = path.join(FOLDER, `${asset}.thumb.webp`);
    await expect(store.write({ format: 'png', bytes: image, thumbnail })).resolves.toEqual({ ok: false, fault: 'failed' });
    expect(fs.files.size).toBe(0);
  });

  it('re-proves every read: missing, a changed byte, another format, a link and a file past the bound are never bytes', async () => {
    const { fs, store } = setup();
    await expect(store.read(asset, 'png')).resolves.toEqual({ ok: false, fault: 'missing' });
    await store.write({ format: 'png', bytes: image, thumbnail });
    await expect(store.read(asset, 'jpeg')).resolves.toEqual({ ok: false, fault: 'missing' });

    const changed = new Uint8Array(image);
    changed[changed.length - 1] ^= 1;
    fs.files.set(path.join(FOLDER, `${asset}.png`), changed);
    await expect(store.read(asset, 'png')).resolves.toEqual({ ok: false, fault: 'damaged' });

    fs.files.set(path.join(FOLDER, `${asset}.png`), new Uint8Array(image));
    const stat = fs.stat.bind(fs);
    jest.spyOn(fs, 'stat').mockImplementationOnce(async (filePath): Promise<FileStat> =>
      ({ ...(await stat(filePath)), type: FileType.File | FileType.SymbolicLink }));
    await expect(store.read(asset, 'png')).resolves.toEqual({ ok: false, fault: 'damaged' });

    jest.spyOn(fs, 'stat').mockImplementationOnce(async (filePath): Promise<FileStat> =>
      ({ ...(await stat(filePath)), size: 10 * 1024 * 1024 + 1 }));
    const reads = fs.readFileCalls.length;
    await expect(store.read(asset, 'png')).resolves.toEqual({ ok: false, fault: 'damaged' });
    // Its size is checked before it is read.
    expect(fs.readFileCalls.length).toBe(reads);
  });

  it('builds names only from a 64-hex asset and a format in the table', async () => {
    const { fs, store } = setup();
    await expect(store.read('../current', 'png')).resolves.toEqual({ ok: false, fault: 'missing' });
    await expect(store.read(asset.toUpperCase(), 'png')).resolves.toEqual({ ok: false, fault: 'missing' });
    await expect(store.read(asset, 'svg' as never)).resolves.toEqual({ ok: false, fault: 'missing' });
    expect(fs.readFileCalls).toEqual([]);
  });

  it('removes an unsent image and its thumbnail when asked, and says when there was nothing', async () => {
    const { fs, store, lines } = setup();
    await store.write({ format: 'png', bytes: image, thumbnail });
    await expect(store.remove(asset, 'png')).resolves.toBe('removed');
    expect(fs.files.size).toBe(0);
    await expect(store.remove(asset, 'png')).resolves.toBe('missing');
    expect(lines.join('\n')).not.toMatch(/[0-9a-f]{64}|assets|sessions|\.png/);
  });

  it('keeps nothing without exactly one project folder, and says which (P11)', async () => {
    for (const reason of ['no-workspace', 'multi-root'] as const) {
      const { fs, store } = setup({ available: false, reason });
      await expect(store.write({ format: 'png', bytes: image, thumbnail })).resolves.toEqual({ ok: false, fault: reason });
      await expect(store.read(asset, 'png')).resolves.toEqual({ ok: false, fault: reason });
      await expect(store.readThumbnail(asset)).resolves.toEqual({ ok: false, fault: reason });
      await expect(store.remove(asset, 'png')).resolves.toBe(reason);
      expect(fs.files.size).toBe(0);
    }
  });

  it('logs formats, byte counts and outcomes, never a hash, a name or a path (I9)', async () => {
    const { store, lines } = setup();
    await store.write({ format: 'png', bytes: image, thumbnail });
    await store.write({ format: 'png', bytes: image, thumbnail });
    expect(lines).toEqual([
      `[WorkshopImageAssets] Stored an image (format=png, bytes=${image.length}, thumbnailBytes=${thumbnail.length}, outcome=created)`,
      `[WorkshopImageAssets] Stored an image (format=png, bytes=${image.length}, thumbnailBytes=${thumbnail.length}, outcome=reused)`
    ]);
  });
});

describe('WorkshopImageAssetStore.readPicked: Attach image…\'s file (ADR 2026-12-09 D3)', () => {
  const PICKED = '/home/alice/Pictures/garden-map.png';

  it('reads a picked image and names the format its bytes prove, logging no path', async () => {
    const { fs, store, lines } = setup();
    fs.files.set(PICKED, image);
    await expect(store.readPicked(PICKED)).resolves.toEqual({ ok: true, format: 'png', bytes: image });
    expect(lines.join('\n')).not.toContain('garden-map');
    expect(lines.join('\n')).not.toContain('/home/alice');
  });

  it('refuses a file too large before reading it, one that is no image, and one that is not there', async () => {
    const { fs, store } = setup();
    fs.files.set(PICKED, new Uint8Array(10 * 1024 * 1024 + 1));
    const readFile = jest.spyOn(fs, 'readFile');
    await expect(store.readPicked(PICKED)).resolves.toEqual({ ok: false, fault: 'too-large', size: 10 * 1024 * 1024 + 1 });
    expect(readFile).not.toHaveBeenCalled();
    fs.files.set(PICKED, new TextEncoder().encode('not an image at all'));
    await expect(store.readPicked(PICKED)).resolves.toEqual({ ok: false, fault: 'format' });
    await expect(store.readPicked('/home/alice/Pictures/missing.png')).resolves.toEqual({ ok: false, fault: 'unreadable' });
  });

  it('reads a picked file even without a project folder: the stage is what refuses that', async () => {
    const { fs, store } = setup({ available: false, reason: 'no-workspace' });
    fs.files.set(PICKED, image);
    await expect(store.readPicked(PICKED)).resolves.toMatchObject({ ok: true });
  });
});

describe('WorkshopImageAssetStore.locate: Open in editor tab (ADR 2026-12-09 D11)', () => {
  it('gives the stored file\'s path only once its bytes re-prove the reference', async () => {
    const { fs, store } = setup();
    await store.write({ format: 'png', bytes: image, thumbnail });
    await expect(store.locate(asset, 'png')).resolves.toEqual({ ok: true, path: path.join(FOLDER, `${asset}.png`) });
    fs.files.set(path.join(FOLDER, `${asset}.png`), pngBytes(1200, 800, 9));
    await expect(store.locate(asset, 'png')).resolves.toEqual({ ok: false, fault: 'damaged' });
    await expect(store.locate('f'.repeat(64), 'png')).resolves.toEqual({ ok: false, fault: 'missing' });
  });
});
