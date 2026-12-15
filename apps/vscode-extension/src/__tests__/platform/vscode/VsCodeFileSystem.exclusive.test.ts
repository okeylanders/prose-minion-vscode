import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { VsCodeFileSystem } from '../../../platform/vscode/VsCodeFileSystem';

let mockRoot: string;
let mockScheme: string;
jest.mock('vscode', () => ({
  // eslint-disable-next-line @typescript-eslint/naming-convention -- mirror the VS Code API
  Uri: { file: (fsPath: string) => ({ fsPath }) },
  workspace: { getWorkspaceFolder: () => ({ uri: { scheme: mockScheme, fsPath: mockRoot } }) }
}), { virtual: true });

describe('private storage operations on real files', () => {
  const host = new VsCodeFileSystem();
  const bytes = Buffer.from('Alice');
  let root: string;
  let file: string;
  const privateEntry = () => path.join(root, fs.readdirSync(root).find(name => name.startsWith('.'))!, 'entry');
  beforeEach(() => {
    mockScheme = 'file';
    mockRoot = root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-stage-')));
    file = path.join(root, 'final');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('refuses an occupied final path and releases only the stage', async () => {
    const publish = jest.spyOn(host, 'publishExclusive');
    const first = await host.preparePrivateFile(file, bytes, 'publish');
    const other = await host.preparePrivateFile(file, Buffer.from('Bob'), 'publish');
    first.commit();
    await first.release();
    expect(() => other.commit()).toThrow(/EEXIST/);
    await other.release();
    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish).toHaveBeenCalledWith(expect.stringMatching(/entry$/), file);
    expect(fs.readFileSync(file)).toEqual(bytes);
    expect(fs.readdirSync(root)).toEqual(['final']);
  });

  it.each(['before', 'after'])('leaves an identical substitute alone %s publication', async when => {
    const stage = await host.preparePrivateFile(file, bytes, 'publish');
    const entry = privateEntry();
    if (when === 'after') { stage.commit(); }
    fs.renameSync(entry, path.join(root, 'moved'));
    fs.writeFileSync(entry, bytes);
    if (when === 'before') { expect(() => stage.commit()).toThrow(); }
    await expect(stage.release()).rejects.toThrow();
    expect(fs.readFileSync(entry)).toEqual(bytes);
    expect(fs.existsSync(file)).toBe(when === 'after');
  });

  it('refuses an in-place edit of the same length', async () => {
    const stage = await host.preparePrivateFile(file, bytes, 'publish');
    const entry = privateEntry();
    fs.writeFileSync(entry, 'Carol');
    expect(() => stage.commit()).toThrow();
    await expect(stage.release()).rejects.toThrow();
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.readFileSync(entry, 'utf8')).toBe('Carol');
  });

  it('unlinks only the verified private claim', async () => {
    fs.writeFileSync(file, bytes);
    const claim = await host.preparePrivateFile(file, bytes, 'delete');
    claim.commit();
    await claim.release();
    expect(fs.readdirSync(root)).toEqual([]);
  });

  it.each(['lost reply', 'occupied rollback', 'swapped claim', 'trailing bytes'])('recovers conservatively after %s', async fault => {
    fs.writeFileSync(file, bytes);
    const publish = jest.spyOn(host, 'publishExclusive');
    const claim = await host.preparePrivateFile(file, bytes, 'delete');
    const entry = privateEntry();
    const move = fs.renameSync;
    jest.spyOn(jest.requireActual<typeof fs>('node:fs'), 'renameSync').mockImplementationOnce((from, to) => {
      move(from, to);
      if (fault === 'trailing bytes') { fs.appendFileSync(to, '!'); return; }
      if (fault === 'swapped claim') {
        move(to, path.join(root, 'moved'));
        fs.writeFileSync(to, bytes);
        return;
      }
      if (fault === 'occupied rollback') { fs.writeFileSync(from, 'Bob'); }
      throw new Error('lost reply');
    });
    expect(() => claim.commit()).toThrow();
    if (fault === 'lost reply') {
      await claim.release();
      expect(publish).toHaveBeenCalledWith(entry, file);
      expect(fs.readFileSync(file)).toEqual(bytes);
      expect(fs.readdirSync(root)).toEqual(['final']);
    } else {
      await expect(claim.release()).rejects.toThrow();
      if (fault === 'occupied rollback') { expect(publish).toHaveBeenCalledWith(entry, file); }
      else { expect(publish).not.toHaveBeenCalled(); }
      if (fault === 'trailing bytes') {
        expect(fs.readFileSync(entry, 'utf8')).toBe('Alice!');
        return;
      }
      expect(fs.readFileSync(entry)).toEqual(bytes);
      if (fault === 'occupied rollback') { expect(fs.readFileSync(file, 'utf8')).toBe('Bob'); }
      else { expect(fs.readFileSync(path.join(root, 'moved'))).toEqual(bytes); }
    }
  });

  it('refuses links at the root, above it or under it, and unsupported providers', async () => {
    const link = path.join(root, 'link');
    fs.symlinkSync(root, link, 'junction');
    await expect(host.preparePrivateFile(path.join(link, 'file'), bytes, 'publish')).rejects.toThrow();
    mockRoot = link;
    await expect(host.preparePrivateFile(path.join(link, 'file'), bytes, 'publish')).rejects.toThrow();
    fs.mkdirSync(path.join(root, 'sub'));
    mockRoot = path.join(link, 'sub');
    await expect(host.preparePrivateFile(path.join(mockRoot, 'file'), bytes, 'publish')).rejects.toThrow();
    mockRoot = root;
    mockScheme = 'virtual';
    await expect(host.preparePrivateFile(file, bytes, 'publish')).rejects.toThrow();
    expect(fs.existsSync(file)).toBe(false);
  });
});
